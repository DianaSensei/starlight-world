import { it } from 'vitest';
import { Bot } from './bots';
import { v3 } from './math';
import { drive } from './testkit';
it('mast', async () => {
  for (const [dx, dz] of [[1, 1], [2, 1], [2, 3], [3, 1], [3, 3], [1, 3], [1, 2]] as const) {
    const b = await Bot.at('bell');
    b.go(-52, 3.7, 33);
    let c;
    try {
      c = b.stamp('mast', (-99 + dx) * 0.5 + 0.1, 2.6, (58 + dz) * 0.5 + 0.1);
    } catch (e) {
      console.log(dx, dz, String(e));
      continue;
    }
    b.run(0.5);
    const r = [...b.g.world.ropes.values()][0];
    const id = b.items()[0];
    const p = b.g.world.itemPos(id);
    b.go(p.x, 3.7, p.z + 0.9);
    // The loose end is tied to the bell.
    r.b = { k: 'item', id, at: v3(0, 0.23, 0) };
    b.sit(c);
    const way: string[] = [];
    const t = b.run(25, (t) => {
      drive(b.me, { act: 1 });
      const q = b.items()[0] ? b.g.world.itemPos(b.items()[0]) : undefined;
      if (Math.round(t * 60) % 60 === 0 && q) way.push(`${q.x.toFixed(1)},${q.y.toFixed(1)}/${r.pull.toFixed(0)}`);
      return b.g.done.includes('bell');
    });
    console.log(`mast ${dx},${dz}: ${t.toFixed(1)} s done ${b.g.done.includes('bell')} log ${b.log.slice(0, 2).join(' ').slice(0, 160)}\n   ${way.join(' ')}`);
  }
}, 60_000);
