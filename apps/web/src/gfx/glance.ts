import type { Corners, Triangles } from './thin';

/** Once from above, and from all round a little higher than the thing. */
const SIDES = [0, 1, 2, 3, 4, 5, 6].map((k) => {
  const [turn, up] = k ? [k * 1.0472 + 0.2, 0.25] : [0.2, 1.35];
  const [s, c, t, d] = [Math.sin(turn), Math.cos(turn), Math.sin(up), Math.cos(up)];
  return [c, 0, -s, -s * t, d, -c * t, s * d, t, c * d] as const;
});
/** Side of such a picture, dots, at most. */
const MOST = 160;
/** Dots on each side of a spot and how much of its light may change, 0..1: an area may do so less than something as small as an eye. */
const SPOTS = [
  [5, 0.05],
  [2, 0.11],
] as const;
/** Paint of somebody's choice, where a model takes it. */
const PAINT = [0.79, 0.35, 0.32] as const;
/** What stands behind most things. */
const BACK = [0.65, 0.74, 0.59] as const;

/** Looks at a model from a few sides, on small pictures, and tells what is no longer the same with other triangles. */
export class Glance {
  private readonly n: number;
  private readonly at: Float32Array[];
  private readonly light: Float32Array;
  private readonly before: { rgb: Float32Array; part: Int32Array }[];
  private readonly deep: Float32Array;
  private readonly off: Uint8Array;

  /** `dot`: how wide a dot of the picture is there, m; `part`: which part of the model every corner belongs to. */
  constructor(m: Corners, private readonly whole: Triangles, dot: number, private readonly part: ArrayLike<number>) {
    const { pos, nor, col, surf } = m;
    const count = pos.length / 3;
    const [low, high] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
    for (let i = 0; i < pos.length; i++) {
      low[i % 3] = Math.min(low[i % 3], pos[i]);
      high[i % 3] = Math.max(high[i % 3], pos[i]);
    }
    const wide = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) * 1.02;
    const n = (this.n = Math.min(MOST, Math.ceil(wide / dot)));
    this.at = SIDES.map((s) => {
      const at = new Float32Array(count * 3);
      for (let v = 0; v < count * 3; v += 3) {
        const [x, y, z] = [pos[v] - (low[0] + high[0]) / 2, pos[v + 1] - (low[1] + high[1]) / 2, pos[v + 2] - (low[2] + high[2]) / 2];
        at[v] = (x * s[0] + y * s[1] + z * s[2]) * (n / wide) + n / 2;
        at[v + 1] = (x * s[3] + y * s[4] + z * s[5]) * (n / wide) + n / 2;
        at[v + 2] = x * s[6] + y * s[7] + z * s[8];
      }
      return at;
    });
    this.light = new Float32Array(count * 3);
    for (let v = 0; v < count; v++) {
      const lit = Math.sqrt(0.41 + 0.19 * nor[v * 3 + 1] + 0.5 * Math.max(0, nor[v * 3] * 0.45 + nor[v * 3 + 1] * 0.8 + nor[v * 3 + 2] * 0.4));
      for (let k = 0; k < 3; k++) this.light[v * 3 + k] = Math.sqrt(Math.max(0, col[v * 3 + k])) * (1 + (PAINT[k] - 1) * surf[v * 4 + 3]) * lit;
    }
    this.deep = new Float32Array(n * n);
    this.off = new Uint8Array(n * n);
    this.before = SIDES.map((_, k) => this.picture(k, whole));
  }

  /** Every dot `o` that every triangle covers which shows its face, with the shares its second and third corner have there. `t`: where in the list the triangle begins. */
  private cover(side: number, idx: Triangles, on: (o: number, t: number, u: number, w: number) => void): void {
    const { n } = this;
    const at = this.at[side];
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
      const [x0, y0] = [at[a], at[a + 1]];
      const [ux, uy, wx, wy] = [at[b] - x0, at[b + 1] - y0, at[c] - x0, at[c + 1] - y0];
      const area = ux * wy - wx * uy;
      if (area > -1e-6) continue;
      const [j0, j1] = [Math.max(0, Math.ceil(y0 + Math.min(0, uy, wy) - 0.5)), Math.min(n - 1, y0 + Math.max(0, uy, wy) - 0.5)];
      const [i0, i1] = [Math.max(0, Math.ceil(x0 + Math.min(0, ux, wx) - 0.5)), Math.min(n - 1, x0 + Math.max(0, ux, wx) - 0.5)];
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const [x, y] = [i + 0.5 - x0, j + 0.5 - y0];
          const u = (x * wy - wx * y) / area;
          const w = (ux * y - x * uy) / area;
          if (u >= -1e-6 && w >= -1e-6 && u + w <= 1.000001) on(j * n + i, t, u, w);
        }
    }
  }
  private picture(side: number, idx: Triangles): { rgb: Float32Array; part: Int32Array } {
    const { n, light, deep } = this;
    const at = this.at[side];
    const rgb = new Float32Array(n * n * 3);
    const part = new Int32Array(n * n).fill(-1);
    deep.fill(-1e9);
    for (let i = 0; i < n * n * 3; i++) rgb[i] = BACK[i % 3];
    this.cover(side, idx, (o, t, u, w) => {
      const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
      const d = at[a + 2] + u * (at[b + 2] - at[a + 2]) + w * (at[c + 2] - at[a + 2]);
      if (d <= deep[o]) return;
      deep[o] = d;
      part[o] = this.part[idx[t]];
      for (let k = 0; k < 3; k++) rgb[o * 3 + k] = light[a + k] + u * (light[b + k] - light[a + k]) + w * (light[c + k] - light[a + k]);
    });
    return { rgb, part };
  }

  /** Looks again with the triangles `idx`. Returns the parts of the model that were seen, or are now, where it looks different, and puts `mark` on the corners that made up those places before. */
  changed(idx: Triangles, marks: Uint8Array, mark: number): Set<number> {
    const { n } = this;
    const out = new Set<number>();
    this.before.forEach((was, side) => {
      const is = this.picture(side, idx);
      const seen = new Set<number>();
      this.off.fill(0);
      for (const [spot, most] of SPOTS)
        for (let y = 0; y < n; y += spot)
          for (let x = 0; x < n; x += spot) {
            const [to, down] = [Math.min(n, x + spot), Math.min(n, y + spot)];
            let [r, g, b] = [0, 0, 0];
            for (let j = y; j < down; j++)
              for (let o = j * n + x; o < j * n + to; o++) {
                r += was.rgb[o * 3] - is.rgb[o * 3];
                g += was.rgb[o * 3 + 1] - is.rgb[o * 3 + 1];
                b += was.rgb[o * 3 + 2] - is.rgb[o * 3 + 2];
              }
            if ((Math.abs(r) + Math.abs(g) + Math.abs(b)) / 3 < most * spot * spot) continue;
            for (let j = y; j < down; j++)
              for (let o = j * n + x; o < j * n + to; o++) {
                const by = Math.abs(was.rgb[o * 3] - is.rgb[o * 3]) + Math.abs(was.rgb[o * 3 + 1] - is.rgb[o * 3 + 1]) + Math.abs(was.rgb[o * 3 + 2] - is.rgb[o * 3 + 2]);
                if (by <= most * 3) continue;
                this.off[o] = 1;
                seen.add(was.part[o]).add(is.part[o]);
              }
          }
      seen.delete(-1);
      if (!seen.size) return;
      for (const p of seen) out.add(p);
      this.cover(side, this.whole, (o, t) => {
        if (this.off[o] && seen.has(this.part[this.whole[t]])) for (let k = 0; k < 3; k++) marks[this.whole[t + k]] |= mark;
      });
    });
    return out;
  }
}
