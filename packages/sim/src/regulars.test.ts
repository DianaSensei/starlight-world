import { expect, test } from 'vitest';
import type { Game } from './game';
import { v3 } from './math';
import type { MatId } from './materials';
import { cratePay, gameDay, REGULARS, wants } from './regulars';
import { start, wait } from './stallkit';
import { DAY_SECONDS } from './terrain';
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
