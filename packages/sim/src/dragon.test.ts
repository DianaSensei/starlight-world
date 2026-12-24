import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, test } from 'vitest';
import { carpAt, COURT_AT, DISHES, dragonAt, ENOUGH, FRONT, goneAt, heading, hearken, LAP, LAP_LONG, LEAP, LONG, pearlAt, POND_OUT, REAR, RISING, risesAt, SEAT, sinceRoar, spine, STAY } from './dragon';
import type { Cause } from './bell';
import { Game } from './game';
import type { MatId } from './materials';
import { dist, v3, type Vec } from './math';
import type { Player } from './players';
import { loadGame, saveGame } from './save';
import { DAY_SECONDS, FAIR, hourAt, SKY, START_HOUR, Terrain } from './terrain';
import { makeWorld } from './testkit';

const at = (hour: number, day = 1): number => (day * 24 + hour - START_HOUR) * (DAY_SECONDS / 24);
const EVENING = at(18.5);

async function town(hour: number): Promise<Game> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.time = at(hour);
  g.sandbox = true;
  g.world.wish = { season: 0, kind: 'clear' };
  return g;
}
const put = (p: Player, to: Vec): void => {
  p.body.setTranslation(to, true);
  p.body.setLinvel(v3(), true);
};
const towards = (p: Player, to: Vec): void => {
  const q = p.body.translation();
  const l = Math.hypot(to.x - q.x, to.z - q.z) || 1;
  Object.assign(p.input, { mx: (to.x - q.x) / l, mz: (to.z - q.z) / l });
};
const still = (p: Player): void => void Object.assign(p.input, { mx: 0, mz: 0, jump: false });
/** Offers it to the carp, and gives the reason if they are not fed. */
function feed(g: Game, mat: MatId): string | undefined {
  g.notes = [];
  g.command(1, { c: 'feed', item: 0, mat });
  return g.notes.find((n) => n.kind === 'bad')?.text;
}
/** Sets a bean down on its back, `back` metres behind the nose. */
function seat(g: Game, p: Player, back: number): void {
  const f = dragonAt(g.dragon!, g.world.time)!;
  const s = spine(f.s - back, f.end);
  p.jumpLock = 0;
  p.flown = undefined;
  put(p, v3(s.x, s.y + 1.2, s.z));
  p.grounded = false;
}

describe('the way of the dragon', () => {
  test('rises in the evening and is gone before the morning, whenever the carp have had enough', () => {
    for (const h of [0.5, 3, 6, 12, 18, 19, 23]) {
      const t0 = risesAt(at(h));
      const up = hourAt(t0);
      expect(t0, `${h}`).toBeGreaterThan(at(h) + LEAP);
      expect(up >= 18.4 || up < 3.7, `${h} -> ${up}`).toBe(true);
      const down = hourAt(goneAt(t0));
      expect(down > 18.5 || down < 6.4, `gone at ${down}`).toBe(true);
      expect(dragonAt(t0, t0 + 1)).toBeDefined();
      expect(dragonAt(t0, goneAt(t0) + 1)).toBeUndefined();
    }
  });

  test('never jumps, and rests at the rim of the island and beside the festival ground', () => {
    const t0 = EVENING;
    let was = spine(dragonAt(t0, t0)!.s, 1e9);
    let top = 0;
    for (let t = 0.1; t < RISING + LAP * 2; t += 0.1) {
      const f = dragonAt(t0, t0 + t)!;
      const p = spine(f.s, f.end);
      top = Math.max(top, dist(p, was) / 0.1);
      was = p;
    }
    expect(top).toBeLessThan(14);
    const rest = (t: number): Vec => {
      const f = dragonAt(t0, t0 + t)!;
      expect(f.speed).toBeLessThan(0.05);
      return spine(f.s - LONG / 2, f.end);
    };
    const rim = rest(RISING + STAY / 2);
    expect(Math.abs(rim.y - SKY.h)).toBeLessThan(1);
    expect(Math.hypot(rim.x - SKY.x, rim.z - SKY.z)).toBeLessThan(23);
    const f = [...Array(LAP | 0).keys()].map((t) => dragonAt(t0, t0 + RISING + STAY + 5 + t)!).find((x) => Math.abs(x.s - COURT_AT) < 0.01)!;
    const court = spine(f.s - LONG / 2, f.end);
    expect(Math.hypot(court.x - FAIR.x, court.z - FAIR.z)).toBeLessThan(18);
  });

  test('its belly and whoever sits on it stay clear of land and sea all the way round', () => {
    const land = new Terrain();
    let low = 9;
    for (let s = 0; s < LAP_LONG; s += 0.5) {
      const p = spine(s, 1e9);
      // At its two stops it lies in the grass at the edge.
      if (Math.min(Math.abs(s - COURT_AT), s, LAP_LONG - s) < LONG + 3) continue;
      low = Math.min(low, p.y - Math.max(0, land.ground(p.x, p.y + 2, p.z)));
    }
    expect(low).toBeGreaterThan(0.6);
  });

  test('roars as it breaks out of the sea and before each start', () => {
    const calls: number[] = [];
    let was = 99;
    for (let t = 0; t < RISING + LAP * 2; t += 0.05) {
      const s = sinceRoar(EVENING, EVENING + t);
      if (s < was) calls.push(t);
      was = s;
    }
    expect(calls.length).toBe(5);
    for (const t of calls.slice(1)) {
      expect(dragonAt(EVENING, EVENING + t + 0.5)!.speed).toBeLessThan(0.1);
      expect(dragonAt(EVENING, EVENING + t + 2.5)!.speed).toBeGreaterThan(1);
    }
  });

  test('the golden carp leaps from its pond into the sea before that', () => {
    const first = carpAt(EVENING, EVENING - LEAP + 0.01)!.p;
    expect(Math.hypot(first.x - SKY.x - POND_OUT, first.y - SKY.h, first.z - SKY.z)).toBeLessThan(0.3);
    let was = first;
    for (let t = 0.02; t < LEAP - 0.01; t += 0.02) {
      const { p } = carpAt(EVENING, EVENING - LEAP + t)!;
      expect(dist(p, was)).toBeLessThan(0.8);
      was = p;
    }
    expect(Math.abs(was.y)).toBeLessThan(1.5);
    expect(carpAt(EVENING, EVENING + 0.1)).toBeUndefined();
  });
});

describe('feeding the carp', () => {
  test('five different dishes in a day, nothing twice and nothing they cannot eat', async () => {
    const g = await town(12);
    const p = g.world.addPlayer(1, 'Mai', 1);
    put(p, v3(SKY.x + POND_OUT, SKY.h + 0.7, SKY.z + 3.2));
    g.tick();
    expect(feed(g, 'rice')).toBeUndefined();
    expect(feed(g, 'rice')).toContain('rồi');
    expect(feed(g, 'soap')).toContain('không ăn');
    for (const m of ['beans', 'egg', 'candy'] as const) expect(feed(g, m)).toBeUndefined();
    expect(g.found).toContain('carp');
    expect(g.dragon).toBeUndefined();
    expect(feed(g, 'stew')).toBeUndefined();
    expect(hourAt(g.dragon!)).toBeCloseTo(18.5, 1);
    expect(feed(g, 'noodles')).toBeDefined();
  });

  test('what they had yesterday counts for nothing, and far from the pond nobody is fed', async () => {
    const g = await town(12);
    const p = g.world.addPlayer(1, 'Mai', 1);
    put(p, v3(SKY.x + POND_OUT, SKY.h + 0.7, SKY.z + 3.2));
    g.tick();
    for (const mat of DISHES.slice(0, ENOUGH - 1)) g.command(1, { c: 'feed', item: 0, mat });
    g.world.time += DAY_SECONDS;
    g.command(1, { c: 'feed', item: 0, mat: DISHES[ENOUGH - 1] });
    expect(g.dragon).toBeUndefined();
    put(p, v3(0, 5, 0));
    expect(feed(g, 'rice')).toContain('ao cá');
  });

  test('the bag pays for it, and the night is kept with the town', async () => {
    const g = await town(12);
    g.sandbox = false;
    const p = g.world.addPlayer(1, 'Mai', 1);
    put(p, v3(SKY.x - POND_OUT, SKY.h + 0.7, SKY.z + 3.2));
    g.tick();
    g.bag.rice = 0;
    expect(feed(g, 'rice')).toContain('Hết');
    for (const mat of DISHES.slice(0, ENOUGH)) {
      g.give({ [mat]: 1 });
      const had = g.bag[mat]!;
      expect(feed(g, mat)).toBeUndefined();
      expect(g.bag[mat] ?? 0).toBe(had - 1);
    }
    const again = await town(12);
    loadGame(again, JSON.parse(JSON.stringify(saveGame(g))) as ReturnType<typeof saveGame>);
    expect(again.dragon).toBe(g.dragon);
  });
});

describe('a bell', () => {
  const ring = (g: Game, how: Cause, note = 0, k = 0.9): void => {
    g.world.emit({ t: 'toll', c: 1, p: 1, note, k, at: v3(-47, 9, 30), how });
    hearken(g);
    g.world.events = [];
  };
  test('is answered once in a round, after a moment, with a roar and word of where the dragon is', async () => {
    const g = await town(20);
    g.dragon = g.world.time - RISING - STAY - 30;
    for (let i = 0; i < 12; i++) g.tick();
    ring(g, 'wind');
    ring(g, 'hum');
    ring(g, 'hand', 0, 0.1);
    expect(g.world.dragon!.answer).toBeUndefined();
    ring(g, 'hand', 7);
    expect(g.world.dragon!.answer, 'too small to be heard so far off').toBeUndefined();
    ring(g, 'rope');
    const { answer } = g.world.dragon!;
    expect(answer!.time - g.world.time).toBeGreaterThan(1);
    expect(answer!.time - g.world.time).toBeLessThan(2);
    expect(g.state().answer).toEqual(answer);
    g.notes = [];
    for (let i = 0; i < 150; i++) g.tick();
    expect(sinceRoar(g.dragon, g.world.time, answer)).toBeLessThan(1.6);
    expect(g.notes.filter((n) => n.text.includes('đáp tiếng chuông')).map((n) => n.text)).toEqual([expect.stringMatching(/ từ phía đông, cách chừng \d+ mét!$/)]);
    ring(g, 'hand');
    expect(g.world.dragon!.answer).toBe(answer);
    g.world.time += LAP;
    g.tick();
    ring(g, 'hand');
    expect(g.world.dragon!.answer).not.toBe(answer);
  });
  test('calls nobody while there is no dragon', async () => {
    const g = await town(12);
    expect(() => ring(g, 'hand')).not.toThrow();
    expect(g.state().answer).toBeUndefined();
  });
});

describe('on its back', () => {
  test('whoever walks up to it while it rests is carried round, and lands where the leap says', async () => {
    const g = await town(18.4);
    const w = g.world;
    const p = w.addPlayer(1, 'Mai', 1);
    g.dragon = w.time + 1;
    put(p, v3(SKY.x + 1, SKY.h + 0.7, SKY.z + 17));
    while (w.time < g.dragon + RISING + 2) g.tick();
    expect(g.found).toContain('dragon');
    for (let i = 0; i < 240 && !w.dragon!.riders.size; i++) {
      const f = dragonAt(g.dragon, w.time)!;
      towards(p, spine(f.s - 6, f.end));
      g.tick();
    }
    expect(w.dragon!.riders.size).toBe(1);
    still(p);
    const on = w.time;
    let off = 0;
    while (w.time < on + 40) {
      g.tick();
      const f = dragonAt(g.dragon, w.time)!;
      const s = spine(f.s - w.dragon!.riders.get(1)!.back, f.end);
      if (w.time > on + 2) off = Math.max(off, dist(p.body.translation(), v3(s.x, s.y + SEAT, s.z)));
    }
    expect(off).toBeLessThan(0.05);
    expect(g.found).toContain('wyrm');
    // Forward to the head, back to the tail.
    for (const [way, end] of [[1, FRONT], [-1, REAR]] as const) {
      for (let i = 0; i < 400; i++) {
        const f = dragonAt(g.dragon, w.time)!;
        const h = heading(f.s - w.dragon!.riders.get(1)!.back, f.end);
        Object.assign(p.input, { mx: h.x * way, mz: h.z * way });
        g.tick();
      }
      expect(w.dragon!.riders.get(1)!.back).toBeCloseTo(end, 1);
    }
    still(p);
    p.input.jump = true;
    g.tick();
    expect(w.dragon!.riders.size).toBe(0);
  }, 30000);

  test('whoever hauls or holds a rope lets go of it to get on', async () => {
    const g = await town(18.4);
    const w = g.world;
    const p = w.addPlayer(1, 'Mai', 1);
    g.dragon = w.time;
    while (w.time < g.dragon + RISING + 1) g.tick();
    p.haul = { item: 0 } as never;
    seat(g, p, 5);
    p.haul = { item: 0 } as never;
    g.notes = [];
    for (let i = 0; i < 12; i++) g.tick();
    expect(w.dragon!.riders.has(1)).toBe(true);
    expect(p.haul).toBeUndefined();
  });

  test('two keep a seat apart, and that is a discovery of its own', async () => {
    const g = await town(18.4);
    const w = g.world;
    g.dragon = w.time;
    const [a, b] = [w.addPlayer(1, 'Mai', 1), w.addPlayer(2, 'Tùng', 2)];
    while (w.time < g.dragon + RISING + 1) g.tick();
    seat(g, a, 4);
    seat(g, b, 6);
    for (let i = 0; i < 60 * 6; i++) {
      const f = dragonAt(g.dragon, w.time)!;
      const h = heading(f.s - 6, f.end);
      Object.assign(b.input, { mx: h.x, mz: h.z });
      g.tick();
    }
    const [x, y] = [1, 2].map((id) => w.dragon!.riders.get(id)!.back);
    expect(y - x).toBeGreaterThan(0.7);
    expect(y - x).toBeLessThan(0.95);
    expect(g.found).toContain('wyrm2');
  }, 30000);

  test('from its head the pearl is within a leap most of the time, once a night', async () => {
    const g = await town(18.4);
    const w = g.world;
    const p = w.addPlayer(1, 'Mai', 1);
    g.dragon = w.time;
    const t0 = g.dragon;
    let got = 0;
    let tries = 0;
    for (let t = RISING + STAY + 8; tries < 10; t += 8.3) {
      g.gem = false;
      const f = dragonAt(t0, t0 + t)!;
      if (f.speed < 6 || dragonAt(t0, t0 + t + 1.6)!.speed < 6) continue;
      tries++;
      w.time = t0 + t;
      still(p);
      seat(g, p, FRONT);
      for (let i = 0; i < 100; i++) {
        const e = dragonAt(t0, w.time)!;
        towards(p, pearlAt(e, w.time));
        p.input.jump = i > 35 && i < 42;
        g.tick();
      }
      if (g.gem) got++;
    }
    expect(got).toBeGreaterThanOrEqual(7);
    expect(g.found).toContain('gem');
    const { xu } = g;
    for (let i = 0; i < 60; i++) g.tick();
    expect(g.xu).toBe(xu);
  }, 30000);
});
