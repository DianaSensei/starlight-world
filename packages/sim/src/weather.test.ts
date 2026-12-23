import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Builder } from './builder';
import { BOLT_WH, drawn, strike } from './elements';
import { Game } from './game';
import { v3 } from './math';
import { DAY_SECONDS, hourAt } from './terrain';
import { drop, makeWorld } from './testkit';
import { ahead, airTemp, CALM, climateAt, daylight, fallAt, untilSeason, type Climate } from './weather';

/** World time of an hour of a day; day 0 is the one that starts in the evening. */
const at = (day: number, hour: number): number => ((day * 24 + hour - 17.2) / 24) * DAY_SECONDS;
const YARD = v3(-72, 3.7, 44);
async function start(): Promise<Game> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.sandbox = true;
  g.world.addPlayer(1, 'Đậu', 1).body.setTranslation(YARD, true);
  for (let i = 0; i < 20; i++) g.tick();
  return g;
}
const run = (g: Game, secs: number): void => {
  for (let i = 0; i < secs * 60; i++) g.tick();
};

test('the first evening is clear, then the seasons follow one another in order', () => {
  expect(climateAt(at(0, 18))).toMatchObject({ season: [1, 0, 0, 0], kind: 'clear', rain: 0 });
  const noon = [1, 2, 3, 4, 5, 6].map((d) => climateAt(at(d, 12)).season.indexOf(1));
  expect(noon).toEqual([0, 1, 2, 3, 0, 1]);
});

test('nothing jumps: seasons add up to one and every value moves slowly', () => {
  let was: Climate = climateAt(0);
  for (let t = 1; t < DAY_SECONDS * 13; t++) {
    const c = climateAt(t);
    expect(c.season.reduce((a, b) => a + b)).toBeCloseTo(1);
    for (const k of ['cloud', 'rain', 'snow', 'gale', 'fog', 'thunder', 'wet', 'cover', 'bow'] as const) {
      expect(c[k]).toBeGreaterThanOrEqual(0);
      expect(c[k]).toBeLessThanOrEqual(1);
      if (Math.abs(c[k] - was[k]) > 0.06) throw new Error(`${k} jumps at ${(t / DAY_SECONDS).toFixed(3)} days`);
    }
    was = c;
  }
});

test('every year has its thunderstorm, its blizzard and a rainbow, and snow is gone by the next noon', () => {
  for (let y = 0; y < 3; y++) {
    const day = (d: number): Climate[] => Array.from({ length: 96 }, (_, i) => climateAt(at(y * 4 + d, 5 + i / 4)));
    expect(Math.max(...day(1).map((c) => c.bow))).toBeGreaterThan(0.9);
    expect(day(2).some((c) => c.kind === 'storm')).toBe(true);
    expect(day(4).some((c) => c.kind === 'blizzard')).toBe(true);
    expect(climateAt(at(y * 4 + 5, 4)).cover).toBeGreaterThan(0.8);
    expect(climateAt(at(y * 4 + 5, 12)).cover).toBe(0);
  }
});

test('the forecast names what is coming and when', () => {
  const next = ahead(at(1, 12))!;
  expect(next.kind).toBe('rain');
  expect(climateAt(at(1, 12) + next.in + 30).rain).toBeGreaterThan(0.4);
  expect(ahead(at(4, 26))).toMatchObject({ season: 0 });
  const t = at(2, 15);
  expect(climateAt(t + untilSeason(t)).season[2]).toBeGreaterThan(0.99);
  expect(hourAt(t + untilSeason(t))).toBeCloseTo(7.4);
});

test('summer is hot, winter freezes at night, and the frozen island only knows snow', () => {
  const home = (d: number, h: number): number => airTemp(-72, 3, 40, h, climateAt(at(d, h)));
  expect(home(1, 13)).toBeCloseTo(airTemp(-72, 3, 40, 13, CALM));
  expect(home(2, 12.5)).toBeGreaterThan(34);
  expect(home(2, 12.5)).toBeLessThan(40);
  expect(home(4, 28)).toBeLessThan(0);
  expect(home(4, 14)).toBeGreaterThan(4);
  const storm = climateAt(0, { kind: 'storm' });
  expect(fallAt(storm, -104, -96)).toMatchObject({ rain: 0 });
  expect(fallAt(storm, -104, -96).snow).toBeGreaterThan(0.5);
  expect(fallAt(storm, -72, 40)).toEqual({ rain: 1, snow: 0 });
  expect(daylight(12, storm)).toBeLessThan(daylight(12, CALM) * 0.3);
});

test('lightning takes the highest metal around and fills its cells', async () => {
  const g = await start();
  const b = new Builder();
  b.box('foundation', 0, 0, 0, 0, 0, 0);
  b.box('iron', 0, 1, 0, 0, 12, 0);
  const cell = b.put('battery', 1, 0, 0).id;
  const c = drop(g.world, b.con, -145, 6, 88, false);
  const part = c.parts.find((p) => p.id === cell)!;
  part.wh = 100;
  const hit = drawn(g.world, v3(-52, 0, 36));
  expect(hit.con).toBe(c.id);
  expect(hit.at.y - c.pos.y).toBeGreaterThan(5);
  strike(g, v3(-52, 0, 36));
  expect(part.wh).toBe(Math.min(500, 100 + BOLT_WH));
  expect(g.found).toContain('rod');
  expect(drawn(g.world, v3(20, 0, 20)).con).toBe(0);
});

test('rain washes soap off in the open but not under a roof, and wet ground holds less', async () => {
  const g = await start();
  const b = new Builder();
  b.box('foundation', 0, 0, 0, 5, 0, 0);
  b.box('wood', 0, 1, 0, 0, 5, 0);
  b.box('wood', 1, 5, 0, 2, 5, 0);
  const c = drop(g.world, b.con, -145, 6, 88, false);
  const [dry, open] = [c.parts.find((p) => p.x === 2 && p.y === 0)!, c.parts.find((p) => p.x === 5)!];
  for (const p of [dry, open]) {
    p.coat = 'soap';
    g.world.machines.get(c.id)!.resurface(p);
  }
  const grip = g.world.traction;
  g.command(1, { c: 'sky', kind: 'storm' });
  run(g, 60);
  expect(open.coat).toBeUndefined();
  expect(dry.coat).toBe('soap');
  expect(g.world.traction).toBeLessThan(grip);
});

test('a blizzard freezes a bean in the open; a roof is enough, and mild frost only makes it shiver', async () => {
  const cold = async (kind: 'blizzard' | 'clear', roof: boolean): Promise<number> => {
    const g = await start();
    g.command(1, { c: 'sky', season: 3, kind });
    g.world.time = at(4, 2);
    if (roof) g.world.addStatic(v3(YARD.x, YARD.y + 4, YARD.z), v3(3, 0.2, 3));
    run(g, 150);
    return g.world.players.get(1)!.feel;
  };
  expect(await cold('blizzard', false)).toBeLessThan(-0.95);
  expect(await cold('blizzard', true)).toBeGreaterThan(-0.7);
  expect(await cold('clear', false)).toBeGreaterThan(-0.7);
});
