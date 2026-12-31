import { addScaled, GROWTH, v3 } from '@starlight/sim';
import { afterEach, expect, test } from 'vitest';
import { stands } from '../view/standing';
import { free, indoors } from './lane';

afterEach(() => stands([]));

test('the lens keeps out of what has come up on the islands, as soon as it is seen', () => {
  // It looks over a stall.
  const big = GROWTH.filter((b) => b.kind === 'hut' || b.kind === 'igloo');
  expect(big.length).toBeGreaterThan(2);
  for (const b of big) {
    const mid = v3(b.x, b.y + b.half![1], b.z);
    const out = v3(Math.sin(b.yaw), 0, Math.cos(b.yaw));
    const far = Math.max(b.half![0], b.half![2]) + 1;
    const [head, lens] = [addScaled(mid, out, far), addScaled(mid, out, -far)];
    stands([]);
    expect(indoors(mid), b.kind).toBe(false);
    expect(free([], head, lens), b.kind).toBe(1);
    stands([b]);
    expect(indoors(mid), b.kind).toBe(true);
    expect(free([], head, lens), b.kind).toBeLessThan(0.5);
  }
});
