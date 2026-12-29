import { blueprintCost, blueprintLevel, checkBlueprint, footing, instantiate, MAX_PARTS, rig, turnBlueprint } from './blueprint';
import { addPart, CellMap, cleanWires, gridCentre, hasFoundation, isAligned, newConstruct, nextGroup, pieces, regroup, SUNK, type Construct, type Part, type PlaceSpec, type Pose } from './construct';
import { mayChange, mayJoin } from './deeds';
import type { Command } from './command';
import type { Game } from './game';
import { CELL, cellKey, DIRS, opposite } from './grid';
import { aboard } from './haul';
import { GROUPS } from './machine';
import { bagNames, has, lack } from './materials';
import { add, rotate, v3, type Vec } from './math';
import { isJoint, isWheel, partDef, PARTS } from './parts';
import type { Player } from './players';
import { foldRopes, ROPES_MOST } from './roping';
import { layCells, rowCells } from './row';
import { MAP } from './terrain';
import { hookUp, twin } from './workshop';

/** Slower than this a machine without a driver counts as parked, m/s. */
export const PARKED = 0.5;

type Place = Extract<Command, { c: 'place' }>;

/** Aligned constructs that own a cell of the world grid. */
export function gridOwner(g: Game, x: number, y: number, z: number): { c: Construct; p: Part } | undefined {
  const at = gridCentre(x, y, z);
  for (const c of g.world.constructs.values()) {
    if (!isAligned(c) || (c.live && !hasFoundation(c))) continue;
    const lx = (at.x - c.pos.x) / CELL;
    const ly = (at.y - c.pos.y) / CELL;
    const lz = (at.z - c.pos.z) / CELL;
    const ix = Math.round(lx);
    const iy = Math.round(ly);
    const iz = Math.round(lz);
    if (Math.abs(lx - ix) + Math.abs(ly - iy) + Math.abs(lz - iz) > 0.02) continue;
    const p = c.parts.find((q) => q.x === ix && q.y === iy && q.z === iz);
    if (p) return { c, p };
  }
  return undefined;
}

/** Something solid already fills this spot. */
export function blocked(g: Game, at: Vec, rot: Pose['q'], skip: number): string | undefined {
  const w = g.world;
  const { R, phys } = w;
  const hit = phys.intersectionWithShape(at, rot, new R.Cuboid(0.2, 0.2, 0.2), undefined, GROUPS.look >>> 0, undefined, undefined, (c) => {
    if (c.isSensor()) return false;
    const own = w.ownerAt(c.handle);
    if (own !== undefined) return own !== skip;
    return c.shape.type !== R.ShapeType.HeightField;
  });
  if (!hit) return undefined;
  if (w.itemAt(hit.handle) !== undefined) return 'Có món hàng đang chắn chỗ này.';
  for (const p of w.players.values()) if (p.collider.handle === hit.handle) return 'Có đậu đang đứng ở đây.';
  return 'Chỗ này đang vướng.';
}

/** Whether a part may stand here, apart from what it is joined to. */
function site(g: Game, pl: Player, con: Construct, kind: Part['kind'], at: Vec, rot: Pose['q']): string | undefined {
  if (!g.near(pl, at, 12)) return 'Xa quá, lại gần hơn.';
  const floor = g.world.terrain.ground(at.x, at.y + 0.6, at.z);
  if (kind === 'foundation') {
    if (at.y - CELL / 2 - floor > 6) return 'Sâu quá, cọc móng chỉ dài 6 m.';
    if (at.y < floor - 1) return 'Không đặt móng chìm trong đất được.';
  } else if (at.y < floor - (hasFoundation(con) ? SUNK : 0.1)) return 'Chỗ này nằm trong lòng đất.';
  const stop = blocked(g, at, rot, con.id);
  if (stop) return stop;
  const { cost } = partDef(kind);
  return g.sandbox || has(g.bag, cost) ? undefined : `Thiếu ${g.missing(cost)}.`;
}

/** Pays for a new part and lets it join what it touches. The construct still has to be rebuilt. */
function settle(g: Game, con: Construct, r: Part): void {
  if (!g.sandbox) g.take(partDef(r.kind).cost);
  if (hasFoundation(con)) {
    if (r.kind === 'foundation' && con.parts.filter((p) => p.kind === 'foundation').length === 1) con.live = true;
    mergeAround(g, con, r);
  }
  g.stats.placed++;
}
function remember(g: Game, pl: Player, ids: number[]): void {
  const mine = g.placed.get(pl.id) ?? [];
  mine.push(ids);
  if (mine.length > 200) mine.shift();
  g.placed.set(pl.id, mine);
}

function putOne(g: Game, pl: Player, s: Place, target: Construct | undefined): { con: Construct; part: Part } | string {
  const w = g.world;
  if (!Object.hasOwn(PARTS, s.kind) || ![s.x, s.y, s.z].every(Number.isInteger)) return 'Không có linh kiện này.';
  const def = partDef(s.kind);
  if (!g.allowed(s.kind)) return `${def.name} mở ở cấp ${def.level}.`;
  let con = target;
  let spec: PlaceSpec = { kind: s.kind, x: s.x, y: s.y, z: s.z, dir: s.dir, yaw: s.yaw, paint: s.paint, on: s.on };
  if (con?.live && !hasFoundation(con)) {
    // A parked machine is simply held still for the work.
    const { id } = con;
    const all = [...w.players.values()];
    if (w.speedOf(id) > PARKED || w.ridden(id)) return 'Máy đang chạy. Bấm F để giữ lại rồi hãy sửa.';
    // Whoever stands on it builds on: it would only be let go again under their feet. A foundation needs it straight.
    if (s.kind === 'foundation' || !all.some((p) => aboard(w, p, id))) w.setLive(con, false);
  }
  if (con && con.parts.length >= MAX_PARTS) return `Mỗi công trình tối đa ${MAX_PARTS} linh kiện.`;
  if (!con) {
    const at = gridCentre(s.x, s.y, s.z);
    if (Math.abs(at.x) > 400 || at.x < MAP.x0 + 2 || at.x > MAP.x1 - 2 || at.z < MAP.z0 + 2 || at.z > MAP.z1 - 2) return 'Ngoài bản đồ rồi.';
    // Touching something that stands on the same grid joins it.
    for (const d of [3, 0, 1, 4, 5, 2] as const) {
      const v = DIRS[d];
      const n = gridOwner(g, s.x + v.x, s.y + v.y, s.z + v.z);
      if (!n || isWheel(n.p.kind) || !mayChange(g.deeds, pl.folk, n.c.owner)) continue;
      con = n.c;
      spec = { ...spec, x: n.p.x - v.x, y: n.p.y - v.y, z: n.p.z - v.z, on: n.p.id };
      break;
    }
  }
  const fresh = !con;
  con ??= newConstruct(w.id(), pl.folk, gridCentre(s.x, s.y, s.z));
  if (fresh) spec = { ...spec, x: 0, y: 0, z: 0, on: undefined };
  const m = w.machines.get(con.id);
  const base = m?.byId.get(spec.on ?? -1);
  const pose = base && m ? { p: m.bodyOf(base).translation(), q: m.bodyOf(base).rotation() } : { p: con.pos, q: con.rot };
  const at = add(pose.p, m && base ? m.dirOf(base, v3(spec.x * CELL, spec.y * CELL, spec.z * CELL)) : v3());
  if (s.kind === 'foundation') {
    if (!isAligned(con) || (!fresh && !hasFoundation(con) && con.live)) return 'Móng chỉ đặt được trên công trình đứng thẳng trên mặt đất.';
    if (base && base.g !== con.parts.find((p) => p.kind === 'foundation')?.g && hasFoundation(con)) return 'Phần này đang chuyển động, không đóng móng vào được.';
  }
  const stop = site(g, pl, con, s.kind, at, pose.q);
  if (stop) return stop;
  if (con.live) m?.savePoses();
  const r = addPart(con, spec, w.id());
  if (typeof r === 'string') return r;
  settle(g, con, r);
  w.rebuild(con);
  w.emit({ t: 'place', at });
  return { con, part: r };
}

export function place(g: Game, pl: Player, s: Place, target: Construct | undefined): string | void {
  const r = putOne(g, pl, s, target);
  if (typeof r === 'string') return r;
  remember(g, pl, [r.part.id]);
}

/** Lays a row, a floor or a wall. The first part goes down like any other, the rest spread from it into the same rigid group. */
export function layRow(g: Game, pl: Player, s: Extract<Command, { c: 'row' }>, target: Construct | undefined): string | void {
  const cells = rowCells(s, s.to);
  if (!cells.length) return 'Dãy này dài quá.';
  const one = putOne(g, pl, { ...s, c: 'place' }, target);
  if (typeof one === 'string') return one;
  const w = g.world;
  const { con, part } = one;
  const ids = [part.id];
  const m = w.machines.get(con.id)!;
  const body = m.bodyOf(part);
  // Wheels are bodies of their own: a row of them follows the frame the first one sits on.
  const wheel = isWheel(part.kind);
  const out = DIRS[part.dir];
  const mount = wheel ? m.cells.get(part.x - out.x, part.y - out.y, part.z - out.z)! : part;
  const frame = wheel ? m.bodyOf(mount) : body;
  const p0 = frame.translation();
  const q0 = frame.rotation();
  // The command may count in cells of the world, the construct in its own.
  const shift = v3(part.x - s.x, part.y - s.y, part.z - s.z);
  const have = new CellMap(con.parts);
  if (con.live) m.savePoses();
  let n = 0;
  const { why, stopped } = layCells(cells, (c) => !!have.get(c.x + shift.x, c.y + shift.y, c.z + shift.z), (c) => {
    if (con.parts.length >= MAX_PARTS) return `Mỗi công trình tối đa ${MAX_PARTS} linh kiện.`;
    const x = c.x + shift.x;
    const y = c.y + shift.y;
    const z = c.z + shift.z;
    const on = (wheel ? [DIRS[opposite(part.dir)]] : DIRS).map((v) => have.get(x + v.x, y + v.y, z + v.z)).find((q) => q && q.g === mount.g && !isWheel(q.kind) && !(isJoint(q.kind) && q.x + DIRS[q.dir].x === x && q.y + DIRS[q.dir].y === y && q.z + DIRS[q.dir].z === z));
    if (!on) return wheel ? 'Bánh xe phải gắn vào một khối khung.' : 'Không nối tới được.';
    const at = add(p0, rotate(q0, v3(x * CELL, y * CELL, z * CELL)));
    const stop = site(g, pl, con, s.kind, at, q0);
    if (stop) return stop;
    const r = addPart(con, { kind: s.kind, x, y, z, dir: part.dir, yaw: part.yaw, paint: s.paint, on: on.id }, w.id());
    if (typeof r === 'string') return r;
    have.map.set(cellKey(x, y, z), r);
    settle(g, con, r);
    // Another building may have joined on the way.
    if (con.parts.length > have.map.size) for (const p of con.parts) have.map.set(cellKey(p.x, p.y, p.z), p);
    ids.push(r.id);
    w.emit({ t: 'place', at, n: ++n });
  });
  if (n) w.rebuild(con);
  remember(g, pl, ids);
  if (!why) return;
  const gone = g.sandbox ? '' : bagNames(lack(g.bag, partDef(s.kind).cost));
  return `Đặt được ${ids.length}/${ids.length + stopped.length}. ${gone ? `Hết ${gone}.` : why}`;
}

/** Builds, does the same on the other side when asked to, and joins what is new to the driver. One undo takes all of it back. */
export function lay<T extends Extract<Command, { c: 'place' | 'row' }>>(g: Game, pl: Player, s: T, con: Construct | undefined, put: (g: Game, pl: Player, s: T, con: Construct | undefined) => string | void): string | void {
  // Worked out before anything stands: a new part would move the middle.
  const other = s.both && con && !hasFoundation(con) ? twin(con.parts, new CellMap(con.parts), s) : null;
  const last = (): number[] | undefined => g.placed.get(pl.id)?.at(-1);
  const before = last();
  const said = put(g, pl, s, con);
  const ids = last();
  if (!ids || ids === before) return said;
  const more = other ? put(g, pl, other, con) : undefined;
  if (last() !== ids) ids.push(...g.placed.get(pl.id)!.pop()!);
  const fresh = new Set(ids);
  const w = g.world;
  const home = [...w.constructs.values()].find((c) => c.parts.some((p) => fresh.has(p.id)));
  const wired = home ? hookUp(home, home.parts.filter((p) => fresh.has(p.id))) : [];
  if (home && wired.length) {
    w.rebuild(home);
    w.emit({ t: 'wire', at: w.machines.get(home.id)!.posOf(wired[wired.length - 1]) });
  }
  return said ?? more;
}

/** Takes away what this player put down last, all of it at once. */
export function undo(g: Game, pl: Player): string | void {
  const w = g.world;
  const mine = g.placed.get(pl.id) ?? [];
  while (mine.length) {
    const ids = new Set(mine.pop()!);
    const hold = [...w.constructs.values()].map((c) => ({ c, parts: c.parts.filter((p) => ids.has(p.id)) })).filter((x) => x.parts.length);
    if (!hold.length) continue;
    if (!hold.some(({ c, parts }) => parts.some((p) => g.near(pl, w.machines.get(c.id)!.posOf(p), 14)))) {
      mine.push([...ids]);
      return 'Xa quá, lại gần hơn.';
    }
    let n = 0;
    foldRopes(g, ids);
    for (const { c, parts } of hold) {
      const m = w.machines.get(c.id)!;
      for (const p of parts) {
        w.emit({ t: 'remove', at: m.posOf(p), n: n++ });
        g.refund(p);
      }
      w.dropParts(c, new Set(parts.map((p) => p.id)));
    }
    g.changed = true;
    return;
  }
  return 'Không còn gì để hoàn tác.';
}

/** Joins another anchored building when a new part touches it, so bridges can meet in the middle. */
function mergeAround(g: Game, c: Construct, p: Part): void {
  const w = g.world;
  const at = add(c.pos, v3(p.x * CELL, p.y * CELL, p.z * CELL));
  const gx = Math.round((at.x - CELL / 2) / CELL);
  const gy = Math.round((at.y - CELL / 2) / CELL);
  const gz = Math.round((at.z - CELL / 2) / CELL);
  const base = c.parts.find((q) => q.kind === 'foundation')!.g;
  if (p.g !== base) return;
  for (const v of DIRS) {
    const n = gridOwner(g, gx + v.x, gy + v.y, gz + v.z);
    if (!n || n.c === c || !hasFoundation(n.c) || !mayJoin(g.deeds, c.owner, n.c.owner)) continue;
    const other = n.c;
    const root = other.parts.find((q) => q.kind === 'foundation')!.g;
    if (n.p.g !== root) continue;
    const dx = Math.round((other.pos.x - c.pos.x) / CELL);
    const dy = Math.round((other.pos.y - c.pos.y) / CELL);
    const dz = Math.round((other.pos.z - c.pos.z) / CELL);
    const shift = nextGroup(c.parts);
    const om = w.machines.get(other.id)!;
    om.savePoses();
    for (const it of [...w.items.values()]) if (it.fixed?.c === other.id) it.fixed.c = c.id;
    const poses = other.poses ?? {};
    const moved = other.parts.map((q) => ({ ...q, x: q.x + dx, y: q.y + dy, z: q.z + dz, g: q.g === root ? base : q.g + shift, cg: q.cg === undefined ? undefined : q.cg === root ? base : q.cg + shift }));
    c.wires.push(...other.wires);
    c.parts.push(...moved);
    if (c.live) {
      c.poses ??= {};
      // Poses are relative to each construct's own origin cell: shift them to this one.
      for (const [g, pose] of Object.entries(poses)) if (Number(g) !== root) {
        const q = pose.q;
        const o = v3(-dx * CELL, -dy * CELL, -dz * CELL);
        const r = rotate(q, o);
        c.poses[Number(g) + shift] = { p: add(pose.p, r), q };
      }
    }
    for (const pl of w.players.values()) if (pl.seat?.c === other.id) pl.seat.c = c.id;
    // The cold in its iceboxes comes along.
    for (const q of moved) {
      const box = w.boxes.get(`${other.id}:${q.id}`);
      if (box) w.boxes.set(`${c.id}:${q.id}`, box);
    }
    other.parts = [];
    w.rebuild(other);
  }
}

export function stamp(g: Game, pl: Player, s: Extract<Command, { c: 'stamp' }>): string | void {
  const w = g.world;
  const plan = checkBlueprint(s.plan);
  if (!plan) return 'Bản vẽ này không đọc được.';
  const lvl = blueprintLevel(plan);
  if (!g.sandbox && lvl > g.level) return `Bản vẽ cần linh kiện cấp ${lvl}.`;
  if (plan.ropes && w.ropes.size + plan.ropes.length > ROPES_MOST) return `Phố chỉ treo được ${ROPES_MOST} sợi dây. Gỡ bớt đã.`;
  const cost = blueprintCost(plan);
  if (!g.sandbox && !has(g.bag, cost)) return `Thiếu ${g.missing(cost)}.`;
  const b = turnBlueprint(plan, s.yaw);
  const pos = gridCentre(Math.round(s.x), Math.round(s.y), Math.round(s.z));
  const anchored = b.parts.some((p) => p.kind === 'foundation');
  const sunk = footing(w.terrain, b, pos);
  if (sunk) return `${sunk}.`;
  for (const p of b.parts) {
    const stop = blocked(g, add(pos, v3(p.x * CELL, p.y * CELL, p.z * CELL)), { x: 0, y: 0, z: 0, w: 1 }, -1);
    if (stop) return stop;
  }
  g.take(cost);
  const con = newConstruct(w.id(), pl.folk, pos);
  con.name = plan.name;
  const ids = instantiate(b, con, () => w.id());
  const [main, ...rest] = pieces(con.parts);
  if (rest.length) con.parts = main;
  con.live = anchored;
  cleanWires(con);
  regroup(con.parts);
  w.rebuild(con);
  rig(w, b, con, ids);
  remember(g, pl, con.parts.map((p) => p.id));
  g.stats.placed += con.parts.length;
  w.emit({ t: 'place', at: pos });
}
