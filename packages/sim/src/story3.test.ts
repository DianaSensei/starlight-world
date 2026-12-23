import { expect, test } from 'vitest';
import { Bot } from './bots';
import { v3 } from './math';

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

test('eggs: a drone lands two baskets softly on the sky island', async () => {
  const b = await Bot.at('eggs');
  b.go(26, 25, -60);
  const c = b.stamp('drone', 26, 24, -58, 0);
  b.sit(c);
  const m = b.g.world.machines.get(c.id)!;
  for (const [k, id] of b.items().entries()) {
    const bed = m.posOf(c.parts.find((p) => p.kind === 'bamboo' && p.x === c.parts[0].x + 2 && p.z === c.parts[0].z + 2 * k)!);
    b.load(id, v3(bed.x, bed.y + 0.5, bed.z));
  }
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
  const cl = c.parts.find((p) => p.kind === 'clamp')!;
  const at = w.machines.get(c.id)!.posOf(cl);
  b.load(id, v3(at.x, at.y - 0.45, at.z));
  b.cmd({ c: 'live', con: c.id, on: true });
  b.run(110, () => b.g.done.includes('ghost'));
  expect(b.g.done).toContain('ghost');
}, 30000);

test('great: a lifter carries three 45 kg cores to the sky', async () => {
  const b = await Bot.at('great');
  const w = b.g.world;
  b.go(-70, 3.8, 40);
  const c = b.stamp('lifter', -73, 4.5, 40, 0);
  b.sit(c);
  for (let trip = 0; trip < 3; trip++) {
    const id = b.items()[0];
    const cl = w.constructs.get(c.id)!.parts.find((p) => p.kind === 'clamp')!;
    const at = w.machines.get(c.id)!.posOf(cl);
    b.load(id, v3(at.x, at.y - 0.45, at.z));
    b.fly(c, -20, -121, 55, { limit: 90 });
    b.run(3);
    if (b.items().length !== 2 - trip) break;
    if (trip < 2) b.fly(c, -73, 40, 55, { limit: 90 });
  }
  expect(b.g.done).toContain('great');
}, 60000);
