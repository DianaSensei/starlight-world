import { GROWTH, STRINGS } from '@starlight/sim';
import { expect, test } from 'vitest';
import type { Fx } from './fx';
import { GrowthView, stringKey } from './growth';

const fx = { add: () => {} } as unknown as Fx;
const nos = (pad: string, step: number): number[] => GROWTH.flatMap((g, i) => (g.pad === pad && g.step <= step ? [i] : []));

test('a town that is opened simply stands there; what comes later rises one after the other and lights up at the end', () => {
  const v = new GrowthView();
  const heard: number[] = [];
  let now = 0;
  v.onRise = () => void heard.push(now);
  const first = nos('village', 1);
  expect(v.step(first, fx, 0.016)).toBe(true);
  expect(heard).toEqual([]);
  // Nothing is laid out again as long as nothing happens.
  expect(v.step(first, fx, 0.016)).toBe(false);
  expect(v.lit).toEqual([]);

  const all = nos('village', 2);
  let laid = 0;
  for (; now < 6; now += 0.05) if (v.step(all, fx, 0.05)) laid++;
  const news = all.length - first.length;
  expect(heard).toHaveLength(news);
  for (let i = 1; i < news; i++) expect(heard[i] - heard[i - 1]).toBeGreaterThan(0.2);
  expect(laid).toBeLessThanOrEqual(news);
  // The two posts of that step stand, so their lanterns hang.
  expect(v.lit).toEqual(STRINGS.flatMap((s, i) => (all.includes(s.a) && all.includes(s.b) ? [stringKey(i)] : [])));
  expect(v.lit).toHaveLength(1);

  // Another town, without any of it: it is all gone at once.
  v.forget();
  expect(v.step([], fx, 0.016)).toBe(true);
  expect(v.lit).toEqual([]);
});
