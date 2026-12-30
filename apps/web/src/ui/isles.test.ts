import type { Mirror } from '@starlight/net';
import { LANES, v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import type { Drive } from './gauge';
import { isleTags } from './isles';

const boat = { con: { parts: [{ kind: 'float' }, { kind: 'prop' }, { kind: 'seat' }] } } as unknown as Drive;
const cart = { con: { parts: [{ kind: 'motor' }, { kind: 'seat' }] } } as unknown as Drive;
const town = (to: string[] = [], next?: number): Mirror => ({ town: { orders: to.map((t) => ({ to: t })) }, run: next ? { race: 0, next, t0: 0 } : undefined }) as unknown as Mirror;
const names = (m: Mirror, seat: Drive | null, x = 70, z = 46): string[] => isleTags(m, v3(x, 1, z), seat).map((t) => t.text.replace(/ \d+ m$/, ''));

test('whoever steers a boat sees where the islands lie, and nobody else does', () => {
  expect(names(town(), boat, 90, 20)).toEqual(['Bến Chợ', 'Làng Chài', 'Đảo Lửa', 'Đảo Băng']);
  expect(names(town(), cart)).toEqual([]);
  expect(names(town(), null)).toEqual([]);
  for (const t of isleTags(town(), v3(90, 1, 20), boat)) expect(t.text).toMatch(/ [1-9]\d+ m$/);
});

test('an island is not named twice, nor where somebody has just landed, nor all through a race', () => {
  expect(names(town(['forge']), boat, 90, 20)).toEqual(['Bến Chợ', 'Làng Chài', 'Đảo Băng']);
  for (const { road, name } of LANES) expect(names(town(), boat, road.at(-1)!.x, road.at(-1)!.z)).not.toContain(name);
  expect(names(town([], 2), boat, 90, 20)).toHaveLength(4);
  expect(names(town([], 3), boat, 90, 20)).toEqual([]);
});
