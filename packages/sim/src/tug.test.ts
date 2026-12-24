import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from './game';
import { makeRng, v3 } from './math';
import type { Player } from './players';
import { DAY_SECONDS, fairOn, START_HOUR } from './terrain';
import { breath, heave, LINE, lineAt, placeOf, stepTug, takeTug, TUG_B, tugAt, tugSpot } from './tug';
import { DT } from './world';

beforeAll(() => RAPIER.init());

/** A game with beans at these places of the rope, just before it begins. */
function match(places: number[], g = new Game(RAPIER)): { g: Game; ps: Player[] } {
  for (const id of [...g.world.players.keys()]) g.world.removePlayer(id);
  g.world.tug = undefined;
  const ps = places.map((i, n) => {
    const p = g.world.addPlayer(n + 1, `Đậu ${n + 1}`, n);
    const s = tugSpot(i);
    p.body.setTranslation(v3(s.x, 3.7, s.z), true);
    return p;
  });
  for (const p of ps) expect(takeTug(g, p)).toBeUndefined();
  return { g, ps };
}
/** Only the rope runs, without the rest of the town. */
function run(g: Game, s: number, each?: (now: number) => void): void {
  for (let i = 0; i < s * 60 && !g.world.tug?.won; i++) {
    each?.(g.world.time);
    g.world.time += DT;
    g.world.tick++;
    stepTug(g, DT);
  }
}
/** Waits until nothing is called on either side, and nobody will call by themselves. */
function quiet(g: Game): void {
  const t = g.world.tug!;
  run(g, Math.max(0, t.from - g.world.time) + 0.1);
  t.gap = [99, 99];
  run(g, 3.5);
}
type Way = 'beat' | 'late' | 'mash' | 'idle';
/** How many of so many matches one bean wins with three of the folk against team `no`. */
function wins(g: Game, way: Way, no: number, of = 12): number {
  let won = 0;
  for (let seed = 1; seed <= of; seed++) {
    const r = makeRng(seed * 977 + 5);
    g.world.time = 1540 + seed * 3.7;
    const { ps } = match([4], g);
    g.world.tugRow = { n: no, t: g.world.time };
    const t = g.world.tug!;
    let plan = 0;
    let at = 0;
    run(g, 80, (now) => {
      if (way === 'mash' && now > at) {
        heave(g, ps[0], now);
        at = now + 0.2;
      }
      if (way !== 'beat' && way !== 'late') return;
      if (t.call[1] !== plan) at = (plan = t.call[1]) + (way === 'late' ? 0.2 : 0) + (r() + r() - 1) * 0.12;
      if (at && now >= at) {
        heave(g, ps[0], now);
        at = 0;
      }
    });
    won += Number(t.won?.side === 1);
  }
  return won / of;
}

describe('tug of war', () => {
  it('gives everybody a place at the rope, and the folk take the others', () => {
    const { g, ps } = match([5, 1]);
    const t = g.world.tug!;
    expect(t.at.map(Boolean)).toEqual([false, true, false, false, false, true, false, false]);
    expect(tugAt(t, g.world.time, 0, 0).places).toHaveLength(8);
    // Four on each side, all of them behind the cloth of their own side.
    for (let i = 0; i < 8; i++) {
      const { a, b } = fairOn(tugSpot(i).x, tugSpot(i).z);
      expect(Math.sign(a)).toBe(i < 4 ? -1 : 1);
      expect(Math.abs(b - TUG_B)).toBeLessThan(0.5);
    }
    // E once more lets go; with nobody left the rope lies there again.
    takeTug(g, ps[0]);
    expect(g.world.tug!.at.filter(Boolean)).toEqual([2]);
    takeTug(g, ps[1]);
    run(g, 0.1);
    expect(g.world.tug).toBeUndefined();
  });

  it('only moves when all of a side pull at the same moment', () => {
    const { g, ps } = match([4, 5, 6, 7, 0, 1, 2, 3]);
    const t = g.world.tug!;
    const pullAt = (who: Player[], apart: number): number => {
      const x = t.x;
      quiet(g);
      heave(g, ps[0], g.world.time);
      const at = t.call[1];
      run(g, 1.6, (now) => who.forEach((p, i) => now >= at + (i - 1.5) * apart && t.did[i + 4] !== at && heave(g, p, now)));
      return t.x - x;
    };
    expect(pullAt([ps[0]], 0)).toBe(0);
    expect(pullAt(ps.slice(0, 4), 0.27)).toBeLessThan(0.02);
    expect(pullAt(ps.slice(0, 4), 0)).toBeGreaterThan(0.1);
  });

  it('takes breath, and gives it back with a moment of rest', () => {
    const { g, ps } = match([4]);
    run(g, 6.1);
    const t = g.world.tug!;
    const b = (): number => breath(t, 4, g.world.time);
    run(g, 6, (now) => heave(g, ps[0], now));
    expect(b()).toBeLessThan(0.75);
    const before = b();
    run(g, 2);
    expect(b()).toBeGreaterThan(before + 0.15);
  });

  it('counts a key that was pressed in time but came late over a slow line', () => {
    const pull = (lag: number): number => {
      const { g, ps } = match([4]);
      const t = g.world.tug!;
      quiet(g);
      heave(g, ps[0], g.world.time);
      const at = t.call[1];
      run(g, 1.2, (now) => now >= at + lag && t.did[4] !== at && heave(g, ps[0], now - lag));
      expect(t.did[4]).toBe(at);
      return t.amp[4] * (t.till[4] - Math.max(at, at + lag));
    };
    const quick = pull(0);
    expect(pull(0.2)).toBeGreaterThan(quick * 0.9);
    expect(pull(0.2)).toBeLessThan(quick * 1.1);
  });

  it('is won by those who pull with the beat, not by those who hammer the key', () => {
    const g = new Game(RAPIER);
    const [beat, late, mash, idle] = (['beat', 'late', 'mash', 'idle'] as const).map((w) => wins(g, w, 1));
    expect(beat).toBeGreaterThan(0.75);
    expect(late).toBeLessThan(beat);
    expect(mash).toBeLessThan(0.2);
    expect(idle).toBeLessThan(0.2);
    // The last of the five teams is a hard one.
    expect(wins(g, 'beat', 4)).toBeLessThan(0.6);
  }, 30000);

  it('comes to an end by itself: after a while the marks close in on the cloth', () => {
    const { g } = match([4]);
    quiet(g);
    const t = g.world.tug!;
    // A little ahead is not enough at first.
    t.x = 0.8;
    run(g, 17);
    expect(t.won).toBeUndefined();
    expect(lineAt(t, t.from + 19)).toBe(LINE);
    run(g, 30);
    expect(t.won?.side).toBe(1);
    expect(t.won!.t - t.from).toBeLessThan(50);
  });

  it('is a slide on ice: the same heave takes the others further there', () => {
    const slide = (season: number): number => {
      const { g, ps } = match([4, 5, 6, 7, 0, 1, 2, 3]);
      g.world.wish = { season, kind: 'clear' };
      g.world.time = (2 * 24 + 16 - START_HOUR) * (DAY_SECONDS / 24);
      g.world.tug!.from = g.world.time + 1;
      quiet(g);
      heave(g, ps[0], g.world.time);
      const at = g.world.tug!.call[1];
      run(g, 2.2, (now) => ps.slice(0, 4).forEach((p, i) => now >= at && g.world.tug!.did[i + 4] !== at && heave(g, p, now)));
      return g.world.tug!.x;
    };
    const [clay, ice] = [slide(0), slide(3)];
    expect(clay).toBeGreaterThan(0.1);
    expect(ice).toBeGreaterThan(clay * 1.2);
  });

  it('throws the losers off their feet, counts wins in a row and pays once an evening', () => {
    const g = new Game(RAPIER);
    const { ps } = match([4], g);
    g.world.wish = { season: 0, kind: 'clear' };
    // Five in the afternoon of the spring festival.
    g.world.time = (24 + 17 - START_HOUR) * (DAY_SECONDS / 24);
    g.world.tug = undefined;
    const once = (): void => {
      const s = tugSpot(4);
      ps[0].body.setTranslation(v3(s.x, 3.7, s.z), true);
      expect(takeTug(g, ps[0])).toBeUndefined();
      run(g, 6.2);
      g.world.tug!.x = LINE - 0.001;
      g.world.tug!.v = 1;
      run(g, 1);
      expect(g.world.tug!.won?.side).toBe(1);
      // Everybody is free again, and no folk stand where the bean still is.
      expect(placeOf(g.world, 1)).toBe(-1);
      const over = (secs: number): void => {
        for (let i = 0; i < secs * 60; i++) {
          g.world.time += DT;
          stepTug(g, DT);
        }
      };
      over(1);
      expect(g.world.tug!.at.filter(Boolean)).toEqual([-1]);
      over(4);
      expect(g.world.tug).toBeUndefined();
    };
    // What the find itself brings does not count here.
    g.found.push('heave');
    const xu = g.xu;
    once();
    expect([g.world.tugRow?.n, g.stats.tug]).toEqual([1, 1]);
    expect(g.xu).toBe(xu + 10);
    // Against the same team there is nothing more to earn that evening, against the next one there is.
    g.world.tugRow = undefined;
    once();
    expect(g.xu).toBe(xu + 10);
    once();
    expect(g.xu).toBe(xu + 30);
  });
});
