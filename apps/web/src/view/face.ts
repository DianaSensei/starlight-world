import { qAxis, qMul, rotate, v3, type Quat, type Vec } from '@starlight/sim';
import type { Batches } from './batches';

/** What a face shows. */
export interface Mood {
  eyes: 'open' | 'glad' | 'shut';
  mouth: 'smile' | 'laugh' | 'oh' | 'grit';
  /** How far the lids are open: 1 as usual. */
  lids?: number;
  /** Below zero the brows are drawn together, above it they are raised. Left out: nobody sees them. */
  brow?: number;
  /** Size of the mouth. */
  k?: number;
}
const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
/** The face is the front of a ball: its middle, its radius and how flat it is, as in `tools/art/beans.py`. */
const [MID, DEEP, R, HIGH, FLAT] = [0.1, 0.172, 0.172, 0.84, 0.7];
/** Seconds from one blink to the next, and how long a blink takes. */
const EVERY = 3.4;
const BLINK = 0.15;

/** How far the eyes are open just now, 0..1: every bean blinks in its own time, and now and then twice. */
export function blink(t: number, seed: number): number {
  const beat = t / EVERY + seed * 0.618;
  const n = Math.floor(beat);
  const u = (beat - n) * EVERY;
  const shut = (v: number): number => (v > 0 && v < BLINK ? 1 - Math.abs((v / BLINK) * 2 - 1) : 0);
  return 1 - Math.max(shut(u), n % 4 === 1 ? shut(u - 0.27) : 0);
}
/** Where the eyes look: mostly straight ahead, now and then aside. */
function glance(t: number, seed: number): [number, number] {
  const n = Math.floor(t * 0.62 + seed * 1.7);
  const h = Math.abs(Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453) % 1;
  return h < 0.55 ? [0, 0] : [h < 0.77 ? -0.0075 : 0.0075, h * 40 % 1 > 0.6 ? 0.004 : -0.002];
}

/** Eyes, brows and mouth on the face of a bean at `c`, turned by `q` and stretched by `sx` and `sy`. */
export function drawFace(b: Batches, c: Vec, q: Quat, sx: number, sy: number, m: Mood, t: number, seed: number): void {
  const put = (model: string, x: number, y: number, lift: number, spin = 0, kx = 1, ky = kx): void => {
    const up = (y - MID) / HIGH;
    const z = DEEP + FLAT * Math.sqrt(Math.max(0, R * R - x * x - up * up));
    const [nx, ny, nz] = [x, up / HIGH, (z - DEEP) / (FLAT * FLAT)];
    const o = rotate(q, v3(x * sx, y * sy, (z + lift) * sx));
    let turn = qMul(qAxis(Y, Math.atan2(nx, nz)), qAxis(X, -Math.atan2(ny, Math.hypot(nx, nz))));
    if (spin) turn = qMul(turn, qAxis(Z, spin));
    b.get(model).add(v3(c.x + o.x, c.y + o.y, c.z + o.z), qMul(q, turn), sx * kx, sy * ky, sx * kx);
  };
  const [dx, dy] = m.eyes === 'open' ? glance(t, seed) : [0, 0];
  const lids = m.eyes === 'open' ? (m.lids ?? 1) * (0.07 + 0.93 * blink(t, seed)) : 1;
  for (const side of [1, -1]) {
    if (m.eyes === 'open') put('b_eye', side * 0.068 + dx, 0.118 + dy, -0.0076, 0, lids > 1 ? lids : 1, lids);
    else put('b_shut', side * 0.068, m.eyes === 'glad' ? 0.121 : 0.108, 0.0015, m.eyes === 'glad' ? 0 : Math.PI);
    if (m.brow !== undefined) put('b_brow', side * 0.066, 0.186 + 0.012 * m.brow, 0.002, side * -0.36 * m.brow);
  }
  const k = m.k ?? 1;
  if (m.mouth === 'smile') put('b_smile', 0, 0.061, 0, 0, k);
  else put(`b_${m.mouth}`, 0, m.mouth === 'laugh' ? 0.054 : 0.046, 0.001, 0, k);
}
