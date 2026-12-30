import type RAPIER from '@dimforge/rapier3d-compat';
import { floatsBy } from './afloat';
import { hasFoundation, localCentre, type Construct, type Part, type Pose } from './construct';
import { CELL } from './grid';
import { GROUPS, type Machine } from './machine';
import { add, addScaled, dist, len, qConj, rotate, scale, sub, v3, yawOf, type Quat, type Vec } from './math';
import { isJoint, isWheel, volOf, WHEEL_RADIUS, type PartKind } from './parts';
import { analyse, frameOf, hangingFrom, lying, SINK, stressOf, type Frame, type Stress } from './structure';
import type { World } from './world';

// What carries what. Buildings hang from their foundations and from the ground they lie on, planks lie on whatever is under them, and machines held still
// for the work stand on props: those reach a little way down, so nobody walks out over a gap on something that only floats there.

/** Less than this on a part does not count, N: lighter than any goods. */
const LIGHT = 25;
/** How far down props reach under a machine that is held, metres. */
export const PROP = 1;
/** A held machine carries weight over nothing for this many looks, ten a second: long enough to notice, too short to get anywhere. */
const LOOKS = 4;
/** A plank has settled when it is slower than this, m/s, and may lean this much: cosine. */
const STILL = 0.6;
const LEVEL = 0.85;
/** A boat that leans more than this lies on its side or on its back, cosine. */
const TIPPED = 0.9;
const UP: Vec = { x: 0, y: 1, z: 0 };
/** Ground below this is under the sea, m. What cannot swim is pulled up to here for the work: its lowest part just above the water. */
const DRY = -0.35;

const MOVES: ReadonlySet<PartKind> = new Set(['float', 'balloon', 'hydro', 'fan', 'prop', 'sail', 'rocket']);
/** Blocks and nothing that rolls, floats, flies or turns: such a thing lies where it is and works as a beam. */
export const isPlank = (parts: readonly Pick<Part, 'kind'>[]): boolean => !parts.some((p) => MOVES.has(p.kind) || isWheel(p.kind) || isJoint(p.kind));
/** Whether weight on it matters although it has no foundation. */
export const counts = (c: Construct): boolean => !hasFoundation(c) && (!c.live || isPlank(c.parts));

/** Forces come in jerks: what counts follows them after a moment. */
export function follow(kept: Map<number, number>, now: ReadonlyMap<number, number>): void {
  for (const [h, f] of kept) {
    const k = f + ((now.get(h) ?? 0) - f) * 0.16;
    if (k < 1) kept.delete(h);
    else kept.set(h, k);
  }
  for (const [h, f] of now) if (!kept.has(h)) kept.set(h, f * 0.16);
}
/** Adds a push to what each side of a contact feels: the one the other way of the other. */
export function push(net: Map<number, Vec>, a: number, b: number, f: Vec): void {
  net.set(a, addScaled(net.get(a) ?? v3(), f, -1));
  net.set(b, add(net.get(b) ?? v3(), f));
}
/** The blow to one side of goods, N, out of the sum of all pushes and what is left of them. Between two others they feel one push twice; what comes from one side counts in full. */
export const blowOf = (sum: number, net: Vec | undefined): number => (sum + (net ? len(net) : 0)) / 2;
/** Two colliders press on each other: tells which part of a machine without a foundation has the other one on top of it. */
export function rests(w: World, a: number, b: number): number | undefined {
  const [ca, cb] = [w.ownerAt(a), w.ownerAt(b)];
  const [la, lb] = [ca !== undefined && w.bare.has(ca), cb !== undefined && w.bare.has(cb)];
  if (ca === cb || !(la || lb)) return undefined;
  const [p, q] = [w.phys.getCollider(a), w.phys.getCollider(b)];
  const [low, top, mine] = p.translation().y < q.translation().y ? [a, q, la] : [b, p, lb];
  return mine && top.parent()?.isDynamic() ? low : undefined;
}

const DOWN: Vec = { x: 0, y: -1, z: 0 };
/** Something under a point that can hold a machine up: anything but beans and itself. `held`: machines that are only held for the work, too. */
function under(w: World, m: Machine, p: Part, from: Vec, reach: number, held: boolean): boolean {
  const ok = (c: RAPIER.Collider): boolean => {
    if (c.isSensor()) return false;
    const by = w.ownerAt(c.handle);
    if (by !== undefined) return held || w.constructs.get(by)!.live;
    for (const q of w.players.values()) if (q.collider.handle === c.handle) return false;
    return true;
  };
  return w.phys.castRay(new w.R.Ray(from, DOWN), reach, true, undefined, GROUPS.look >>> 0, undefined, m.bodyOf(p), ok) !== null;
}

// ---------------------------------------------------------------- machines held still

/** What the world remembers between two looks. */
export interface Worn {
  /** Buildings that carried something at the last look, and the joints that were overloaded then. */
  loaded: Set<number>;
  over: Map<number, ReadonlySet<number>>;
  /** Held machines with weight over nothing, and those just let go: how high and how big they were, since when, and who was on them. */
  doubt: Map<number, number>;
  loose: Map<number, { y: number; n: number; since: number; who: number[] }>;
  /** Machines that somebody stopped by hand: who, and whether their driver has let go of the controls since. */
  kept: Map<number, { by: number; idle: boolean }>;
}
export const newWorn = (): Worn => ({ loaded: new Set(), over: new Map(), doubt: new Map(), loose: new Map(), kept: new Map() });

/** Whether props stand under this part of a held machine. */
export function propped(w: World, m: Machine, p: Part): boolean {
  let low = p;
  for (let n = m.cells.next(low, 3); n; n = m.cells.next(low, 3)) low = n;
  return under(w, m, low, m.posOf(low), CELL / 2 + PROP, false);
}
/** Whether any of these cells dips into the sea, or is no more than `above` it, m. */
export const inSea = (cells: readonly Vec[], ground: (x: number, y: number, z: number) => number, above = 0): boolean => cells.some((o) => o.y < CELL / 2 + above && ground(o.x, o.y + 1, o.z) < DRY);
const NOTHING_BELOW = 'Bên dưới không có gì đỡ nên không giữ yên máy được.';
const TOO_HEAVY = 'Chở nặng quá, nước không đỡ nổi. Bớt hàng hoặc thêm phao.';
/** Why the sea does not carry a held machine with all that rests on it. Nothing when it does: then it lies at anchor. */
function sinks(w: World, m: Machine): string | undefined {
  const cells = m.con.parts.map((p) => ({ ...m.posOf(p), vol: volOf(p) }));
  // Built just above the water, it is as good as in it.
  const by = inSea(cells, (x, y, z) => w.terrain.ground(x, y, z), CELL / 2) ? floatsBy(cells, m.totalMass) : undefined;
  if (by === undefined || by < -CELL / 2) return NOTHING_BELOW;
  let kg = m.totalMass;
  for (const h of m.partOf.keys()) kg += (w.bear.get(h) ?? 0) / 9.81;
  return floatsBy(cells, kg) === undefined ? TOO_HEAVY : undefined;
}
/** Goods, beans and other machines that stand on this one, and what stands on those. */
function carried(w: World, m: Machine): RAPIER.RigidBody[] {
  const out = new Map<number, RAPIER.RigidBody>();
  const shapes = (l: Iterable<RAPIER.RigidBody>): RAPIER.Collider[] => [...l].flatMap((b) => Array.from({ length: b.numColliders() }, (_, i) => b.collider(i)));
  const made = [...w.machines.values()].map((x) => [...x.bodies.values()]);
  // Floors, too, that several blocks make together.
  const floors = shapes(m.bodies.values());
  for (const f of floors) w.phys.contactPairsWith(f, (o) => {
    const b = o.parent();
    if (!b?.isDynamic() || out.has(b.handle) || o.translation().y < f.translation().y) return;
    let rests = false;
    w.phys.contactPair(f, o, (c) => void (rests ||= c.numContacts() > 0 && Math.abs(c.normal().y) > 0.5));
    if (!rests) return;
    // A cart on a ferry comes along whole, with its wheels.
    const whole = made.find((l) => l.some((x) => x.handle === b.handle)) ?? [b];
    for (const x of whole) out.set(x.handle, x);
    floors.push(...shapes(whole));
  });
  return [...out.values()].filter((b) => ![...m.bodies.values()].some((x) => x.handle === b.handle));
}
/** Somebody stops a machine by hand. What stands on it stops with it, or it would be thrown overboard. */
export function keep(w: World, c: Construct, by: number): void {
  const m = w.machines.get(c.id);
  const b = m?.bodies.get(m.mainGroup());
  if (m && b?.isDynamic()) for (const o of carried(w, m)) {
    o.setLinvel(sub(o.linvel(), b.velocityAtPoint(o.translation())), true);
    o.setAngvel(sub(o.angvel(), b.angvel()), true);
  }
  w.setLive(c, false);
  w.worn.kept.set(c.id, { by, idle: false });
}
/** A driver who takes the controls of a machine that was stopped by hand means to go on. */
function stepKept(w: World): void {
  for (const [c, k] of w.worn.kept) {
    const con = w.constructs.get(c);
    if (!con || con.live) w.worn.kept.delete(c);
    else if (![...w.players.values()].some((p) => p.seat?.c === c && Object.values(p.input.drive).some(Boolean))) k.idle = true;
    else if (k.idle) w.setLive(con, true);
  }
}
/** Lets go of held machines that somebody or something rests on where nothing holds them up. */
export function stepHolds(w: World): void {
  stepKept(w);
  const { doubt, loose, kept } = w.worn;
  const over = new Set<number>();
  for (const [h, f] of w.bear) {
    const c = w.ownerAt(h);
    const m = c === undefined ? undefined : w.machines.get(c);
    if (c === undefined || !m || f < LIGHT || m.con.live || over.has(c)) continue;
    if (!propped(w, m, m.partOf.get(h)!)) over.add(c);
  }
  for (const c of over) if (kept.has(c) && !sinks(w, w.machines.get(c)!)) over.delete(c);
  for (const c of doubt.keys()) if (!over.has(c)) doubt.delete(c);
  for (const c of over) {
    const n = (doubt.get(c) ?? 0) + 1;
    doubt.set(c, n);
    if (n < LOOKS) continue;
    const m = w.machines.get(c)!;
    const by = kept.get(c)?.by;
    const why = by !== undefined && sinks(w, m);
    if (isPlank(m.con.parts)) loose.set(c, { y: middle(m).y, n: m.con.parts.length, since: w.time, who: near(w, m) });
    else if (why) w.onLoose([...new Set([by, ...near(w, m)])], 'bad', why);
    w.setLive(m.con, true);
  }
  for (const [c, l] of loose) {
    if (w.time - l.since < 0.8) continue;
    loose.delete(c);
    const m = w.machines.get(c);
    const fell = !m || m.con.parts.length < l.n || middle(m).y < l.y - 0.4;
    w.onLoose(l.who, fell ? 'bad' : 'info', looseNote(fell));
  }
}
const middle = (m: Machine): Vec => scale(m.con.parts.reduce((v, p) => add(v, m.posOf(p)), v3()), 1 / m.con.parts.length);
const near = (w: World, m: Machine): number[] => [...w.players.values()].filter((p) => m.con.parts.some((q) => dist(m.posOf(q), p.body.translation()) < 1.6)).map((p) => p.id);
/** Why the floor went, or how it lies now. */
const looseNote = (fell: boolean): string =>
  fell ? 'Sàn chưa có móng, chỉ được giữ tạm nên không đỡ nổi ai. Đặt móng đá ở hai bờ rồi kéo sàn từ móng ra.' : 'Sàn chưa có móng nên chỉ nằm gác lên hai đầu: đi được, nhưng dễ trượt. Muốn chắc thì đóng móng.';

/**
 * Where a machine is held for the work: upright, clear of the ground. A thing of blocks that lies nearly straight
 * goes back into the grid of the town, so that foundations and other buildings can still be joined to it.
 */
export function heldPose(m: Machine, ground: (x: number, y: number, z: number) => number): Pose {
  if (m.anchored) return { p: m.con.pos, q: m.con.rot };
  const b = m.bodies.get(m.mainGroup())!;
  const turn = yawOf(b.rotation());
  const grid = isPlank(m.con.parts) && Math.abs(turn) < 0.14;
  const yaw = grid ? 0 : turn;
  const q: Quat = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
  const c = b.worldCom();
  const lc = rotate(qConj(b.rotation()), sub(c, b.translation()));
  const at = sub(c, rotate(q, lc));
  const cell = (v: number): number => (Math.round(v / CELL - 0.5) + 0.5) * CELL;
  const p = grid ? v3(cell(at.x), at.y, cell(at.z)) : at;
  const cells = m.con.parts.map((part) => ({ part, ...add(p, rotate(q, localCentre(part))), vol: volOf(part) }));
  // A boat stays as deep in the water as it lies there. Lifted out, it would fall back in when it is let go, and a loaded one goes over.
  const swims = !grid && inSea(cells, ground) ? floatsBy(cells, m.totalMass) : undefined;
  // One on its back, or pushed far down, is brought to where it floats.
  const least = swims === undefined || (rotate(b.rotation(), UP).y > TIPPED && swims < CELL) ? 0 : swims;
  let lift = -1e9;
  for (const o of cells) {
    const r = isWheel(o.part.kind) ? WHEEL_RADIUS : CELL / 2;
    lift = Math.max(lift, Math.max(ground(o.x, o.y + 1, o.z), swims === undefined ? DRY : -1e9) + r + (grid ? 0 : 0.12) - o.y);
  }
  const y = p.y + Math.max(lift, least);
  // Blocks may sit a hand's breadth in the ground, as those that are laid on it do.
  return { p: v3(p.x, grid ? (Math.ceil((y - 0.1) / CELL - 0.5) + 0.5) * CELL : y, p.z), q };
}

// ---------------------------------------------------------------- beams

const feet = new WeakMap<Machine, { at: Vec; q: Quat; on: Set<number> }>();
/** Blocks of a plank that lie on something. Looked up again only after it has moved. */
function stands(w: World, m: Machine): Set<number> {
  const b = m.bodies.get(m.mainGroup())!;
  const [at, q] = [b.translation(), b.rotation()];
  const old = feet.get(m);
  if (old && dist(old.at, at) < 0.02 && Math.abs(q.x * old.q.x + q.y * old.q.y + q.z * old.q.z + q.w * old.q.w) > 0.99998) return old.on;
  const on = new Set<number>();
  for (const p of m.con.parts) {
    const c = m.posOf(p);
    if ([[0, 0], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2]].some(([x, z]) => under(w, m, p, v3(c.x + x, c.y, c.z + z), CELL / 2 + SINK, true))) on.add(p.id);
  }
  feet.set(m, { at: { ...at }, q: { ...q }, on });
  return on;
}
/** The blocks as they lie, for a plank that has come down on another side. Nothing when it leans too much to be a beam. */
function asLying(m: Machine): Part[] | undefined {
  const up = rotate(qConj(m.bodies.get(m.mainGroup())!.rotation()), v3(0, 1, 0));
  if (up.y > LEVEL) return m.con.parts;
  const axes = ['x', 'y', 'z'] as const;
  const k = axes.find((a) => Math.abs(up[a]) > LEVEL);
  if (!k) return undefined;
  const [i, j] = axes.filter((a) => a !== k);
  const s = Math.sign(up[k]);
  return m.con.parts.map((p) => ({ ...p, x: p[i], y: s * p[k], z: p[j] }));
}
function plank(w: World, m: Machine): Stress | undefined {
  const parts = w.speedOf(m.con.id) < STILL ? asLying(m) : undefined;
  const on = parts && stands(w, m);
  if (!parts || !on?.size) return undefined;
  const load = new Map<number, number>();
  for (const [h, p] of m.partOf) {
    const f = w.bear.get(h);
    if (f) load.set(p.id, f / 9.81);
  }
  return analyse(parts, load, on);
}
/** How the parts of a building hang together. Kept for as long as it stays as it is: one that changes becomes another machine. */
const frames = new WeakMap<Machine, Frame[]>();
function framesOf(w: World, m: Machine): Frame[] {
  const { parts } = m.con;
  const made = frames.get(m) ?? [...new Set(parts.filter((p) => p.kind === 'foundation').map((p) => p.g))].map((g) => {
    const own = parts.filter((p) => p.g === g);
    return frameOf(own, lying(own, (p) => m.posOf(p), (x, y, z) => w.terrain.ground(x, y, z)));
  });
  frames.set(m, made);
  return made;
}
function building(w: World, m: Machine): Stress {
  const load = new Map<number, number>();
  for (const [h, p] of m.partOf) {
    const f = w.press.get(h);
    if (f) load.set(p.id, f / 9.81);
  }
  // Moving parts hang their weight on the joint that carries them.
  for (const j of m.joints) if (!j.a.isDynamic()) load.set(j.part.id, (load.get(j.part.id) ?? 0) + j.b.mass());
  const out: Stress = { ratio: new Map(), parent: new Map() };
  for (const f of framesOf(w, m)) {
    const s = stressOf(f, load);
    for (const [k, v] of s.ratio) out.ratio.set(k, v);
    for (const [k, v] of s.parent) out.parent.set(k, v);
  }
  return out;
}
/** Works out how loaded the joints of a building or a plank are. */
export function measure(w: World, id: number): Stress | undefined {
  const m = w.machines.get(id);
  const s = !m ? undefined : m.anchored ? building(w, m) : w.bare.has(id) && m.con.live ? plank(w, m) : undefined;
  if (s) w.stress.set(id, s);
  else w.stress.delete(id);
  return s;
}

/** Breaks the joints that have been carrying too much for a while. */
export function stepBreaks(w: World): void {
  const { loaded, over } = w.worn;
  for (const [id, m] of [...w.machines]) {
    const free = !m.anchored;
    if (free && !(m.con.live && w.bare.has(id))) continue;
    const press = free ? w.bear : w.press;
    let some = false;
    for (const h of m.partOf.keys()) if ((press.get(h) ?? 0) > 20) some = true;
    // A plank with nobody on it holds itself; a building is looked at again when its load is gone.
    if (!some && free) over.delete(id);
    if (!some && (free || (w.stress.has(id) && !loaded.has(id)))) continue;
    if (some) loaded.add(id);
    else loaded.delete(id);
    const s = measure(w, id);
    const before = over.get(id);
    const now = new Set<number>();
    let worst = 0;
    let top = 1;
    for (const [p, r] of s?.ratio ?? []) if (r > 1 && r < 9) {
      now.add(p);
      // A short spike is not enough: the joint must still be overloaded at the next look, a fifth of a second later.
      if (r > top && (r >= 3 || before?.has(p))) [top, worst] = [r, p];
    }
    if (now.size && !worst) over.set(id, now);
    else over.delete(id);
    if (!s || !worst) continue;
    const c = w.constructs.get(id)!;
    const fall = hangingFrom(worst, s, c.parts.filter((p) => m.byId.get(worst)!.g === p.g));
    w.emit({ t: 'break', at: m.posOf(m.byId.get(worst)!), n: fall.size, c: id });
    w.sever(c, fall);
  }
}
