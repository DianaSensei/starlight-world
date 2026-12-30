import type { Mirror } from '@starlight/net';
import { v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import { heatTags } from './heats';

interface Piece {
  kind?: string;
  temp?: number;
  x?: number;
  broken?: boolean;
}
const tags = (pieces: Piece[], carry = 0): ReturnType<typeof heatTags> => {
  const items = new Map(pieces.map(({ kind = 'cream', temp = -16, x = 0, broken = false }, i) => [i + 1, { id: i + 1, kind, temp, broken, track: { p: v3(x, 1, 0) } }]));
  return heatTags({ items, players: new Map([[1, { carry }]]) } as unknown as Mirror, v3(0, 1, 3));
};
const texts = (...a: Parameters<typeof tags>): string[] => tags(...a).map((t) => t.text);

test('two tubs side by side share a label in the middle, with the warmer of them on it', () => {
  const both = tags([{ temp: -17 }, { temp: -14.2, x: 1 }]);
  expect(both).toHaveLength(1);
  expect(both[0].text).toBe('2 × -14 °C');
  expect(both[0].p.x).toBeCloseTo(0.5);
  expect(texts([{ temp: -13 }, { temp: -17, x: 0.6 }, { temp: -15, x: 1.2 }])).toEqual(['3 × -13 °C']);
  // Of soup it is the colder one.
  expect(texts([{ kind: 'pho', temp: 92 }, { kind: 'pho', temp: 85, x: 1 }])).toEqual(['2 × 85 °C']);
});

test('pieces further apart, of another kind, in the arms or in danger keep a label of their own', () => {
  expect(texts([{}, { x: 2 }])).toHaveLength(2);
  expect(texts([{}, { kind: 'pho', temp: 90, x: 1 }])).toHaveLength(2);
  expect(texts([{}, { x: 1 }], 2)).toHaveLength(2);
  expect(tags([{}, { temp: 30, x: 1 }]).map((t) => t.cls)).toEqual(['', 'warn']);
  expect(texts([{ broken: true }])).toEqual(['Hỏng']);
  expect(texts([{ x: 20 }, { kind: 'crate' }])).toEqual([]);
});
