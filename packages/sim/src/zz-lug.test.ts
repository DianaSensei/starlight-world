import RAPIER from '@dimforge/rapier3d-compat';
import { it } from 'vitest';
import { Game } from './game';
import { v3 } from './math';
import { raiseLookout } from './lookout';
import { makeWorld } from './testkit';

const go = async (kind: 'bell' | 'core' | 'heavy', n: number, strong: boolean): Promise<string> => {
  await makeWorld();
  const g = new Game(RAPIER);
  raiseLookout(g);
  const w = g.world;
  const it = w.spawnItem(kind, v3(-46.5, 3.4, 38.4));
  const ps = Array.from({ length: n }, (_, i) => w.addPlayer(i + 1, `B${i}`, 1));
  ps.forEach((p, i) => {
    p.body.setTranslation(v3(-46.9 + i * 0.8, 3.7, 37.6), true);
    if (strong) void p;
  });
  const run = (s: number, f?: (t: number) => boolean | void): number => { for (let i = 0; i < s * 60; i++) { if (f?.(i / 60)) return i / 60; g.tick(); w.events = []; } return s; };
  run(0.6);
  ps.forEach((p) => g.command(p.id, { c: 'haul', item: it.id }));
  run(0.5);
  let best = -99;
  const t = run(30, () => {
    ps.forEach((p, i) => {
      const at = p.body.translation();
      p.input.mx = Math.max(-1, Math.min(1, (-46.9 + i * 0.8 - at.x) * 2));
      p.input.mz = -1;
      p.input.yaw = Math.PI;
      if (!p.haul && !p.body.isSleeping()) g.command(p.id, { c: 'haul', item: it.id });
    });
    const p = w.itemPos(it.id);
    best = Math.max(best, p.y);
    return p.y > 8 && p.z < 31.4;
  });
  const at = w.itemPos(it.id);
  return `${kind} beans ${n}${strong ? ' strong' : ''}: ${t.toFixed(1)} s, best height ${best.toFixed(2)}, at ${at.x.toFixed(1)} ${at.y.toFixed(1)} ${at.z.toFixed(1)}`;
};
it('drags', async () => {
  for (const [k, n, s] of [['bell', 1, false], ['bell', 2, false], ['bell', 1, true], ['core', 1, false], ['heavy', 1, false], ['heavy', 2, false]] as const) console.log(await go(k, n, s));
}, 120_000);
