import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { HEATS, REACTIONS } from './chem';
import { Game } from './game';
import { MAT_IDS, MATS, priceOf, put, times, type Bag, type MatId } from './materials';
import { COST, pays, PER_FUEL } from './shop';
import { makeWorld } from './testkit';

const keys = (b: Bag): MatId[] => Object.keys(b) as MatId[];
const back = (b: Bag): number => keys(b).reduce((n, m) => n + pays(m, b[m]!), 0);
/** Every way to run one load of the reactor or the stove, with what goes in and what comes out. */
const WAYS = REACTIONS.flatMap((r) => HEATS.filter((h) => h.t >= r.min && h.t <= r.max && !!r.electric === 'electric' in h).flatMap((h) => Array.from({ length: 10 }, (_, i) => {
  const into = times(r.in, i + 1);
  if ('fuel' in h) put(into, h.fuel, Math.ceil((i + 1) / PER_FUEL));
  return { name: `${i + 1} × ${r.id}, ${h.id}`, into, out: times(r.out, i + 1) };
})));

test('nothing made from bought goods sells for more than they cost', () => {
  for (const w of WAYS) expect(back(w.out), w.name).toBeLessThanOrEqual(priceOf(w.into));
});

test('not over several steps either, in whatever order', () => {
  // A purse full of goods is worth what `COST` says. Buying never adds to that, no batch does, and selling never brings more than it takes away.
  const worth = (b: Bag): number => keys(b).reduce((n, m) => n + COST[m] * b[m]!, 0);
  for (const w of WAYS) expect(worth(w.out), w.name).toBeLessThanOrEqual(worth(w.into) + 1e-6);
  for (const m of MAT_IDS) {
    expect(COST[m], m).toBeLessThanOrEqual(MATS[m].price);
    for (const n of [1, 2, 5, 10, 50, 999]) expect(pays(m, n), m).toBeLessThanOrEqual(COST[m] * n + 1e-5);
  }
});

test('raw goods and most of what is made still bring half their price', () => {
  for (const m of MAT_IDS) if (MATS[m].kind === 'raw') expect(pays(m, 10)).toBe(MATS[m].price * 5);
  for (const m of ['charcoal', 'iron', 'copper', 'candy', 'grilled', 'sauce', 'co2'] as const) expect(pays(m, 10)).toBe(MATS[m].price * 5);
  expect(pays('hydrogen', 1)).toBe(0);
});

test('splitting sea water with a charger and selling the hydrogen does not make a town rich', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.addPlayer(1, 'Đậu', 1);
  g.xu = 120;
  for (let i = 0; i < 100; i++) {
    g.command(1, { c: 'buy', mat: 'seawater', n: 20 });
    // The reactor gives one for two.
    g.bag.hydrogen = (g.bag.hydrogen ?? 0) + (g.bag.seawater ?? 0) / 2;
    delete g.bag.seawater;
    g.command(1, { c: 'sell', mat: 'hydrogen', n: 10 });
  }
  expect(g.xu).toBeLessThan(120);
});

test('what brings nothing is not taken', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.addPlayer(1, 'Đậu', 1);
  g.bag = { hydrogen: 1, iron: 3 };
  const xu = g.xu;
  g.command(1, { c: 'sell', mat: 'hydrogen', n: 1 });
  expect(g.bag.hydrogen).toBe(1);
  expect(g.notes.at(-1)?.text).toContain('Sạp');
  g.command(1, { c: 'sell', mat: 'iron', n: 5 });
  expect(g.xu).toBe(xu + 21);
  expect(g.bag.iron).toBeUndefined();
});
