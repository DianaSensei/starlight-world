import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { CRAGS } from './crags';
import { Game } from './game';
import { v3 } from './math';
import { COVES, HARBOURS, ISLANDS, NODES, onCove, rawHeight, SLIPS } from './terrain';
import { makeWorld } from './testkit';
import { BUILDINGS } from './town';

test('whoever fell into the sea walks out of it at every cove, three beans abreast', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  for (const [n, c] of COVES.entries()) {
    const ps = [-2.4, 0, 2.4].map((side, i) => {
      const p = g.world.addPlayer(1 + i, `Đậu ${i}`, i);
      p.body.setTranslation(v3(c.x + c.out.x * 11 - c.out.z * side, 0.1, c.z + c.out.z * 11 + c.out.x * side), true);
      p.input.mx = -c.out.x;
      p.input.mz = -c.out.z;
      return p;
    });
    for (let i = 0; i < 60 * 11; i++) g.tick();
    for (const p of ps) expect(p.body.translation().y, `cove ${n}`).toBeGreaterThan(c.top - 0.6);
    for (const p of ps) g.world.removePlayer(p.id);
  }
});

test('the canal has two places where whoever fell in walks out, on both banks', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  const ps = SLIPS.flatMap((s) => [-1.6, 0, 1.6].flatMap((d) => [-1, 1].map((bank) => [s + d, bank] as const))).map(([z, bank], i) => {
    const p = g.world.addPlayer(1 + i, `Đậu ${i}`, i % 8);
    p.body.setTranslation(v3(-30 + bank * 0.8, 0.1, z), true);
    p.input.mx = bank;
    return p;
  });
  for (let i = 0; i < 60 * 6; i++) g.tick();
  expect(ps.map((p) => p.body.translation().y > 2.4)).toEqual(ps.map(() => true));
});

test('coves keep clear of houses, ore, rocks and harbours, and no coast is far from a way out', () => {
  expect(BUILDINGS.filter((b) => b.y < 20 && onCove(b.x, b.z, 1.5)).map((b) => b.kind)).toEqual([]);
  expect(CRAGS.filter((b) => onCove(b.x, b.z, b.s * 0.8 - 1.5))).toEqual([]);
  expect(NODES.filter((b) => onCove(b.x, b.z, 1)).map((b) => b.mat)).toEqual([]);
  for (const c of COVES) {
    // A steady slope a cart can climb.
    for (let out = -6; out < 8; out++) expect(Math.abs(rawHeight(c.x + c.out.x * out, c.z + c.out.z * out) - rawHeight(c.x + c.out.x * (out + 1), c.z + c.out.z * (out + 1)))).toBeLessThan(0.55);
  }
  const ways = [...COVES, ...HARBOURS, ...SLIPS.map((z) => ({ x: -30, z }))];
  for (const s of ISLANDS) {
    if (s.biome === 'sand') continue;
    for (let a = 0; a < 6.28; a += 0.2) {
      const [x, z] = [s.x + Math.cos(a) * s.r, s.z + Math.sin(a) * s.r];
      expect(Math.min(...ways.map((w) => Math.hypot(w.x - x, w.z - z))), `${s.biome} ${x.toFixed(0)},${z.toFixed(0)}`).toBeLessThan(78);
    }
  }
});
