import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror } from '@starlight/net';
import { blocked, buildPreset, BUILDINGS, CRAGS, gridCentre, resourceNodes, toBlueprint } from '@starlight/sim';
import { expect, test } from 'vitest';
import { taken } from './pick';

/** What the preview calls free is built with one click: it has to see exactly what the rules see. */
test('the preview and the rules agree on what stands in the way', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  h.game.sandbox = true;
  const m = new Mirror();
  const me = h.join((s) => m.take(s), 'Đậu', 1) as { id: number };
  const { world } = h.game;
  const { terrain } = world;
  const cell = (v: number): number => Math.floor(v / 0.5 + 1e-6);
  world.players.get(me.id)!.body.setTranslation({ x: -72, y: 4, z: 47 }, true);
  h.receive(me.id, { t: 'cmd', cmd: { c: 'stamp', plan: toBlueprint(buildPreset('cart'), 'Xe'), x: cell(-68), y: 6, z: cell(52), yaw: 0 } });
  for (const [i, x] of [-72, -70, -68].entries()) world.spawnItem((['crate', 'pho', 'pig'] as const)[i], { x, y: 3.6, z: 43.3 });
  for (let i = 0; i < 90; i++) {
    h.step();
    m.frame(1 / 60, 0.05);
  }
  const nodes = resourceNodes(terrain);
  const odd: string[] = [];
  let hits = 0;
  const look = (x: number, z: number, r: number): void => {
    for (let i = cell(x - r); i <= cell(x + r); i++) for (let k = cell(z - r); k <= cell(z + r); k++) {
      const ground = cell(terrain.at((i + 0.5) / 2, (k + 0.5) / 2) + 0.4);
      for (const j of [ground - 1, ground, ground + 2]) {
        const at = gridCentre(i, j, k);
        const no = blocked(h.game, at, { x: 0, y: 0, z: 0, w: 1 }, -1);
        if (no) hits++;
        if (!!no !== !!taken(m, nodes, at)) odd.push(`${i} ${j} ${k}: ${no ?? 'free'}`);
      }
    }
  };
  const home = (p: { x: number; z: number }): boolean => Math.hypot(p.x + 64, p.z - 40) < 60;
  for (const b of BUILDINGS) if (b.half && home(b)) look(b.x, b.z, Math.hypot(b.half[0], b.half[2]) + 0.6);
  for (const c of [...CRAGS, ...nodes]) if (home(c)) look(c.x, c.z, 1);
  look(-68, 52, 4);
  look(-70, 44, 4);
  expect(hits).toBeGreaterThan(1000);
  expect(odd).toEqual([]);
}, 20000);
