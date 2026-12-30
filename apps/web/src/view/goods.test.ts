import { cargoDef } from '@starlight/sim';
import { expect, test } from 'vitest';
import { OLD } from '../gfx/kit';
import { bandOf, creamOf } from './goods';

test('the band round a pot shows whether it will still be taken', () => {
  const { t0 = 0, min = 0 } = cargoDef('pho');
  const [red, orange, blue] = [t0, min + 1, min - 0.1].map((t) => bandOf('pho', t));
  expect(new Set([red, orange, blue]).size).toBe(3);
  expect([min, 20, 100].map((t) => bandOf('pho', t))).toEqual([orange, blue, red]);
});

test('a box of ice cream shows at a glance whether it is frozen, about to melt, or lost', () => {
  const { t0 = 0, max = 0 } = cargoDef('cream');
  const looks = [t0, max - 2, max + 0.1].map((t) => ({ band: bandOf('cream', t), ...creamOf(t) }));
  expect(new Set(looks.map((l) => l.band)).size).toBe(3);
  expect(looks.map((l) => l.ice > 0.9)).toEqual([true, false, false]);
  expect(looks.map((l) => l.run > 0)).toEqual([false, false, true]);
  // Where it is still taken there is some frost left, and nothing has run down.
  for (let t = t0; t <= max; t += 0.5) expect(creamOf(t).run).toBe(0);
  for (let t = t0; t < max - 1; t += 0.5) expect(creamOf(t).ice).toBeGreaterThan(0.05);
  // It gets less and less, never all at once, but for the moment it is lost.
  for (let t = -20; t < 20; t += 0.5) {
    expect(creamOf(t + 0.5).ice).toBeLessThanOrEqual(creamOf(t).ice);
    expect(creamOf(t + 0.5).run).toBeGreaterThanOrEqual(creamOf(t).run);
    expect(creamOf(t).ice - creamOf(t + 0.5).ice).toBeLessThan(0.06);
  }
});

test('other goods have no band', () => {
  for (const kind of ['crate', 'melon', 'heavy']) for (const t of [-20, 20, 90]) expect(bandOf(kind, t)).toBe(0);
});

test('no dirt of the years lies on ice, on cream or on paper wheels, but on what stands outside', () => {
  expect(['t_creamice', 't_creamrun', 't_creamrun.far', 't_whirl', 'c_cream'].filter((n) => OLD.test(n))).toEqual([]);
  expect(['t_whirlpole', 't_crates', 't_barrel', 'd_home0', 'd_gate1'].filter((n) => !OLD.test(n))).toEqual([]);
});
