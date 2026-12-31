import type { ConView, ItemView, Mirror, PlayerView } from '@starlight/net';
import { add, addScaled, BUILDINGS, cargoDef, CELL, cragR, CRAGS, DIRS, dot, GROWTH, isCritter, isWheel, len, localCentre, localRot, PARKED, PLAYER_RADIUS, qConj, rotate, sub, SUNK, v3, WHEEL_HALF_WIDTH, WHEEL_RADIUS, type Building, type CargoKind, type Dir, type Part, type Person, type ResourceNode, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { FOLK } from '../view/residents';

export type Hit =
  | { t: 'part'; d: number; at: Vec; con: ConView; part: Part; face: Dir }
  | { t: 'item'; d: number; at: Vec; id: number }
  | { t: 'bean'; d: number; at: Vec; id: number }
  | { t: 'node'; d: number; at: Vec; node: ResourceNode }
  | { t: 'person'; d: number; at: Vec; person: Person }
  | { t: 'building'; d: number; at: Vec; b: Building }
  | { t: 'ground'; d: number; at: Vec; water: boolean };

/** Distance along the ray to a sphere, or Infinity. */
function sphere(o: Vec, d: Vec, c: Vec, r: number): number {
  const m = sub(o, c);
  const b = m.x * d.x + m.y * d.y + m.z * d.z;
  const q = m.x * m.x + m.y * m.y + m.z * m.z - r * r;
  const disc = b * b - q;
  if (disc < 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : q < 0 ? 0 : Infinity;
}

/** It stands where it is, or bobs up and down there. */
export const still = (m: Mirror, c: ConView): boolean => ![...c.bodies.values()].some((b) => b.pace(m.time) > PARKED);
/** Nobody drives it and it stands still, so it can be worked on. */
export function parked(m: Mirror, c: ConView): boolean {
  if (!still(m, c)) return false;
  const seats = c.parts.filter((p) => p.kind === 'seat').map((p) => partPose(c, p).p);
  return ![...m.players.values()].some((p) => p.seated && seats.some((s) => len(sub(s, p.track.p)) < 1.2));
}

interface Bounds {
  rev: number;
  groups: Map<number, { c: Vec; r: number; wheels: Part[] }>;
}
const bounds = new WeakMap<ConView, Bounds>();
export function groupBounds(c: ConView): Bounds['groups'] {
  let b = bounds.get(c);
  if (!b) {
    const box = new Map<number, [Vec, Vec]>();
    for (const p of c.parts) {
      const e = box.get(p.g);
      if (!e) box.set(p.g, [v3(p.x, p.y, p.z), v3(p.x, p.y, p.z)]);
      else {
        e[0] = v3(Math.min(e[0].x, p.x), Math.min(e[0].y, p.y), Math.min(e[0].z, p.z));
        e[1] = v3(Math.max(e[1].x, p.x), Math.max(e[1].y, p.y), Math.max(e[1].z, p.z));
      }
    }
    b = { rev: c.rev, groups: new Map([...box].map(([g, [lo, hi]]) => [g, { c: v3(((lo.x + hi.x) / 2) * CELL, ((lo.y + hi.y) / 2) * CELL, ((lo.z + hi.z) / 2) * CELL), r: (len(sub(hi, lo)) / 2) * CELL + 0.5, wheels: c.parts.filter((p) => p.g === g && isWheel(p.kind)) }])) };
    bounds.set(c, b);
  }
  return b.groups;
}

/** Walks the cells of one construct along a ray. */
function hitConstruct(c: ConView, o: Vec, d: Vec, max: number): Hit | null {
  let best: Hit | null = null;
  for (const [g, b] of groupBounds(c)) {
    const body = c.bodies.get(g);
    if (!body) continue;
    const mid = add(body.p, rotate(body.q, b.c));
    if (sphere(o, d, mid, b.r) > max) continue;
    const inv = qConj(body.q);
    const lo = rotate(inv, sub(o, body.p));
    const ld = rotate(inv, d);
    const g0 = (v: number): number => v / CELL + 0.5;
    let ix = Math.floor(g0(lo.x));
    let iy = Math.floor(g0(lo.y));
    let iz = Math.floor(g0(lo.z));
    const step = v3(Math.sign(ld.x), Math.sign(ld.y), Math.sign(ld.z));
    const next = (p: number, i: number, s: number, v: number): number => (s === 0 ? Infinity : ((i + (s > 0 ? 1 : 0) - g0(p)) * CELL) / v);
    let tx = next(lo.x, ix, step.x, ld.x);
    let ty = next(lo.y, iy, step.y, ld.y);
    let tz = next(lo.z, iz, step.z, ld.z);
    const dx = step.x ? CELL / Math.abs(ld.x) : Infinity;
    const dy = step.y ? CELL / Math.abs(ld.y) : Infinity;
    const dz = step.z ? CELL / Math.abs(ld.z) : Infinity;
    let t = 0;
    let face: Dir = 2;
    const limit = best ? Math.min(max, best.d) : max;
    for (let n = 0; n < 220 && t <= limit; n++) {
      const p = c.cells.get(ix, iy, iz);
      if (p && p.g === g && t > 0) {
        best = { t: 'part', d: t, at: addScaled(o, d, t), con: c, part: p, face };
        break;
      }
      if (tx <= ty && tx <= tz) {
        ix += step.x;
        t = tx;
        tx += dx;
        face = step.x > 0 ? 1 : 0;
      } else if (ty <= tz) {
        iy += step.y;
        t = ty;
        ty += dy;
        face = step.y > 0 ? 3 : 2;
      } else {
        iz += step.z;
        t = tz;
        tz += dz;
        face = step.z > 0 ? 5 : 4;
      }
    }
  }
  return best;
}

/** Nearest part of these machines along a ray, nothing else asked. */
export function pickPart(cons: readonly ConView[], o0: Vec, d: Vec, from: number, max: number): Extract<Hit, { t: 'part' }> | null {
  const o = addScaled(o0, d, from);
  let best: Extract<Hit, { t: 'part' }> | null = null;
  for (const c of cons) {
    const h = hitConstruct(c, o, d, best ? best.d : max);
    if (h?.t === 'part' && h.d < (best?.d ?? max)) best = h;
  }
  return best && { ...best, d: best.d + from };
}

/** Half of what a part needs free around its centre; the rules use the same. */
const ROOM = 0.2;
const UP = v3(0, 1, 0);
const CORNERS: readonly Vec[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => v3(x * ROOM, y * ROOM, z * ROOM))));

/** From a part's box at `at` to a point, along each axis. */
const off = (at: Vec, x: number, y: number, z: number): [number, number, number] => [Math.max(0, Math.abs(x - at.x) - ROOM), Math.max(0, Math.abs(y - at.y) - ROOM), Math.max(0, Math.abs(z - at.z) - ROOM)];
/** Distance on the ground from a part's box to an upright axis. */
const beside = (dx: number, dz: number): number => Math.hypot(Math.max(0, Math.abs(dx) - ROOM), Math.max(0, Math.abs(dz) - ROOM));

/** Something else that is built is in the way. */
export const BUMPS = 'Vướng linh kiện khác';
/** Whatever could stand in the way of new parts. */
export interface Clutter {
  cons: Iterable<ConView>;
  buildings: readonly Building[];
  crags: typeof CRAGS;
  nodes: readonly ResourceNode[];
  items: Iterable<ItemView>;
  players: Iterable<PlayerView>;
  /** Who asks, so it is told that it stands in its own way. */
  you?: number;
}
/** The same as lists. */
export interface Around extends Clutter {
  cons: readonly ConView[];
  items: readonly ItemView[];
}
const built = new WeakMap<readonly number[], readonly Building[]>();
/** What the town has put up, with what has come up on the islands of regular customers: the rules have its walls as soon as the news of it is here, and it takes a moment longer to rise. */
export function buildingsOf(m: Mirror): readonly Building[] {
  const grown = m.town?.grown;
  if (!grown?.length) return BUILDINGS;
  let all = built.get(grown);
  if (!all) built.set(grown, (all = [...BUILDINGS, ...grown.flatMap((i) => GROWTH[i] ?? [])]));
  return all;
}
/** All there is of that within `r` metres of a place: looked up once, it answers for many parts there. */
export function clutterAt(m: Mirror, nodes: readonly ResourceNode[], at: Vec, r: number): Around {
  const near = (p: { x: number; z: number }, own: number): boolean => Math.hypot(p.x - at.x, p.z - at.z) < r + own;
  return {
    cons: [...m.cons.values()].filter((c) => [...groupBounds(c)].some(([g, b]) => {
      const body = c.bodies.get(g);
      return body && near(add(body.p, rotate(body.q, b.c)), b.r + 1);
    })),
    buildings: buildingsOf(m).filter((b) => b.half && near(b, Math.hypot(b.half[0], b.half[2]) + 1)),
    crags: CRAGS.filter((c) => near(c, cragR(c) + 1)),
    nodes: nodes.filter((n) => near(n, 2)),
    items: [...m.items.values()].filter((i) => near(i.track.p, 1)),
    players: [...m.players.values()].filter((p) => near(p.track.p, 1)),
    you: m.you,
  };
}
/** What stands in the way of a new part, so the preview can say it before the rules do. */
export const taken = (m: Mirror, nodes: readonly ResourceNode[], at: Vec, skipCon = 0): string | undefined => bumps({ cons: m.cons.values(), buildings: buildingsOf(m), crags: CRAGS, nodes, items: m.items.values(), players: m.players.values(), you: m.you }, at, skipCon);
export function bumps({ cons, buildings, crags, nodes, items, players, you }: Clutter, at: Vec, skipCon = 0): string | undefined {
  for (const c of cons) {
    if (c.id === skipCon) continue;
    for (const [g, b] of groupBounds(c)) {
      const body = c.bodies.get(g);
      if (!body || len(sub(add(body.p, rotate(body.q, b.c)), at)) > b.r + ROOM * 2) continue;
      const inv = qConj(body.q);
      const lo = rotate(inv, sub(at, body.p));
      const cell = (v: number): number => Math.floor(v / CELL + 0.5);
      for (const k of CORNERS) if (c.cells.get(cell(lo.x + k.x), cell(lo.y + k.y), cell(lo.z + k.z))?.g === g) return BUMPS;
      // A wheel is wider than its cell.
      for (const w of b.wheels) {
        const by = sub(lo, localCentre(w));
        const out = dot(by, rotate(localRot(w), UP));
        if (Math.abs(out) < WHEEL_HALF_WIDTH + ROOM && Math.hypot(...off(by, 0, 0, 0)) < WHEEL_RADIUS) return BUMPS;
      }
    }
  }
  for (const b of buildings) {
    if (!b.half) continue;
    const dx = at.x - b.x;
    const dz = at.z - b.z;
    // What just touches is in the way for the rules, too.
    if (Math.abs(at.y - b.y - b.half[1]) > b.half[1] + ROOM + 1e-3) continue;
    const cs = Math.cos(b.yaw);
    const sn = Math.sin(b.yaw);
    // Two boxes turned against each other: they are apart as soon as one side of either has the other one in front of it.
    const [c, n] = [Math.abs(cs), Math.abs(sn)];
    const wide = ROOM * (c + n);
    if (b.round ? beside(dx, dz) < b.half[0] + 1e-3 : Math.abs(dx * cs - dz * sn) < b.half[0] + wide && Math.abs(dx * sn + dz * cs) < b.half[2] + wide && Math.abs(dx) < ROOM + b.half[0] * c + b.half[2] * n && Math.abs(dz) < ROOM + b.half[0] * n + b.half[2] * c) return 'Vướng công trình của phố';
  }
  for (const c of crags) if (Math.hypot(...off(at, c.x, c.y, c.z)) < cragR(c)) return 'Vướng tảng đá';
  for (const n of nodes) {
    const tall = n.mat === 'bamboo' || n.mat === 'wood' || n.mat === 'latex';
    const r = n.mat === 'bamboo' ? 0.35 : tall ? 0.4 : 0.7 * n.s;
    if (tall ? beside(at.x - n.x, at.z - n.z) < r && Math.abs(at.y - n.y - 1.4) < 1.6 + ROOM : Math.hypot(...off(at, n.x, n.y + 0.25, n.z)) < r) return 'Vướng cây hoặc đá';
  }
  for (const i of items) {
    const { shape, r: half } = cargoDef(i.kind as CargoKind);
    const { x: qx, y: qy, z: qz, w } = i.track.q;
    // A crate that stands askew reaches further.
    const r = shape === 'box' ? half * (Math.abs(1 - 2 * (qy * qy + qz * qz)) + Math.abs(2 * (w * qy + qx * qz))) : half;
    const [x, y, z] = off(at, i.track.p.x, i.track.p.y, i.track.p.z);
    if (!i.boxed && (shape === 'ball' || shape === 'cage' ? Math.hypot(x, y, z) : Math.max(x, y, z)) < r) return isCritter(i.kind as CargoKind) ? 'Có con vật đang đứng ở đây' : 'Có món hàng đang chắn';
  }
  for (const p of players) if (!p.seated && !p.held && beside(p.track.p.x - at.x, p.track.p.z - at.z) < PLAYER_RADIUS && Math.abs(p.track.p.y - at.y) < 0.6) return `${p.id === you ? 'Bạn' : p.name || 'Có đậu'} đang đứng ở đây`;
}

export interface PickOptions {
  max: number;
  /** Ray hits before this distance (between camera and bean) are ignored. */
  from?: number;
  items?: boolean;
  /** Animals, also when the other goods are not wanted. */
  pets?: boolean;
  things?: boolean;
  /** Stop on the water surface. */
  water?: boolean;
  /** Other beans too. */
  beans?: boolean;
  skipItem?: number;
  skipCon?: number;
}

/** Pointing just beside goods is enough while only ground is under the reticle, and animals, which never stand still, are easier still. */
function nearMiss(m: Mirror, o: Vec, d: Vec, q: PickOptions, best: Hit | null): Hit | null {
  if (best && best.t !== 'ground') return null;
  let off = 0.62;
  let out: Hit | null = null;
  for (const i of m.items.values()) {
    const pet = isCritter(i.kind);
    if (i.id === q.skipItem || i.boxed || (!q.items && !pet) || m.taken(i.id)) continue;
    const to = sub(i.track.p, o);
    const t = dot(to, d);
    if (t < 0 || t > Math.min(q.max, (best?.d ?? 99) + 0.6)) continue;
    const by = len(addScaled(to, d, -t)) * (pet ? 1 : 1.25);
    if (by >= off) continue;
    off = by;
    out = { t: 'item', d: t, at: { ...i.track.p }, id: i.id };
  }
  return out;
}

/** Goods with a friend right beside them: whichever has its middle nearer to the reticle is meant. */
function ratherGoods(m: Mirror, o: Vec, d: Vec, q: PickOptions, best: Hit | null): Hit | null {
  const who = best?.t === 'bean' ? m.players.get(best.id) : undefined;
  if (!best || !who || !q.items) return best;
  const off = (p: Vec): [along: number, by: number] => {
    const v = sub(p, o);
    const along = dot(v, d);
    return [along, len(addScaled(v, d, -along))];
  };
  let out: Hit = best;
  let near = Math.min(0.34, off(who.track.p)[1]);
  for (const i of m.items.values()) {
    if (i.id === q.skipItem || i.boxed || m.taken(i.id)) continue;
    const [along, by] = off(i.track.p);
    if (by >= near || along < 0 || along > Math.min(q.max, best.d + 1.6)) continue;
    near = by;
    out = { t: 'item', d: along, at: { ...i.track.p }, id: i.id };
  }
  return out;
}

/** A look that ends in the air is lowered in steps of so much, rad, at most so often, and then raised again in halves. */
const DOWN = 0.07;
const LOWEST = 11;
const HALVES = 4;
/**
 * What comes first below the reticle when nothing in reach lies under it. As far away as the hands go, so that what they hold
 * stays out there and does not come down at the feet, and a small turn of the head moves it by as little.
 */
export function below(cast: (down: number) => Hit | null): Hit | null {
  for (let k = 1; k <= LOWEST; k++) {
    let hit = cast(k * DOWN);
    if (!hit) continue;
    let [air, on] = [(k - 1) * DOWN, k * DOWN];
    for (let i = 0; i < HALVES; i++) {
      const mid = (air + on) / 2;
      const up = cast(mid);
      if (up) [hit, on] = [up, mid];
      else air = mid;
    }
    return hit;
  }
  return null;
}

/** Nearest thing under the reticle. */
export function pick(m: Mirror, terrain: Terrain, nodes: readonly ResourceNode[], o0: Vec, d: Vec, q: PickOptions): Hit | null {
  const from = q.from ?? 0;
  const o = addScaled(o0, d, from);
  let best: Hit | null = null;
  const take = (h: Hit | null): void => {
    if (h && h.d < (best?.d ?? q.max)) best = h;
  };
  for (const c of m.cons.values()) if (c.id !== q.skipCon) take(hitConstruct(c, o, d, q.max));
  if (q.items || q.pets) for (const i of m.items.values()) {
    if (i.id === q.skipItem || i.boxed || i.kind === 'bob' || (!q.items && !isCritter(i.kind)) || m.taken(i.id)) continue;
    const t = sphere(o, d, i.track.p, 0.34);
    if (t < Infinity) take({ t: 'item', d: t, at: addScaled(o, d, t), id: i.id });
  }
  if (q.beans) for (const p of m.players.values()) {
    if (p.id === m.you || p.seated || p.held) continue;
    const t = sphere(o, d, p.track.p, 0.5);
    if (t < Infinity) take({ t: 'bean', d: t, at: addScaled(o, d, t), id: p.id });
  }
  best = ratherGoods(m, o, d, q, best);
  if (q.things) {
    for (const n of nodes) {
      if (Math.abs(n.x - o.x) + Math.abs(n.z - o.z) > q.max + 4) continue;
      for (const [h, r] of [[0.45, 0.62], [1.4, 0.5]]) {
        const t = sphere(o, d, v3(n.x, n.y + h, n.z), r);
        if (t < Infinity) take({ t: 'node', d: t, at: addScaled(o, d, t), node: n });
      }
    }
    for (const p of FOLK) {
      const t = sphere(o, d, v3(p.x, p.y + 0.65, p.z), 0.55);
      if (t < Infinity) take({ t: 'person', d: t, at: addScaled(o, d, t), person: p });
    }
    for (const b of buildingsOf(m)) {
      if (!b.half || Math.abs(b.x - o.x) + Math.abs(b.z - o.z) > q.max + 6) continue;
      const cs = Math.cos(b.yaw);
      const sn = Math.sin(b.yaw);
      const rx = o.x - b.x;
      const rz = o.z - b.z;
      const lo = [rx * cs - rz * sn, o.y - b.y - b.half[1], rx * sn + rz * cs];
      const ld = [d.x * cs - d.z * sn, d.y, d.x * sn + d.z * cs];
      const half = b.kind === 'portal' ? [1.9, 1.8, 0.5] : b.half;
      let near = 0;
      let far = q.max;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(ld[i]) < 1e-6) {
          if (Math.abs(lo[i]) > half[i]) far = -1;
          continue;
        }
        const a = (-half[i] - lo[i]) / ld[i];
        const c = (half[i] - lo[i]) / ld[i];
        near = Math.max(near, Math.min(a, c));
        far = Math.min(far, Math.max(a, c));
      }
      if (near < far && near > 0) take({ t: 'building', d: near, at: addScaled(o, d, near), b });
    }
  }
  // Ground: coarse steps, then a few halvings.
  const top = (best as Hit | null)?.d ?? q.max;
  let last = 0;
  // A diver looks through the water, everyone else sees its surface.
  const sea = q.water && o0.y > 0 ? 0 : -99;
  const under = (t: number): boolean => {
    const p = addScaled(o, d, t);
    return p.y < Math.max(terrain.ground(p.x, p.y + 0.4, p.z), sea);
  };
  for (let t = 0.2; t <= top; t += 0.25) {
    if (!under(t)) {
      last = t;
      continue;
    }
    let a = last;
    let b = t;
    for (let i = 0; i < 7; i++) {
      const mid = (a + b) / 2;
      if (under(mid)) b = mid;
      else a = mid;
    }
    const at = addScaled(o, d, b);
    take({ t: 'ground', d: b, at, water: at.y < 0.05 && terrain.at(at.x, at.z) < -0.02 });
    break;
  }
  if (q.items || q.pets) best = nearMiss(m, o, d, q, best) ?? best;
  const r = best as Hit | null;
  if (r) r.d += from;
  return r;
}

/** Free cell beside a building near the ray: lets a floor be continued into the open without seeing its edge. */
export function reachAround(m: Mirror, terrain: Terrain, o0: Vec, d: Vec, from: number, max: number): { con: ConView; part: Part; face: Dir } | null {
  let best: { con: ConView; part: Part; face: Dir } | null = null;
  let score = 3.4;
  for (const c of m.cons.values()) {
    if (c.live && !c.anchored && !parked(m, c)) continue;
    const g = c.parts[0]?.g ?? 0;
    const body = c.bodies.get(g);
    if (!body) continue;
    const inv = qConj(body.q);
    const lo = rotate(inv, sub(o0, body.p));
    const ld = rotate(inv, d);
    let key = '';
    let open = false;
    for (let t = from; t < max; t += 0.1) {
      const fx = (lo.x + ld.x * t) / CELL;
      const fy = (lo.y + ld.y * t) / CELL;
      const fz = (lo.z + ld.z * t) / CELL;
      const x = Math.round(fx);
      const y = Math.round(fy);
      const z = Math.round(fz);
      const k = `${x},${y},${z}`;
      if (k === key) continue;
      key = k;
      // The bean may stand between the eye and the floor: only parts met after open air end the search.
      if (c.cells.get(x, y, z)) {
        if (open) break;
        continue;
      }
      // Cells inside the ground are not open air.
      const above = (cx: number, cz: number): number => {
        const w = add(body.p, rotate(body.q, v3(cx * CELL, y * CELL, cz * CELL)));
        return w.y - terrain.ground(w.x, w.y + 0.5, w.z);
      };
      const low = c.anchored ? -SUNK : -0.1;
      const here = above(x, z);
      if (here > 0) open = true;
      if (here < low) continue;
      // Over a drop the edge pulls from further away than on flat ground, where a separate block may be wanted.
      const pull = here > 1.3 ? 3 : 1;
      for (let i = -pull; i <= pull; i++)
        for (let j = -pull; j <= pull; j++) {
          if (c.cells.get(x + i, y, z + j)) continue;
          const s = Math.hypot(x + i - fx, z + j - fz) + Math.abs(y - fy) * 0.5;
          if (s >= score || s > pull + 0.4 || above(x + i, z + j) < low) continue;
          for (const f of [0, 1, 4, 5] as const) {
            const v = DIRS[f];
            const p = c.cells.get(x + i - v.x, y, z + j - v.z);
            if (p && p.g === g && p.kind !== 'wheel' && p.kind !== 'motor') {
              score = s;
              best = { con: c, part: p, face: f };
              break;
            }
          }
        }
    }
  }
  return best;
}
