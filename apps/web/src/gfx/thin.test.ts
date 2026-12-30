import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { Terrain } from '@starlight/sim';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, expect, test } from 'vitest';
import { landTiles } from './land';
import { readKit } from './pack';
import { HALF, OFF, stepFor } from './steps';
import { drift, heights, LIVELY, ready, thin, thinGround, type Triangles } from './thin';
import type { Answer, Ask } from './thin.worker';
import { Levels, Thinner } from './thinner';

beforeAll(() => ready);

test('the ground gives way by less than the eye can tell, and its squares still meet', () => {
  const squares = landTiles(new Terrain()).slice(0, -1);
  for (const [step, most] of [[0, 0.45], [3, 0.32], [7, 0.22]]) {
    let [was, is] = [0, 0];
    squares.forEach(({ pos, nor, idx }, n) => {
      const l = thinGround(pos, nor, idx, OFF[step]);
      was += idx.length;
      is += l.length;
      const w = Math.round(Math.max(...pos.filter((_, i) => i % 3 === 0)) - pos[0]) + 1;
      const kept = new Set(l);
      heights(pos, l, w).forEach((y, v) => {
        const rim = v < w || v >= pos.length / 3 - w || v % w === 0 || v % w === w - 1;
        const by = Math.abs(y - pos[v * 3 + 1]);
        if (!(by <= OFF[step] / HALF) || (rim && !kept.has(v))) throw new Error(`square ${n} at step ${step}: corner ${v} is ${by} m off`);
      });
    });
    expect(is / was, `step ${step}`).toBeLessThan(most);
  }
});

const kitOf = (): ReturnType<typeof readKit> => {
  const f = readFileSync(path.resolve(import.meta.dirname, '../../public/kit.bin'));
  return readKit(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer);
};

test('what the shader bends keeps all its corners', async () => {
  // Each of these is known to the shader by how rough it is.
  const code = ['material.ts', 'swim.ts'].map((f) => readFileSync(path.join(import.meta.dirname, f), 'utf8')).join('\n');
  const bends = ['WAVE', 'DRIFT', 'SWIM'].flatMap((n) => [...new RegExp(`const ${n} = \`([^\`]*)\``).exec(code)![1].matchAll(/kSurf\.x-(\.\d+)/g)].map((m) => Number(m[1])));
  expect(new Set(bends)).toEqual(new Set([...LIVELY, 0.785]));
  const kit = await kitOf();
  let seen = 0;
  for (const [name, m] of kit) {
    if (!/^(r_fish1|t_flag|c_fish_ngu)$/.test(name)) continue;
    const alive = (l: Triangles): string => Array.from({ length: l.length / 3 }, (_, t) => [...l.slice(t * 3, t * 3 + 3)]).filter((t) => t.every((v) => LIVELY.some((x) => Math.abs(m.surf[v * 4] - x) < 0.006))).map((t) => t.sort((a, b) => a - b).join()).sort().join(' ');
    expect(alive(thin(m, m.idx, OFF[4])), name).toBe(alive(m.idx));
    if (alive(m.idx)) seen++;
  }
  expect(seen).toBe(2);
});

test('weed gets lighter and still bends with the current', async () => {
  // The two waves of the shader, as `drift` knows them.
  expect(readFileSync(path.join(import.meta.dirname, 'material.ts'), 'utf8')).toMatch(/sin\(da-dy\*\.55\)\+\.3\*sin\(dt\*1\.7-dy\*1\.3\+.*\*dy\*\(\.075\+\.009\*dy\)/);
  const m = (await kitOf()).get('r_kelp')!;
  for (const [step, most] of [[1, 0.6], [4, 0.45], [6, 0.4]]) {
    const l = thin(m, m.idx, OFF[step]);
    expect(l.length / m.idx.length, `step ${step}`).toBeLessThan(most);
    // Between two corners it goes straight on, however the shader bends it: how far off is the middle?
    const y = (v: number): number => m.pos[v * 3 + 1];
    for (let t = 0; t < l.length; t += 3)
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]].map(([i, j]) => [l[t + i], l[t + j]])) {
        const [p, q, mid] = [drift(y(a)), drift(y(b)), drift((y(a) + y(b)) / 2)];
        const off = Math.max(...mid.map((v, k) => Math.abs(v - (p[k] + q[k]) / 2)));
        if (off > Math.max(OFF[step] * 1.5, 0.06)) throw new Error(`step ${step}: an edge from ${y(a).toFixed(2)} to ${y(b).toFixed(2)} m is ${off.toFixed(3)} m off`);
      }
  }
});

test('a mesh takes the lighter list once that is there, and the whole one as soon as the eye comes near', () => {
  const asks: Ask[] = [];
  const work = { postMessage: (a: Ask) => void asks.push(a), onmessage: null } as unknown as Worker;
  const answer = (idx: Triangles): void => work.onmessage!({ data: { id: asks.at(-1)!.id, idx } } as MessageEvent<Answer>);
  const thinner = new Thinner(work);
  const shape = { pos: new Float32Array(60 * 3).map((_, i) => i % 7), nor: new Float32Array(60 * 3), idx: Uint16Array.from({ length: 60 }, (_, i) => i) };
  const engine = new NullEngine();
  const mesh = new Mesh('m', new Scene(engine));
  const d = new VertexData();
  [d.positions, d.normals, d.indices] = [shape.pos, shape.nor, shape.idx];
  d.applyToMesh(mesh);
  const levels = new Levels(mesh, shape, mesh.subMeshes);
  const drawn = (): number[] => levels.now.flatMap((s) => [...mesh.getIndices()!.slice(s.indexStart, s.indexStart + s.indexCount)]);
  const dot = (step: number): number => OFF[0] * 1.5 ** step / HALF;
  const whole = [...shape.idx];

  expect(levels.fit(thinner, dot(-0.1))).toBe(false);
  expect(asks.length).toBe(0);
  // Just past the edge of a step it does not bother, a little later it asks, and shows all there is until the answer comes.
  expect(levels.fit(thinner, dot(1.05))).toBe(false);
  expect(asks.map((a) => a.off)).toEqual([OFF[0]]);
  answer(Uint16Array.from([0, 1, 2, 3, 4, 5]));
  expect(levels.fit(thinner, dot(1.05))).toBe(true);
  expect(drawn()).toEqual([0, 1, 2, 3, 4, 5]);
  expect(levels.fit(thinner, dot(1.2))).toBe(false);
  expect(drawn()).toEqual([0, 1, 2, 3, 4, 5]);
  answer(Uint16Array.from([6, 7, 8]));
  expect(levels.fit(thinner, dot(1.2))).toBe(true);
  expect(drawn()).toEqual([6, 7, 8]);
  // And back: at once, without another question.
  expect(levels.fit(thinner, dot(0.99))).toBe(true);
  expect(drawn()).toEqual([0, 1, 2, 3, 4, 5]);
  expect(levels.fit(thinner, dot(-0.01))).toBe(true);
  expect(drawn()).toEqual(whole);
  expect(asks.length).toBe(2);
  // A list that is hardly shorter is not kept.
  levels.fit(thinner, dot(5.5));
  answer(shape.idx.slice(0, 57));
  levels.fit(thinner, dot(5.5));
  expect(drawn()).toEqual([6, 7, 8]);
  // Nor one that is longer than what does from nearer by: that one stays.
  levels.fit(thinner, dot(4.5));
  answer(shape.idx.slice(0, 30));
  levels.fit(thinner, dot(1.2));
  levels.fit(thinner, dot(4.5));
  expect(drawn()).toEqual([6, 7, 8]);
  // Every other mesh of the same model finds the answers.
  const n = asks.length;
  expect(thinner.get(shape, 1)).toEqual(Uint16Array.from([6, 7, 8]));
  expect(asks.length).toBe(n);
  expect(stepFor(0)).toBeLessThan(0);
  expect(stepFor(1e9)).toBe(OFF.length - 1);
  engine.dispose();
});
