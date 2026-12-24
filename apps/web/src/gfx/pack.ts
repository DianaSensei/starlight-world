import type { Model } from './kit';
import type { Pause } from './pause';

/** One model of the file: name, size, step of its places in metres, how many corners, triangle corners and colours, and where it rests if it is a piece that moves: place, turn, length. */
interface Head {
  n: string;
  s: number;
  q: number;
  v: number;
  i: number;
  c: number;
  r?: number[][];
}

const unzip = (buf: ArrayBuffer): Promise<ArrayBuffer> => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

/** Reads the models written by `pack` in tools/art/kit.py, which tells how the numbers are laid out. `pause`: waited for after every model. */
export async function readKit(file: ArrayBuffer, pause?: Pause): Promise<Map<string, Model>> {
  // Some hosts unpack on the way, so the first bytes decide.
  const zipped = new Uint8Array(file, 0, 2);
  const buf = zipped[0] === 0x1f && zipped[1] === 0x8b ? await unzip(file) : file;
  const len = new DataView(buf).getUint32(0, true);
  const heads = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Head[];
  const sum = (k: 'v' | 'i' | 'c'): number => heads.reduce((s, h) => s + h[k], 0);
  const [V, I, C] = [sum('v'), sum('i'), sum('c')];
  let o = 4 + len;
  const plane = (n: number): Uint8Array => new Uint8Array(buf, (o += n) - n, n);
  const place = [0, 1, 2].map(() => [plane(V), plane(V)]);
  const turn = [plane(V), plane(V)];
  const which = [plane(V), plane(V)];
  const back = [plane(I), plane(I)];
  const table = Array.from({ length: 7 }, () => plane(C));
  if (o !== buf.byteLength) throw new Error('tệp mô hình không khớp với bản game');
  const light = Float32Array.from({ length: 256 }, (_, x) => Math.pow(x / 255, 2.2));
  // Where a step leads from `at`, on a circle of 65536.
  const go = (at: number, [lo, hi]: Uint8Array[], i: number): number => {
    const z = lo[i] | (hi[i] << 8);
    return ((at + ((z >>> 1) ^ -(z & 1))) << 16) >> 16;
  };
  const out = new Map<string, Model>();
  let [v0, i0, c0] = [0, 0, 0];
  for (const h of heads) {
    const pos = new Float32Array(h.v * 3);
    const nor = new Float32Array(h.v * 3);
    const col = new Float32Array(h.v * 3);
    const surf = new Float32Array(h.v * 4);
    const idx = new Uint16Array(h.i);
    const tint = new Uint8Array(h.c * 7);
    for (let k = 0; k < 7; k++) for (let i = 0, a = 0; i < h.c; i++) tint[i * 7 + k] = a = (a + table[k][c0 + i]) & 255;
    let [x, y, z, a, b, t, far] = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < h.v; i++) {
      const j = v0 + i;
      x = go(x, place[0], j);
      y = go(y, place[1], j);
      z = go(z, place[2], j);
      const k = i * 3;
      pos[k] = x * h.q;
      pos[k + 1] = y * h.q;
      pos[k + 2] = z * h.q;
      far = Math.max(far, pos[k] ** 2 + pos[k + 1] ** 2 + pos[k + 2] ** 2);
      a = ((a + turn[0][j]) << 24) >> 24;
      b = ((b + turn[1][j]) << 24) >> 24;
      // The square folded back into a ball.
      const up = 127 - Math.abs(a) - Math.abs(b);
      const nx = up < 0 ? (127 - Math.abs(b)) * (a >= 0 ? 1 : -1) : a;
      const nz = up < 0 ? (127 - Math.abs(a)) * (b >= 0 ? 1 : -1) : b;
      const l = 1 / Math.hypot(nx, up, nz);
      nor[k] = nx * l;
      nor[k + 1] = up * l;
      nor[k + 2] = nz * l;
      t = go(t, which, j);
      for (let c = 0; c < 4; c++) surf[i * 4 + c] = tint[t * 7 + c] / 255;
      for (let c = 0; c < 3; c++) col[k + c] = light[tint[t * 7 + 4 + c]];
    }
    let met = 0;
    for (let i = 0; i < h.i; i++) {
      const n = back[0][i0 + i] | (back[1][i0 + i] << 8);
      idx[i] = met - n;
      if (!n) met++;
    }
    // Front faces run the other way round in a right-handed scene.
    for (let i = 0; i < h.i; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    const rest = h.r?.map(([px, py, pz, qx, qy, qz, qw, long]) => ({ p: { x: px, y: py, z: pz }, q: { x: qx, y: qy, z: qz, w: qw }, long }));
    out.set(h.n, { name: h.n, pos, nor, col, surf, idx, size: h.s, reach: Math.sqrt(far), rest });
    v0 += h.v;
    i0 += h.i;
    c0 += h.c;
    await pause?.();
  }
  return out;
}
