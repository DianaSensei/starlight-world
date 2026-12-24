import { expect, test } from 'vitest';
import { SKY, type Vec } from '@starlight/sim';
import { hangings, islandShape } from './isle';

test('the island in the sky fills what one stands on and bumps into, and hangs together', () => {
  const { pos, nor, idx } = islandShape();
  expect(idx.length / 3).toBeLessThan(32000);
  expect(nor.every(Number.isFinite) && pos.every(Number.isFinite)).toBe(true);
  // A drum of 6 m under the lawn is solid: rock neither stands out of it far nor lies deep inside.
  const out = new Array<number>(72).fill(0);
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i] - SKY.x, pos[i + 1] - SKY.h, pos[i + 2] - SKY.z];
    const r = Math.hypot(x, z);
    expect(y).toBeLessThan(0.001);
    if (y > -5.8) expect(r).toBeLessThan(SKY.r + 0.7);
    if (y > -1 && y < -0.6) out[Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 71.99)] = Math.max(out[Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 71.99)], r);
  }
  expect(Math.min(...out)).toBeGreaterThan(SKY.r - 0.8);
});

test('curtains and ferns hang on the rock, away from the two streams', () => {
  const at: Vec[] = [];
  hangings((kind, p, _q, size) => {
    expect(size).toBeGreaterThan(0.4);
    if (kind !== 'moss' && kind !== 'bare') at.push(p);
  });
  expect(at.length).toBeGreaterThan(60);
  expect(at.length).toBeLessThan(260);
  for (const p of at) {
    expect(Math.hypot(p.x - SKY.x, p.z - SKY.z)).toBeLessThan(SKY.r + 0.9);
    if (p.y > SKY.h - 2) expect(Math.abs(p.z - SKY.z)).toBeGreaterThan(2.6);
  }
});
