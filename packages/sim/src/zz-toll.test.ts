import { it } from 'vitest';
import { Builder } from './builder';
import { idleInput } from './players';
import { Game } from './game';
import RAPIER from '@dimforge/rapier3d-compat';
import { v3 } from './math';
import { holdRope, type Rope } from './rope';
import type { WorldEvent } from './events';

const town = async (notes: number[], gap = 2) => {
  await RAPIER.init();
  const g = new Game(RAPIER);
  g.sandbox = true;
  const at = v3(-60, 6.25, 44);
  const b = new Builder(at);
  for (let i = 0; i < notes.length * gap; i++) b.put('foundation', i, -4, 0);
  notes.forEach((n, i) => {
    for (let y = -3; y <= 1; y++) b.put('iron', i * gap, y, 0);
    b.put('iron', i * gap, 1, 1);
    b.put('bell', i * gap, 0, 1, { cfg: n });
  });
  const c = b.con;
  c.id = g.world.id();
  c.live = true;
  g.world.rebuild(c);
  return { g, c, bells: c.parts.filter((p) => p.kind === 'bell') };
};
const watch = (g: Game, s: number, f?: (t: number) => void): { t: number; e: Extract<WorldEvent, { t: 'toll' }> }[] => {
  const out: { t: number; e: Extract<WorldEvent, { t: 'toll' }> }[] = [];
  for (let i = 0; i < s * 60; i++) {
    f?.(i / 60);
    g.tick();
    for (const e of g.world.events) if (e.t === 'toll') out.push({ t: i / 60, e });
    g.world.events = [];
  }
  return out;
};
const show = (l: ReturnType<typeof watch>): string => l.map(({ t, e }) => `${t.toFixed(2)}s ${e.note} k${e.k} ${e.how}${e.far ? ` ${e.far.toFixed(1)}m` : ''}`).join(', ') || 'silent';
it('hand', async () => {
  const { g, c, bells } = await town([0, 0, 3]);
  const p = g.world.addPlayer(1, 'A', 1);
  p.body.setTranslation(v3(-60, 4, 46), true);
  watch(g, 1);
  g.command(1, { c: 'use', con: c.id, part: bells[0].id });
  console.log('hand:', show(watch(g, 6)), g.notes.map((n) => n.text));
  console.log('rests after', g.world.machines.get(c.id)!.signal.size, g.world.machines.get(c.id)!.effort.size);
});
it('rope', async () => {
  for (const n of [0, 3, 7]) {
    const { g, c, bells } = await town([n]);
    const w = g.world;
    const p = w.addPlayer(1, 'A', 1);
    p.body.setTranslation(v3(-60, 4, 46.6), true);
    watch(g, 0.5);
    const at = w.machines.get(c.id)!.posOf(bells[0]);
    const r: Rope = { id: w.id(), len: 6, goal: 6, a: { k: 'part', c: c.id, id: bells[0].id, at: v3() }, hands: new Map(), pull: 0, load: 0, slip: 0 };
    w.ropes.set(r.id, r);
    holdRope(w, p, r, 3.45);
    let most = 0;
    const way: string[] = [];
    const l = watch(g, 8, (t) => {
      // Pulls and lets go, once a second.
      p.input = { ...idleInput(), yaw: 0, mz: 0, roll: t > 1 && t % 1.1 < 0.5 && t < 6 };
      const s = w.machines.get(c.id)!.effort.get(-bells[0].id) ?? 0;
      most = Math.max(most, Math.abs(s));
      if (Math.round(t * 60) % 15 === 0 && t < 5) way.push(`${s.toFixed(2)}/${r.pull.toFixed(0)}`);
    });
    console.log(`rope note ${n}: from ${at.y.toFixed(1)} most ${most.toFixed(2)} rad pull ${r.pull.toFixed(0)}:`, show(l).slice(0, 700), '\n   ', way.join(' '));
  }
});
it('throw', async () => {
  for (const kind of ['crate', 'melon', 'snow'] as const) {
    const { g, bells, c } = await town([0]);
    const w = g.world;
    const at = w.machines.get(c.id)!.posOf(bells[0]);
    const i = w.spawnItem(kind, v3(at.x, at.y, at.z + 4));
    i.flung = { by: 1, at: v3(at.x, at.y, at.z + 14), t: w.time };
    w.itemBody(i.id)!.setLinvel(v3(0, 1.6, -9), true);
    console.log(`throw ${kind}:`, show(watch(g, 6)));
  }
});
it('others', async () => {
  const { g, c, bells } = await town([0, 2, 3]);
  const p = g.world.addPlayer(1, 'A', 1);
  p.body.setTranslation(v3(-59, 4, 46), true);
  watch(g, 1);
  for (const b of bells) g.command(1, { c: 'use', con: c.id, part: b.id });
  console.log('chord:', show(watch(g, 1)), g.found);
  g.world.events.push({ t: 'horn', c: 0, p: 0, note: 2, at: v3(-60, 5, 44) });
  // Events pushed from outside live for the step in which they are seen.
  const w = g.world;
  const seen = watch(g, 0.1);
  console.log('horn in tick', show(seen));
  w.explode(v3(-60, 4, 50), 5, 200);
  console.log('boom:', show(watch(g, 3)));
});
