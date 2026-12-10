import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { oneScene } from './glb.js';

const read = (rel: string): ArrayBuffer => {
  const b = readFileSync(new URL(rel, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const jsonOf = (buf: ArrayBuffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, new DataView(buf).getUint32(12, true))));

describe('oneScene', () => {
  it('turns a pack with one scene per model into one scene with every model as a named root', () => {
    const src = read('../../../runtime/src/kay/nature.glb');
    const before = jsonOf(src);
    const out = oneScene(src);
    const j = jsonOf(out);
    expect(j.scenes).toHaveLength(1);
    expect(j.scenes[0].nodes).toHaveLength(before.scenes.length);
    const names = j.scenes[0].nodes.map((n: number) => j.nodes[n].name);
    expect(names).toEqual(before.scenes.map((s: { name: string }) => s.name));
  });

  it('keeps the binary chunk intact and the declared length right', () => {
    const src = read('../../../runtime/src/kay/nature.glb');
    const out = oneScene(src);
    const dv = new DataView(out);
    expect(dv.getUint32(0, true)).toBe(0x46546c67); // "glTF"
    expect(dv.getUint32(8, true)).toBe(out.byteLength);
    const jsonLen = dv.getUint32(12, true);
    expect(jsonLen % 4).toBe(0);
    const binLen = dv.getUint32(20 + jsonLen, true);
    expect(20 + jsonLen + 8 + binLen).toBe(out.byteLength);
    const srcDv = new DataView(src);
    const srcJson = srcDv.getUint32(12, true);
    expect(binLen).toBe(srcDv.getUint32(20 + srcJson, true));
  });

  it('leaves a single-scene file alone', () => {
    const src = read('../../../runtime/src/nature/tree_oak_a.glb');
    expect(oneScene(src)).toBe(src);
  });
});
