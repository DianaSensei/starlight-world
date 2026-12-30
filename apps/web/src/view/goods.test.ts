import { cargoDef } from '@starlight/sim';
import { expect, test } from 'vitest';
import { heatOf } from './goods';

test('the band of a pot is blue once people would send it back, and warns before that', () => {
  const min = cargoDef('pho').min!;
  const [red, orange, blue] = [heatOf(cargoDef('pho').t0!), heatOf(min + 1), heatOf(min - 0.1)];
  expect(new Set([red, orange, blue]).size).toBe(3);
  expect(heatOf(min)).toBe(orange);
  expect(heatOf(20)).toBe(blue);
  expect(heatOf(100)).toBe(red);
});
