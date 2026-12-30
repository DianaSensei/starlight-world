import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { bedCells, bedRoom, bedSlot, rimless } from './bed';
import { Builder } from './builder';
import { Bot } from './bots';
import { buildPreset } from './presets';
import { Game } from './game';
import { dist, makeRng, rotate, v3, type Vec } from './math';
import type { Player } from './players';
import { find, makeWorld } from './testkit';

/** Runs a bean with a crate in its hands and returns its top speed and height above the yard. */
async function run(steer: (g: Game, i: number) => void, steps: number, build?: (g: Game) => void): Promise<{ fast: number; high: number; carry: number }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.sandbox = true;
  const p = g.world.addPlayer(1, 'Đậu', 1);
  p.body.setTranslation(v3(-72, 3.7, 44), true);
  build?.(g);
  const it = g.world.spawnItem('crate', v3(-72, 3.3, 43.1));
  for (let i = 0; i < 30; i++) g.tick();
  p.input.yaw = Math.PI;
  g.command(1, { c: 'grab', item: it.id });
  let fast = 0;
  let high = 0;
  for (let i = 0; i < steps; i++) {
    steer(g, i);
    g.tick();
    const v = p.body.linvel();
    fast = Math.max(fast, Math.hypot(v.x, v.z));
    high = Math.max(high, p.body.translation().y - 3);
    if (!p.carry && g.world.itemPos(it.id).y > 1) g.command(1, { c: 'grab', item: it.id });
  }
  return { fast, high, carry: p.carry };
}

test('turning round with a crate never throws the bean', async () => {
  const r = await run((g, i) => Object.assign(g.world.players.get(1)!.input, { mz: 1, mx: 0, yaw: 0, run: true, pitch: 0, jump: i % 90 === 89 }), 150);
  expect(r.fast).toBeLessThan(8);
  expect(r.high).toBeLessThan(2.6);
  expect(r.carry).toBeGreaterThan(0);
});

test('wild steps with a crate stay within what legs can do', async () => {
  const rng = makeRng(5);
  const r = await run((g, i) => {
    if (i % 17 === 0) {
      const a = rng() * 6.28;
      Object.assign(g.world.players.get(1)!.input, { mx: Math.sin(a), mz: Math.cos(a), yaw: rng() * 6.28, pitch: rng() * 3 - 1.5, run: rng() < 0.7, jump: rng() < 0.3 });
    }
  }, 2400);
  expect(r.fast).toBeLessThan(8.5);
  expect(r.high).toBeLessThan(3.4);
});

test('nobody flies on a plank by pulling a crate up under it', async () => {
  const r = await run((g, i) => Object.assign(g.world.players.get(1)!.input, { mx: 0, mz: 0, yaw: Math.PI, pitch: i < 200 ? -1.4 : 1.2, jump: false }), 700, (g) => {
    const cell = (v: number): number => Math.floor(v * 2);
    const y = g.world.players.get(1)!.body.translation().y;
    for (let k = -4; k <= 1; k++) g.command(1, { c: 'place', kind: 'wood', con: 0, x: cell(-72), y: 6, z: cell(44) + k + 1, dir: 2, yaw: 0, paint: 0 });
    const c = [...g.world.machines.keys()][0];
    g.world.players.get(1)!.body.setTranslation(v3(-72, y + 0.6, 44.6), true);
    if (c) g.command(1, { c: 'live', con: c, on: true });
  });
  expect(r.high).toBeLessThan(2.4);
});

test('goods in a clamp stay put at flying speed', async () => {
  const b = await Bot.at('great');
  b.go(-70, 3.8, 40);
  const c = b.stamp('lifter', -73, 4.5, 40, 0);
  b.sit(c);
  const w = b.g.world;
  const grip = (): number => {
    const m = w.machines.get(c.id)!;
    return dist(w.itemPos(id), m.posOf(find(c, 'clamp')));
  };
  const id = b.items()[0];
  const at = w.machines.get(c.id)!.posOf(find(c, 'clamp'));
  b.load(id, v3(at.x, at.y - 0.45, at.z));
  const far = grip();
  let slip = 0;
  let fast = 0;
  const run = b.run.bind(b);
  b.run = (s, each) => run(s, (t) => {
    slip = Math.max(slip, Math.abs(grip() - far));
    fast = Math.max(fast, w.speedOf(c.id));
    return each?.(t);
  });
  b.fly(c, 60, 180, 30, { limit: 32, land: false });
  expect(fast).toBeGreaterThan(8);
  expect(slip).toBeLessThan(0.02);
}, 30000);

async function yard(): Promise<{ g: Game; p: Player; hold: (at?: Vec) => number }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.sandbox = true;
  const p = g.world.addPlayer(1, 'Đậu', 1);
  p.body.setTranslation(v3(-72, 3.7, 44), true);
  const hold = (at = v3(-72, 3.3, 43.1)): number => {
    const it = g.world.spawnItem('crate', at);
    for (let i = 0; i < 20; i++) g.tick();
    g.command(1, { c: 'grab', item: it.id });
    for (let i = 0; i < 50; i++) g.tick();
    return it.id;
  };
  return { g, p, hold };
}

test('goods stay in the hands of a bean that runs while looking at its feet', async () => {
  const { g, p, hold } = await yard();
  p.input.yaw = Math.PI;
  const id = hold();
  Object.assign(p.input, { mz: -1, run: true, pitch: -1.2 });
  for (let i = 0; i < 150; i++) g.tick();
  expect(p.carry).toBe(id);
  expect(p.body.translation().z).toBeLessThan(31);
});

test('a bean running at a lamp post goes round it, and its ice cream comes along', async () => {
  const b = await Bot.at('cream');
  const lost: number[] = [];
  for (let lane = 47; lane <= 50; lane += 0.2) {
    b.go(24.4, 4.2, 43.7);
    const id = b.items()[0];
    b.load(id, v3(24.4, 4, 44.6));
    Object.assign(b.me.input, { yaw: 0, pitch: 0, mx: 0, mz: 0, run: true });
    b.cmd({ c: 'grab', item: id });
    b.run(1);
    b.run(5, () => {
      const p = b.me.body.translation();
      const yaw = Math.atan2(49 - p.x, lane - p.z);
      Object.assign(b.me.input, { yaw, mx: Math.sin(yaw), mz: Math.cos(yaw) });
      return p.x > 46;
    });
    if (b.me.carry !== id || b.me.body.translation().x < 46) lost.push(+lane.toFixed(1));
  }
  expect(lost).toEqual([]);
}, 30000);

test('goods are fetched from as far as the hands can point', async () => {
  const { p, hold } = await yard();
  p.input.yaw = Math.PI;
  expect(hold(v3(-72, 3.3, 40.6))).toBe(p.carry);
});

test('goods go exactly where they are set down, upright, also on top of each other', async () => {
  const { g, p, hold } = await yard();
  p.input.yaw = Math.PI;
  const spots = [v3(-71.2, 3.21, 42.8), v3(-71.2, 3.64, 42.8)];
  const ids = spots.map((at) => {
    const id = hold();
    g.command(1, { c: 'drop', at });
    for (let i = 0; i < 90; i++) g.tick();
    expect(p.carry).toBe(0);
    return id;
  });
  ids.forEach((id, i) => {
    expect(dist(g.world.itemPos(id), spots[i])).toBeLessThan(0.07);
    expect(rotate(g.world.itemRot(id), v3(0, 1, 0)).y).toBeGreaterThan(0.99);
  });
  // Out of reach means simply letting go.
  const id = hold();
  g.command(1, { c: 'drop', at: v3(-60, 3.2, 30) });
  expect(p.carry).toBe(0);
  expect(dist(g.world.itemPos(id), p.body.translation())).toBeLessThan(1.2);
});

test.each([
  { from: 'behind', x: -1.35, z: 0, least: 8 },
  { from: 'the side', x: 0.75, z: -2.1, least: 8 },
])('crates handed over the rail from $from fill the bed one by one', async ({ x, z, least }) => {
  const b = await Bot.at('cart');
  const c = b.stamp('cart', -73, 3, 36, 0);
  b.run(1);
  const w = b.g.world;
  const m = w.machines.get(c.id)!;
  const rail = c.parts.find((p) => p.kind === 'bamboo')!;
  const pose = (): { p: Vec; q: ReturnType<RAPIER.RigidBody['rotation']> } => ({ p: m.bodyOf(rail).translation(), q: m.bodyOf(rail).rotation() });
  const at0 = c.parts[0];
  const on = (dx: number, dy: number, dz: number): Vec => { const o = m.posOf(at0); const v = rotate(pose().q, v3(dx, dy, dz)); return v3(o.x + v.x, o.y + v.y, o.z + v.z); };
  const me = b.g.world.players.get(1)!;
  // Cells from the rear end, and from the middle of the cart.
  const stand = on(x, 0.3, 1 + z);
  let set = 0;
  for (const id of b.items().slice(0, 8)) {
    b.go(stand.x, 3.7, stand.z);
    b.load(id, v3(stand.x + 0.05, 5.2, stand.z));
    b.cmd({ c: 'grab', item: id });
    b.run(0.5);
    expect(me.carry).toBe(id);
    const goods = b.items().filter((i) => i !== id).map((i) => ({ p: w.itemPos(i), r: 0.21 }));
    const s = bedSlot(c.parts, rail.g, pose(), goods, m.posOf(rail), me.body.translation(), 0.21);
    if (!s) break;
    b.cmd({ c: 'drop', at: s.at, yaw: s.yaw });
    b.run(0.3);
    // Asked for once more by somebody in a hurry, a little beside it: the hands go on with what they are at.
    b.cmd({ c: 'drop', at: v3(s.at.x + 0.3, s.at.y, s.at.z), yaw: s.yaw });
    b.run(1.3);
    expect(dist(w.itemPos(id), s.at)).toBeLessThan(0.09);
    set++;
  }
  expect(set).toBeGreaterThanOrEqual(least);
}, 30000);

test('goods for a full icebox go into the empty one beside it, until all are full', async () => {
  const b = await Bot.at('pho');
  const c = b.stamp('hillvan', 21, 3, 34, 0);
  const w = b.g.world;
  const boxes = c.parts.filter((p) => p.kind === 'icebox');
  const at = w.machines.get(c.id)!.posOf(boxes[1]);
  b.go(at.x, 3.7, at.z + 1.8);
  // Always the same box is pointed at.
  for (const id of [...b.items(), w.spawnItem('pho', v3(at.x, 3.4, at.z + 3)).id]) {
    const full = boxes.every((p) => w.boxed(c.id, p.id));
    w.itemBody(id)!.setTranslation(v3(at.x + 0.8, 3.3, at.z + 1.8), true);
    b.cmd({ c: 'grab', item: id });
    if (full) expect(() => b.cmd({ c: 'use', con: c.id, part: boxes[1].id })).toThrow('Thùng nào cũng có hàng rồi');
    else b.cmd({ c: 'use', con: c.id, part: boxes[1].id });
  }
  expect(boxes.map((p) => !!w.boxed(c.id, p.id))).toEqual([true, true, true]);
});

test('a lamp core knocked on level ground lies down on its hoops, a melon rolls on', async () => {
  const b = await Bot.at('heavy');
  const w = b.g.world;
  const roll = (kind: 'core' | 'melon'): number => {
    const it = w.spawnItem(kind, v3(-72, 3.6, 44));
    b.run(1);
    const from = { ...w.itemPos(it.id) };
    w.itemBody(it.id)!.setLinvel(v3(3, 0, 0), true);
    b.run(12);
    const to = w.itemPos(it.id);
    w.removeItem(it.id);
    return Math.hypot(to.x - from.x, to.z - from.z);
  };
  expect(roll('core')).toBeLessThan(2.5);
  expect(roll('melon')).toBeGreaterThan(3.5);
});

test('goods never go on the posts behind the deck of a boat, unless somebody points right at one', async () => {
  const b = await Bot.at('boat');
  const c = b.stamp('boat', 53, 0, 48, 0);
  const m = b.g.world.machines.get(c.id)!;
  const back = Math.min(...c.parts.map((p) => p.x));
  const posts = c.parts.filter((p) => p.x === back && p.kind === 'wood').map((p) => m.posOf(p));
  expect(posts).toHaveLength(2);
  const mid = (posts[0].z + posts[1].z) / 2;
  const me = v3(posts[0].x - 1, posts[0].y + 0.9, mid);
  const { p, q } = { p: m.bodyOf(c.parts[0]).translation(), q: m.bodyOf(c.parts[0]).rotation() };
  const rail = m.posOf(c.parts.find((x) => x.kind === 'bamboo' && x.x === back + 1)!);
  const goods: { p: Vec; r: number }[] = [];
  for (let n = 0; n < 30; n++) {
    const s = bedSlot(c.parts, c.parts[0].g, { p, q }, goods, v3(rail.x, rail.y, mid), me, 0.21);
    if (!s) break;
    expect(s.at.x).toBeGreaterThan(rail.x + 0.2);
    goods.push({ p: s.at, r: 0.21 });
  }
  expect(goods.length).toBeGreaterThanOrEqual(3);
  expect(bedSlot(c.parts, c.parts[0].g, { p, q }, [], posts[0], me, 0.21)!.at.x).toBeCloseTo(posts[0].x, 2);
  // Nor are they what is meant by room on the other side, once two layers stand everywhere else.
  const { g } = c.parts[0];
  const deck = bedCells(c.parts, g).filter((f) => !f.post).map((f) => m.posOf(f.p));
  const load = (cells: Vec[]): { p: Vec; r: number }[] => cells.flatMap((d) => [0.47, 0.9].map((y) => ({ p: v3(d.x, d.y + y, d.z), r: 0.21 })));
  expect(bedRoom(c.parts, g, { p, q }, load(deck), 0.21)).toBe(false);
  expect(bedRoom(c.parts, g, { p, q }, load(deck.slice(1)), 0.21)).toBe(true);
  b.g.world.dispose();
});

test('only a floor that lets goods slide off is called rimless', () => {
  for (const id of ['cart', 'boat', 'junk', 'coldboat', 'hillvan'] as const) expect(rimless(buildPreset(id).parts)).toBe(false);
  const b = new Builder();
  b.box('wood', 0, 0, 0, 2, 0, 4);
  expect(rimless(b.con.parts)).toBe(true);
  b.box('bamboo', 0, 1, 0, 2, 1, 0);
  b.box('bamboo', 0, 1, 4, 2, 1, 4);
  for (const x of [0, 2]) b.box('bamboo', x, 1, 1, x, 1, 3);
  expect(rimless(b.con.parts)).toBe(false);
});
