import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Bot } from './bots';
import { Game } from './game';
import { v3 } from './math';
import { goodsIn } from './testkit';

test('cart: eight crates over a bridge in one trip', async () => {
  const b = await Bot.at('cart');
  b.bridge();
  const c = b.stamp('cart', -73, 3, 36, 0);
  b.sit(c);
  const m = b.g.world.machines.get(c.id)!;
  let k = 0;
  // The bed is three cells wide and lies behind the seat.
  for (const id of b.items()) {
    const bed = m.posOf(c.parts.find((p) => p.kind === 'wood' && p.x === c.parts[0].x + 1 + (k % 3) && p.y === c.parts[0].y && p.z === c.parts[0].z + 1 + Math.floor(k / 3))!);
    b.load(id, v3(bed.x, bed.y + 0.55, bed.z));
    k++;
  }
  b.run(1);
  b.steer(c, [[-60, 40.7], [-36, 40.7], [-20, 40.7], [-0.5, 40]], { top: 5, near: 0.8 });
  b.run(3);
  expect(b.g.done).toContain('cart');
}, 30000);

test('pho: three pots still hot on the windy hill', async () => {
  const b = await Bot.at('pho');
  const c = b.stamp('hillvan', 21, 3, 36, 0);
  b.sit(c);
  for (const [i, id] of b.items().entries()) b.g.world.fix(id, c.id, c.parts.filter((p) => p.kind === 'icebox')[i].id, true);
  b.steer(c, [[22, 22], [22, 12], [20.8, -6], [20, -20], [20.6, -35], [22, -47], [20.2, -58.5]], { top: 8, near: 1.4, limit: 75 });
  for (const i of goodsIn(b.g.world)) expect(i.temp).toBeGreaterThan(70);
  b.run(3);
  expect(b.g.done).toContain('pho');
}, 30000);

test('a save made on the road keeps the soup shut in its boxes', async () => {
  const b = await Bot.at('pho');
  const c = b.stamp('hillvan', 21, 3, 36, 0);
  b.sit(c);
  const [first, second] = b.items();
  const box = c.parts.filter((p) => p.kind === 'icebox');
  b.g.world.fix(first, c.id, box[0].id, true);
  b.g.world.fix(second, c.id, box[1].id, true);
  b.steer(c, [[22, 22]], { top: 6, near: 2, limit: 20 });
  const h = new Game(RAPIER);
  h.load(JSON.parse(JSON.stringify(b.g.save())));
  h.world.addPlayer(1, 'Đậu', 1);
  for (let i = 0; i < 180; i++) h.tick();
  const items = goodsIn(h.world);
  const van = [...h.world.machines.values()][0];
  expect(items).toHaveLength(3);
  expect(items.filter((i) => i.fixed?.box && i.fixed.c === van.con.id)).toHaveLength(2);
  for (const i of items.filter((x) => x.fixed)) {
    const at = van.posOf(van.byId.get(i.fixed!.p)!);
    const p = h.world.itemPos(i.id);
    expect(Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z)).toBeLessThan(0.2);
    expect(i.temp).toBeGreaterThan(75);
  }
}, 30000);
