import { expect, test } from 'vitest';
import { Hand } from './hand';

/** A hand that goes 600 px a second, told `rate` times a second and shown `shows` times: how unevenly the view turns, and how late it is, ms. */
function even(rate: number, shows: number): { rough: number; plain: number; late: number } {
  const h = new Hand();
  const got: number[] = [];
  const raw: number[] = [];
  let told = 0;
  let late = 0;
  let sum = 0;
  let gone = 0;
  for (let i = 1; i < shows * 3; i++) {
    const t = (i * 1000) / shows;
    let now = 0;
    for (; told * (1000 / rate) + 1.3 <= t; told++) {
      h.push(told * (1000 / rate) + 1.3, 600 / rate, 0);
      now += 600 / rate;
    }
    gone += now;
    const { x } = h.take(t);
    sum += x;
    if (i < shows) continue;
    got.push(x);
    raw.push(now);
    late = Math.max(late, ((gone - sum) / 600) * 1000);
  }
  const off = (l: number[]): number => Math.max(...l.map((x) => Math.abs(x - 600 / shows))) / (600 / shows);
  return { rough: off(got), plain: off(raw), late };
}

test('a hand that goes evenly turns the view evenly, whatever clock the mouse has', () => {
  for (const rate of [90, 125, 250, 1000])
    for (const shows of [60, 120]) {
      const { rough, late } = even(rate, shows);
      expect(rough, `${rate} news a second, ${shows} pictures`).toBeLessThan(0.06);
      expect(late, `${rate}, ${shows}`).toBeLessThan(13);
    }
  // This is what it was like without: every now and then half as much again.
  expect(even(125, 60).plain).toBeGreaterThan(0.4);
  // A quick mouse is not made slow.
  expect(even(1000, 60).late).toBeLessThan(3);
});

test('nothing the hand did gets lost, and it all comes at once after a rest', () => {
  const h = new Hand();
  let sum = 0;
  let given = 0;
  let t = 0;
  for (let i = 0; i < 400; i++) {
    t += 3 + ((i * 7) % 11);
    if (i % 50 < 30) {
      const x = ((i * 13) % 29) - 9;
      h.push(t, x, 0);
      given += x;
    }
    if (i % 2) sum += h.take(t).x;
  }
  sum += h.take(t + 20).x;
  expect(sum).toBeCloseTo(given, 6);
  expect(h.take(t + 40)).toEqual({ x: 0, y: 0 });
  // The first move after a rest is seen in the very next picture.
  h.push(t + 5000, 7, 0);
  expect(h.take(t + 5016).x).toBe(7);
});
