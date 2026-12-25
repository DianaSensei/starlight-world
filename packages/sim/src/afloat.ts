import type RAPIER from '@dimforge/rapier3d-compat';
import { cargoDef, isFish, sizeOf, weightOf } from './cargo';
import type { Construct, Part } from './construct';
import { CELL } from './grid';
import { clamp, cross, dot, len, rotate, sub, v3, type Vec } from './math';
import type { World } from './world';

const SEA_KG = 1025;
const UP = v3(0, 1, 0);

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

/** How easily a body gives way at a point in a direction, 1/kg. */
export function givesWay(b: RAPIER.RigidBody, at: Vec, way: Vec): number {
  const arm = cross(sub(at, b.worldCom()), way);
  const i = b.effectiveWorldInvInertia();
  const t = v3(i.m11 * arm.x + i.m12 * arm.y + i.m13 * arm.z, i.m12 * arm.x + i.m22 * arm.y + i.m23 * arm.z, i.m13 * arm.x + i.m23 * arm.y + i.m33 * arm.z);
  return b.invMass() * dot(way, way) + dot(arm, t);
}

/** A cell below the surface: how far, what it pushes away, its face area, and its speed before the water pushed. */
interface Wet {
  b: RAPIER.RigidBody;
  at: Vec;
  under: number;
  vol: number;
  area: number;
  s: number;
}
/** Archimedes: every part pushes away its own volume of water. */
export function floatHull(h: { con: Construct; seatForward: Vec; bodyOf(p: Part): RAPIER.RigidBody; posOf(p: Part): Vec }, boxes: readonly { part: Part; vol: number }[], dt: number): void {
  const wet = new Map<RAPIER.RigidBody, number>();
  const cells: Wet[] = [];
  for (const { part, vol } of boxes) {
    const b = h.bodyOf(part);
    if (!b.isDynamic()) continue;
    const at = h.posOf(part);
    if (at.y > CELL / 2) continue;
    const under = clamp(0.5 - at.y / CELL, 0, 1);
    wet.set(b, (wet.get(b) ?? 0) + under);
    cells.push({ b, at, under, vol, area: part.kind === 'float' || part.kind === 'icebox' ? 0.25 : 0.07, s: len(b.velocityAtPoint(at)) });
  }
  for (const { b, at, under, vol } of cells) b.applyImpulseAtPoint(v3(0, SEA_KG * vol * 9.81 * under * dt, 0), at, !b.isSleeping());
  // Then the water holds back, on the face of every cell and strongest up and down. It can stop a cell, never throw it back, so that light things come up calmly.
  // Gravity comes with the step itself, so it is taken into account here.
  for (const { b, at, under, area, s } of cells) {
    const v = b.velocityAtPoint(at);
    const drag = SEA_KG * 0.5 * area * under * dt;
    const up = drag * 0.9 * (s + 0.4);
    const side = drag * 0.022 * (s + 0.8);
    const k = side / (1 + side * b.invMass());
    b.applyImpulseAtPoint(v3(-k * v.x, (-up * (v.y - 9.81 * dt)) / (1 + up * givesWay(b, at, UP)), -k * v.z), at, false);
  }
  for (const [b, n] of wet) {
    const w = b.angvel();
    const k = clamp(1 - 1.2 * dt * Math.min(1, n / 3), 0, 1);
    const spin = clamp(1 - 2.4 * dt * Math.min(1, n / 6), 0, 1);
    b.setAngvel(v3(w.x * k, w.y * spin, w.z * k), false);
    if (!h.con.parts.some((p) => p.kind === 'seat' || p.kind === 'autopilot')) continue;
    // A hull with a bow slips forward far more easily than sideways.
    const f = rotate(b.rotation(), h.seatForward);
    const l = Math.hypot(f.x, f.z) || 1;
    const v = b.linvel();
    const side = (v.x * f.z - v.z * f.x) / l;
    const push = -side * Math.min(1, 1.5 * dt * Math.min(1, n / 6));
    b.setLinvel(v3(v.x + (push * f.z) / l, v.y, v.z - (push * f.x) / l), false);
  }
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
