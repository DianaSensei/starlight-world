import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { CRATER } from './air';
import { Bot } from './bots';
import { Game } from './game';
import { v3, type Vec } from './math';
import type { Player } from './players';
import { sunSide } from './sights';
import { hourAt, SKY } from './terrain';
import { drive, makeWorld } from './testkit';

async function out(): Promise<{ g: Game; p: Player; go: (at: Vec) => void; run: (s: number, id?: string) => boolean }> {
  await makeWorld();
  const g = new Game(RAPIER);
  const p = g.world.addPlayer(1, 'Đậu', 1);
  return {
    g, p,
    go: (at) => {
      p.body.setTranslation(at, true);
      p.body.setLinvel(v3(), true);
    },
    run: (s, id) => {
      for (let i = 0; i < s * 60 && !(id && g.found.includes(id)); i++) g.tick();
      return !!id && g.found.includes(id);
    },
  };
}

test('from the island in the sky a lantern carries far, and the crater lifts it', async () => {
  const { g, p, go, run } = await out();
  go(v3(SKY.x, SKY.h + 2, SKY.z + 8));
  expect(run(3, 'isle')).toBe(true);
  // Off the edge, over the open sea, with the lantern up.
  go(v3(SKY.x + 24, SKY.h + 6, SKY.z + 30));
  Object.assign(p.input, { mx: 0.7, mz: 0.7, jump: true, run: true });
  run(0.6);
  expect(g.found).not.toContain('wide');
  expect(run(20, 'wide')).toBe(true);
  expect(g.found).not.toContain('updraft');
  Object.assign(p.input, { mx: 0, mz: 0, jump: false });
  run(0.3);
  go(v3(CRATER.x, 60, CRATER.z));
  run(0.2);
  p.input.jump = true;
  expect(run(6, 'updraft')).toBe(true);
});

test('Wind hill is steep enough to roll as fast as a motorbike, on most of its sides, and a fall is no roll', async () => {
  const { g, p, run } = await out();
  g.world.removePlayer(p.id);
  let fast = 0;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283;
    const q = g.world.addPlayer(i + 1, 'Đậu', 1);
    q.body.setTranslation(v3(24 + Math.cos(a) * 14, 30, -62 + Math.sin(a) * 14), true);
    Object.assign(q.input, { mx: Math.cos(a), mz: Math.sin(a), roll: true, run: true });
    if (run(9, 'speed')) fast++;
    g.found.splice(0);
    g.world.removePlayer(q.id);
  }
  expect(fast).toBeGreaterThanOrEqual(3);
  const q = g.world.addPlayer(9, 'Đậu', 1);
  q.body.setTranslation(v3(60, 90, 0), true);
  q.input.roll = true;
  for (let i = 0; i < 300 && q.body.linvel().y > -25; i++) g.tick();
  expect(q.body.linvel().y).toBeLessThan(-24);
  expect(q.body.translation().y).toBeGreaterThan(20);
  expect(g.found).not.toContain('speed');
});

test('a rainbow is seen with a low sun behind, not by looking into it, nor at noon', async () => {
  const { g, p, run } = await out();
  const up = (): number => sunSide(hourAt(g.world.time), g.world.sky.season[3]).up;
  const wait = (ok: () => boolean): void => {
    for (let i = 0; i < 24 * 60 * 24 * 4 && !(g.world.sky.bow > 0.8 && hourAt(g.world.time) > 6.5 && hourAt(g.world.time) < 17.8 && ok()); i++) g.world.time += 1;
    expect(g.world.sky.bow).toBeGreaterThan(0.8);
  };
  const look = (turn: number): void => {
    const s = sunSide(hourAt(g.world.time), 0);
    Object.assign(p.input, { yaw: Math.atan2(s.x, s.z) + turn, pitch: 0.2 });
  };
  wait(() => up() > 0.8);
  look(Math.PI);
  run(1);
  expect(g.found).not.toContain('bow');
  wait(() => up() < 0.6);
  look(0);
  run(1);
  expect(g.found).not.toContain('bow');
  look(Math.PI);
  expect(run(1, 'bow')).toBe(true);
});

test('a seat in the sky counts as flying, a seat on a boat as putting to sea', async () => {
  const b = await Bot.at('eggs');
  const c = b.stamp('drone', 26, 24, -58, 0);
  b.sit(c);
  b.run(2);
  expect(b.g.found).not.toContain('fly');
  b.run(12, () => drive(b.me, { act: 1, fwd: 1 }));
  expect(b.g.found).toContain('fly');
  expect(b.g.found).not.toContain('boat');
  b.g.world.standUp(b.me);
  const d = b.stamp('boat', 62, 0, 49, 0);
  b.sit(d);
  b.run(10, () => drive(b.me, { fwd: 1 }));
  expect(b.g.found).toContain('boat');
});
