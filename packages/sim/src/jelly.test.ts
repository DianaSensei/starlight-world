import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Game } from './game';
import { jellyAt, JELLIES, RUNGS, STAIR } from './jelly';
import { v3 } from './math';
import type { Player } from './players';
import { makeWorld } from './testkit';

const FIRST = JELLIES - RUNGS;
/** A diver a little beside the lowest step of the stair. */
async function diver(off = v3(1.6, 0.3, 0)): Promise<{ g: Game; p: Player; tick: () => void }> {
  await makeWorld();
  const g = new Game(RAPIER);
  const p = g.world.addPlayer(1, 'Đậu', 1);
  const j = jellyAt(FIRST, g.world.time, () => -9)!;
  p.body.setTranslation(v3(j.p.x + off.x, j.p.y + off.y, j.p.z + off.z), true);
  p.dive = { under: true, air: 25, lung: 25, gasp: false };
  return { g, p, tick: () => g.tick() };
}
/** Swims at the first step, then lets the jellyfish do the rest. `keen`: presses jump so many ticks after it touched one. */
async function climb(off: { x: number; y: number; z: number }, keen: number, hold = false): Promise<{ row: number; top: number; keen: number; found: boolean; secs: number }> {
  const { g, p, tick } = await diver(off);
  let [row, top, secs, n] = [0, -9, 0, 0];
  let press = -9;
  for (let i = 0; i < 60 * 14; i++) {
    const at = p.body.translation();
    const [dx, dz] = [-off.x, -off.z];
    const l = Math.hypot(dx, dz) || 1;
    const go = row === 0 || hold;
    Object.assign(p.input, { mx: go ? dx / l : 0, mz: go ? dz / l : 0, yaw: Math.atan2(dx, dz), jump: i >= press && i < press + 5 });
    tick();
    for (const e of g.world.events) if (e.t === 'bounce') {
      if (keen && Math.floor(e.k ?? 0) > row) press = i + keen;
      row = Math.max(row, Math.floor(e.k ?? 0));
      if ((e.k ?? 0) % 1) n++;
    }
    g.world.events.length = 0;
    if (at.y > top) [top, secs] = [at.y, i / 60];
  }
  return { row, top, keen: n, found: g.found.includes('jelly'), secs };
}

test('the stair stands clear of the bed, from deep down to the surface', async () => {
  const w = await makeWorld();
  for (let t = 0; t < 300; t += 7) for (let k = 0; k < RUNGS; k++) {
    const j = jellyAt(FIRST + k, t, () => -9)!;
    expect(j.p.y - w.terrain.at(j.p.x, j.p.z), `step ${k} at ${t}`).toBeGreaterThan(0.8);
    expect(j.p.y).toBeLessThan(-1.2);
    expect(Math.hypot(j.p.x - STAIR.x, j.p.z - STAIR.z)).toBeLessThan(3);
  }
});

test('whoever touches the lowest one is thrown up all of it and out of the water, from any side', async () => {
  const tops: number[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const r = await climb(v3(Math.cos(a) * 1.7, [-0.3, 0, 0.4][k % 3], Math.sin(a) * 1.7), 0);
    expect(r.row, `from ${k}`).toBe(RUNGS);
    expect(r.found).toBe(true);
    tops.push(r.top);
  }
  expect(Math.min(...tops)).toBeGreaterThan(3);
}, 60000);

test('jump in time with the bells throws higher, a little early, right on them, or as late as over a slow line', async () => {
  const idle = await climb(v3(1.7, 0, 0), 0);
  for (const [wait, most] of [[2, RUNGS], [14, RUNGS], [25, RUNGS - 1]] as const) {
    const keen = await climb(v3(1.7, 0, 0), wait);
    expect(keen.keen, `${wait} ticks after`).toBe(most);
    expect(keen.top).toBeGreaterThan(idle.top + 3);
  }
}, 30000);

test('it still works for somebody who keeps swimming on', async () => {
  expect((await climb(v3(1.7, 0, 0), 0, true)).row).toBeGreaterThan(3);
});

test('two close behind each other throw each other higher', async () => {
  const alone = await climb(v3(1.7, 0, 0), 0);
  const { g, p, tick } = await diver(v3(1.7, 0, 0));
  const q = g.world.addPlayer(2, 'Tí', 2);
  const j = jellyAt(FIRST, g.world.time, () => -9)!;
  q.body.setTranslation(v3(j.p.x - 3.4, j.p.y, j.p.z), true);
  q.dive = { under: true, air: 25, lung: 25, gasp: false };
  const top = [-9, -9];
  for (let i = 0; i < 60 * 12; i++) {
    for (const [k, b] of [p, q].entries()) {
      const go = !b.dive?.hop?.row && top[k] < 1;
      Object.assign(b.input, { mx: go ? (k ? 1 : -1) : 0, mz: 0, yaw: k ? Math.PI / 2 : -Math.PI / 2 });
    }
    tick();
    for (const [k, b] of [p, q].entries()) top[k] = Math.max(top[k], b.body.translation().y);
  }
  expect(Math.min(...top)).toBeGreaterThan(alone.top + 1.5);
  expect(g.found).not.toContain('jelly2');
});

test('one bean reaches two of the lanterns at best, and two of them all three', async () => {
  const lamps = async (names: string[], wait: number): Promise<{ hit: Set<number>; g: Game }> => {
    await makeWorld();
    const g = new Game(RAPIER);
    const at = jellyAt(FIRST, g.world.time, () => -9)!.p;
    const beans = names.map((name, k) => {
      const p = g.world.addPlayer(k + 1, name, 1);
      p.body.setTranslation(v3(at.x + (k ? -3.1 : 2.2), at.y + 0.4, at.z), true);
      p.dive = { under: true, air: 25, lung: 25, gasp: false };
      return { p, bell: -1, press: -99 };
    });
    const hit = new Set<number>();
    for (let i = 0; i < 60 * 9; i++) {
      for (const [k, b] of beans.entries()) {
        const h = b.p.dive!.hop;
        if (h && h.i !== b.bell) [b.bell, b.press] = [h.i, i + wait];
        const go = b.bell < 0 && (k ? 1 : -1);
        Object.assign(b.p.input, { mx: go || 0, yaw: k ? Math.PI / 2 : -Math.PI / 2, jump: wait > 0 && i >= b.press && i < b.press + 4 });
      }
      g.tick();
      for (const e of g.world.events) if (e.t === 'chime') hit.add(e.k);
      g.world.events.length = 0;
    }
    return { hit, g };
  };
  expect([...(await lamps(['Đậu'], 0)).hit]).toEqual([0]);
  const one = await lamps(['Đậu'], 8);
  expect([...one.hit]).toEqual([0, 1]);
  expect(one.g.stats.leap).toBeGreaterThan(7);
  const two = await lamps(['Đậu', 'Tí'], 8);
  expect([...two.hit]).toEqual([0, 1, 2]);
  expect(two.g.found).toContain('jelly2');
}, 30000);

test('a diver on the way down slips past the stair', async () => {
  const { g, p, tick } = await diver();
  const top = jellyAt(JELLIES - 1, g.world.time, () => -9)!.p;
  p.body.setTranslation(v3(top.x, -0.4, top.z), true);
  Object.assign(p.input, { drive: { fwd: 0, turn: 0, act: 0, down: 1 } });
  for (let i = 0; i < 60 * 2.5; i++) tick();
  expect(p.body.translation().y).toBeLessThan(-4);
  expect(p.dive?.hop?.row).toBe(0);
});
