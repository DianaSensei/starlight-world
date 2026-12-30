import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import type { Model } from '../gfx/kit';
import { TWIN } from '../gfx/land';
import { readKit } from '../gfx/pack';
import { HALF, OFF } from '../gfx/steps';
import { ready, thin } from '../gfx/thin';
import { spanOf } from './batches';

type V = readonly [number, number, number];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const SUN: V = [0.45, 0.8, 0.4];
/** Paint of a machine, where a model takes it, and what stands behind most things. */
const PAINT = [0.62, 0.12, 0.1];
const GROUND = [0.42, 0.55, 0.35];
/** From all round, and from above. */
const SIDES = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k): [V, V, V] => {
  const [a, up] = [k * 0.785 + 0.2, k === 8 ? 1.35 : 0.22];
  const z: V = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)];
  const x: V = [Math.cos(a), 0, -Math.sin(a)];
  return [x, [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], z];
});
/** Dots of a spot, which is as small as anything that catches the eye. */
const SPOT = 6;

/** Colours of a model seen along `z`, `n` by `n` dots of a picture that is `half` metres wide on both sides of `mid`, and how much of each dot it covers. */
function picture(m: Model, [x, y, z]: readonly [V, V, V], mid: V, half: number, n: number): Float32Array {
  const out = new Float32Array(n * n * 4);
  const deep = new Float32Array(n * n).fill(-1e9);
  const { pos, nor, col, surf, idx } = m;
  const count = pos.length / 3;
  const [cw, sw] = [col.length / count, surf.length / count];
  const at = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const p: V = [pos[i] - mid[0], pos[i + 1] - mid[1], pos[i + 2] - mid[2]];
    at.set([((dot(p, x) + half) * n) / (2 * half), ((dot(p, y) + half) * n) / (2 * half), dot(p, z)], i);
  }
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const [x0, y0, x1, y1, x2, y2] = [at[a * 3], at[a * 3 + 1], at[b * 3], at[b * 3 + 1], at[c * 3], at[c * 3 + 1]];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    const up = [0, 1, 2].map((q) => nor[a * 3 + q] + nor[b * 3 + q] + nor[c * 3 + q]) as unknown as V;
    // A face seen from behind is not drawn: through a hole in the front one looks out at the back.
    if (area > -1e-9) continue;
    const l = Math.hypot(...up) || 1;
    const lit = 0.22 + 0.19 * (1 + up[1] / l) + 0.5 * Math.max(0, dot(up, SUN) / l);
    for (let j = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)); j <= Math.min(n - 1, Math.max(y0, y1, y2) - 0.5); j++) for (let i = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)); i <= Math.min(n - 1, Math.max(x0, x1, x2) - 0.5); i++) {
      const [fx, fy] = [i + 0.5 - x0, j + 0.5 - y0];
      const u = (fx * (y2 - y0) - (x2 - x0) * fy) / area;
      const v = ((x1 - x0) * fy - fx * (y1 - y0)) / area;
      const w = 1 - u - v;
      const o = j * n + i;
      const d = w * at[a * 3 + 2] + u * at[b * 3 + 2] + v * at[c * 3 + 2];
      if (u < -1e-6 || v < -1e-6 || w < -1e-6 || d <= deep[o]) continue;
      deep[o] = d;
      const dyed = Math.min(1, Math.max(0, w * surf[a * sw + sw - 1] + u * surf[b * sw + sw - 1] + v * surf[c * sw + sw - 1]));
      for (let q = 0; q < 3; q++) out[o * 4 + q] = Math.max(0, (w * col[a * cw + q] + u * col[b * cw + q] + v * col[c * cw + q]) * (1 + (PAINT[q] - 1) * dyed) * lit) ** (1 / 2.2);
      out[o * 4 + 3] = 1;
    }
  }
  return out;
}
/** On how many spots one sees a model give way to the next one, `near` metres away on a screen 1080 dots high, and how many there are; from the side that shows it most. */
function changes(fine: Model, a: Model, b: Model, near: number): { bad: number; all: number } {
  const [low, high] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
  fine.pos.forEach((p, i) => ([low[i % 3], high[i % 3]] = [Math.min(low[i % 3], p), Math.max(high[i % 3], p)]));
  const mid = low.map((l, i) => (l + high[i]) / 2) as unknown as V;
  const half = Math.hypot(...low.map((l, i) => high[i] - l)) * 0.51;
  const n = Math.min(260, Math.max(12, Math.round((2 * half * 1050) / near)));
  let most = { bad: 0, all: 1 };
  for (const side of SIDES) {
    const [p, q] = [picture(a, side, mid, half, n), picture(b, side, mid, half, n)];
    let [bad, all] = [0, 0];
    for (let j = 0; j < n; j += SPOT) for (let i = 0; i < n; i += SPOT) {
      const off = [0, 0, 0];
      let cover = 0;
      for (let y = j; y < Math.min(n, j + SPOT); y++) for (let x = i; x < Math.min(n, i + SPOT); x++) {
        const o = (y * n + x) * 4;
        cover += Math.max(p[o + 3], q[o + 3]);
        for (let k = 0; k < 3; k++) off[k] += (p[o + 3] ? p[o + k] : GROUND[k]) - (q[o + 3] ? q[o + k] : GROUND[k]);
      }
      all += cover / SPOT ** 2;
      if (off.reduce((s, d) => s + Math.abs(d), 0) / 3 / SPOT ** 2 > 0.1) bad++;
    }
    if (bad > most.bad) most = { bad, all };
  }
  return most;
}

const read = (name: string): Promise<Map<string, Model>> => {
  const f = readFileSync(path.resolve(import.meta.dirname, '../../public', name));
  return readKit(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer);
};

test.each([['the town', 'kit.bin', 80], ['its goods and papers', 'dress.bin', 100]])('nobody sees a thing of %s lose a part when its light model takes over', async (_, file, many) => {
  const kit = await read(file);
  const torn: string[] = [];
  let seen = 0;
  for (const [name, m] of kit) {
    if (!/^[tnd]_.*\.far$/.test(name)) continue;
    const { bad, all } = changes(kit.get(name.replaceAll('.far', ''))!, kit.get(name.slice(0, -4))!, m, spanOf(kit, name, m)[0]);
    seen++;
    if (bad > Math.max(5, all * 0.12)) torn.push(`${name}: ${bad} of ${all.toFixed(0)} spots`);
  }
  expect(seen).toBeGreaterThan(many);
  expect(torn).toEqual([]);
}, 60_000);

test('nor while the triangles of a thing get fewer and fewer', async () => {
  await ready;
  const torn: string[] = [];
  let [n, seen, was, is] = [0, 0, 0, 0];
  for (const file of ['kit.bin', 'dress.bin']) {
    const kit = await read(file);
    for (const [name, m] of kit) {
      // Faces, letters and thin boards right on top of something, and of all others now and then one.
      if (!/^(balloon\.bag\.far|sail\.cloth\.far|c_crate\.far|t_kitesao|t_sapmat|t_house)$/.test(name) && ++n % 9) continue;
      const [from, to] = spanOf(kit, name, m);
      const step = OFF.findIndex((off) => (off / HALF) * 1076 > from + 8);
      const near = (OFF[step] / HALF) * 1076;
      // What is a few dots wide there has no parts to lose.
      if (step < 0 || near > to || (m.reach ?? 1) < near * 0.004) continue;
      const idx = thin(m, m.idx, OFF[step]);
      const { bad, all } = changes(m, m, { ...m, idx } as Model, near);
      seen++;
      was += m.idx.length;
      is += idx.length;
      if (bad > Math.max(1, all * 0.12)) torn.push(`${name} from ${near.toFixed(0)} m: ${bad} of ${all.toFixed(0)} spots`);
    }
  }
  expect(seen).toBeGreaterThan(60);
  expect(torn).toEqual([]);
  expect(is / was).toBeLessThan(0.7);
}, 60_000);

test('plants keep their shape, their fullness and their colour from afar', async () => {
  const kit = await read('kit.bin');
  const torn: string[] = [];
  for (const [name, near] of Object.entries({ ...TWIN, p_blossom: 24, p_green: 24, p_bare: 24 })) {
    const [fine, light] = [kit.get(name)!, kit.get(`${name}2`)!];
    const { bad, all } = changes(fine, fine, light, near);
    // Leaves are thin and lie anyhow: some always fall into another spot.
    if (bad > all * 0.17) torn.push(`${name}: ${bad} of ${all.toFixed(0)} spots`);
  }
  expect(torn).toEqual([]);
}, 60_000);

test('nothing is drawn with its fine model alone when it has a light one: it would be gone from afar', async () => {
  const kits = await Promise.all(['kit.bin', 'dress.bin'].map(read));
  const gone: string[] = [];
  for (const dir of ['.', '../gfx'])
    for (const f of readdirSync(path.join(import.meta.dirname, dir)).filter((n) => n.endsWith('.ts') && !n.includes('.test.'))) {
      const code = readFileSync(path.join(import.meta.dirname, dir, f), 'utf8');
      const asked = [...code.matchAll(/\.get\('([\w.]+)'\)(?!!|\?)/g)].map((m) => m[1]);
      for (const n of asked) if (kits.some((k) => k.has(`${n}.far`))) gone.push(`${f}: ${n}`);
      // A name that is worked out can be any: only what goes through the levels itself, or names sparks and petals, asks for one so.
      if (!/^(seasons|reef|fx)\.ts$/.test(f)) gone.push(...[...code.matchAll(/\bb\.get\((?!')[^)]*\)\.(add|spots)/g)].map((m) => `${f}: ${m[0]}`));
    }
  // The claw of a crane on its picture is a mesh of its own.
  expect(gone).toEqual(['portrait.ts: rope.hook']);
});
