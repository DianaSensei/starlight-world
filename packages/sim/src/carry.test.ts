import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Bot } from './bots';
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
