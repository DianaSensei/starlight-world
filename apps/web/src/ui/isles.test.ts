import type { Mirror } from '@starlight/net';
import { LANES, LIGHTHOUSE, v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import type { Drive } from './gauge';
import { isleTags, lampTags } from './isles';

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

test('the lighthouse tells whoever stands by it what it wants, and nobody on its stairs or far away', () => {
  const m = (lit: boolean, run?: unknown): Mirror => ({ town: { orders: [], lamp: { w: 120, wh: 340, lit } }, run }) as unknown as Mirror;
  const at = (x: number, y: number, z: number, lit = false, run?: unknown): string[] => lampTags(m(lit, run), v3(LIGHTHOUSE.x + x, LIGHTHOUSE.y + y, LIGHTHOUSE.z + z)).map((t) => t.text);
  expect(at(0, 0.5, 6)).toEqual(['Hải đăng: đêm cần 200 W, đang có 120 W, pin còn 340 Wh']);
  expect(at(0, 0.5, 6, true)).toEqual(['Hải đăng: đang sáng, quanh chân đèn có 120 W']);
  expect(at(0, 5, 2)).toEqual([]);
  expect(at(0, 0, 40)).toEqual([]);
  expect(at(0, 0.5, 6, false, { race: 0, next: 1, t0: 0 })).toEqual([]);
});
