import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Builder } from './builder';
import { Game } from './game';
import { buildPreset } from './presets';
import { slabs } from './slab';
import { drive, drop, find, makeWorld, pilot } from './testkit';

test('a cart rolls over a floor of blocks without bouncing on the seams', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  const b = new Builder();
  b.box('foundation', 0, 0, -10, 80, 0, 10);
  drop(g.world, b.con, -144, 120, 88, false);
  const c = drop(g.world, buildPreset('cart'), -138, 121, 88);
  const p = pilot(g.world, c);
  const body = g.world.machines.get(c.id)!.bodyOf(find(c, 'seat'));
  let bump = 0;
  for (let i = 0; i < 200; i++) {
    drive(p, { fwd: 1 });
    g.tick();
    // The first two seconds include the landing after the drop.
    if (i > 120) bump = Math.max(bump, Math.abs(body.linvel().y));
  }
  expect(g.world.speedOf(c.id)).toBeGreaterThan(6.5);
  expect(bump).toBeLessThan(0.3);
});

test('slabs join open tops of the same skin and leave the rest alone', () => {
  const b = new Builder();
  b.box('wood', 0, 0, 0, 3, 0, 1);
  b.put('iron', 1, 1, 0);
  b.put('wedge', 4, 0, 0);
  const cells = new Set(b.con.parts.map((p) => `${p.x},${p.y},${p.z}`));
  const list = slabs(b.con.parts, (p) => cells.has(`${p.x},${p.y + 1},${p.z}`), (p) => p.kind);
  const area = list.reduce((n, s) => n + (s.x1 - s.x0 + 1) * (s.z1 - s.z0 + 1), 0);
  // Eight wood tops, one of them under the iron block; single leftovers stay single blocks.
  expect(area).toBeGreaterThanOrEqual(6);
  expect(area).toBeLessThanOrEqual(7);
  expect(list.every((s) => s.y === 0 && s.part.kind === 'wood')).toBe(true);
});
