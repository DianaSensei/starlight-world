import { MeshoptSimplifier as Simplifier } from 'meshoptimizer/simplifier';

/** The corners of a model, laid out as in `Model`. */
export interface Corners {
  pos: Float32Array;
  nor: Float32Array;
  col: Float32Array;
  surf: Float32Array;
}

/** How much a bend and a change of colour weigh against a shift: one of these is as bad as the whole of `off`. */
export const WEIGH = { bend: 0.5, tint: 0.2 };
/** So much of its surface a part may lose or win, in each of its colours; and all of them together in that colour. Nobody misses what has less than `spot` by `spot` dots. */
export const KEEP = { share: 0.15, tries: 3, spot: 3, sum: 0.3, blot: 6 };

export const ready: Promise<void> = Simplifier.ready;

/** The triangles `idx` over the corners of a model, as few as will do while no surface moves farther than `off` metres. Only for eyes that take such a shift for nothing. */
export function thin(m: Corners, idx: Uint32Array, off: number): Uint32Array {
  const { pos, nor, col, surf } = m;
  const n = pos.length / 3;
  const size = Simplifier.getScale(pos, 3);
  const all = new Float32Array(n * 10);
  for (let v = 0; v < n; v++) {
    all.set(nor.subarray(v * 3, v * 3 + 3), v * 10);
    for (let k = 0; k < 3; k++) all[v * 10 + 3 + k] = Math.sqrt(col[v * 3 + k]);
    all.set(surf.subarray(v * 4, v * 4 + 4), v * 10 + 6);
  }
  // Parts that touch nowhere, and in each of them the colours.
  const spot = Simplifier.generatePositionRemap(pos, 3);
  const to = Uint32Array.from({ length: n }, (_, v) => spot[v]);
  const root = (v: number): number => {
    while (to[v] !== v) v = to[v] = to[to[v]];
    return v;
  };
  for (let i = 0; i < idx.length; i += 3) {
    const a = root(idx[i]);
    to[root(idx[i + 1])] = a;
    to[root(idx[i + 2])] = a;
  }
  const names = new Map<string, number>();
  const tints = new Map<string, number>();
  const kind = new Uint32Array(n);
  const partOf: number[] = [];
  const tintOf: number[] = [];
  for (let v = 0; v < n; v++) {
    const part = root(v);
    let hue = '';
    for (let k = 3; k < 10; k++) hue += `,${Math.round(all[v * 10 + k] * 6)}`;
    const key = part + hue;
    let id = names.get(key);
    if (id === undefined) {
      names.set(key, (id = names.size));
      partOf.push(part);
      if (!tints.has(hue)) tints.set(hue, tints.size);
      tintOf.push(tints.get(hue)!);
    }
    kind[v] = id;
  }
  const dot = off * 2;
  const areas = (l: Uint32Array): Float64Array => {
    const out = new Float64Array(names.size);
    for (let i = 0; i < l.length; i += 3) {
      const [a, b, c] = [l[i] * 3, l[i + 1] * 3, l[i + 2] * 3];
      const [ux, uy, uz, wx, wy, wz] = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2], pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
      const s = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 6;
      for (let k = 0; k < 3; k++) out[kind[l[i + k]]] += s;
    }
    return out;
  };
  const done: Uint32Array[] = [];
  let left = idx;
  for (let k = 0, e = off; left.length; k++, e /= 2) {
    if (k === KEEP.tries) {
      done.push(left);
      break;
    }
    const by = e / size;
    const [tint, bend] = [by / WEIGH.tint, by / WEIGH.bend];
    const [got] = Simplifier.simplifyWithAttributes(left, pos, 3, all, 10, [bend, bend, bend, tint, tint, tint, tint, tint, tint, tint], null, 0, by, ['Permissive', 'PreserveFolds', 'Sparse']);
    const [was, is] = [areas(left), areas(got)];
    const whole = new Map<number, number>();
    was.forEach((s, i) => whole.set(partOf[i], (whole.get(partOf[i]) ?? 0) + s));
    const torn = new Set<number>();
    const [sum, lost] = [new Float64Array(tints.size), new Float64Array(tints.size)];
    was.forEach((s, i) => {
      const d = Math.abs(is[i] - s);
      sum[tintOf[i]] += s;
      lost[tintOf[i]] += d;
      if (d > (KEEP.spot * dot) ** 2 && d > KEEP.share * s + 0.02 * whole.get(partOf[i])!) torn.add(partOf[i]);
    });
    was.forEach((s, i) => {
      const t = tintOf[i];
      if (lost[t] > (KEEP.blot * dot) ** 2 && lost[t] > KEEP.sum * sum[t] && Math.abs(is[i] - s) > KEEP.sum * s) torn.add(partOf[i]);
    });
    const pick = (l: Uint32Array, bad: boolean): Uint32Array => {
      const out: number[] = [];
      for (let i = 0; i < l.length; i += 3) if (torn.has(root(l[i])) === bad) out.push(l[i], l[i + 1], l[i + 2]);
      return Uint32Array.from(out);
    };
    done.push(pick(got, false));
    left = pick(left, true);
  }
  const out = new Uint32Array(done.reduce((s, l) => s + l.length, 0));
  let o = 0;
  for (const l of done) {
    out.set(l, o);
    o += l.length;
  }
  return out;
}
