import { expect, test } from 'vitest';
import { Bot } from './bots';
import { CELL, DIRS } from './grid';
import { grip } from './handling';
import { add, addScaled, v3 } from './math';
import { drive } from './testkit';

test('heavy: a clamp truck takes 70 kg boxes over the bridge', async () => {
  const b = await Bot.at('heavy');
  b.bridge();
  const c = b.stamp('tug', -77.5, 3, 22, 3);
  b.sit(c);
  const w = b.g.world;
  const p = b.items().map((i) => w.itemPos(i));
  const mid = (p[0].x + p[1].x) / 2;
  // Roll up between them until both clamps bite.
  b.steer(c, [[mid, p[0].z + 1]], { top: 1.6, near: 0.3, limit: 9 });
  b.steer(c, [[-72, 38], [-60, 40.7], [-52, 40.7], [-36, 40.7], [-20, 40.7], [-6, 40]], { top: 5, near: 0.8, limit: 60, slow: 1 });
  b.run(3);
  expect(b.g.done).toContain('heavy');
}, 30000);

test('heavy: with one box held, driving straight at the other one is near enough for the clamp beside it', async () => {
  for (const which of [0, 1]) for (const off of [-0.6, -0.3, 0, 0.3, 0.6]) {
    const b = await Bot.at('heavy');
    const w = b.g.world;
    const [one, other] = b.items();
    const c = b.stamp('tug', -77.5, 3, 22, 3);
    b.sit(c);
    const m = w.machines.get(c.id)!;
    const clamp = c.parts.filter((p) => p.kind === 'clamp')[which];
    w.itemBody(one)!.setTranslation(grip(m.posOf(clamp), m.dirOf(clamp, DIRS[clamp.dir]), 0.23), true);
    b.run(0.4);
    expect(w.items.get(one)!.fixed?.p).toBe(clamp.id);
    const { x } = b.pos(c);
    w.itemBody(other)!.setTranslation({ x: x + off, y: 3.3, z: 29.25 }, true);
    b.run(0.3);
    b.steer(c, [[x, 31]], { top: 1.5, near: 0.3, limit: 6 });
    // Further to the other side it runs into the box that is held already.
    const free = which ? 0.5 : -0.5;
    if (Math.abs(off - free) < 0.6) expect(w.items.get(other)!.fixed?.c, `held by ${which}, the other ${off} beside the seat`).toBe(c.id);
  }
}, 60000);

test('a clamp does not tug for ever at goods on a step that it cannot reach', async () => {
  const b = await Bot.at('heavy');
  const w = b.g.world;
  const c = b.stamp('tug', -70, 3, 39, 0);
  b.sit(c);
  b.run(1);
  const m = w.machines.get(c.id)!;
  const clamp = c.parts.find((p) => p.kind === 'clamp')!;
  const dir = m.dirOf(clamp, DIRS[clamp.dir]);
  const mouth = m.posOf(clamp);
  // As if it lay on a step: in front of the mouth, and a third of a metre above it.
  const at = add(addScaled(mouth, dir, CELL + 0.34), v3(0, 0.33, 0.1));
  const it = w.spawnItem('crate', at);
  w.itemBody(it.id)!.setGravityScale(0, true);
  b.run(1);
  let most = 0;
  for (let i = 0; i < 40; i++) {
    b.run(0.05);
    const v = w.itemBody(it.id)!.linvel();
    most = Math.max(most, Math.hypot(v.x, v.z));
  }
  expect(w.items.get(it.id)!.fixed).toBeFalsy();
  expect(most).toBeLessThan(0.2);
}, 20000);

test('eggs: a drone lands two baskets softly on the sky island', async () => {
  const b = await Bot.at('eggs');
  b.go(26, 25, -60);
  const c = b.stamp('drone', 26, 24, -58, 0);
  b.sit(c);
  for (const [k, id] of b.items().entries()) b.g.world.fix(id, c.id, c.parts.filter((p) => p.kind === 'icebox')[k].id, true);
  b.run(1);
  b.fly(c, -20, -121, 55, { limit: 70 });
  b.run(4);
  expect(b.g.done).toContain('eggs');
}, 30000);

test('ghost: a pilotless drone brings a crate to the frozen island', async () => {
  const b = await Bot.at('ghost');
  const w = b.g.world;
  b.go(-88, 5, -78);
  b.cmd({ c: 'place', kind: 'foundation', con: 0, x: -178, y: 7, z: -164, dir: 2, yaw: 0, paint: 0 });
  b.cmd({ c: 'place', kind: 'beacon', con: 0, x: -178, y: 8, z: -164, dir: 2, yaw: 0, paint: 0 });
  b.go(-70, 3.8, 32);
  const id = b.items()[0];
  const c = b.stamp('ghost', -73, 4.5, 38, 0);
  // Handed over under the belly, before the machine runs.
  const cl = c.parts.find((p) => p.kind === 'clamp')!;
  const at = w.machines.get(c.id)!.posOf(cl);
  b.go(at.x, at.y - 0.4, at.z - 1.6);
  b.load(id, v3(at.x, at.y - 0.4, at.z - 2.4));
  b.cmd({ c: 'grab', item: id });
  b.run(0.5);
  b.cmd({ c: 'use', con: c.id, part: cl.id });
  b.run(0.5);
  expect(w.items.get(id)!.fixed).toMatchObject({ c: c.id, p: cl.id });
  b.cmd({ c: 'live', con: c.id, on: true });
  b.run(110, () => b.g.done.includes('ghost'));
  expect(b.g.done).toContain('ghost');
}, 30000);

test('great: a lifter fetches three 45 kg cores from the grass and carries them to the sky', async () => {
  const b = await Bot.at('great');
  const w = b.g.world;
  b.go(-70, 3.8, 40);
  const c = b.stamp('lifter', -73, 4.5, 40, 0);
  b.sit(c);
  for (let trip = 0; trip < 3; trip++) {
    const core = w.itemPos(b.items()[0]);
    b.fly(c, core.x, core.z, 55, { limit: 90, land: false });
    // Only C from here on: it finds the core below and closes its clamp on it.
    b.run(40, () => {
      drive(b.me, { down: 1 });
      return b.items().some((i) => w.items.get(i)!.fixed);
    });
    expect(b.items().filter((i) => w.items.get(i)!.fixed?.c === c.id).length).toBe(1);
    b.fly(c, -20, -121, 55, { limit: 90 });
    b.run(3);
    expect(b.items().length).toBe(2 - trip);
  }
  expect(b.g.done).toContain('great');
}, 60000);
