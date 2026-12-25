import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { cargoDef, girthOf, lengthOf, type FishKind } from './cargo';
import { BAITS, FISH, FISH_KINDS, hauntAt, lot, seaTemp, shoalAt, shoalsAt, SPECIES, staler, takers, waits, weighed, worth } from './fish';
import { Game } from './game';
import type { MatId } from './materials';
import { MAP, REEFS, START_HOUR, type Terrain } from './terrain';
import { climateAt } from './weather';

let t: Terrain;
beforeAll(async () => {
  await RAPIER.init();
  t = new Game(RAPIER).world.terrain;
});

const at = (h: number): number => ((h - START_HOUR + 24) % 24) * 60;
const reef = (id: string): [number, number] => {
  const r = REEFS.find((q) => q.id === id)!;
  return [r.x, r.z];
};
/** Share of each kind among all that would bite at a place, in percent, and the wait there. */
function odds([x, z]: readonly [number, number], hour: number, bait?: MatId, season = 1, lamp = 0): { of: (k: FishKind) => number; wait: number } {
  const c = climateAt(at(hour), { season, kind: 'clear' });
  const all = takers(hauntAt(t, x, z, at(hour), c, lamp), bait);
  const sum = all.reduce((s, [, n]) => s + n, 0);
  return { of: (k) => (100 * (all.find(([q]) => q === k)?.[1] ?? 0)) / sum, wait: waits(all) };
}
const HOME = [-72, 86] as const;
const SEA = [170, 0] as const;
const FROST = [-118, -34] as const;

describe('where fish are', () => {
  it('keeps the promise of every hint', () => {
    expect(odds(HOME, 12, 'rice').of('fish_nuc')).toBeGreaterThan(60);
    expect(odds(reef('coral'), 17, 'squid').of('fish_hong')).toBeGreaterThan(50);
    expect(odds(SEA, 11, 'fish', 2).of('fish_thu')).toBeGreaterThan(40);
    expect(odds(SEA, 17, 'fish').of('fish_ngu')).toBeGreaterThan(20);
    expect(odds(reef('wreck'), 22, 'fish').of('fish_mu')).toBeGreaterThan(50);
    expect(odds(reef('kelp'), 12, 'squid').of('fish_noc')).toBeGreaterThan(20);
    expect(odds(HOME, 23, undefined, 1, 0.9).of('fish_muc')).toBeGreaterThan(50);
    expect(odds(reef('vents'), 22, 'fish').of('fish_duoi')).toBeGreaterThan(35);
    expect(odds(SEA, 0, 'spark').of('fish_den')).toBeGreaterThan(40);
    expect(odds(FROST, 12, 'squid').of('fish_tuyet')).toBeGreaterThan(60);
    expect(odds(SEA, 12, 'rice').of('fish_chuon')).toBeGreaterThan(20);
  });

  it('hides them where they do not belong', () => {
    expect(odds(HOME, 12, undefined, 1, 0.9).of('fish_muc')).toBeLessThan(2);
    expect(odds(HOME, 23).of('fish_muc')).toBeLessThan(35);
    expect(odds(SEA, 12, 'spark').of('fish_den')).toBeLessThan(1);
    expect(odds(HOME, 12, 'squid').of('fish_tuyet')).toBeLessThan(2);
    expect(odds(HOME, 12, 'fish').of('fish_ngu')).toBeLessThan(5);
    // In winter the cod come as far as the home islands.
    expect(odds(HOME, 12, 'squid', 3).of('fish_tuyet')).toBeGreaterThan(20);
  });

  it('lets nobody wait too long, and rewards the right place', () => {
    for (const bait of [undefined, ...BAITS])
      for (const spot of [HOME, SEA, FROST, ...REEFS.map((r) => reef(r.id))])
        for (const h of [0, 6, 12, 18]) {
          const { wait } = odds(spot, h, bait);
          expect(wait).toBeGreaterThan(2);
          expect(wait).toBeLessThanOrEqual(15);
        }
    expect(odds(reef('coral'), 17, 'squid').wait).toBeLessThan(odds(reef('coral'), 17, 'chili').wait);
  });

  it('is cold round the ice, warm over the vents, and follows the year', () => {
    const [summer, winter] = [1, 3].map((season) => climateAt(0, { season, kind: 'clear' }));
    expect(seaTemp(...FROST, summer)).toBeLessThan(12);
    expect(seaTemp(...HOME, summer)).toBeGreaterThan(26);
    expect(seaTemp(...HOME, winter)).toBeLessThan(15);
    expect(seaTemp(...reef('vents'), winter)).toBeGreaterThan(28);
  });
});

describe('what fish are like', () => {
  it('has a page for everyone, and a sandal that is none of them', () => {
    expect(SPECIES).toHaveLength(FISH_KINDS.length - 1);
    for (const k of FISH_KINDS) {
      const { kg, hint, push } = FISH[k];
      expect(kg[0]).toBeLessThanOrEqual(kg[1]);
      expect(kg[1]).toBeLessThanOrEqual(kg[2]);
      expect(cargoDef(k).kg).toBeCloseTo(kg[1], 5);
      expect(hint.length).toBeGreaterThan(15);
      // Each can push harder than it weighs in water, which is nothing: but none is a motor boat.
      if (k !== 'fish_dep') expect(push[0] + push[1] * kg[2]).toBeLessThan(320);
    }
  });

  it('draws mostly ordinary ones, seldom giants', () => {
    for (const k of SPECIES) {
      const [small, usual, most] = FISH[k].kg;
      const all = Array.from({ length: 101 }, (_, i) => weighed(k, i / 100));
      expect(all[0]).toBeCloseTo(small, 5);
      expect(all[100]).toBeCloseTo(most, 5);
      for (let i = 1; i < all.length; i++) expect(all[i]).toBeGreaterThanOrEqual(all[i - 1]);
      expect(all.filter((kg) => kg <= usual).length).toBeGreaterThanOrEqual(60);
      expect(all.filter((kg) => kg > (usual + most) / 2).length).toBeLessThan(15);
      // Twice as long is eight times as heavy.
      const long = (kg: number): number => lengthOf({ kind: k, r: girthOf(k, kg) });
      expect(long(usual * 8) / long(usual)).toBeCloseTo(2, 1);
    }
  });

  it('is paid by weight, less for one that has gone off', () => {
    expect(worth('fish_ngu', 60)).toBeGreaterThan(worth('fish_ngu', 20) * 2.9);
    expect(worth('fish_thu', 5, 0)).toBeLessThan(worth('fish_thu', 5) * 0.4);
    expect(worth('fish_noc', 1)).toBe(0);
    expect(worth('wood', 1)).toBe(0);
  });

  it('keeps on ice', () => {
    const hours = (temp: number): number => 1 / staler(temp, 60);
    expect(hours(28)).toBeCloseTo(15, 0);
    expect(hours(2) / hours(28)).toBeGreaterThan(5);
    expect(hours(38)).toBeLessThan(hours(28) * 0.6);
  });

  it('draws lots fairly', () => {
    const all: [FishKind, number][] = [['fish_nuc', 3], ['fish_hong', 1]];
    const got = Array.from({ length: 400 }, (_, i) => lot(all, (i + 0.5) / 400));
    expect(got.filter((k) => k === 'fish_nuc')).toHaveLength(300);
    expect(lot([], 0.5)).toBeUndefined();
  });
});

describe('shoals', () => {
  it('swim over deep water, inside the map, and everybody works out the same ones', () => {
    for (let time = 0; time < 4 * 1440; time += 97) {
      const list = shoalsAt(t, time).map((s) => ({ ...s }));
      expect(list.length).toBeGreaterThan(3);
      for (const s of list) {
        expect(t.at(s.x, s.z), `${s.kind} at ${s.x.toFixed()},${s.z.toFixed()}`).toBeLessThan(-1.6);
        expect(s.x).toBeGreaterThan(MAP.x0);
        expect(s.x).toBeLessThan(MAP.x1);
        expect(s.k).toBeGreaterThanOrEqual(0);
        expect(s.k).toBeLessThanOrEqual(1);
      }
      shoalsAt(t, time + 5000);
      expect(shoalsAt(t, time)).toEqual(list);
    }
  });

  it('often come within a throw of the first two islands, and move without a jump', () => {
    let near = 0;
    let all = 0;
    for (let time = 0; time < 1440; time += 30) {
      const list = shoalsAt(t, time).map((s) => ({ ...s }));
      all++;
      if (list.some((s) => s.k > 0.5 && [[-72, 40, 40], [14, 36, 44]].some(([x, z, r]) => Math.hypot(s.x - x, s.z - z) < r + 24))) near++;
      for (const s of shoalsAt(t, time + 1)) {
        const was = list.find((q) => q.id === s.id);
        if (was) expect(Math.hypot(was.x - s.x, was.z - s.z)).toBeLessThan(1.2);
      }
    }
    expect(near / all).toBeGreaterThan(0.8);
  });

  it('bite as soon as the hook falls among them', () => {
    const s = shoalsAt(t, 300).find((q) => q.k > 0.9)!;
    expect(shoalAt(t, s.x, s.z, 300)?.id).toBe(s.id);
    expect(shoalAt(t, s.x + 40, s.z, 300)?.id).not.toBe(s.id);
    const h = hauntAt(t, s.x, s.z, 300, climateAt(300));
    expect(waits(takers(h, 'rice', 0, s.kind))).toBeLessThan(waits(takers(h, 'rice')) * 0.75);
  });
});
