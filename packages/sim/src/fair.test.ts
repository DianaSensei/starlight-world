import { expect, test } from 'vitest';
import { CRAGS, cragR } from './crags';
import { FAIR_FROM, FAIR_TO, fairOf, type FairKind } from './fair';
import { DAY_SECONDS, FAIR, fairAt, fairOn, hourAt, inFair, resourceNodes, START_HOUR, Terrain } from './terrain';
import { BUILDINGS, DEPOTS, ZONES } from './town';
import { Ways } from './ways';

/** World time at an hour of a day; day 0 is the first evening. */
const when = (day: number, h: number): number => (day * 24 + h - START_HOUR) * (DAY_SECONDS / 24);

test('the festival ground is level, and nothing stands on it or in the way to it', () => {
  const t = new Terrain();
  for (let a = -FAIR.hx; a <= FAIR.hx; a += 0.5)
    for (let b = -FAIR.hz; b <= FAIR.hz; b += 0.5) {
      const p = fairAt(a, b);
      expect(t.at(p.x, p.z), `${a} ${b}`).toBeCloseTo(FAIR.h, 3);
    }
  const on = fairOn(fairAt(7, -3).x, fairAt(7, -3).z);
  expect([on.a, on.b]).toEqual([expect.closeTo(7, 6), expect.closeTo(-3, 6)]);
  const r = (b: { half?: readonly [number, number, number] }): number => (b.half ? Math.max(b.half[0], b.half[2]) : 0.3);
  // The way in from the square, between two stalls.
  const gate = (p: { x: number; z: number }, m: number): boolean => {
    const { a, b } = fairOn(p.x, p.z);
    return Math.abs(a + 1.5) < 2.5 + m && b > 0 && b < 17;
  };
  expect(BUILDINGS.filter((b) => b.y < 20 && (inFair(b.x, b.z, r(b)) || gate(b, r(b)))).map((b) => `${b.kind} ${b.x.toFixed(1)} ${b.z.toFixed(1)}`)).toEqual([]);
  expect(CRAGS.filter((c) => c.y < 20 && inFair(c.x, c.z, cragR(c)))).toEqual([]);
  const nodes = resourceNodes(t);
  expect(nodes.filter((n) => inFair(n.x, n.z, 0.6))).toEqual([]);
  expect([...Object.values(ZONES), ...Object.values(DEPOTS)].filter((z) => z.y < 20 && inFair(z.x, z.z, z.r))).toEqual([]);
  // Townsfolk find their way there.
  const ways = new Ways(t, nodes);
  for (const [a, b] of [[0, 0], [-11, 5], [11, 5], [-10, -5.5], [10, -5.5]]) expect(ways.free(fairAt(a, b).x, fairAt(a, b).z), `${a} ${b}`).toBe(true);
});

test('there is a festival every evening but the first, another one each season, unless the weather spoils it', () => {
  const seen: FairKind[] = [];
  for (let day = 1; day <= 12; day++) {
    let hours = 0;
    let was = 0;
    for (let h = 5; h < 29; h += 0.05) {
      const t = when(day, h);
      const f = fairOf(t);
      if (f?.on) {
        hours += 0.05;
        expect(f.up).toBe(1);
        expect(hourAt(t)).toBeGreaterThanOrEqual(FAIR_FROM - 0.01);
        expect(hourAt(t)).toBeLessThan(FAIR_TO);
        if (seen.length < day) seen.push(f.kind);
      }
      // Nothing jumps up or vanishes at once.
      if (h > 5.1) expect(Math.abs((f?.up ?? 0) - was)).toBeLessThan(0.05);
      was = f?.up ?? 0;
    }
    expect(hours, `day ${day}`).toBeGreaterThan(3);
  }
  expect(seen).toEqual([0, 1, 2].flatMap(() => ['sap', 'kite', 'lantern', 'ice']));
  expect(fairOf(when(0, 19))).toMatchObject({ kind: 'sap', on: false });
  expect(fairOf(when(1, 18), { kind: 'storm' })).toMatchObject({ on: false, off: true });
  expect(fairOf(when(1, 18), { season: 2, kind: 'clear' })).toMatchObject({ kind: 'lantern', on: true });
});
