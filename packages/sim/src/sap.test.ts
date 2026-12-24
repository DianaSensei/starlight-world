import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, it } from 'vitest';
import { Game } from './game';
import { v3 } from './math';
import { PLAYER_STAND, type Player } from './players';
import { CLAP, clapAt, COMING, dancerAt, FIRST, OPEN, PAIRS, PITCH, SONG, WAY } from './sap';
import { DAY_SECONDS, FAIR, fairAt, fairOn, START_HOUR } from './terrain';
import { makeWorld } from './testkit';

/** Autumn by day, when no festival brings people to the poles; and the hour of the spring festival. */
const QUIET = (2 * 24 + 11 - START_HOUR) * (DAY_SECONDS / 24);
const SPRING = (24 + 17 - START_HOUR) * (DAY_SECONDS / 24);

async function town(time = QUIET, season = 2): Promise<Game> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.time = time;
  g.world.wish = { season, kind: 'clear' };
  return g;
}
function bean(g: Game, id: number, a: number, b = 0): Player {
  const p = g.world.addPlayer(id, `Đậu ${id}`, 1);
  const at = fairAt(a, b);
  p.body.setTranslation(v3(at.x, FAIR.h + PLAYER_STAND + 0.05, at.z), true);
  return p;
}
/** Walks towards a place on the ground, `a` along the row, as keys and mouse would. */
function walk(p: Player, a: number, b = 0): void {
  const at = p.body.translation();
  const o = fairOn(at.x, at.z);
  const [da, db] = [a - o.a, (b - o.b) * 0.5];
  const l = Math.hypot(da, db);
  const k = l < 0.04 ? 0 : Math.min(1, l * 5) / l;
  Object.assign(p.input, { mx: (0.8 * da + 0.6 * db) * k, mz: (-0.6 * da + 0.8 * db) * k });
}
/** What the poles said to everybody during these seconds: pairs in a row, 0 when caught. */
function play(g: Game, secs: number, each: () => void): Map<number, number[]> {
  const said = new Map<number, number[]>();
  for (let i = 0; i < secs * 60; i++) {
    each();
    g.tick();
    for (const e of g.world.events) if (e.t === 'sap') said.set(e.who, [...(said.get(e.who) ?? []), e.n]);
    g.world.events.length = 0;
  }
  return said;
}
/** Dances to what it hears, `late` seconds behind it: in on the first beat, out before the third, up the row and back. */
function dance(g: Game, p: Player, late: number, b = 0, jump = false): void {
  const { sap } = g.world;
  const c = clapAt(sap ? g.world.time - sap.at - late : -1);
  if (c.n < 0) return walk(p, FIRST - 0.85, b);
  const m = c.n % (PAIRS * 2);
  const back = m >= PAIRS;
  const lane = back ? PAIRS * 2 - 1 - m : m;
  walk(p, FIRST + (c.u < 0.42 ? lane : lane + (back ? -0.5 : 0.5)) * PITCH, b);
  p.input.jump = jump && (c.u < 0.06 || (c.u > 0.42 && c.u < 0.48));
}

describe('the poles', () => {
  it('lie open on the first two beats and meet on the third, for a whole song', () => {
    for (let s = 0; s < 80; s += 0.01) {
      const c = clapAt(s);
      if (c.u < CLAP - 0.1) expect(c.gap).toBe(OPEN);
      if (c.u > CLAP && c.u < 0.9) expect(c.gap).toBeLessThan(0.06);
    }
    // The quick part ends the song, then it begins again.
    expect([clapAt(1).long, clapAt(30).long, clapAt(38.5).long]).toEqual([1.5, 1.2, 1.5]);
    expect(clapAt(38.41).n).toBe(SONG);
  });
  it('never catch the one who shows the dance', () => {
    for (const no of [0, 1])
      for (let s = 0; s < 60; s += 0.02) {
        const { p, hop } = dancerAt(s, no);
        const place = (fairOn(p.x, p.z).a - FIRST) / PITCH;
        const off = Math.abs(place - Math.round(place)) * PITCH;
        const inside = Math.round(place) >= 0 && Math.round(place) < PAIRS && off < 0.3 && hop < 0.05;
        if (inside) expect(clapAt(s).gap, `${no} at ${s.toFixed(2)}`).toBeGreaterThan(OPEN * 0.8);
      }
  });
});

describe('a pole dance', () => {
  it('begins when a bean steps in and ends when nobody is left', async () => {
    const g = await town();
    play(g, 1, () => {});
    expect(g.world.sap).toBeUndefined();
    const p = bean(g, 1, FIRST - 0.85);
    play(g, 0.5, () => {});
    expect(g.world.sap?.at).toBeGreaterThan(g.world.time);
    expect(g.state().sap).toBe(g.world.sap?.at);
    p.body.setTranslation(v3(20, 4, 40), true);
    play(g, 8, () => {});
    expect(g.world.sap).toBeDefined();
    play(g, 2, () => {});
    expect(g.world.sap).toBeUndefined();
    expect(g.state().sap).toBeUndefined();
  });
  it.each([[0, false], [0.25, false], [0.1, true]] as const)('counts every pair of a dancer %d s late (jumps: %s)', async (late, jump) => {
    const g = await town();
    const p = bean(g, 1, FIRST - 0.85);
    const said = play(g, 16, () => dance(g, p, late, 0, jump)).get(1) ?? [];
    expect(said.slice(0, WAY)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(said).not.toContain(0);
    expect(g.found).toContain('sap');
    expect(g.found).not.toContain('sap2');
  });
  it.each([[0.33, 0, 0.13], [0.1, 0, 0.06], [0.1, 0, 0.19], [0.33, 1, 0.13], [0.2, 1, 0.08]])('is one tap for one step, with keys that arrive %d s late; a wrong step (%d) costs no more than one fall; held for %d s', async (late, wrong, held) => {
    const g = await town();
    const p = bean(g, 1, FIRST - 0.85 + (wrong * PITCH) / 2);
    // In on the first beat, out on the second, eyes shut: nothing is corrected on the way.
    const tap = (): void => {
      const { sap, time } = g.world;
      const c = clapAt(sap ? time - sap.at - late : -1);
      const m = c.n % (PAIRS * 2);
      const on = c.n >= 0 && [0, 1 / 3].some((u) => c.u >= u && (c.u - u) * c.long < held);
      const k = m >= PAIRS ? -1 : 1;
      Object.assign(p.input, on ? { mx: 0.8 * k, mz: -0.6 * k } : { mx: 0, mz: 0 });
    };
    const said = play(g, COMING + 40, tap).get(1) ?? [];
    expect(said.filter((n) => !n).length).toBe(wrong);
    expect(said.length).toBeGreaterThan(SONG * 0.8);
  });
  it('knows who dances the whole song, and keeps the record', async () => {
    const g = await town();
    const p = bean(g, 1, FIRST - 0.85);
    play(g, COMING + 48, () => dance(g, p, 0.1));
    expect(g.found).toContain('sap3');
    play(g, 8, () => walk(p, FIRST - 4));
    expect(g.stats.sap).toBeGreaterThanOrEqual(SONG);
  });
  it('keeps the record of a dancer who runs far away at once', async () => {
    const g = await town();
    const p = bean(g, 1, FIRST - 0.85);
    play(g, 16, () => dance(g, p, 0.1));
    const n = g.world.sap!.dancers.get(1)!.n;
    expect(n).toBeGreaterThan(WAY);
    p.body.setTranslation(v3(FAIR.x - 30, 4, FAIR.z + 40), true);
    play(g, 0.3, () => {});
    expect(g.stats.sap).toBe(n);
    expect(g.world.sap?.dancers.size).toBe(0);
  });
  it('sees two who dance together', async () => {
    const g = await town();
    const [p, q] = [bean(g, 1, FIRST - 0.85, -0.8), bean(g, 2, FIRST - 0.85, 0.8)];
    play(g, 16, () => {
      dance(g, p, 0.05, -0.8);
      dance(g, q, 0.15, 0.8);
    });
    expect(g.found).toContain('sap2');
  });
  it('throws out whoever stands between the poles, and running through is no dance', async () => {
    const g = await town();
    const p = bean(g, 1, FIRST);
    let top = 0;
    const said = play(g, 9, () => (top = Math.max(top, p.body.translation().y - FAIR.h - PLAYER_STAND))).get(1);
    // Once: it lands in the gap between two pairs, where nothing hits it.
    expect(said).toEqual([0]);
    expect(top).toBeGreaterThan(0.3);
    expect(Math.abs((fairOn(p.body.translation().x, p.body.translation().z).a - FIRST) / PITCH)).toBeCloseTo(0.5, 0);
    let longest = 0;
    let caught = 0;
    for (let k = 0; k < 8; k++) {
      const h = await town();
      const r = bean(h, 1, FIRST - 0.9);
      play(h, COMING + 1 + k * 0.19, () => {});
      for (const n of play(h, 2.5, () => walk(r, 4)).get(1) ?? []) n ? (longest = Math.max(longest, n)) : caught++;
    }
    expect(caught).toBeGreaterThan(2);
    expect(longest).toBeLessThan(4);
  });
  it('goes on all through a spring festival, which pays a good dancer once', async () => {
    const g = await town(SPRING, 0);
    play(g, 12, () => {});
    expect(g.world.sap).toBeDefined();
    const p = bean(g, 1, FIRST - 0.85);
    const before = g.xu;
    // Joins at the next way up.
    const turn = (): boolean => clapAt(g.world.time - g.world.sap!.at).n % (PAIRS * 2) === 0;
    let joined = false;
    const step = (): void => {
      joined ||= turn();
      if (joined) dance(g, p, 0.1);
    };
    play(g, 60, step);
    const paid = g.xu - before;
    expect(paid).toBeGreaterThanOrEqual(20);
    const mid = g.xu;
    play(g, 30, step);
    expect(g.xu - mid).toBeLessThan(20);
  });
});
