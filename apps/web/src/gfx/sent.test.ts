import { expect, test } from 'vitest';
import { Sent } from './kit';

test('the card always ends up with the numbers it is meant to show, and is told nothing twice', () => {
  const s = new Sent();
  const a = Float32Array.from({ length: 64 }, (_, i) => i);
  const card = new Float32Array(64);
  let told = 0;
  const send = (n: number): void => {
    if (s.lacks(a, n)) {
      card.set(a.subarray(0, n));
      told++;
    }
    expect([...card.subarray(0, n)]).toEqual([...a.subarray(0, n)]);
  };
  s.all(a);
  card.set(a);
  send(64);
  expect(told).toBe(0);
  a[20] = 7;
  // What lies behind the end of the list does not matter until the list is longer again.
  send(16);
  expect(told).toBe(0);
  send(32);
  send(32);
  expect(told).toBe(1);
  // By chance, over and over: lists of any length, with a change here and there or none.
  let r = 1;
  const roll = (n: number): number => (r = (r * 48271) % 2147483647) % n;
  let same = 0;
  for (let i = 0; i < 3000; i++) {
    if (roll(3) === 0) a[roll(64)] = roll(5);
    const was = told;
    send(1 + roll(64));
    if (told === was) same++;
  }
  expect(same).toBeGreaterThan(1000);
});
