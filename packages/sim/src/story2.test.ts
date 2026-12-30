import { expect, test } from 'vitest';
import { Bot } from './bots';
import { v3 } from './math';
import { goodsIn } from './testkit';

test('lamps: five lanterns that follow day and night by themselves', async () => {
  const b = await Bot.at('lamps');
  const said: string[] = [];
  const note = b.g.note.bind(b.g);
  b.g.note = (to, kind, text, more) => (said.push(text), note(to, kind, text, more));
  b.go(4, 4, 47);
  b.stamp('lights', 4, 2.5, 43, 0);
  b.cmd({ c: 'sleep', to: 'night' });
  b.run(2);
  b.cmd({ c: 'sleep', to: 'day' });
  b.run(2);
  b.run(1);
  if (b.g.active.length) {
    b.cmd({ c: 'sleep', to: 'night' });
    b.run(2);
  }
  expect(b.g.done).toContain('lamps');
  // One half of it asks for the other; nothing is asked for any more once both are done.
  expect(said.filter((t) => /Giờ (chờ|xem)/.test(t))).toHaveLength(1);
}, 30000);

test('boat: crates and melons reach the fishing village whole', async () => {
  const b = await Bot.at('boat');
  b.go(47, 1.6, 48);
  const c = b.stamp('boat', 53, 0, 48, 0);
  b.sit(c);
  b.run(1.5);
  const m = b.g.world.machines.get(c.id)!;
  for (const [k, id] of b.items().entries()) {
    // All of them on the floor, as hands put them down: a melon on top of a crate would fall off on the way.
    const bed = m.posOf(c.parts.find((p) => p.kind === 'wood' && p.x === c.parts[0].x + 1 + (k % 3) && p.y === c.parts[0].y && p.z === c.parts[0].z + 1 + Math.floor(k / 3))!);
    b.load(id, v3(bed.x, bed.y + 0.6, bed.z));
  }
  b.run(1);
  b.steer(c, [[66, 50], [88, 67], [98, 71], [104, 71]], { near: 1.5, limit: 50, wide: 6 });
  b.run(4);
  expect(b.g.done).toContain('boat');
}, 30000);

test('wind: four turbines on the hill give 600 W', async () => {
  const b = await Bot.at('wind');
  b.go(26, 25, -60);
  b.stamp('windmill', 24, 23.5, -64, 0);
  b.run(120, () => b.g.active.length === 0);
  expect(b.g.done).toContain('wind');
}, 30000);

test('the cooler keeps goods cold while the boat still waits to be let go', async () => {
  const b = await Bot.at('cream');
  b.go(47, 1.6, 48);
  const c = b.stamp('coldboat', 53, 0, 48, 0);
  expect(c.live).toBe(false);
  const id = b.items()[0];
  b.g.world.fix(id, c.id, c.parts.find((p) => p.kind === 'icebox')!.id, true);
  b.run(25);
  expect(b.g.world.items.get(id)!.temp).toBeLessThan(-15);
}, 30000);

test('cream: stays frozen from the market to the hot forge', async () => {
  const b = await Bot.at('cream');
  b.go(47, 1.6, 48);
  const c = b.stamp('coldboat', 53, 0, 48, 0);
  b.sit(c);
  b.run(1);
  const boxes = c.parts.filter((p) => p.kind === 'icebox');
  for (const [i, id] of b.items().entries()) b.g.world.fix(id, c.id, boxes[i].id, true);
  // Out of the basin, up the strait between the market and the fire island.
  b.steer(c, [[66, 50], [74, 30], [76, -20], [78, -45], [84, -53], [91.5, -53]], { near: 1.5, limit: 75, wide: 6 });
  for (const i of goodsIn(b.g.world)) expect(i.temp).toBeLessThan(-15);
  b.run(4);
  expect(b.g.done).toContain('cream');
}, 30000);
