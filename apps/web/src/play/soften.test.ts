import { v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import { Soften } from './soften';

const STEP = 1 / 60;
test('a cart that comes the other way pushes the bean back in the news, and the picture turns round softly', () => {
  for (const way of [1, -1]) {
    const s = new Soften();
    let [at, z, was, jolt] = [0, 0, 0, 0];
    for (let i = 0; i < 90; i++) {
      // It runs on into what stands in the way, and is thrown back at the same pace; or it slides along that, first to one side and then to the other.
      z += (i < 30 ? 7 : -7) * way * STEP;
      const to = s.step(v3(0, 0, z), v3(), v3(0, 0, 7 * way), i >= 20, STEP).z;
      const go = (to - at) / STEP;
      if (i > 1) jolt = Math.max(jolt, Math.abs(go - was));
      [at, was] = [to, go];
    }
    expect(jolt).toBeLessThan(10);
    expect(Math.abs(at - z)).toBeLessThan(0.1);
  }
});
