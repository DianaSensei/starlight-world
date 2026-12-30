import { MeshoptSimplifier as Simplifier } from 'meshoptimizer/simplifier';
import { Glance } from './glance';
import { HALF } from './steps';

/** The corners of a model, laid out as in `Model`. */
export interface Corners {
  pos: Float32Array;
  nor: Float32Array;
  col: Float32Array;
  surf: Float32Array;
}
export type Triangles = Uint16Array | Uint32Array;

/** A bend and a change of colour that are as bad as a shift by the whole of `off`. */
const BEND = 2;
const TINT = 5;
const WEIGHT: readonly number[] = [BEND, BEND, BEND, TINT, TINT, TINT, TINT, TINT, TINT, TINT];
/** Where it looks different after all, its corners have to stay, and it is tried again: so often. */
const TRIES = 5;

/** How rough the surfaces are that the shader bends, see `WAVE`, `DRIFT` and `SWIM`: cloth, tails, fish and squid. Fewer corners would make them stiff. */
export const LIVELY: readonly number[] = [0.875, 0.665, 0.2314, 0.2902];
/** Weed: the current bends it by its height alone. */
const WEED = 0.785;
/** How far the two waves of `DRIFT` carry it `y` metres above its root, as they come and a quarter of a turn later, m. */
export function drift(y: number): [number, number, number, number] {
  const h = Math.abs(y);
  const far = h * (0.075 + 0.009 * h);
  return [Math.sin(h * 0.55) * far, Math.cos(h * 0.55) * far, 0.3 * Math.sin(h * 1.3) * far, 0.3 * Math.cos(h * 1.3) * far];
}
/** For the simplifier: a corner that has to stay where it is, and one on the line between two colours, which has to stay on that line. */
const FIXED = 1;
const EDGE = 2;
/** Colours this far apart, 0..1, have a line between them. */
const APART = 0.06;

export const ready: Promise<void> = Simplifier.ready;

/** The triangles `idx` over the corners of a model, as few as will do while no surface moves farther than `off` metres and it looks the same from where that is hardly to be seen. */
export function thin(m: Corners, idx: Triangles, off: number): Uint32Array {
  const { pos, nor, col, surf } = m;
  const n = pos.length / 3;
  const size = Simplifier.getScale(pos, 3);
  const weed = (v: number): boolean => Math.abs(surf[v * 4] - WEED) < 0.006;
  // Seven numbers for the colour and the surface of a corner behind the three of its normal, and then where the current takes it, or a long stalk would become a stick.
  const many = surf.some((_, i) => i % 4 === 0 && weed(i / 4)) ? 14 : 10;
  const looks = new Float32Array(n * many);
  const fixed = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    for (let k = 0; k < 10; k++) looks[v * many + k] = k < 3 ? nor[v * 3 + k] : k < 6 ? Math.sqrt(col[v * 3 + k - 3]) : surf[v * 4 + k - 6];
    if (weed(v)) looks.set(drift(pos[v * 3 + 1]), v * many + 10);
    if (LIVELY.some((x) => Math.abs(surf[v * 4] - x) < 0.006)) fixed[v] = FIXED;
  }
  const to = Simplifier.generatePositionRemap(pos, 3);
  for (let v = 0; v < n; v++) {
    if (to[v] === v || fixed[v]) continue;
    for (let k = 3; k < 10; k++) if (Math.abs(looks[v * many + k] - looks[to[v] * many + k]) > APART) fixed[v] = fixed[to[v]] = EDGE;
  }
  // All corners at one place are of one mind.
  for (let v = 0; v < n; v++) if (fixed[to[v]] === EDGE) fixed[v] = EDGE;
  // Parts that touch nowhere.
  const root = (v: number): number => {
    while (to[v] !== v) v = to[v] = to[to[v]];
    return v;
  };
  for (let i = 0; i < idx.length; i += 3) {
    const a = root(idx[i]);
    to[root(idx[i + 1])] = a;
    to[root(idx[i + 2])] = a;
  }
  const parts = Uint32Array.from({ length: n }, (_, v) => root(v));
  const glance = new Glance(m, idx, off / HALF, parts);
  const by = off / size;
  const weight = [...WEIGHT.map((w) => w * by), ...Array(many - 10).fill(1 / size)];
  for (let k = 1; ; k++) {
    const [got] = Simplifier.simplifyWithAttributes(Uint32Array.from(idx), pos, 3, looks, many, weight, fixed, 0, by, ['Permissive', 'PreserveFolds']);
    const torn = glance.changed(got, fixed, FIXED);
    if (!torn.size) return got;
    // What will not do at all stays whole.
    if (k === TRIES) return Uint32Array.from([...got.filter((v) => !torn.has(parts[v])), ...idx.filter((v) => torn.has(parts[v]))]);
  }
}

/** The same for a square of the ground, a grid of corners one metre apart. Its rim stays as it is, so that it fits its neighbours whatever step those are at. */
export function thinGround(pos: Float32Array, nor: Float32Array, idx: Triangles, off: number): Uint32Array {
  const by = off / Simplifier.getScale(pos, 3);
  const bend = by * 10;
  const n = pos.length / 3;
  const wide = pos.findIndex((z, i) => i % 3 === 2 && z > pos[2]) / 3 | 0;
  const fixed = new Uint8Array(n);
  for (let k = 0; k < TRIES * 2; k++) {
    const [got] = Simplifier.simplifyWithAttributes(Uint32Array.from(idx), pos, 3, nor, 3, [bend, bend, bend], fixed, 0, by, ['LockBorder']);
    // The simplifier goes by the mean of what a place has been shifted so far. Corners that are a whole dot off by themselves have to stay.
    const high = heights(pos, got, wide);
    let far = 0;
    for (let v = 0; v < n; v++) if (Math.abs(high[v] - pos[v * 3 + 1]) > off / HALF) far += fixed[v] = FIXED;
    if (!far) return got;
  }
  return Uint32Array.from(idx);
}
/** How high the triangles `l` lie at every corner of a grid that is `wide` corners wide. */
export function heights(pos: Float32Array, l: Triangles, wide: number): Float32Array {
  const out = new Float32Array(pos.length / 3).fill(Infinity);
  for (let t = 0; t < l.length; t += 3) {
    const [a, b, c] = [l[t], l[t + 1], l[t + 2]];
    const [ax, bx, cx] = [a % wide, b % wide, c % wide];
    const [az, bz, cz] = [(a - ax) / wide, (b - bx) / wide, (c - cx) / wide];
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    for (let j = Math.min(az, bz, cz); j <= Math.max(az, bz, cz); j++)
      for (let i = Math.min(ax, bx, cx); i <= Math.max(ax, bx, cx); i++) {
        const u = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / area;
        const w = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / area;
        if (u > -1e-6 && w > -1e-6 && u + w < 1.000001) out[j * wide + i] = pos[a * 3 + 1] + u * (pos[b * 3 + 1] - pos[a * 3 + 1]) + w * (pos[c * 3 + 1] - pos[a * 3 + 1]);
      }
  }
  return out;
}
