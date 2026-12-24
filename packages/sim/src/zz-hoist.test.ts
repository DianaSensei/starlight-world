import { it } from 'vitest';
import { Bot } from './bots';
import { DIRS, type Dir } from './grid';
import { v3, type Vec } from './math';
import { idleInput } from './players';
import { holdRope, type Rope } from './rope';
import type { PartKind } from './parts';

const tower = (b: Bot) => [...b.g.world.constructs.values()].find((c) => c.name === 'Chòi gác')!;
const at = (b: Bot): Vec | undefined => (b.items()[0] ? b.g.world.itemPos(b.items()[0]) : undefined);
const say = (b: Bot, name: string, t: number): void => {
  const p = at(b);
  console.log(`${name}: ${t.toFixed(1)} s, done ${b.g.done.includes('bell')}${p ? `, bell at ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}` : ''}, parts ${tower(b).parts.length}, bell part ${tower(b).parts.filter((q) => q.kind === 'bell').map((q) => `${q.x},${q.y},${q.z}`)}, log ${b.log.length ? b.log[0].slice(0, 100) : '-'}`);
};
const put = (b: Bot, kind: PartKind, x: number, y: number, z: number, dir: Dir = 2, yaw = 0) => {
  const c = tower(b);
  const on = [3, 2, 0, 1, 4, 5].map((d) => c.parts.find((p) => p.x === x + DIRS[d].x && p.y === y + DIRS[d].y && p.z === z + DIRS[d].z)).find(Boolean);
  b.cmd({ c: 'place', kind, con: c.id, x, y, z, dir, yaw, paint: 1, on: on?.id });
  return tower(b).parts.find((p) => p.x === x && p.y === y && p.z === z)!;
};
const cell = (x: number, y: number, z: number): Vec => v3((-95 + x) * 0.5 + 0.25, (5 + y) * 0.5 + 0.25, (58 + z) * 0.5 + 0.25);
const lift = (b: Bot, name: string, winch: ReturnType<typeof put>, via: ReturnType<typeof put>[], s = 30): void => {
  const c = tower(b);
  const lever = put(b, 'lever', 1, 11, 1);
  b.cmd({ c: 'wire', con: c.id, a: lever.id, b: winch.id });
  b.cmd({ c: 'tie', to: { k: 'part', c: c.id, id: winch.id, at: v3() } });
  for (const v of via) b.cmd({ c: 'tie', to: { k: 'part', c: c.id, id: v.id, at: v3() } });
  const p = at(b)!;
  b.go(p.x + 0.9, 3.7, p.z);
  b.cmd({ c: 'tie', to: { k: 'item', id: b.items()[0], at: v3(0, 0.23, 0) } });
  b.go(-47.2, 8.7, 30.9);
  b.cmd({ c: 'use', con: c.id, part: lever.id });
  const way: string[] = [];
  const t = b.run(s, (t) => {
    const q = at(b);
    if (Math.round(t * 60) % 120 === 0 && q) way.push(`${q.x.toFixed(1)},${q.y.toFixed(1)}/${[...b.g.world.ropes.values()][0]?.pull.toFixed(0)}`);
    return b.g.done.includes('bell');
  });
  b.run(2);
  say(b, name, t);
  console.log('   ', way.join(' '));
};
it('winch on the floor', async () => {
  for (const [x, z] of [[2, 2], [2, 1], [1, 2]] as const) {
    const b = await Bot.at('bell');
    b.go(-46.9, 8.8, 30.8);
    lift(b, `winch at ${x},${z}`, put(b, 'winch', x, 11, z, 2, 1), []);
  }
}, 60_000);
it('winch and a pulley under the eaves', async () => {
  for (const [px, py, pz] of [[0, 14, 1], [0, 13, 2], [1, 14, 2], [0, 14, 3]] as const) {
    const b = await Bot.at('bell');
    b.go(-46.9, 8.8, 30.8);
    const w = put(b, 'winch', 2, 11, 2, 2, 1);
    let v;
    try {
      v = put(b, 'pulley', px, py, pz, 3);
    } catch (e) {
      console.log(px, py, pz, String(e));
      continue;
    }
    lift(b, `pulley at ${px},${py},${pz}`, w, [v]);
  }
}, 60_000);
it('two beans pull from the top', async () => {
  for (const n of [2]) {
    const b = await Bot.at('bell');
    const w = b.g.world;
    const other = w.addPlayer(2, 'Kia', 2);
    const id = b.items()[0];
    const r: Rope = { id: w.id(), len: 9, goal: 9, a: { k: 'item', id, at: v3(0, 0.23, 0) }, hands: new Map(), pull: 0, load: 0, slip: 0 };
    w.ropes.set(r.id, r);
    b.me.body.setTranslation(v3(-46.2, 8.8, 30.6), true);
    other.body.setTranslation(n > 1 ? v3(-46.2, 8.8, 29.9) : v3(-70, 4, 40), true);
    b.run(0.4);
    holdRope(w, b.me, r, 7.6);
    if (n > 1) holdRope(w, other, r, 7.9);
    const pull = { ...idleInput(), yaw: -Math.PI / 2, roll: true };
    b.me.input = pull;
    if (n > 1) other.input = pull;
    const t = b.run(20, () => b.g.done.includes('bell'));
    b.run(2);
    say(b, `${n} beans by hand`, t);
  }
}, 60_000);
void cell;
