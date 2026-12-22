import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Builder } from './builder';
import { buildPreset } from './presets';
import type { Construct, Part } from './construct';
import { Game } from './game';
import { v3 } from './math';
import { MATS, type MatId } from './materials';
import { find, drop, makeWorld } from './testkit';
import { marketAt, MARKETS, PACK, priceAt, wanted } from './trade';

async function start(hour = 10): Promise<Game> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.time = ((hour - 17.2 + 24) % 24) * 60;
  g.world.addPlayer(1, 'Đậu', 1);
  g.level = 6;
  return g;
}
/** A stall on a foundation, with the player next to it. */
function stall(g: Game, x: number, z: number, cfg = 100, lamp = false): { con: Construct; part: Part; at: ReturnType<typeof v3> } {
  const b = new Builder();
  b.box('foundation', -1, 0, -1, 1, 0, 1);
  b.put('stall', 0, 1, 0, { cfg });
  if (lamp) {
    b.put('battery', 1, 1, 0);
    b.put('lamp', 1, 2, 0);
  }
  const y = Math.round(g.world.terrain.at(x, z) / 0.5) + 1;
  const con = drop(g.world, b.con, Math.round(x / 0.5), y, Math.round(z / 0.5), lamp);
  const part = find(con, 'stall');
  const at = g.world.machines.get(con.id)!.posOf(part);
  go(g, at);
  return { con, part, at };
}
function go(g: Game, at: { x: number; y: number; z: number }): void {
  g.world.players.get(1)!.body.setTranslation(v3(at.x + 1, at.y + 0.8, at.z), true);
}
const wait = (g: Game, secs: number): void => {
  for (let i = 0; i < secs * 60; i++) g.tick();
};
/** Takings and sales of a fresh stall holding `n` of one thing for a while. */
async function takings(mat: MatId, x: number, z: number, o: { hour?: number; cfg?: number; secs?: number; lamp?: boolean } = {}): Promise<{ sold: number; xu: number }> {
  const g = await start(o.hour);
  const s = stall(g, x, z, o.cfg, o.lamp);
  s.part.stock = { [mat]: 50 };
  const xu = g.xu;
  wait(g, o.secs ?? 120);
  return { sold: 50 - (s.part.stock[mat] ?? 0), xu: g.xu - xu };
}
const HOT = [112, -50] as const;
const COLD = [-95, -76] as const;

test('every place has its own market and the sea has none', () => {
  expect(marketAt(v3(12, 3, 44))).toBe('market');
  expect(marketAt(v3(-95, 3, -84))).toBe('frost');
  expect(marketAt(v3(MARKETS.sky.x, 60, MARKETS.sky.z))).toBe('sky');
  expect(marketAt(v3(60, 0, 5))).toBeUndefined();
});

test('cold places drink hot tea, hot places iced tea', async () => {
  const cold = { hot: await takings('hottea', ...COLD), ice: await takings('icetea', ...COLD) };
  expect(cold.hot.sold).toBeGreaterThan(3);
  expect(cold.hot.sold).toBeGreaterThan(cold.ice.sold * 3);
  const warm = { hot: await takings('hottea', ...HOT), ice: await takings('icetea', ...HOT) };
  expect(warm.ice.sold).toBeGreaterThan(3);
  expect(warm.ice.sold).toBeGreaterThan(warm.hot.sold * 3);
});

test('a dear price sells less, and too dear earns less when nobody needs it much', async () => {
  const [fair, dear, mad] = [await takings('candy', 12, 44, { secs: 240 }), await takings('candy', 12, 44, { secs: 240, cfg: 130 }), await takings('candy', 12, 44, { secs: 240, cfg: 220 })];
  expect(fair.sold).toBeGreaterThan(dear.sold);
  expect(dear.sold).toBeGreaterThan(mad.sold);
  expect(mad.xu).toBeLessThan(fair.xu);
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
  expect(g.command(1, { c: 'stock', con: near.con.id, part: near.part.id, mat: 'candy', n: 8 })).toBeFalsy();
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
  expect(h.world.items.size).toBe(0);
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
