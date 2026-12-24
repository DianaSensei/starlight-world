import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { buildPreset } from './presets';
import { Game } from './game';
import { v3 } from './math';
import { MATS } from './materials';
import { COLD, go, stall, start, takings, wait } from './stallkit';
import { find, drop, goodsIn } from './testkit';
import { marketAt, MARKETS, PACK, priceAt, wanted } from './trade';

test('every place has its own market and the sea has none', () => {
  expect(marketAt(v3(12, 3, 44))).toBe('market');
  expect(marketAt(v3(-95, 3, -84))).toBe('frost');
  expect(marketAt(v3(MARKETS.sky.x, 60, MARKETS.sky.z))).toBe('sky');
  expect(marketAt(v3(60, 0, 5))).toBeUndefined();
});

test('people pay more the further it had to come', () => {
  expect(priceAt('hottea', 'frost', 100)).toBeGreaterThan(priceAt('hottea', 'market', 100) * 1.8);
  expect(wanted('spark', { place: 'market', t: 26, hour: 22 })).toBeGreaterThan(wanted('spark', { place: 'market', t: 26, hour: 12 }) * 5);
});

test('buying from the shop and selling next door at the same price makes nothing', () => {
  for (const m of ['icetea', 'candy', 'soap', 'riceball'] as const) expect(priceAt(m, 'market', 100)).toBeLessThanOrEqual(MATS[m].price);
});

test('the store fills a stall at the market but not on another island', async () => {
  const g = await start();
  g.bag.candy = 20;
  const near = stall(g, 12, 44);
  g.command(1, { c: 'stock', con: near.con.id, part: near.part.id, mat: 'candy', n: 8 });
  expect(near.part.stock).toEqual({ candy: 8 });
  expect(g.bag.candy).toBe(12);
  g.command(1, { c: 'stock', con: near.con.id, part: near.part.id, mat: 'candy', n: -3 });
  expect(g.bag.candy).toBe(15);
  g.command(1, { c: 'remove', con: near.con.id, part: near.part.id });
  expect(g.bag.candy).toBe(20);
  const far = stall(g, ...COLD);
  g.command(1, { c: 'stock', con: far.con.id, part: far.part.id, mat: 'candy', n: 8 });
  expect(far.part.stock).toBeUndefined();
  expect(g.bag.candy).toBe(20);
});

test('a crate of goods is packed at home, saved, and unpacks itself on a far counter', async () => {
  const g = await start();
  g.bag.hottea = 12;
  go(g, v3(-72, 4, 40));
  g.command(1, { c: 'crate', mat: 'hottea' });
  expect(g.bag.hottea).toBe(12 - PACK);
  const far = stall(g, ...COLD);
  const h = new Game(RAPIER);
  h.world.addPlayer(1, 'Đậu', 1);
  h.load(JSON.parse(JSON.stringify(g.save())));
  const it = [...h.world.items.values()].find((i) => i.load)!;
  expect(it.load).toEqual({ mat: 'hottea', n: PACK });
  const con = [...h.world.constructs.values()].find((c) => c.parts.some((p) => p.kind === 'stall'))!;
  const part = find(con, 'stall');
  h.world.itemBody(it.id)!.setTranslation(v3(far.at.x, far.at.y + 0.6, far.at.z), true);
  wait(h, 1);
  expect(goodsIn(h.world)).toHaveLength(0);
  expect(part.stock).toEqual({ hottea: PACK });
});

test('after dark a stall needs a lamp that is lit', async () => {
  const dark = await takings('noodles', 12, 44, { hour: 20 });
  const lamp = await takings('noodles', 12, 44, { hour: 20, lamp: true });
  expect(lamp.sold).toBeGreaterThan(dark.sold * 1.8);
});

test('a stall on a cart sells where the cart stands, not while it rolls', async () => {
  const g = await start();
  const cart = buildPreset('hawker');
  const part = find(cart, 'stall');
  drop(g.world, cart, 24, Math.round(g.world.terrain.at(12, 44) / 0.5) + 2, 88);
  wait(g, 2);
  part.stock = { icetea: 20 };
  const body = g.world.machines.get(cart.id)!.bodies.get(part.g)!;
  for (let i = 0; i < 60 * 30; i++) {
    const v = body.linvel();
    body.setLinvel(v3(0.8 * Math.sign(Math.sin(i / 200) || 1), v.y, 0), true);
    g.tick();
  }
  expect(part.stock.icetea).toBe(20);
  wait(g, 60);
  expect(part.stock.icetea ?? 0).toBeLessThan(19);
});
