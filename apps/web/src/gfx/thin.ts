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

/** How rough the surfaces are that the shader bends, see `WAVE`, `DRIFT` and `SWIM`: cloth, weed, tails, fish and squid. Fewer corners would make them stiff. */
const LIVELY: readonly number[] = [0.875, 0.785, 0.665, 0.2314, 0.2902];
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
  // Seven numbers for the colour and the surface of a corner behind the three of its normal.
  const looks = new Float32Array(n * 10);
  const fixed = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    for (let k = 0; k < 10; k++) looks[v * 10 + k] = k < 3 ? nor[v * 3 + k] : k < 6 ? Math.sqrt(col[v * 3 + k - 3]) : surf[v * 4 + k - 6];
    if (LIVELY.some((x) => Math.abs(surf[v * 4] - x) < 0.006)) fixed[v] = FIXED;
  }
  const to = Simplifier.generatePositionRemap(pos, 3);
  for (let v = 0; v < n; v++) {
    if (to[v] === v || fixed[v]) continue;
    for (let k = 3; k < 10; k++) if (Math.abs(looks[v * 10 + k] - looks[to[v] * 10 + k]) > APART) fixed[v] = fixed[to[v]] = EDGE;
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
  for (let k = 1; ; k++) {
    const [got] = Simplifier.simplifyWithAttributes(Uint32Array.from(idx), pos, 3, looks, 10, WEIGHT.map((w) => w * by), fixed, 0, by, ['Permissive', 'PreserveFolds']);
    const torn = glance.changed(got, fixed, FIXED);
    if (!torn.size) return got;
    // What will not do at all stays whole.
    if (k === TRIES) return Uint32Array.from([...got.filter((v) => !torn.has(parts[v])), ...idx.filter((v) => torn.has(parts[v]))]);
  }
}

/** The same for a square of the ground. Its rim stays as it is, so that it fits its neighbours whatever step those are at. */
export function thinGround(pos: Float32Array, nor: Float32Array, idx: Triangles, off: number): Uint32Array {
  const by = off / Simplifier.getScale(pos, 3);
  const bend = by * 10;
  return Simplifier.simplifyWithAttributes(Uint32Array.from(idx), pos, 3, nor, 3, [bend, bend, bend], null, 0, by, ['LockBorder'])[0];
}
