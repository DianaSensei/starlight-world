import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { cargoDef } from './cargo';
import { BREATH, clamOpen, CLAMS, PEARL_BREATH, PEARL_XU, SPRINGS } from './dive';
import { Game } from './game';
import { len, v3, type Vec } from './math';
import type { Player } from './players';
import { makeWorld } from './testkit';
import { rawHeight } from './terrain';

const OPEN: Vec = v3(80, 0.1, 60);
async function sea(at: Vec = OPEN, n = 1): Promise<{ g: Game; ps: Player[] }> {
  await makeWorld();
  const g = new Game(RAPIER);
  const ps = Array.from({ length: n }, (_, i) => g.world.addPlayer(i + 1, `Đậu ${i}`, i));
  ps.forEach((p, i) => p.body.setTranslation(v3(at.x + i * 0.8, at.y, at.z), true));
  run(g, 0.5);
  return { g, ps };
}
function run(g: Game, s: number, each?: () => void): void {
  for (let i = 0; i < s * 60; i++) {
    each?.();
    g.tick();
  }
}
const y = (p: Player): number => p.body.translation().y;

test('a bean floats until it dives, and comes up again by itself or by swimming', async () => {
  const { g, ps: [p] } = await sea();
  run(g, 2);
  expect(p.swim).toBe(true);
  expect(y(p)).toBeGreaterThan(-0.4);
  p.input.drive.down = 1;
  run(g, 2);
  expect(p.dive?.under).toBe(true);
  expect(y(p)).toBeLessThan(-3);
  p.input.drive.down = 0;
  const deep = y(p);
  run(g, 1.5);
  expect(Math.abs(y(p) - deep)).toBeLessThan(1);
  p.input.jump = true;
  run(g, 3);
  p.input.jump = false;
  run(g, 3);
  expect(p.dive?.under).toBe(false);
  expect(y(p)).toBeGreaterThan(-0.4);
});

test('it swims where it looks', async () => {
  const { g, ps: [p] } = await sea();
  p.input.drive.down = 1;
  run(g, 1);
  p.input.drive.down = 0;
  Object.assign(p.input, { yaw: 0, mx: 0, mz: 1, pitch: -0.8 });
  const a = { ...p.body.translation() };
  run(g, 1.5);
  const b = { ...p.body.translation() };
  expect(b.z - a.z).toBeGreaterThan(1.5);
  expect(a.y - b.y).toBeGreaterThan(1.2);
  p.input.pitch = -0.1;
  run(g, 1);
  const c = y(p);
  run(g, 1);
  expect(Math.abs(y(p) - c)).toBeLessThan(0.3);
});

test('air runs out, and then the sea lets go of the bean', async () => {
  const { g, ps: [p] } = await sea();
  p.input.drive.down = 1;
  let gasps = 0;
  const seen: number[] = [];
  run(g, BREATH + 1, () => {
    gasps += g.world.events.filter((e) => e.t === 'gasp').length;
    g.world.events = [];
    seen.push(p.dive!.air);
  });
  expect(Math.min(...seen)).toBe(0);
  expect(gasps).toBe(1);
  p.input.drive.down = 0;
  run(g, 5);
  expect(y(p)).toBeGreaterThan(-0.5);
  expect(p.dive!.air).toBeCloseTo(BREATH, 0);
});

test('a column of bubbles is as good as the surface', async () => {
  const s = SPRINGS[0];
  const { g, ps: [p] } = await sea();
  p.body.setTranslation(v3(s.x, s.y + 1.2, s.z), true);
  p.dive!.under = true;
  p.dive!.air = 5;
  run(g, 3);
  expect(p.dive!.air).toBe(BREATH);
  expect(p.dive!.under).toBe(true);
});

test('an open clam gives its pearl once, and every pearl gives the whole town more air', async () => {
  const { g, ps: [p, q] } = await sea(OPEN, 2);
  const c = CLAMS[0];
  while (clamOpen(0, g.world.time) > 0) g.tick();
  const there = (): void => {
    p.dive!.under = true;
    p.body.setTranslation(v3(c.x, c.y + 0.9, c.z), true);
  };
  run(g, 0.3, there);
  expect(g.pearls.size).toBe(0);
  expect(g.found).toContain('dive');
  const { xu } = g;
  while (clamOpen(0, g.world.time) < 1) {
    there();
    g.tick();
  }
  run(g, 0.3, there);
  expect([...g.pearls]).toEqual([0]);
  expect(g.xu).toBe(xu + PEARL_XU);
  expect(q.dive!.lung).toBe(BREATH + PEARL_BREATH);
  const h = new Game(RAPIER);
  h.load(JSON.parse(JSON.stringify(g.save())));
  expect([...h.pearls]).toEqual([0]);
  expect(h.state().pearls).toEqual([0]);
  for (let i = 1; i < CLAMS.length; i++) {
    const at = CLAMS[i];
    for (let k = 0; k < 900 && !g.pearls.has(i); k++) {
      p.dive!.under = true;
      p.dive!.air = 20;
      p.body.setTranslation(v3(at.x, at.y + 0.9, at.z), true);
      g.tick();
    }
  }
  expect(g.pearls.size).toBe(CLAMS.length);
  expect(g.found).toContain('pearls');
});

test('friends side by side share their air', async () => {
  const { g, ps: [p, q] } = await sea(OPEN, 2);
  const hold = (): void => {
    p.dive!.under = q.dive!.under = true;
    p.body.setTranslation(v3(OPEN.x, -4, OPEN.z), true);
    q.body.setTranslation(v3(OPEN.x + 1, -4, OPEN.z), true);
  };
  hold();
  p.dive!.air = 20;
  q.dive!.air = 2;
  run(g, 3, hold);
  expect(q.dive!.air).toBeGreaterThan(6);
  expect(p.dive!.air + q.dive!.air).toBeLessThan(22);
  expect(g.found).toContain('share');
});

test('clams and springs lie on the bed, deep enough and never on a wall', () => {
  for (const [what, all] of [['clam', CLAMS], ['spring', SPRINGS]] as const)
    for (const [i, c] of all.entries()) {
      expect(c.y, `${what} ${i}`).toBeLessThan(-3.5);
      const slope = len(v3(rawHeight(c.x + 0.5, c.z) - rawHeight(c.x - 0.5, c.z), 0, rawHeight(c.x, c.z + 0.5) - rawHeight(c.x, c.z - 0.5)));
      expect(slope, `${what} ${i} at ${c.y.toFixed(1)}`).toBeLessThan(0.75);
      for (const o of [...CLAMS, ...SPRINGS]) if (o !== c) expect(Math.hypot(o.x - c.x, o.z - c.z), `${what} ${i}`).toBeGreaterThan(2);
    }
});

test('what floats comes up from the deep without leaping out of the sea, and what is open sinks', async () => {
  const { g } = await sea();
  const kinds = ['crate', 'melon', 'pho', 'cream', 'eggs', 'pack', 'boom', 'star', 'core'] as const;
  const items = kinds.map((k, i) => g.world.spawnItem(k, v3(OPEN.x - 8 + i * 2, -6, OPEN.z + 6)));
  const top = items.map(() => -9);
  run(g, 8, () => items.forEach((it, i) => (top[i] = Math.max(top[i], g.world.itemPos(it.id).y))));
  for (const [i, k] of kinds.entries()) {
    const at = g.world.itemPos(items[i].id).y;
    expect(top[i], k).toBeLessThan(0.8);
    if (cargoDef(k).open) expect(at, k).toBeLessThan(-6);
    else expect(Math.abs(at), k).toBeLessThan(0.35);
  }
});
