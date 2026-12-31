import { expect, test } from 'vitest';
import { Bot } from './bots';
import { Builder } from './builder';
import { toBlueprint, type Blueprint } from './blueprint';
import { v3 } from './math';

const PAD = { x: -70.5, z: 38 };
const SHOP = { x: -70.5, z: 8 };

/** Two autopilots, one for the way out and one for the way home; a memory changes over three seconds after each landing. The clamp holds on the way out. */
function shuttle(): Blueprint {
  const b = new Builder();
  b.box('bamboo', -1, 0, -1, 1, 0, 1);
  for (const s of [1, -1]) {
    b.box('bamboo', Math.min(2 * s, 3 * s), 0, 0, Math.max(2 * s, 3 * s), 0, 0);
    b.box('bamboo', 0, 0, Math.min(2 * s, 3 * s), 0, 0, Math.max(2 * s, 3 * s));
  }
  const spots = [[3, 1], [3, -1], [-3, 1], [-3, -1], [1, 3], [-1, 3], [1, -3], [-1, -3]] as const;
  for (const [x, z] of spots) b.put('bamboo', x, 0, z);
  const out = b.put('autopilot', 1, 1, 0, { yaw: 1, cfg: 1 });
  const home = b.put('autopilot', 1, 1, 1, { yaw: 1, cfg: 2 });
  b.put('gyro', -1, 1, 0);
  b.put('balloon', 0, 1, 0);
  for (const [x, z] of [[0, 1], [0, -1], [-1, 1], [-1, -1]]) b.put('battery', x, 1, z);
  const clamp = b.put('clamp', 0, -1, 0, { dir: 3 });
  const mem = b.put('memory', 1, 1, -1);
  const wait = b.put('timer', 2, 1, 0, { cfg: 3 });
  const not = b.put('not', -2, 1, 0);
  const or = b.put('or', 0, 1, 2);
  for (const [x, z] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) b.box('bamboo', x, -2, z, x, -1, z);
  for (const [x, z] of spots) {
    const f = b.put('fan', x, 1, z);
    b.wire(out, f);
    b.wire(home, f);
  }
  for (const [from, to] of [[out, or], [home, or], [or, wait], [wait, mem], [mem, home], [mem, not], [not, out], [not, clamp]] as const) b.wire(from, to);
  return toBlueprint(b.con, 'Máy bay đưa hàng', b.ropes);
}

test('a machine with two autopilots carries goods out and comes home, and turns round once at each end', async () => {
  const b = await Bot.at('ghost');
  const w = b.g.world;
  const cell = (v: number): number => Math.floor(v * 2 + 1e-6);
  const flag = (x: number, z: number, cfg: number): void => {
    b.go(x + 2, w.terrain.at(x, z) + 1.5, z);
    const y = Math.floor(w.terrain.at(x, z) * 2 + 0.5);
    b.cmd({ c: 'place', kind: 'foundation', con: 0, x: cell(x), y, z: cell(z), dir: 2, yaw: 0, paint: 0 });
    b.cmd({ c: 'place', kind: 'beacon', con: 0, x: cell(x), y: y + 1, z: cell(z), dir: 2, yaw: 0, paint: 0 });
    for (const p of [...w.constructs.values()].at(-1)!.parts) if (p.kind === 'beacon') p.cfg = cfg;
  };
  flag(SHOP.x, SHOP.z, 1);
  flag(PAD.x, PAD.z, 2);
  b.go(-70, 3.8, 32);
  b.cmd({ c: 'stamp', plan: shuttle(), x: cell(-73), y: cell(4.5), z: cell(38), yaw: 0 });
  const c = [...w.constructs.values()].at(-1)!;
  const grip = c.parts.find((p) => p.kind === 'clamp')!;
  const memory = c.parts.find((p) => p.kind === 'memory')!;
  const p0 = w.machines.get(c.id)!.posOf(grip);
  const crate = w.spawnItem('crate', v3(p0.x, p0.y - 0.45, p0.z)).id;
  b.cmd({ c: 'live', con: c.id, on: true });
  const turns: { t: number; home: boolean }[] = [];
  let home = false;
  b.run(120, (t) => {
    if (!!memory.on === home) return;
    home = !!memory.on;
    turns.push({ t: Math.round(t), home });
  });
  // Out and home by turns, and never twice at one end.
  expect(turns.length).toBeGreaterThan(3);
  expect(turns.map((q) => q.home)).toEqual(turns.map((_, i) => i % 2 === 0));
  for (const [i, q] of turns.entries()) if (i) expect(q.t - turns[i - 1].t).toBeGreaterThan(10);
  const at = w.itemPos(crate)!;
  expect(Math.hypot(at.x - SHOP.x, at.z - SHOP.z)).toBeLessThan(4);
  expect(b.log).toEqual([]);
}, 60000);
