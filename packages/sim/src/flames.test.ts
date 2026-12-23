import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { FLAME_STEP, FLAME_XU, FLAMES, STEP_XU } from './flames';
import { Game } from './game';
import { v3 } from './math';
import { makeWorld } from './testkit';

test('every flame hangs in free air, apart from the others', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  g.tick();
  expect(FLAMES.length % FLAME_STEP).toBe(0);
  const bad = FLAMES.flatMap((f, i) => {
    const out: string[] = [];
    if (g.world.phys.intersectionWithShape(f, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(0.3))) out.push(`${i} at ${f.x.toFixed(1)}, ${f.y.toFixed(1)}, ${f.z.toFixed(1)} is inside something`);
    if (f.y < g.world.terrain.ground(f.x, f.y, f.z) + 0.3) out.push(`${i} is under the ground`);
    if (FLAMES.some((o, j) => j < i && Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z) < 2.5)) out.push(`${i} is next to another`);
    return out;
  });
  expect(bad).toEqual([]);
});

test('touching flames pays, and ten of them make the lantern better for good', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  const p = g.world.addPlayer(1, 'Đậu', 1);
  const xu = g.xu;
  for (let i = 0; i < FLAME_STEP; i++) {
    p.body.setTranslation(FLAMES[i], true);
    p.body.setLinvel(v3(), true);
    for (let k = 0; k < 5; k++) g.tick();
  }
  expect(g.flames.size).toBe(FLAME_STEP);
  expect(g.xu).toBe(xu + FLAME_STEP * FLAME_XU + STEP_XU);
  expect(g.world.lantern).toBe(1);
  expect(g.notes.some((n) => n.kind === 'level')).toBe(true);
  const h = new Game(RAPIER);
  h.load(JSON.parse(JSON.stringify(g.save())));
  expect([...h.flames]).toEqual([...g.flames]);
  expect(h.world.lantern).toBe(1);
  const { flames, ...old } = g.save();
  void flames;
  const o = new Game(RAPIER);
  o.load(JSON.parse(JSON.stringify(old)));
  expect(o.flames.size).toBe(0);
});
