import { expect, test } from 'vitest';
import { Track } from './mirror';

test('a thing that falls asleep and wakes again and again is remembered for a moment only', () => {
  const track = new Track();
  const kept = (): number => (track as unknown as { s: unknown[] }).s.length;
  // Every waking adds two poses at once: the one it slept in and the new one.
  for (let i = 0; i < 500; i++) track.push(i * 0.5, i, 0, 0, 0, 0, 0, 1, 0.05);
  expect(kept()).toBeLessThanOrEqual(10);
  // It still rests where it lay until just before it moves.
  track.read(498 * 0.5 + 0.2);
  expect(track.p.x).toBeCloseTo(498, 5);
  track.read(499 * 0.5);
  expect(track.p.x).toBeCloseTo(499, 5);
});
