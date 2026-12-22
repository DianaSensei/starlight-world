import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Builder } from './builder';
import { PLAYER_KG, type Player } from './players';
import { Game } from './game';
import { v3 } from './math';
import { drop, find, makeWorld } from './testkit';

async function start(n = 2): Promise<{ g: Game; beans: Player[] }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.sandbox = true;
  const beans = Array.from({ length: n }, (_, i) => g.world.addPlayer(i + 1, `Đậu ${i + 1}`, 1));
  beans.forEach((p, i) => p.body.setTranslation(v3(-72 + i * 1.2, 3.7, 44), true));
  wait(g, 0.5);
  return { g, beans };
}
const wait = (g: Game, secs: number): void => {
  for (let i = 0; i < Math.round(secs * 60); i++) g.tick();
};
const pos = (p: Player): { x: number; y: number; z: number } => p.body.translation();

test('a bean lifts a friend overhead, walks with it and puts it down', async () => {
  const { g, beans: [a, b] } = await start();
  g.command(1, { c: 'lift', who: 2 });
  expect(a.lift).toBe(2);
  Object.assign(a.input, { mx: 0, mz: 1 });
  wait(g, 1);
  expect(pos(b).y - pos(a).y).toBeCloseTo(0.98, 1);
  expect(pos(a).z).toBeGreaterThan(46);
  expect(Math.hypot(pos(a).x - pos(b).x, pos(a).z - pos(b).z)).toBeLessThan(0.2);
  Object.assign(a.input, { mz: 0 });
  g.command(1, { c: 'drop' });
  wait(g, 0.6);
  expect(a.lift).toBe(0);
  expect(b.by).toBeUndefined();
  expect(b.grounded).toBe(true);
});

test('jumping always gets a held bean free', async () => {
  const { g, beans: [a, b] } = await start();
  g.command(1, { c: 'lift', who: 2 });
  wait(g, 0.3);
  b.input.jump = true;
  wait(g, 0.1);
  expect(b.by).toBeUndefined();
  expect(a.lift).toBe(0);
});

test('a thrown bean flies, and the town keeps the record', async () => {
  const { g, beans: [a, b] } = await start();
  g.command(1, { c: 'lift', who: 2 });
  Object.assign(a.input, { yaw: Math.PI, pitch: 0.2 });
  wait(g, 0.3);
  const z = pos(b).z;
  g.command(1, { c: 'throw' });
  wait(g, 2.5);
  const far = Math.abs(pos(b).z - z);
  expect(far).toBeGreaterThan(6);
  expect(g.stats.toss).toBeGreaterThan(6);
  expect(g.stats.toss!).toBeLessThanOrEqual(far + 0.6);
  expect(g.notes.some((n) => n.text.includes('Đậu 2') && n.text.includes('Đậu 1'))).toBe(true);
});

test('beans stack into a tower, never into a ring', async () => {
  const { g, beans: [a, b, c] } = await start(3);
  g.command(2, { c: 'lift', who: 3 });
  g.command(1, { c: 'lift', who: 2 });
  wait(g, 0.5);
  expect(pos(c).y - pos(a).y).toBeCloseTo(1.96, 1);
  expect(g.world.carryWeight(a)).toBe(PLAYER_KG * 2);
  g.command(3, { c: 'lift', who: 1 });
  expect(c.lift).toBe(0);
  expect(b.by).toEqual({ who: 1 });
});

test('soap makes a friend slide and slip out of hands; the sea washes it off', async () => {
  const slide = async (soap: boolean): Promise<number> => {
    const { g, beans: [, b] } = await start();
    if (soap) g.command(1, { c: 'treat', who: 2, mat: 'soap' });
    Object.assign(b.input, { mx: 1, mz: 0, run: true });
    wait(g, 1.5);
    Object.assign(b.input, { mx: 0 });
    const x = pos(b).x;
    wait(g, 1);
    if (soap) {
      g.world.players.get(1)!.body.setTranslation(v3(pos(b).x - 1, pos(b).y, pos(b).z), true);
      g.command(1, { c: 'lift', who: 2 });
      expect(b.by).toBeUndefined();
      expect(g.notes.some((n) => n.text.includes('trơn'))).toBe(true);
      b.body.setTranslation(v3(-55, -0.2, 90), true);
      wait(g, 1);
      expect(b.coat).toBeUndefined();
    }
    return pos(b).x - x;
  };
  const dry = await slide(false);
  expect(dry).toBeLessThan(0.6);
  const { g, beans: [, b] } = await start();
  g.command(1, { c: 'treat', who: 2, mat: 'soap' });
  Object.assign(b.input, { mx: 1, mz: 0, run: true });
  wait(g, 1.5);
  const x = pos(b).x;
  Object.assign(b.input, { mx: 0 });
  wait(g, 1);
  expect(pos(b).x - x).toBeGreaterThan(1.5);
  await slide(true);
});

test('food for a friend works on the friend', async () => {
  const { g, beans: [a, b] } = await start();
  g.command(1, { c: 'treat', who: 2, mat: 'noodles' });
  expect(b.fx.spicy).toBeGreaterThan(0);
  expect(a.fx.spicy).toBeUndefined();
});

test('a friend can be put into a seat', async () => {
  const { g, beans: [, b] } = await start();
  const k = new Builder();
  k.box('foundation', 0, 0, 0, 0, 0, 0);
  const seat = k.put('seat', 0, 1, 0);
  const con = drop(g.world, k.con, -144, 7, 92, false);
  g.command(1, { c: 'lift', who: 2 });
  g.command(1, { c: 'use', con: con.id, part: seat.id });
  expect(b.seat).toEqual({ c: con.id, p: seat.id });
  expect(b.by).toBeUndefined();
});

test('a clamp picks up a bean, holds it and lets go when it jumps', async () => {
  const { g, beans: [a] } = await start(1);
  const k = new Builder();
  k.box('foundation', 0, 0, 0, 0, 0, 0);
  k.box('wood', 0, 1, 0, 0, 5, 0);
  k.box('wood', 1, 5, 0, 1, 5, 0);
  k.put('battery', 0, 6, 0);
  k.put('clamp', 1, 4, 0, { dir: 3 });
  const con = drop(g.world, k.con, -140, 7, 92);
  const at = g.world.machines.get(con.id)!.posOf(find(con, 'clamp'));
  a.body.setTranslation(v3(at.x, at.y - 0.5, at.z), true);
  wait(g, 1);
  expect(a.by).toEqual({ c: con.id, p: find(con, 'clamp').id });
  expect(pos(a).y).toBeCloseTo(at.y - 0.62, 1);
  a.input.jump = true;
  wait(g, 0.5);
  expect(a.by).toBeUndefined();
});

test('a spinning arm with a clamp throws a bean, and that counts as a throw by machine', async () => {
  const { g, beans: [a] } = await start(1);
  const k = new Builder();
  k.box('foundation', -1, 0, -1, 1, 0, 1);
  k.box('iron', 0, 1, 0, 0, 5, 0);
  const rotor = k.put('rotor', 0, 6, 0, { dir: 2 });
  const hub = k.put('iron', 0, 7, 0, { on: rotor });
  k.box('bamboo', 1, 7, 0, 4, 7, 0);
  k.put('battery', -1, 7, 0, { on: hub });
  const clamp = k.put('clamp', 4, 6, 0, { dir: 3 });
  k.put('battery', 1, 1, 0);
  const lever = k.put('lever', -1, 1, 0);
  k.wire(lever, rotor);
  lever.on = true;
  const con = drop(g.world, k.con, -144, 7, 92);
  const m = (): NonNullable<ReturnType<typeof g.world.machines.get>> => g.world.machines.get(con.id)!;
  for (let i = 0; i < 240 && !a.by; i++) {
    const at = m().posOf(clamp);
    a.body.setTranslation(v3(at.x, at.y - 0.5, at.z), true);
    a.body.setLinvel(v3(), true);
    g.tick();
  }
  expect(a.by).toBeDefined();
  wait(g, 4);
  const v = a.body.linvel();
  expect(Math.hypot(v.x, v.z)).toBeGreaterThan(3);
  clamp.on = false;
  wait(g, 3);
  expect(a.by).toBeUndefined();
  expect(g.stats.toss).toBeGreaterThan(3);
  expect(g.notes.some((n) => n.text.includes('máy ném'))).toBe(true);
});
