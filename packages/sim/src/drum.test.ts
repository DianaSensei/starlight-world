import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, it } from 'vitest';
import { DRUM_AT, stick, strokes } from './drum';
import type { WorldEvent } from './events';
import { Game } from './game';
import { makeRng } from './math';
import { makeWorld } from './testkit';

describe('the festival drum', () => {
  it('plays every stroke once, however the time is cut into frames', () => {
    const all = strokes(1000, 1060);
    const cut = Array.from({ length: 3600 }, (_, i) => strokes(1000 + i / 60, 1000 + (i + 1) / 60)).flat();
    expect(all.length).toBeGreaterThan(150);
    expect(cut.length).toBe(all.length);
    expect(all.every((h, i) => !i || h.t > all[i - 1].t)).toBe(true);
  });
  it('has the stick on the skin at each stroke, and off it between two', () => {
    for (const h of strokes(500, 520)) {
      expect(stick(h.t + 1e-6, h.hand)).toBeLessThan(0.01);
      expect(stick(h.t - 0.07, h.hand)).toBeGreaterThan(0.5);
    }
  });
});

/** A town at this hour with beans at the drum. */
async function band(hour: number, n = 1): Promise<{ g: Game; hit: (who: number, late?: number, rim?: boolean, ear?: number) => Beat | undefined; wait: (s: number) => void }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.wish = { season: 1, kind: 'clear' };
  g.world.time = ((hour - 17.2 + 24) % 24) * 60 + 1440;
  for (let i = 1; i <= n; i++) g.world.addPlayer(i, `Đậu ${i}`, i).body.setTranslation({ x: DRUM_AT.x + (i % 2 ? 1.4 : -1.4), y: DRUM_AT.y - 0.5, z: DRUM_AT.z }, true);
  let got: Beat | undefined;
  const emit = g.world.emit.bind(g.world);
  g.world.emit = (e) => {
    if (e.t === 'beat') got = e;
    emit(e);
  };
  return {
    g,
    hit: (who, late = 0, rim = false, ear) => {
      got = undefined;
      g.command(who, { c: 'beat', rim, t: g.world.time - late, ear });
      return got;
    },
    wait: (s) => void (g.world.time += s),
  };
}
type Beat = Extract<WorldEvent, { t: 'beat' }>;

describe('drumming along', () => {
  it('a steady hand makes music, and a stumble only starts the chain again', async () => {
    const { g, hit, wait } = await band(10);
    for (let i = 1; i <= 10; i++) {
      expect(hit(1)?.band).toEqual([[1, i]]);
      wait(i % 3 ? 0.4 : 0.8);
    }
    wait(0.17);
    expect(hit(1)?.band).toEqual([[1, 1]]);
    expect(g.found).not.toContain('drum');
    for (let i = 2; i <= 20; i++) {
      wait(0.5);
      hit(1);
    }
    expect(g.found).toContain('drum');
    expect(g.found).not.toContain('drums');
  });
  it('a hand that is no clock keeps its chain, and one that hits anyhow does not', async () => {
    const { hit, wait } = await band(10);
    const rng = makeRng(7);
    const run = (pause: () => number): number => {
      wait(5);
      let best = 0;
      for (let i = 0; i < 60; i++) {
        best = Math.max(best, hit(1)?.band[0][1] ?? 0);
        wait(pause());
      }
      return best;
    };
    // Pauses of 0.4 s that are off by 8 in 100 most of the time, as by somebody who has never drummed.
    expect(run(() => 0.4 * (1 + 0.08 * (rng() + rng() + rng() + rng() - 2) * 1.73))).toBeGreaterThan(24);
    expect(run(() => 0.12 + rng() * 1.1)).toBeLessThan(12);
  });
  it('whoever follows Tí is in time however uneven the song is, and also when the news comes late', async () => {
    const { g, hit } = await band(18);
    const from = g.world.time;
    let n = 0;
    for (const h of strokes(from, from + 9)) {
      g.world.time = h.t + 0.45;
      n = hit(1, 0.45 - 0.04)?.band[0][1] ?? 0;
    }
    expect(n).toBeGreaterThan(25);
  });
  it('two who strike at once carry each other', async () => {
    const { g, hit, wait } = await band(10, 2);
    let last: Beat | undefined;
    for (const gap of [0.5, 0.3, 0.9, 0.35, 1, 0.42, 0.7, 0.3, 0.8, 0.5]) {
      wait(gap);
      hit(1);
      wait(0.05);
      last = hit(2);
    }
    expect(last?.band).toEqual([[2, 10], [1, 10]]);
    expect(g.found).toContain('drums');
  });
  it('two far apart on the wire who play by ear carry each other too', async () => {
    const { g, hit, wait } = await band(10, 2);
    let last: Beat | undefined;
    for (const gap of [0.5, 0.35, 0.9, 0.4, 1, 0.42, 0.7, 0.36, 0.8, 0.5]) {
      wait(gap);
      hit(1);
      wait(0.24);
      last = hit(2, 0, false, 1);
    }
    expect(last?.band).toEqual([[2, 10], [1, 10]]);
    expect(g.found).toContain('drums');
  });
  it('hands that hold something strike nothing', async () => {
    const { g, hit, wait } = await band(10);
    const p = g.world.players.get(1)!;
    p.carry = 7;
    expect(hit(1)).toBeUndefined();
    p.carry = 0;
    wait(1);
    expect(hit(1)?.band).toEqual([[1, 1]]);
  });
  it('nobody strikes it from afar, twice at once, or in the future', async () => {
    const { g, hit, wait } = await band(10);
    expect(hit(1, -50)?.band).toEqual([[1, 1]]);
    expect(hit(1)).toBeUndefined();
    wait(1);
    g.world.players.get(1)!.body.setTranslation({ x: DRUM_AT.x + 6, y: DRUM_AT.y, z: DRUM_AT.z }, true);
    expect(hit(1)).toBeUndefined();
  });
});
