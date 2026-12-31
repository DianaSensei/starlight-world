import { expect, test } from 'vitest';
import { toBlueprint } from './blueprint';
import { Bot } from './bots';
import { Builder } from './builder';
import { v3 } from './math';

test('goods go round and round on belts that turn off to the side, without any walls', async () => {
  const b = await Bot.at('ghost');
  const w = b.g.world;
  const plan = new Builder();
  const [W, H] = [8, 5];
  plan.box('foundation', 0, 0, 0, W, 0, H);
  for (let x = 0; x < W; x++) plan.put('belt', x, 1, 0, { yaw: 1 });
  for (let z = 0; z < H; z++) plan.put('belt', W, 1, z, { yaw: 0 });
  for (let x = W; x > 0; x--) plan.put('belt', x, 1, H, { yaw: 3 });
  for (let z = H; z > 0; z--) plan.put('belt', 0, 1, z, { yaw: 2 });
  for (const x of [3, 4]) plan.put('battery', x, 1, 2);
  b.g.sandbox = true;
  b.go(-72, 4, 34);
  b.cmd({ c: 'stamp', plan: toBlueprint(plan.con, 'Vòng băng', plan.ropes), x: -144, y: 10, z: 80, yaw: 0 });
  const con = [...w.constructs.values()].at(-1)!;
  const m = w.machines.get(con.id)!;
  const belts = con.parts.filter((p) => p.kind === 'belt').map((p) => m.posOf(p));
  const goods = [0, 6, 13, 19].map((i) => w.spawnItem(i === 13 ? 'melon' : 'crate', v3(belts[i].x, belts[i].y + 0.5, belts[i].z)).id);
  b.cmd({ c: 'live', con: con.id, on: true });
  const seen = goods.map(() => new Set<number>());
  b.run(60, () => {
    goods.forEach((id, i) => {
      const at = w.itemPos(id);
      const near = belts.findIndex((q) => Math.hypot(q.x - at.x, q.z - at.z) < 0.36 && at.y > q.y + 0.2);
      if (near >= 0) seen[i].add(near);
    });
  });
  // Each has been on every belt, and still lies on one.
  for (const s of seen) expect(s.size).toBe(belts.length);
  for (const id of goods) {
    const at = w.itemPos(id);
    expect(belts.some((q) => Math.hypot(q.x - at.x, q.z - at.z) < 0.36 && at.y > q.y + 0.2)).toBe(true);
  }
}, 60000);
