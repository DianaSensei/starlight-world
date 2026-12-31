import { expect, test } from 'vitest';
import { enrol } from './deeds';
import type { Game } from './game';
import { dist, v3 } from './math';
import type { MatId } from './materials';
import { buildPreset } from './presets';
import { cratePay, gameDay, REGULARS, wants } from './regulars';
import { start, wait } from './stallkit';
import { DAY_SECONDS } from './terrain';
import { drive, drop, find } from './testkit';
import { ZONES } from './town';

const bring = (g: Game, place: string, mat: MatId, n = 1): void => {
  const z = ZONES[place];
  for (let i = 0; i < n; i++) g.world.spawnItem('pack', v3(z.x + (i - (n - 1) / 2) * 0.6, z.y + 0.6, z.z)).load = { mat, n: 10 };
};
const lying = (g: Game): number => [...g.world.items.values()].filter((i) => i.load).length;
const nextDay = (g: Game): void => {
  const day = gameDay(g.world.time);
  g.world.time += DAY_SECONDS;
  expect(gameDay(g.world.time)).toBe(day + 1);
};

test('a customer takes in what was asked for, pays, and wants more after enough full days', async () => {
  const g = await start();
  const line = (): Game['regulars'][string] => g.regulars.village;
  bring(g, 'village', 'riceball');
  wait(g, 3);
  // Nobody has said yes yet.
  expect(lying(g)).toBe(1);
  const xu = g.xu;
  g.command(1, { c: 'deal', place: 'village', on: true });
  wait(g, 3);
  expect(lying(g)).toBe(0);
  expect(g.xu).toBe(xu + cratePay('village', 'riceball'));
  expect(line()).toMatchObject({ on: true, grade: 0, days: 1, got: 1 });
  // One crate a day: the next lies there until tomorrow.
  bring(g, 'village', 'riceball');
  wait(g, 3);
  expect(lying(g)).toBe(1);
  nextDay(g);
  wait(g, 3);
  expect(lying(g)).toBe(0);
  expect(line()).toMatchObject({ grade: 1, days: 0 });
  const [first, second] = REGULARS.village.steps;
  expect(g.xu).toBe(xu + 2 * cratePay('village', 'riceball') + first.xu);
  // The bigger wish begins tomorrow, for something else.
  expect(wants('village', line(), gameDay(g.world.time))).toBe(0);
  nextDay(g);
  expect(wants('village', line(), gameDay(g.world.time))).toBe(second.crates);
  bring(g, 'village', 'riceball');
  g.notes = [];
  wait(g, 5);
  expect(lying(g)).toBe(1);
  expect(g.notes.filter((n) => n.kind === 'bad')).toHaveLength(1);
  // A day without goods costs nothing.
  nextDay(g);
  nextDay(g);
  bring(g, 'village', second.mat, second.crates);
  wait(g, 4);
  expect(line()).toMatchObject({ grade: 1, days: 1 });
});

test('the last wish goes on for good, and a town opens again with its customers', async () => {
  const g = await start();
  const last = REGULARS.hill.steps.length;
  g.regulars.hill = { on: true, grade: last, days: 0, got: 0, day: -1 };
  const { mat, crates } = REGULARS.hill.steps[last - 1];
  bring(g, 'hill', mat, crates + 1);
  wait(g, 5);
  expect(lying(g)).toBe(1);
  expect(g.regulars.hill).toMatchObject({ grade: last, got: crates });
  const s = JSON.parse(JSON.stringify(g.save())) as ReturnType<Game['save']>;
  s.regulars!.nowhere = { ...s.regulars!.hill };
  const again = await start();
  again.load(s);
  expect(again.regulars).toEqual({ hill: g.regulars.hill });
});

test('a town that is too small is told so', async () => {
  const g = await start();
  g.level = 2;
  g.command(1, { c: 'deal', place: 'sky', on: true });
  expect(g.regulars.sky?.on ?? false).toBe(false);
  expect(g.notes.at(-1)?.kind).toBe('bad');
});

test('several share the work: each half has one bean, and the crates tell who did what', async () => {
  const g = await start();
  const [an, binh] = [g.world.players.get(1)!, g.world.addPlayer(2, 'Bình', 2)];
  enrol(g, an, 'an');
  enrol(g, binh, 'binh');
  const job = (who: number, j: 'make' | 'bring', on = true): void => g.command(who, { c: 'job', place: 'hill', job: j, on });
  job(1, 'make');
  expect(g.notes.at(-1)).toMatchObject({ kind: 'bad', text: 'Chưa nhận mối này.' });
  g.command(1, { c: 'deal', place: 'hill', on: true });
  job(1, 'make');
  job(2, 'make');
  expect(g.notes.at(-1)).toMatchObject({ to: 2, kind: 'bad', text: 'Đậu đang lo khâu này.' });
  job(2, 'bring');
  expect(g.regulars.hill.jobs).toEqual({ make: 1, bring: 2 });
  // An packs it, Bình drives it: whose cart it is, and who put it there, does not matter.
  const w = g.world;
  const cart = drop(w, buildPreset('cart'), -146, 7, 72);
  const m = w.machines.get(cart.id)!;
  an.body.setTranslation(v3(-70, 4, 32), true);
  g.bag = { riceball: 10 };
  g.command(1, { c: 'crate', mat: 'riceball' });
  const it = [...w.items.values()].find((i) => i.load)!;
  expect(it.load).toEqual({ mat: 'riceball', n: 10, made: 1 });
  const seat = m.posOf(find(cart, 'seat'));
  const floor = m.posOf(cart.parts.filter((p) => p.kind === 'wood').sort((a, b) => dist(m.posOf(b), seat) - dist(m.posOf(a), seat))[0]);
  w.itemBody(it.id)!.setTranslation({ x: floor.x, y: floor.y + 0.7, z: floor.z }, true);
  wait(g, 1);
  w.sit(binh, cart.id, find(cart, 'seat').id);
  wait(g, 1);
  expect(it.load!.moved).toBeUndefined();
  drive(binh, { fwd: 1 });
  wait(g, 2);
  expect(it.load!.moved).toBe(2);
  drive(binh, {});
  const z = ZONES.hill;
  w.itemBody(it.id)!.setTranslation(v3(z.x, z.y + 0.6, z.z), true);
  w.itemBody(it.id)!.setLinvel(v3(), true);
  wait(g, 3);
  expect(g.regulars.hill.by).toEqual({ 1: { make: 1, bring: 0 }, 2: { make: 0, bring: 1 } });
  // Somebody who has left no longer holds the job back.
  w.removePlayer(1);
  job(2, 'make');
  expect(g.regulars.hill.jobs).toEqual({ make: 2, bring: 2 });
  job(2, 'make', false);
  expect(g.regulars.hill.jobs!.make).toBeUndefined();
});
