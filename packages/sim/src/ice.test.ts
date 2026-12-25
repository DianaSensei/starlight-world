import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, test } from 'vitest';
import { CRAGS } from './crags';
import { Game } from './game';
import { offPond, onIce, POND } from './ice';
import { v3 } from './math';
import { resourceNodes, Terrain } from './terrain';
import { BUILDINGS } from './town';

beforeAll(() => RAPIER.init());

test('the ice is level, lies in a bank of snow, and nothing stands on it', () => {
  const t = new Terrain();
  for (let a = 0; a < 6.28; a += 0.2) {
    for (let r = 0; offPond(POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r) < -1.5; r += 0.5) expect(t.at(POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r)).toBeCloseTo(POND.h, 5);
    let r = 5;
    while (offPond(POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r) < 1.6) r += 0.1;
    expect(t.at(POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r)).toBeGreaterThan(POND.h + 0.15);
  }
  for (const b of [...BUILDINGS, ...CRAGS, ...resourceNodes(t)]) expect(onIce(b.x, b.z), `${b.x} ${b.z}`).toBe(false);
});

/** Runs north over open ground for a while and lets go: how far does the bean still go? */
function glide(x: number, z: number): number {
  const g = new Game(RAPIER);
  const { id } = g.world.addPlayer(1, 'Đậu', 3);
  const p = g.world.players.get(id)!;
  p.body.setTranslation(v3(x, g.world.terrain.at(x, z) + 0.7, z), true);
  for (let i = 0; i < 30; i++) g.tick();
  p.input = { ...p.input, mz: -1, run: true };
  for (let i = 0; i < 80; i++) g.tick();
  p.input = { ...p.input, mz: 0, run: false };
  const from = p.body.translation().z;
  for (let i = 0; i < 180; i++) g.tick();
  return from - p.body.translation().z;
}
test('a bean that stops running slides on over the ice, and stands at once on snow', () => {
  expect(glide(POND.x, POND.z + 6)).toBeGreaterThan(2.5);
  expect(glide(-92, -80)).toBeLessThan(1);
});

function shove(x: number, z: number): number {
  const g = new Game(RAPIER);
  const it = g.world.spawnItem('crate', v3(x, g.world.terrain.at(x, z) + 0.6, z));
  for (let i = 0; i < 60; i++) g.tick();
  const body = g.world.itemBody(it.id)!;
  body.setLinvel(v3(0, 0, -3), true);
  for (let i = 0; i < 420; i++) g.tick();
  return z - body.translation().z;
}
test('a crate that is pushed goes most of the way over the pond', () => {
  expect(shove(POND.x, POND.z + 6)).toBeGreaterThan(6);
  expect(shove(-92, -80)).toBeLessThan(2);
});
