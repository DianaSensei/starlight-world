import type { Mirror } from '@starlight/net';
import { expect, test } from 'vitest';
import { clock } from './race';

const m = (next: number, orders: unknown[], regulars: Record<string, unknown>): Mirror => ({ run: { race: 0, next, t0: 1 }, shown: 3, town: { orders, regulars } }) as unknown as Mirror;

test('the clock of a race is not shown to somebody at work who only came through its first ring', () => {
  expect(clock(m(1, [], {}))?.count).toBe('1/7');
  expect(clock(m(1, [{}], {}))).toBeNull();
  // On the way to a regular customer, past the top of the hill.
  expect(clock(m(1, [], { hill: { on: true } }))).toBeNull();
  expect(clock(m(1, [], { hill: { on: false } }))?.count).toBe('1/7');
  expect(clock(m(2, [], { hill: { on: true } }))?.count).toBe('2/7');
});
