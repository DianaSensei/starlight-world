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

/** The largest change of speed over the ground from one picture to the next, for legs that go that way and a guess that slides like that, m/s. */
function jolt(legs: [x: number, z: number], slides: [number, number][], n = 20): number {
  const s = new Soften();
  const by = v3(legs[0], 0, legs[1]);
  const at = v3();
  let [was, last, most] = [v3(), v3(), 0];
  for (let i = 0; i < slides.length * n; i++) {
    const [x, z] = slides[Math.floor(i / n)];
    at.x += x * STEP;
    at.z += z * STEP;
    const to = s.step({ ...at }, v3(), by, x !== by.x || z !== by.z, STEP);
    const go = v3((to.x - was.x) / STEP, 0, (to.z - was.z) / STEP);
    if (i > 1) most = Math.max(most, Math.hypot(go.x - last.x, go.z - last.z));
    [was, last] = [to, go];
  }
  return most;
}
test('one that slides along a cart and is all at once on its other side turns round softly, too', () => {
  expect(jolt([8, -4], [[8, -4], [8, -3], [8, 6]])).toBeLessThan(8);
});
test('past the end of a wall it runs off like legs do, not from one picture to the next', () => {
  expect(jolt([0, 7], [[0, 7], [0, 0], [0, 7]])).toBeLessThan(7.1);
  expect(jolt([0, 7], [[0, 0], [0, 7]])).toBeLessThan(2);
});
test('a picture that takes twice as long does not hold up one that walks on', () => {
  const s = new Soften();
  let [z, most] = [0, 0];
  for (let i = 0; i < 140; i++) {
    const dt = i === 110 ? STEP * 2 : STEP;
    z += 7 * dt;
    most = Math.max(most, Math.abs(s.step(v3(0, 0, z), v3(), v3(0, 0, 7), false, dt).z - z));
    if (i === 100) most = 0;
  }
  expect(most).toBeLessThan(0.01);
});
