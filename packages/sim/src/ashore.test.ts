import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Ashore } from './ashore';
import { Game } from './game';
import { v3 } from './math';
import { CANAL, MAP, SLIPS } from './terrain';
import { makeWorld } from './testkit';

test('the way out of the canal leads to the nearest of its two ramps', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  const way = new Ashore(g.world.terrain);
  for (const z of [CANAL.z0 + 20, 26, 40, 41.5, 56]) {
    const { at, far } = way.from(v3(-30, 0, z))!;
    const ramp = Math.min(...SLIPS.map((s) => Math.abs(s - z)));
    expect(Math.min(...SLIPS.map((s) => Math.abs(at.z - s))), `from ${z}`).toBeLessThan(6);
    expect(far).toBeLessThan(ramp + 4);
  }
  expect(way.from(v3(-60, 3, 40))).toBeUndefined();
});

test('whoever follows it from anywhere along the coasts gets out of the water', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  const { terrain } = g.world;
  const way = new Ashore(terrain);
  const ps = [];
  // Places all over the map, some metres off the coast and never two together.
  for (let x = MAP.x0 + 6; x < MAP.x1 - 6; x += 13)
    for (let z = MAP.z0 + 6; z < MAP.z1 - 6; z += 13) {
      const w = terrain.at(x, z) < -1 ? way.from(v3(x, 0, z)) : undefined;
      if (!w || w.far > 30 || w.far < 8) continue;
      const p = g.world.addPlayer(1 + ps.length, `Đậu ${ps.length}`, ps.length % 8);
      p.body.setTranslation(v3(x, 0.1, z), true);
      ps.push({ p, x, z, far: w.far, dry: 0 });
    }
  expect(ps.length).toBeGreaterThan(40);
  for (let i = 0; i < 60 * 20; i++) {
    for (const q of ps) {
      const at = q.p.body.translation();
      const w = way.from(at);
      if (!q.p.swim && at.y > 0.9) q.dry ||= i / 60;
      const go = w && !q.dry ? v3(w.at.x - at.x, 0, w.at.z - at.z) : v3();
      const l = Math.hypot(go.x, go.z) || 1;
      if (i % 12 === 0) [q.p.input.mx, q.p.input.mz] = [go.x / l, go.z / l];
    }
    g.tick();
  }
  expect(ps.filter((q) => !q.dry).map((q) => `${q.x},${q.z}: ${q.far.toFixed(0)} m, now ${Object.values(q.p.body.translation()).map((v) => v.toFixed(1)).join(' ')}`)).toEqual([]);
}, 60_000);
