import type RAPIER from '@dimforge/rapier3d-compat';
import { cargoDef, isFish, sizeOf, weightOf } from './cargo';
import type { Construct, Part } from './construct';
import { CELL } from './grid';
import { clamp, len, rotate, sub, v3, yawOf, type Vec } from './math';
import type { PartKind } from './parts';
import type { World } from './world';

const SEA_KG = 1025;

/** Goods that keep water out are pushed up by the weight of the water they take the place of. */
export function stepAfloat(w: World, dt: number): void {
  for (const it of w.items.values()) {
    // A fish that is alive swims by itself.
    if (it.held || it.fixed || w.fish.has(it.id)) continue;
    const d = isFish(it.kind) ? { ...cargoDef(it.kind), r: sizeOf(it), kg: weightOf(it) } : cargoDef(it.kind);
    const b = w.itemBody(it.id)!;
    const p = b.translation();
    if (p.y > d.r || w.terrain.at(p.x, p.z) > 0) continue;
    const under = clamp((d.r - p.y) / (2 * d.r), 0, 1);
    const v = b.linvel();
    const a = b.angvel();
    const room = d.shape === 'ball' || d.shape === 'cage' ? (4 / 3) * Math.PI * d.r ** 3 : d.shape === 'drum' ? 2 * Math.PI * d.r ** 3 : 8 * d.r ** 3;
    // An open or cracked thing fills up and sinks.
    const push = d.long ? d.kg * 1.12 * under : d.open || it.broken || it.soaked ? (d.wet ?? 0) * under : SEA_KG * room * under;
    // Whatever moves through water has to move water, about half of what it takes the place of. Without that a light
    // thing let go of deep down would shoot out of the sea like a rocket.
    const heft = d.kg + push / 2;
    const up = ((1.5 * push) / heft) * 9.81 * dt;
    const wall = (0.25 * SEA_KG * Math.PI * d.r ** 2 * under) / heft;
    const drag = 1 / (1 + (2.6 * under + wall * Math.hypot(v.x, v.y, v.z)) * dt);
    b.setLinvel({ x: v.x * drag, y: v.y * drag + up, z: v.z * drag }, up > 0);
    b.setAngvel({ x: a.x * drag, y: a.y * drag, z: a.z * drag }, up > 0);
  }
}

/** How far a thing has to go up from where its cells are now until the water just carries it; nothing when it would sink. */
export function floatsBy(cells: readonly { y: number; vol: number }[], kg: number): number | undefined {
  const room = kg / SEA_KG;
  if (cells.reduce((v, c) => v + c.vol, 0) <= room) return undefined;
  let lo = -CELL / 2 - Math.max(...cells.map((c) => c.y));
  let hi = CELL / 2 - Math.min(...cells.map((c) => c.y));
  for (let i = 0; i < 16; i++) {
    const by = (lo + hi) / 2;
    if (cells.reduce((v, c) => v + c.vol * clamp(0.5 - (c.y + by) / CELL, 0, 1), 0) > room) lo = by;
    else hi = by;
  }
  return hi;
}

/** How easily a body turns, 1/(kg m²): a matrix that is the same on both sides of its diagonal. */
interface Turns {
  xx: number;
  xy: number;
  xz: number;
  yy: number;
  yz: number;
  zz: number;
}
/** The engine lends this matrix: at the next question to it other numbers stand there. */
function turns(b: RAPIER.RigidBody): Turns {
  const i = b.effectiveWorldInvInertia();
  return { xx: i.m11, xy: i.m12, xz: i.m13, yy: i.m22, yz: i.m23, zz: i.m33 };
}
/** A body in the water, as it moves while the water pushes one cell after the other. Asked for once and told once: a hull has a hundred cells, and each word with the engine costs more than the sum itself. */
interface Swims {
  b: RAPIER.RigidBody;
  c: Vec;
  v: Vec;
  w: Vec;
  /** How easily it is pushed, 1/kg, and turned. */
  im: Vec;
  i: Turns;
  /** So many cells are under water. */
  n: number;
}
/** A cell below the surface, from the middle of its body: how far, what it pushes away, its face area, and its speed before the water pushed. */
interface Wet {
  o: Swims;
  r: Vec;
  under: number;
  vol: number;
  area: number;
  s: number;
}
interface Hull {
  con: Construct;
  bodyOf(p: Part): RAPIER.RigidBody;
  posOf(p: Part): Vec;
}
const swims = (b: RAPIER.RigidBody): Swims => ({ b, c: b.worldCom(), v: b.linvel(), w: b.angvel(), im: b.effectiveInvMass(), i: turns(b), n: 0 });
const pace = ({ v, w }: Swims, r: Vec): Vec => v3(v.x + w.y * r.z - w.z * r.y, v.y + w.z * r.x - w.x * r.z, v.z + w.x * r.y - w.y * r.x);
/** A push at `r` from the middle, N s. */
function push({ v, w, im, i }: Swims, r: Vec, x: number, y: number, z: number): void {
  v.x += x * im.x;
  v.y += y * im.y;
  v.z += z * im.z;
  const [a, b, c] = [r.y * z - r.z * y, r.z * x - r.x * z, r.x * y - r.y * x];
  w.x += i.xx * a + i.xy * b + i.xz * c;
  w.y += i.xy * a + i.yy * b + i.yz * c;
  w.z += i.xz * a + i.yz * b + i.zz * c;
}
/** How easily it gives way upwards at `r`, 1/kg. */
const lifts = ({ im, i }: Swims, r: Vec): number => im.y + r.z * (i.xx * r.z - i.xz * r.x) - r.x * (i.xz * r.z - i.zz * r.x);
/** Archimedes: every part pushes away its own volume of water. */
export function floatHull(h: Hull & { seatForward: Vec }, boxes: readonly { part: Part; vol: number }[], dt: number): void {
  const wet = new Map<RAPIER.RigidBody, Swims>();
  const cells: Wet[] = [];
  for (const { part, vol } of boxes) {
    const b = h.bodyOf(part);
    if (!b.isDynamic()) continue;
    const at = h.posOf(part);
    if (at.y > CELL / 2) continue;
    const under = clamp(0.5 - at.y / CELL, 0, 1);
    let o = wet.get(b);
    if (!o) wet.set(b, (o = swims(b)));
    o.n += under;
    const r = sub(at, o.c);
    cells.push({ o, r, under, vol, area: part.kind === 'float' || part.kind === 'icebox' ? 0.25 : 0.07, s: len(pace(o, r)) });
  }
  if (!wet.size) return;
  for (const { o, r, under, vol } of cells) push(o, r, 0, SEA_KG * vol * 9.81 * under * dt, 0);
  // Then the water holds back, on the face of every cell and strongest up and down. It can stop a cell, never throw it back, so that light things come up calmly.
  // Gravity comes with the step itself, so it is taken into account here.
  for (const { o, r, under, area, s } of cells) {
    const v = pace(o, r);
    const drag = SEA_KG * 0.5 * area * under * dt;
    const up = drag * 0.9 * (s + 0.4);
    const side = drag * 0.022 * (s + 0.8);
    const k = side / (1 + side * o.im.x);
    push(o, r, -k * v.x, (-up * (v.y - 9.81 * dt)) / (1 + up * lifts(o, r)), -k * v.z);
  }
  const steered = h.con.parts.some((p) => p.kind === 'seat' || p.kind === 'autopilot');
  for (const { b, v, w, n } of wet.values()) {
    const k = clamp(1 - 1.2 * dt * Math.min(1, n / 3), 0, 1);
    const spin = clamp(1 - 2.4 * dt * Math.min(1, n / 6), 0, 1);
    b.setAngvel(v3(w.x * k, w.y * spin, w.z * k), !b.isSleeping());
    if (steered) {
      // A hull with a bow slips forward far more easily than sideways.
      const f = rotate(b.rotation(), h.seatForward);
      const l = Math.hypot(f.x, f.z) || 1;
      const side = (v.x * f.z - v.z * f.x) / l;
      const slip = -side * Math.min(1, 1.5 * dt * Math.min(1, n / 6));
      v.x += (slip * f.z) / l;
      v.z -= (slip * f.x) / l;
    }
    b.setLinvel(v, false);
  }
}

/** Where a boat lies at anchor, seen from above, and which way it looks there. */
export interface Anchor {
  x: number;
  z: number;
  yaw: number;
}
/** What sends a boat on its way, also without a driver. */
export const PUSHES: ReadonlySet<PartKind> = new Set(['prop', 'fan', 'rotor', 'rocket', 'motor', 'sail']);
/** Slower than this a boat without a driver drops its anchor, m/s. */
const STILL = 0.8;
/** The anchor holds against so much, m/s²: a swimmer who leans on the hull moves it a little, a rope or a wave tears it along. */
const HOLDS = 1.2;
const TIGHT = 1.5;
const curb = (v: number, most: number): number => clamp(v, -most, most);
/** A boat that nobody steers stays where it came to rest, and is still there when its driver comes back with the goods. */
export function lieAtAnchor(h: Hull, boxes: readonly { part: Part }[], at: Anchor | null, dt: number): Anchor | null {
  const { parts } = h.con;
  const seat = parts.find((p) => p.kind === 'seat');
  const b = seat && h.bodyOf(seat);
  if (!b?.isDynamic() || parts.some((p) => p.kind === 'autopilot') || !boxes.some((x) => h.posOf(x.part).y < CELL / 2)) return null;
  const p = b.translation();
  const v = b.linvel();
  const yaw = yawOf(b.rotation());
  if (!at) return Math.hypot(v.x, v.z) < STILL ? { x: p.x, z: p.z, yaw } : null;
  if (b.isSleeping()) return at;
  const turn = Math.atan2(Math.sin(at.yaw - yaw), Math.cos(at.yaw - yaw));
  // As far as it holds, and no farther: then it comes along over the ground.
  const give = HOLDS / TIGHT ** 2;
  const [dx, dz] = [at.x - p.x, at.z - p.z];
  const k = Math.min(1, give / Math.max(1e-6, Math.hypot(dx, dz)));
  const [ax, az] = [dx * k * TIGHT ** 2 - v.x * 2 * TIGHT, dz * k * TIGHT ** 2 - v.z * 2 * TIGHT];
  const f = Math.min(1, HOLDS / Math.max(1e-6, Math.hypot(ax, az)));
  b.setLinvel({ x: v.x + ax * f * dt, y: v.y, z: v.z + az * f * dt }, false);
  const w = b.angvel();
  b.setAngvel({ x: w.x, y: w.y + curb(curb(turn, give) * TIGHT ** 2 - w.y * 2 * TIGHT, HOLDS) * dt, z: w.z }, false);
  return { x: p.x + dx * k, z: p.z + dz * k, yaw: yaw + curb(turn, give) };
}

/** Propellers push far below the weight of a boat. The outboard eases off before the bow stands up and the boat goes over. */
export function trim(b: RAPIER.RigidBody, dir: Vec, e: number): number {
  if (!e || Math.abs(dir.y) > 0.7) return e;
  const up = rotate(b.rotation(), { x: 0, y: 1, z: 0 });
  const w = b.angvel();
  const s = Math.sign(e);
  const rise = -(up.x * dir.x + up.z * dir.z) * s;
  const rate = -((w.y * up.z - w.z * up.y) * dir.x + (w.x * up.y - w.y * up.x) * dir.z) * s;
  return e * clamp(1 - (Math.abs(rise + 0.4 * rate) - 0.07) / 0.14, 0, 1);
}
