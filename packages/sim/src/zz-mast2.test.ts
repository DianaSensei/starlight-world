import { it } from 'vitest';
import { Bot } from './bots';
import { v3 } from './math';
import { drive } from './testkit';
it('mast', async () => {
  const [dx, dz] = [0, 3];
  const b = await Bot.at('bell');
  b.go(-52, 3.7, 33);
  const c = b.stamp('mast', (-99 + dx) * 0.5 + 0.1, 2.6, (58 + dz) * 0.5 + 0.1);
  b.run(0.5);
  const r = [...b.g.world.ropes.values()][0];
  const id = b.items()[0];
  const p = b.g.world.itemPos(id);
  b.go(p.x, 3.7, p.z + 0.9);
  r.b = { k: 'item', id, at: v3(0, 0.23, 0) };
  b.sit(c);
  let k = 0;
  b.run(9, (t) => {
    drive(b.me, { act: 1 });
    const q = b.items()[0] ? b.g.world.itemPos(b.items()[0]) : undefined;
    if (k++ % 20 === 0 && q && t > 3.5) console.log(`${t.toFixed(2)} bell ${q.x.toFixed(2)} ${q.y.toFixed(2)} ${q.z.toFixed(2)} pull ${r.pull.toFixed(0)} len ${r.len.toFixed(2)} via ${r.via?.map((v) => v.s.toFixed(2))} by ${[...(r.bends ?? [])].map(([k, e]) => k + ':' + e.by.map((n) => `${n.x.toFixed(2)},${n.y.toFixed(2)},${n.z.toFixed(2)}`).join(' > ')).join(' | ')}`);
    return b.g.done.includes('bell');
  });
}, 60_000);
