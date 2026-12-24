import { it } from 'vitest';
import { Bot } from './bots';
import { DIRS, type Dir } from './grid';
import { v3, type Vec } from './math';
import type { PartKind } from './parts';
const tower = (b: Bot) => [...b.g.world.constructs.values()].find((c) => c.name === 'Chòi gác')!;
const at = (b: Bot): Vec | undefined => (b.items()[0] ? b.g.world.itemPos(b.items()[0]) : undefined);
const put = (b: Bot, kind: PartKind, x: number, y: number, z: number, dir: Dir = 2, yaw = 0) => {
  const c = tower(b);
  const on = [3, 2, 0, 1, 4, 5].map((d) => c.parts.find((p) => p.x === x + DIRS[d].x && p.y === y + DIRS[d].y && p.z === z + DIRS[d].z)).find(Boolean);
  b.cmd({ c: 'place', kind, con: c.id, x, y, z, dir, yaw, paint: 1, on: on?.id });
  return tower(b).parts.find((p) => p.x === x && p.y === y && p.z === z)!;
};
it('trace', async () => {
  const [x, z] = (process.env.CELL ?? '2,1').split(',').map(Number);
  const b = await Bot.at('bell');
  b.go(-46.9, 8.8, 30.8);
  const winch = put(b, 'winch', x, 11, z, 2, 1);
  const c = tower(b);
  const lever = put(b, 'lever', 1, 11, 1);
  b.cmd({ c: 'wire', con: c.id, a: lever.id, b: winch.id });
  b.cmd({ c: 'tie', to: { k: 'part', c: c.id, id: winch.id, at: v3() } });
  const p = at(b)!;
  b.go(p.x + 0.9, 3.7, p.z);
  b.cmd({ c: 'tie', to: { k: 'item', id: b.items()[0], at: v3(0, 0.23, 0) } });
  b.go(-47.2, 8.7, 30.9);
  b.cmd({ c: 'use', con: c.id, part: lever.id });
  let k = 0;
  b.run(Number(process.env.S ?? 5), (t) => {
    const q = at(b);
    const r = [...b.g.world.ropes.values()][0];
    if (k++ % 8 === 0 && q && r) {
      const v = b.g.world.itemBody(b.items()[0])!.linvel();
      console.log(`${t.toFixed(2)} bell ${q.x.toFixed(2)} ${q.y.toFixed(2)} ${q.z.toFixed(2)} v ${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.z.toFixed(1)} pull ${r.pull.toFixed(0)} len ${r.len.toFixed(2)} by ${[...(r.bends ?? [])].map(([, e]) => e.by.map((n) => `${n.x.toFixed(2)},${n.y.toFixed(2)},${n.z.toFixed(2)}`).join(' > ')).join(' | ')}`);
    }
    return b.g.done.includes('bell');
  });
}, 60_000);
