import type RAPIER from '@dimforge/rapier3d-compat';
import { sizeOf, weightOf, type Cargo, type FishKind } from './cargo';
import { FISH, thrustOf } from './fish';
import { clamp, len, qAxis, qMul, qYaw, scale, v3, type Vec } from './math';
import type { World } from './world';

/** What a fish is up to: it comes to a hook, tries the bait, has it in its mouth, hangs on it, or makes off. */
export type Mood = 'comes' | 'tastes' | 'holds' | 'hooked' | 'flees';

/** A fish that is alive. Its body is goods like any other, so it can be carried, thrown, boxed and lifted by a crane. */
export interface Fish {
  id: number;
  kind: FishKind;
  kg: number;
  mood: Mood;
  /** Since when, and until when what it is just doing lasts, world time. */
  since: number;
  until: number;
  /** Strength left, 0..1, and whether it is on the run or rests from one. */
  wind: number;
  runs: boolean;
  /** Where it wants to go: around and up, radians, and how hard its tail beats, 0..1. */
  yaw: number;
  pitch: number;
  beat: number;
  /** Which way it points now, and how far it has rolled onto its side, 0..1. */
  way: number;
  tilt: number;
  roll: number;
  /** So often it still tries the bait before it takes it. */
  tastes: number;
  /** The rope it is after or hangs on. */
  line: number;
  /** For how long that has been slack, s. */
  slack: number;
  /** Fat with air. */
  puffed: boolean;
  /** Under water a moment ago, or clear of it. */
  wet: boolean;
  /** Lamps have drawn it here at night. */
  lit?: boolean;
  /** Whoever had it in the arms has had it counted. */
  counted: boolean;
  /** When it last gave a shock. */
  zapped: number;
}

/** A puffer that has swallowed air is this much wider. */
export const PUFF = 1.9;
/** Something without a tail is held back by the water like a plank, N at one m/s. */
const DULL = 1.3;
/** Water in the way of one that has stopped swimming, by that of one on the run. */
const SLACKS = 2.4;
/** A tired fish drifts up at this speed, m/s, and a puffed one shoots up. */
const RISES = 0.45;
const BOBS = 5;
/** Turns so fast, rad/s: a small one, and what weight takes off that. */
const TURNS = 7;

export function resize(w: World, it: Cargo, r: number): void {
  it.r = r;
  const c = w.itemCollider(it.id);
  const f = w.fish.get(it.id);
  c?.setRadius(r);
  c?.setMass(f?.kg ?? weightOf(it));
}
/** Where its mouth is, in its own frame. */
export const mouthOf = (r: number): Vec => v3(0, 0, r * 2.2);
/** Under the sea, 0 clear of it and 1 covered all round. */
export function under(w: World, at: Vec, r: number): number {
  return w.terrain.at(at.x, at.z) > -0.05 ? 0 : clamp((r - at.y) / (2 * r), 0, 1);
}
const turn = (from: number, to: number, most: number): number => from + clamp(Math.atan2(Math.sin(to - from), Math.cos(to - from)), -most, most);

export function hatch(w: World, kind: FishKind, kg: number, r: number, at: Vec, yaw: number): Fish {
  const it = w.spawnItem(kind, at);
  const f: Fish = { id: it.id, kind, kg, mood: 'comes', since: w.time, until: 0, wind: 1, runs: false, yaw, pitch: 0, beat: 0.4, way: yaw, tilt: 0, roll: 0, tastes: 0, line: 0, slack: 0, puffed: false, wet: true, counted: false, zapped: -9 };
  w.fish.set(it.id, f);
  resize(w, it, r);
  it.fresh = 1;
  w.itemBody(it.id)?.lockRotations(true, true);
  return f;
}
/** What everybody is told of a fish besides its place, in bits: alive, fat with air, on the run, worn out, and above those how fresh it is, 0 to 15. */
export const finBits = (f: Fish | undefined, fresh = 1): number => (f ? 1 : 0) | (f?.puffed ? 2 : 0) | (f?.runs ? 4 : 0) | (f && f.wind <= 0 ? 8 : 0) | (Math.round(clamp(fresh, 0, 1) * 15) << 4);
/** From now on it is goods and nothing more. It goes on lying the way it does: a flat thing does not roll down to the sea. */
export function still(w: World, f: Fish): void {
  w.fish.delete(f.id);
  w.itemBody(f.id)?.setGravityScale(1, true);
}

/** Tails push and water holds back, before the ropes pull. A line tugs at a body that weighs what the fish weighs. */
export function stepSwim(w: World, dt: number): void {
  for (const f of [...w.fish.values()]) {
    const it = w.items.get(f.id);
    const b = w.itemBody(f.id);
    if (!it || !b) {
      w.fish.delete(f.id);
      continue;
    }
    if (it.held || it.fixed) continue;
    const at = b.translation();
    const r = sizeOf(it);
    const deep = under(w, at, r);
    if (f.wet !== deep > 0.5) {
      f.wet = deep > 0.5;
      if (f.mood === 'flees') f.until = w.time + (f.wet ? 5 : 0.3);
      const v = b.linvel();
      if (Math.abs(v.y) > 1.2) w.emit({ t: 'splash', at: v3(at.x, 0, at.z), k: clamp(Math.cbrt(f.kg) * 0.3 + Math.abs(v.y) * 0.05, 0.15, 1) });
    }
    // Water carries a fish: it neither sinks nor rises by itself.
    b.setGravityScale(1 - deep, false);
    if (deep > 0) swim(b, f, deep, r, at, dt);
    // What dangles from a rod does not swing for ever.
    else if (f.mood === 'hooked') b.setLinvel(scale(b.linvel(), 1 - 1.4 * dt), true);
    pose(b, f, deep, dt);
  }
}
function swim(b: RAPIER.RigidBody, f: Fish, deep: number, r: number, at: Vec, dt: number): void {
  const { fast } = FISH[f.kind];
  const push = thrustOf(f.kind, f.kg);
  const v = b.linvel();
  const go = (push * f.beat * deep * dt) / f.kg;
  // One that rests lies across the water, or lets itself be dragged with its mouth open.
  const c = Math.max(push / fast ** 2, DULL * (f.puffed ? 3 : 1)) * (f.mood === 'hooked' && !f.runs && f.wind > 0 ? SLACKS : 1);
  const keep = 1 / (1 + (c * len(v) * deep * dt) / f.kg);
  const cos = Math.cos(f.tilt);
  // Worn out or full of air it comes up.
  const lift = f.puffed ? BOBS * clamp((r * 0.4 - at.y) / r, 0, 1) : f.wind <= 0 && at.y < -r * 0.5 ? (RISES - v.y) * 2 : 0;
  b.setLinvel(v3((v.x + Math.sin(f.way) * cos * go) * keep, (v.y + Math.sin(f.tilt) * go) * keep + lift * dt, (v.z + Math.cos(f.way) * cos * go) * keep), true);
}
/** It points where it swims, and turns belly up when nothing is left in it. */
function pose(b: RAPIER.RigidBody, f: Fish, deep: number, dt: number): void {
  const nimble = (TURNS / (1 + Math.cbrt(f.kg))) * dt;
  const v = b.linvel();
  if (deep > 0.3) {
    f.way = turn(f.way, f.yaw, nimble * (f.mood === 'hooked' ? 0.4 + f.beat : 1));
    f.tilt += clamp(f.pitch - f.tilt, -nimble, nimble);
  } else if (len(v) > 2) f.tilt += clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)) - f.tilt, -4 * dt, 4 * dt);
  const over = f.puffed ? 0 : f.wind <= 0 || (deep === 0 && len(v) < 2) ? 1 : 0;
  f.roll += clamp(over - f.roll, -2.5 * dt, 2.5 * dt);
  b.setRotation(qMul(qMul(qYaw(f.way), qAxis(v3(1, 0, 0), -f.tilt)), qAxis(v3(0, 0, 1), f.roll * 1.45)), false);
}
