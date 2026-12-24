import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Game } from './game';
import { findOf } from './journal';
import { HATS, hatById } from './hats';
import { len, v3 } from './math';
import type { Player } from './players';
import { dropStar, STAR_GOAL, STAR_HOT_XU, STAR_XU } from './star';
import { makeWorld } from './testkit';

/** Seconds into the first day for an hour of the clock. */
const at = (h: number): number => ((h - 17.2 + 24) % 24) * 60;
async function start(hour = 21): Promise<{ g: Game; p: Player }> {
  await makeWorld();
  const g = new Game(RAPIER);
  const p = g.world.addPlayer(1, 'Đậu', 1);
  g.world.time = at(hour);
  return { g, p };
}
const wait = (g: Game, s: number, each?: () => boolean | void): void => {
  for (let i = 0; i < s * 60; i++) {
    if (each?.()) return;
    g.tick();
  }
};

test('one star falls each night, near where it is aimed, and burns out at dawn', async () => {
  const { g } = await start(19.5);
  wait(g, 5);
  expect(g.star).toBeUndefined();
  g.done.push('first', 'bridge');
  let last = v3();
  wait(g, 190, () => {
    if (g.star) last = g.world.itemPos(g.star.item);
    return g.star?.landed;
  });
  expect(g.star?.landed).toBe(true);
  expect(last.y).toBeGreaterThan(0);
  const first = g.star!.item;
  wait(g, 200);
  expect(g.star?.item).toBe(first);
  g.world.time = at(6.2);
  wait(g, 1);
  expect(g.star).toBeUndefined();
  expect(g.world.items.has(first)).toBe(false);
  g.world.time = at(21.5);
  wait(g, 1);
  expect(g.star).toBeUndefined();
  g.world.time = at(22.9) + 24 * 60;
  wait(g, 1);
  expect(g.star).toBeDefined();
}, 60000);

test('a town that has just finished an order is left alone with it for a while', async () => {
  const { g } = await start(21);
  wait(g, 1);
  g.done.push('first', 'bridge');
  wait(g, 40);
  expect(g.star).toBeUndefined();
  wait(g, 8);
  expect(g.star).toBeDefined();
});

test('a star lands where it is aimed, too hot to hold for long', async () => {
  const { g, p } = await start();
  const s = dropStar(g, v3(-60, 3, 56));
  wait(g, 12, () => s.landed);
  expect(s.landed).toBe(true);
  wait(g, 3);
  const there = g.world.itemPos(s.item);
  expect(Math.hypot(there.x + 60, there.z - 56)).toBeLessThan(12);
  expect(g.world.items.get(s.item)!.temp).toBeGreaterThan(600);
  p.body.setTranslation(v3(there.x + 0.9, there.y + 0.6, there.z), true);
  g.command(1, { c: 'grab', item: s.item });
  g.tick();
  expect(p.carry).toBe(s.item);
  let held = 0;
  wait(g, 40, () => {
    held += 1 / 60;
    return !p.carry;
  });
  expect(held).toBeGreaterThan(6);
  expect(held).toBeLessThan(25);
}, 30000);

test('the sea cools a star, and a hot one is paid better', async () => {
  const pay = async (temp: number): Promise<number> => {
    const { g } = await start();
    const s = dropStar(g);
    const b = g.world.itemBody(s.item)!;
    b.setTranslation(v3(STAR_GOAL.x + 2, STAR_GOAL.y + 0.6, STAR_GOAL.z + 1), true);
    b.setLinvel(v3(), true);
    g.world.items.get(s.item)!.temp = temp;
    const xu = g.xu;
    wait(g, 5, () => !g.star);
    expect(g.star).toBeUndefined();
    expect(g.stats.stars).toBe(1);
    expect(g.found).toContain('star');
    return g.xu - xu;
  };
  // The first star of a town is a discovery as well.
  const first = findOf('star')!.xu;
  expect(await pay(700)).toBe(STAR_XU + STAR_HOT_XU + first);
  expect(await pay(60)).toBe(STAR_XU + first);
  const { g } = await start();
  const s = dropStar(g, v3(-60, 3, 50));
  g.world.itemBody(s.item)!.setTranslation(v3(-60, -1, 90), true);
  g.world.itemBody(s.item)!.setLinvel(v3(), true);
  wait(g, 40);
  expect(g.world.items.get(s.item)!.temp).toBeLessThan(120);
  expect(len(g.world.itemPos(s.item))).toBeGreaterThan(0);
}, 60000);

test('hats are bought once for the whole town, earned ones wait for the deed', async () => {
  const { g, p } = await start();
  const say = (): string => g.notes.map((n) => n.text).join('|');
  g.command(1, { c: 'hat', hat: 'cone' });
  expect(p.hat).toBe('cone');
  g.xu = 100;
  g.command(1, { c: 'hat', hat: 'octo' });
  expect(p.hat).toBe('cone');
  expect(say()).toContain('420 Xu');
  g.command(1, { c: 'hat', hat: 'leaf' });
  expect(p.hat).toBe('leaf');
  expect(g.xu).toBe(100 - hatById('leaf')!.xu);
  const friend = g.world.addPlayer(2, 'Lạc', 2);
  g.command(2, { c: 'hat', hat: 'leaf' });
  expect(friend.hat).toBe('leaf');
  expect(g.xu).toBe(40);
  g.command(1, { c: 'hat', hat: 'comet' });
  expect(p.hat).toBe('leaf');
  g.stats.stars = 3;
  g.command(1, { c: 'hat', hat: 'comet' });
  expect(p.hat).toBe('comet');
  g.command(1, { c: 'hat', hat: 'nope' });
  expect(p.hat).toBe('comet');
  expect(new Set(HATS.map((h) => h.id)).size).toBe(HATS.length);
});

test('records, hats and the nights that had a star survive a save; a star on the ground does not', async () => {
  const { g } = await start();
  g.xu = 500;
  g.command(1, { c: 'hat', hat: 'cat' });
  g.best.snow = { t: 7.5, by: 'Đậu', medal: 3 };
  g.stats.stars = 2;
  dropStar(g);
  g.starNight = g.star!.night;
  const h = new Game(RAPIER);
  h.load(JSON.parse(JSON.stringify(g.save())));
  expect(h.hats).toEqual(['cat']);
  expect(h.best).toEqual(g.best);
  expect(h.stats.stars).toBe(2);
  expect(h.starNight).toBe(g.starNight);
  expect([...h.world.items.values()].some((i) => i.kind === 'star')).toBe(false);
});
