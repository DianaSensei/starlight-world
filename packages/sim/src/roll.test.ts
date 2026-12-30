import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Builder } from './builder';
import { sizeOf, type CargoKind } from './cargo';
import { Game } from './game';
import type { Machine } from './machine';
import { rotate, v3 } from './math';
import { stepRoll } from './roll';
import { drop, makeWorld, run } from './testkit';

/** How far a melon gets in some seconds on a board that leans. */
async function rolls(degrees: number, seconds: number, push = 0): Promise<number> {
  const w = await makeWorld();
  const a = (degrees * Math.PI) / 180;
  const o = v3(-144, 60, 60);
  w.phys.createCollider(w.R.ColliderDesc.cuboid(40, 0.5, 8).setTranslation(o.x + 0.5 * Math.sin(a), o.y - 0.5 * Math.cos(a), o.z).setRotation({ x: 0, y: 0, z: Math.sin(-a / 2), w: Math.cos(a / 2) }).setFriction(0.8));
  const it = w.spawnItem('melon', v3(o.x + 0.23 * Math.sin(a), o.y + 0.23 * Math.cos(a), o.z));
  run(w, 0.5, () => stepRoll(w, 1 / 60));
  const from = { ...w.itemPos(it.id) };
  if (push) w.itemBody(it.id)!.setLinvel(v3(push, 0, 0), true);
  run(w, seconds, () => stepRoll(w, 1 / 60));
  const to = w.itemPos(it.id);
  w.dispose();
  return Math.hypot(to.x - from.x, to.y - from.y);
}

test('a melon lies still on a board that is nearly level and rolls down one that is not', async () => {
  expect(await rolls(0, 5)).toBeLessThan(0.01);
  expect(await rolls(3, 20)).toBeLessThan(0.03);
  expect(await rolls(6, 4)).toBeGreaterThan(1.5);
  // It rolls on for a while after a push, and then it does come to rest.
  const [far, farther] = [await rolls(0, 8, 2), await rolls(0, 16, 2)];
  expect(far).toBeGreaterThan(2);
  expect(farther - far).toBeLessThan(0.05);
});

/** A small boat with its load at the stern, as somebody makes it for the first order over the sea. */
async function loaded(goods: readonly [CargoKind, number, number][]): Promise<{ g: Game; m: () => Machine; up: () => number; run: (s: number, each?: () => void) => void; aboard: () => number }> {
  (await makeWorld()).dispose();
  const g = new Game(RAPIER);
  const w = g.world;
  w.addPlayer(1, 'Thử', 1);
  for (const i of [...w.items.keys()]) w.removeItem(i);
  const b = new Builder();
  for (let x = 0; x < 3; x++) for (let z = 0; z < 5; z++) b.put('float', x, 0, z);
  for (let x = 0; x < 2; x++) for (let z = 0; z < 5; z++) b.put('wood', x, 1, z, { on: b.at(x, 0, z) });
  const props = [1, 3].map((z) => b.put('prop', 0, -1, z, { dir: 0, on: b.at(0, 0, z) }));
  const seat = b.put('seat', 0, 2, 2, { yaw: 1, on: b.at(0, 1, 2) });
  b.put('battery', 0, 2, 0, { yaw: 1, on: b.at(0, 1, 0) });
  for (const p of props) b.wire(seat, p);
  const id = drop(w, b.con, 360, 0, 120).id;
  const m = (): Machine => w.machines.get(id)!;
  const go = (s: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(s * 60); i++) {
      each?.();
      g.tick();
    }
  };
  go(1.5);
  for (const [kind, x, z] of goods) {
    const at = m().posOf(b.at(x, 1, z)!);
    const it = w.spawnItem(kind, v3(at.x, at.y + 0.6, at.z));
    w.itemBody(it.id)!.setTranslation(v3(at.x, at.y + 0.26 + sizeOf(it), at.z), true);
    go(0.8);
  }
  const hull = (): RAPIER.RigidBody => m().bodyOf(m().con.parts[0]);
  return { g, m, run: go, up: () => rotate(hull().rotation(), v3(0, 1, 0)).y, aboard: () => [...w.items.values()].filter((i) => ['crate', 'melon'].includes(i.kind) && w.itemPos(i.id).y > 0.6).length };
}

test('melons stay on a boat that lists, and never push it across the sea', async () => {
  const t = await loaded([['crate', 1, 1], ['crate', 1, 3], ['melon', 1, 4], ['melon', 0, 4]]);
  t.run(2);
  const at = { ...t.m().posOf(t.m().con.parts[0]) };
  t.run(20);
  const to = t.m().posOf(t.m().con.parts[0]);
  expect(t.aboard()).toBe(4);
  expect(Math.hypot(to.x - at.x, to.z - at.z)).toBeLessThan(0.15);
  t.g.world.dispose();
});

test('a loaded boat that is held for a moment is let go at the same height and stays upright', async () => {
  const t = await loaded([['crate', 0, 1], ['crate', 1, 1], ['crate', 0, 3], ['crate', 1, 3], ['melon', 1, 4]]);
  const y = (): number => t.m().posOf(t.m().con.parts.find((p) => p.kind === 'seat')!).y;
  const [was, me] = [y(), 1];
  for (let k = 0; k < 3; k++) {
    t.g.command(me, { c: 'live', con: t.m().con.id, on: false });
    expect(Math.abs(y() - was)).toBeLessThan(0.12);
    t.run(0.3);
    t.g.command(me, { c: 'live', con: t.m().con.id, on: true });
    let low = 1;
    t.run(2.5, () => void (low = Math.min(low, t.up())));
    expect(low).toBeGreaterThan(0.97);
  }
  expect(t.aboard()).toBeGreaterThanOrEqual(4);
  t.g.world.dispose();
});

test('holding a boat that lies on its back turns it over into the water it floats in', async () => {
  const t = await loaded([]);
  const y = (): number => t.m().posOf(t.m().con.parts[0]).y;
  const was = y();
  t.m().bodyOf(t.m().con.parts[0]).setRotation({ x: 1, y: 0, z: 0, w: 0 }, true);
  t.run(3);
  expect(t.up()).toBeLessThan(-0.9);
  t.g.command(1, { c: 'live', con: t.m().con.id, on: false });
  expect(t.up()).toBeGreaterThan(0.999);
  expect(Math.abs(y() - was)).toBeLessThan(0.05);
  t.g.command(1, { c: 'live', con: t.m().con.id, on: true });
  t.run(2);
  expect(t.up()).toBeGreaterThan(0.97);
  t.g.world.dispose();
});

test('a cart that went down is still pulled up above the sea for the work', async () => {
  const w = await makeWorld();
  const b = new Builder();
  for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) b.put('iron', x, 0, z);
  for (const x of [0, 2]) for (const s of [0, 2]) b.put('wheel', x, 0, s === 0 ? -1 : 3, { dir: s === 0 ? 5 : 4 });
  const c = drop(w, b.con, 360, 0, 120);
  run(w, 4);
  const m = w.machines.get(c.id)!;
  expect(m.posOf(c.parts[0]).y).toBeLessThan(-2);
  w.setLive(c, false);
  for (const p of c.parts) expect(w.machines.get(c.id)!.posOf(p).y).toBeGreaterThan(0);
  w.dispose();
});

test('a melon breaks from a hard fall, and not from a crate that only squeezes it a little', async () => {
  /** Lets it fall at this speed, or a crate onto it where it lies: tells whether it broke. */
  const breaks = async (v: number, crate = false): Promise<boolean> => {
    const w = await makeWorld();
    const y = w.terrain.ground(-60, 9, 40);
    const melon = w.spawnItem('melon', v3(-60, y + (crate ? 0.23 : 1.2), 40));
    if (crate) run(w, 0.7);
    const falls = crate ? w.spawnItem('crate', v3(-60, y + 1.3, 40)) : melon;
    w.itemBody(falls.id)!.setLinvel(v3(0, -v, 0), true);
    run(w, 0.7);
    w.dispose();
    return !!melon.broken;
  };
  expect(await breaks(9)).toBe(false);
  expect(await breaks(13)).toBe(true);
  // The ground pushes back as hard as the crate pushes: that is one blow, not two.
  expect(await breaks(3, true)).toBe(false);
  expect(await breaks(6, true)).toBe(true);
});
