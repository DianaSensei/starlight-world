import { add, CELL, rotate, v3, type Quat, type Vec } from '@starlight/sim';
import type { Batches } from './batches';
import { rod } from './town';

/** Edges round what is about to be built. */
export interface Frame {
  p: Vec;
  q: Quat;
  /** Half sizes. */
  h: Vec;
  look: 'ok' | 'warn' | 'bad';
}
const PAINT = { ok: 3, warn: 6, bad: 1 } as const;
/** The edges stand a little off the parts, so they show on level ground too. */
const OFF = 0.035;

/** Twelve bright edges: the size of a pull is read at a glance, and a ghost is never taken for the real thing. */
export function drawFrame(b: Batches, f: Frame, slip: Vec, time: number): void {
  const h = v3(f.h.x + OFF, f.h.y + OFF, f.h.z + OFF);
  const at = (x: number, y: number, z: number): Vec => add(add(f.p, slip), rotate(f.q, v3(x * h.x, y * h.y, z * h.z)));
  const lit = 1.9 + 0.5 * Math.sin(time * 5);
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      rod(b, at(-1, s, t), at(1, s, t), 0.011, PAINT[f.look], lit);
      rod(b, at(s, -1, t), at(s, 1, t), 0.011, PAINT[f.look], lit);
      rod(b, at(s, t, -1), at(s, t, 1), 0.011, PAINT[f.look], lit);
    }
}

/** A lit square on a deck with an arrow bobbing over it: put a pier here. */
export function drawSpot(b: Batches, p: Vec, time: number): void {
  const lit = 2.6 + 0.9 * Math.sin(time * 4);
  const r = CELL / 2 + OFF;
  const at = (x: number, z: number): Vec => v3(p.x + x * r, p.y + 0.03, p.z + z * r);
  for (const s of [-1, 1]) {
    rod(b, at(-1, s), at(1, s), 0.022, 7, lit);
    rod(b, at(s, -1), at(s, 1), 0.022, 7, lit);
  }
  const y = p.y + 0.35 + 0.07 * Math.sin(time * 4);
  const tip = v3(p.x, y, p.z);
  rod(b, tip, v3(p.x, y + 0.5, p.z), 0.028, 7, lit);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    rod(b, tip, v3(p.x + 0.15 * Math.cos(a), y + 0.18, p.z + 0.15 * Math.sin(a)), 0.024, 7, lit);
  }
}
