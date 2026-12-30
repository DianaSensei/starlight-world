import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { FOLKS } from '@starlight/sim';
import { SETS } from '../view/dress';
import { CLOAK, CLOTHES, PASSERS } from '../view/wear';
import { readKit } from './pack';

const load = (name: string): ArrayBuffer => {
  const f = readFileSync(path.resolve(import.meta.dirname, `../../public/${name}`));
  return f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer;
};
const bytes = load('kit.bin');

test.each([['kit.bin', 250], ['dress.bin', 40]] as const)('the shipped models of %s read back whole', async (name, least) => {
  const kit = await readKit(load(name));
  expect(kit.size).toBeGreaterThan(least);
  for (const m of kit.values()) {
    const n = m.pos.length / 3;
    let last = 0;
    for (const i of m.idx) last = Math.max(last, i);
    expect(m.idx.length % 3, m.name).toBe(0);
    // Every corner is used, and none is asked for that is not there.
    expect(last, m.name).toBe(n - 1);
    let far = 0;
    for (const x of m.pos) far = Math.max(far, Math.abs(x));
    expect(Math.abs(far - m.size), m.name).toBeLessThan(m.size / 30000 + 1e-4);
    let off = 0;
    for (let i = 0; i < n; i++) off = Math.max(off, Math.abs(Math.hypot(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]) - 1));
    expect(off, m.name).toBeLessThan(1e-5);
    expect([...m.col, ...m.surf].every((x) => x >= 0 && x <= 1), m.name).toBe(true);
    // Colour and paint are mixed at the corners. That is the same as at every pixel only where all three corners take equally much paint.
    let uneven = 0;
    for (let i = 0; i < m.idx.length; i += 3) if (m.surf[m.idx[i] * 4 + 3] !== m.surf[m.idx[i + 1] * 4 + 3] || m.surf[m.idx[i] * 4 + 3] !== m.surf[m.idx[i + 2] * 4 + 3]) uneven++;
    expect(uneven, m.name).toBe(0);
  }
});

test('a host that unpacks the file on the way changes nothing', async () => {
  const plain = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [a, b] = await Promise.all([readKit(bytes), readKit(plain)]);
  expect(a.has('b_face')).toBe(true);
  expect(b.get('b_face')).toEqual(a.get('b_face'));
  expect([...b.keys()]).toEqual([...a.keys()]);
});

test('a file from another version says so', async () => {
  const plain = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  await expect(readKit(plain.slice(0, -9))).rejects.toThrow();
});

test('everything in the town that is dressed up finds its models, and the light ones for eyes far away', async () => {
  const kit = await readKit(load('dress.bin'));
  for (const [name, n] of Object.values(SETS)) for (let i = 0; i < n; i++) for (const end of ['', '.far']) expect(kit.has(`${name}${i}${end}`), `${name}${i}${end}`).toBe(true);
});

test('everybody with a name wears something of their own, and all clothes have their models', async () => {
  const kit = await readKit(load('dress.bin'));
  expect(Object.keys(CLOTHES).sort()).toEqual(FOLKS.map((f) => f.name).sort());
  const looks = Object.values(CLOTHES).map((o) => o.map((g) => `${g.model}${g.dye?.join() ?? ''}`).join('+'));
  expect(new Set(looks).size).toBe(looks.length);
  for (const g of [...Object.values(CLOTHES), ...PASSERS, CLOAK].flat()) for (const end of ['', '.far']) expect(kit.has(g.model + end), g.model + end).toBe(true);
});

test('lets pictures through while it reads, and reads the same', async () => {
  let turns = 0;
  const bytes = load('dress.bin');
  const [slow, fast] = [await readKit(bytes, () => void turns++ as undefined), await readKit(load('dress.bin'))];
  expect(turns).toBe(slow.size);
  expect([...slow.keys()]).toEqual([...fast.keys()]);
});
