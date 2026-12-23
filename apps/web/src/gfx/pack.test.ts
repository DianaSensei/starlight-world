import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { readKit } from './pack';

const file = readFileSync(path.resolve(import.meta.dirname, '../../public/kit.bin'));
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);

test('the shipped models read back whole', async () => {
  const kit = await readKit(bytes);
  expect(kit.size).toBeGreaterThan(250);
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
