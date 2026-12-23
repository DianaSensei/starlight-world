import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { cargoDef } from './cargo';
import { CRAGS } from './crags';
import { CLAMS } from './dive';
import { Game } from './game';
import { v3, type Vec } from './math';
import type { Player } from './players';
import { makeWorld } from './testkit';
import { rawHeight } from './terrain';
import { BELL, chestSpot, HOLE, LOOT, onWreck, timbers, WRECK } from './wreck';

async function sea(n = 1): Promise<{ g: Game; ps: Player[] }> {
  await makeWorld();
  const g = new Game(RAPIER);
  const ps = Array.from({ length: n }, (_, i) => g.world.addPlayer(i + 1, `Đậu ${i}`, i));
  return { g, ps };
}
function run(g: Game, s: number, each?: () => void): void {
  for (let i = 0; i < s * 60; i++) {
    each?.();
    g.tick();
  }
}
const at = (p: Player): Vec => p.body.translation();
const down = (p: Player, a: Vec): void => {
  p.dive!.under = true;
  p.dive!.air = 20;
  p.body.setTranslation(a, true);
  p.body.setLinvel(v3(), true);
};

test('a chest is light in the water, slips at the surface, and opens once it lies dry', async () => {
  const { g, ps: [p] } = await sea();
  run(g, 0.5);
  const id = g.chest!.item;
  const it = g.world.items.get(id)!;
  const c = g.world.itemPos(id);
  expect(c.y).toBeLessThan(-8);
  down(p, v3(c.x, c.y + 0.9, c.z));
  g.tick();
  g.command(1, { c: 'grab', item: id });
  expect(it.held).toBe(1);
  // Straight up from open water: it comes along as far as the surface.
  down(p, v3(-52, -5, -32));
  g.world.itemBody(id)!.setTranslation(v3(-52, -4.6, -31.4), true);
  let top = -9;
  p.input.jump = true;
  run(g, 4, () => {
    p.dive!.air = 20;
    if (it.held) top = Math.max(top, g.world.itemPos(id).y);
  });
  expect(top).toBeGreaterThan(-0.6);
  expect(it.held).toBeUndefined();
  p.input.jump = false;
  run(g, 4);
  expect(g.world.itemPos(id).y).toBeLessThan(-3);
  // Dry ground, by whatever means.
  const { xu } = g;
  g.world.itemBody(id)!.setTranslation(v3(-72, 3.6, 40), true);
  p.body.setTranslation(v3(-71, 3.8, 40), true);
  run(g, 0.4);
  g.command(1, { c: 'grab', item: id });
  expect(it.held).toBeUndefined();
  run(g, 3);
  expect(g.world.items.has(id)).toBe(false);
  expect(g.xu).toBe(xu + LOOT[0].xu + 40);
  expect(g.sunk).toMatchObject({ n: 1 });
  expect(g.chest).toBeUndefined();
  run(g, 1);
  expect(g.chest).toBeUndefined();
  g.world.time += 24 * 60;
  run(g, 0.5);
  if (!g.chest) {
    g.world.time += 12 * 60;
    run(g, 0.5);
  }
  expect(g.chest!.n).toBe(1);
});

test('a chest dragged half way is still there after a break', async () => {
  const { g } = await sea();
  run(g, 0.5);
  g.world.itemBody(g.chest!.item)!.setTranslation(v3(-52, -11, -20), true);
  run(g, 3);
  const was = g.world.itemPos(g.chest!.item);
  const h = new Game(RAPIER);
  h.load(JSON.parse(JSON.stringify(g.save())));
  h.world.addPlayer(1, 'Đậu', 1);
  run(h, 0.5);
  const now = h.world.itemPos(h.chest!.item);
  expect(Math.hypot(now.x - was.x, now.z - was.z)).toBeLessThan(0.5);
});

test('the hull keeps a bean out, the hole and the hatch let it in', async () => {
  const { g, ps: [p] } = await sea();
  run(g, 0.2);
  const swim = (from: Vec, to: Vec, s: number): number => {
    down(p, from);
    let best = 99;
    run(g, s, () => {
      const a = at(p);
      const d = v3(to.x - a.x, to.y - a.y, to.z - a.z);
      best = Math.min(best, Math.hypot(d.x, d.y, d.z));
      p.dive!.air = 20;
      p.input.yaw = Math.atan2(d.x, d.z);
      const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      p.input.pitch = pitch + Math.sign(pitch) * 0.12;
      p.input.mx = Math.sin(p.input.yaw);
      p.input.mz = Math.cos(p.input.yaw);
    });
    return best;
  };
  const mid = ((HOLE.u0 + HOLE.u1) / 2) * WRECK.long;
  const hold = onWreck(0, 1.1, mid);
  expect(swim(onWreck(4.5, 1.4, mid), hold, 3)).toBeLessThan(0.6);
  expect(swim(onWreck(-4.5, 1.2, mid), hold, 3)).toBeGreaterThan(1.2);
  expect(swim(onWreck(0, 4.6, mid), hold, 3)).toBeLessThan(0.6);
  expect(g.found).toContain('wreck');
  swim(onWreck(0, 4.4, -1), BELL, 2);
  expect(g.found).toContain('bell');
});

test('every chest lies on the bed, within reach of a bean and clear of rocks', () => {
  for (let n = 1; n <= 10; n++) {
    const c = chestSpot(n);
    const y = rawHeight(c.x, c.z);
    const slope = Math.hypot(rawHeight(c.x + 1, c.z) - rawHeight(c.x - 1, c.z), rawHeight(c.x, c.z + 1) - rawHeight(c.x, c.z - 1)) / 2;
    const rock = Math.min(...CRAGS.map((r) => Math.hypot(r.x - c.x, r.z - c.z) - r.s));
    const clam = Math.min(...CLAMS.map((r) => Math.hypot(r.x - c.x, r.z - c.z)));
    const what = `${n}: ${c.x} ${c.z} depth ${y.toFixed(1)} slope ${slope.toFixed(2)} rock ${rock.toFixed(1)} clam ${clam.toFixed(1)}`;
    expect(y, what).toBeLessThan(-2.6);
    expect(y, what).toBeGreaterThan(-13.5);
    expect(slope, what).toBeLessThan(0.5);
    expect(Math.min(rock, clam), what).toBeGreaterThan(1.2);
  }
  expect(cargoDef('chest').kg - cargoDef('chest').wet!).toBeLessThan(30);
  expect(timbers().length).toBeGreaterThan(20);
  expect(onWreck(0, WRECK.mast, 1.1).y).toBeGreaterThan(1);
});
