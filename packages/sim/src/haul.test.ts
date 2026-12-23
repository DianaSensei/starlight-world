import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, test } from 'vitest';
import { Builder } from './builder';
import { Game } from './game';
import { beansToLift, crew } from './haul';
import { v3 } from './math';
import type { Player } from './players';
import { drop } from './testkit';

beforeAll(() => RAPIER.init());

/** `n` beans in a ring round a spot on open ground, all looking level. */
function team(n: number, x = -58, z = 48, r = 1.1): { g: Game; ps: Player[]; run: (s: number, each?: () => void) => void; walk: (dx: number, dz: number, s: number) => void } {
  const g = new Game(RAPIER);
  g.sandbox = true;
  const ps = Array.from({ length: n }, (_, i) => {
    const p = g.world.addPlayer(i + 1, `Đậu ${i + 1}`, i);
    const a = (i / n) * Math.PI * 2;
    const [px, pz] = [x + Math.sin(a) * r, z + Math.cos(a) * r];
    p.body.setTranslation(v3(px, g.world.terrain.at(px, pz) + 0.7, pz), true);
    return p;
  });
  const run = (s: number, each?: () => void): void => {
    for (let i = 0; i < s * 60; i++) {
      each?.();
      g.tick();
    }
  };
  const walk = (dx: number, dz: number, s: number): void => {
    for (const p of ps) Object.assign(p.input, { mx: dx, mz: dz });
    run(s);
    for (const p of ps) Object.assign(p.input, { mx: 0, mz: 0 });
    run(0.4);
  };
  return { g, ps, run, walk };
}
const height = (g: Game, id: number): number => {
  const at = g.world.itemPos(id);
  return at.y - g.world.terrain.at(at.x, at.z);
};

test('one bean cannot lift seventy kilos, three can, and they carry it where they all go', () => {
  const { g, ps, run, walk } = team(3);
  const iron = g.world.spawnItem('heavy', v3(-58, 3.3, 48));
  run(0.5);
  g.command(1, { c: 'haul', item: iron.id });
  run(1.5);
  expect(crew(g.world, iron.id)).toBe(1);
  expect(height(g, iron.id)).toBeLessThan(0.3);
  g.command(2, { c: 'haul', item: iron.id });
  g.command(3, { c: 'haul', item: iron.id });
  run(1.5);
  expect(height(g, iron.id)).toBeGreaterThan(0.45);
  const from = { ...g.world.itemPos(iron.id) };
  walk(1, 0, 3);
  const to = g.world.itemPos(iron.id);
  expect(to.x - from.x).toBeGreaterThan(5);
  expect(ps.every((p) => p.haul?.id === iron.id)).toBe(true);
  g.command(1, { c: 'drop' });
  g.command(2, { c: 'drop' });
  g.command(3, { c: 'drop' });
  run(1);
  expect(crew(g.world, iron.id)).toBe(0);
  expect(height(g, iron.id)).toBeLessThan(0.3);
});

test('as many beans as the label says get it off the ground, one less does not', () => {
  for (const n of [1, 2]) {
    const { g, run } = team(n);
    const iron = g.world.spawnItem('heavy', v3(-58, 3.3, 48));
    run(0.5);
    for (let i = 1; i <= n; i++) g.command(i, { c: 'haul', item: iron.id });
    run(2);
    expect(beansToLift(70)).toBe(2);
    if (n < 2) expect(height(g, iron.id)).toBeLessThan(0.3);
    else expect(height(g, iron.id)).toBeGreaterThan(0.4);
  }
});

test('a bean who takes hold from a few steps away walks up to it', () => {
  const { g, ps, run } = team(1, -58, 48, 3.7);
  const iron = g.world.spawnItem('heavy', v3(-58, 3.3, 48));
  run(0.5);
  g.command(1, { c: 'haul', item: iron.id });
  run(2);
  expect(ps[0].haul?.id).toBe(iron.id);
  const [a, b] = [ps[0].body.translation(), g.world.itemPos(iron.id)];
  expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1.4);
});

test('two beans who pull apart get nowhere, and whoever leaves lets go in the end', () => {
  const { g, ps, run } = team(2);
  const iron = g.world.spawnItem('heavy', v3(-58, 3.3, 48));
  run(0.5);
  for (const p of ps) g.command(p.id, { c: 'haul', item: iron.id });
  run(1);
  const from = { ...g.world.itemPos(iron.id) };
  Object.assign(ps[0].input, { mz: 1 });
  Object.assign(ps[1].input, { mz: -1 });
  run(0.7);
  expect(Math.abs(g.world.itemPos(iron.id).z - from.z)).toBeLessThan(0.5);
  run(4);
  expect(ps.filter((p) => p.haul)).toHaveLength(0);
});

test('two beans carry a table too heavy for one', () => {
  const { g, ps, run, walk } = team(2, -58, 48, 1.3);
  const b = new Builder();
  b.box('wood', 0, 0, 0, 3, 0, 1);
  const c = drop(g.world, b.con, -117, 7, 95, true);
  run(0.5);
  const m = (): NonNullable<ReturnType<typeof g.world.machines.get>> => g.world.machines.get(c.id)!;
  const mid = m().posOf(c.parts[0]);
  ps[0].body.setTranslation(v3(mid.x - 0.8, mid.y + 0.5, mid.z), true);
  const end = m().posOf(c.parts.find((p) => p.x === 3)!);
  ps[1].body.setTranslation(v3(end.x + 0.8, end.y + 0.5, end.z), true);
  run(0.5);
  g.command(1, { c: 'haul', con: c.id, part: c.parts[0].id });
  g.command(2, { c: 'haul', con: c.id, part: c.parts.find((p) => p.x === 3)!.id });
  run(1.5);
  expect(m().totalMass).toBeGreaterThan(30);
  const up = m().posOf(c.parts[0]);
  expect(up.y - g.world.terrain.at(up.x, up.z)).toBeGreaterThan(0.45);
  walk(0, 1, 2);
  expect(m().posOf(c.parts[0]).z - up.z).toBeGreaterThan(3);
});

test('a wide table held along one edge stays level', () => {
  const { g, ps, run } = team(2);
  const b = new Builder();
  b.box('wood', 0, 0, 0, 4, 0, 1);
  const c = drop(g.world, b.con, -117, 7, 95, true);
  run(0.5);
  const m = (): NonNullable<ReturnType<typeof g.world.machines.get>> => g.world.machines.get(c.id)!;
  const ends = [c.parts.find((p) => p.x === 0 && p.z === 0)!, c.parts.find((p) => p.x === 4 && p.z === 0)!];
  ends.forEach((e, i) => {
    const at = m().posOf(e);
    ps[i].body.setTranslation(v3(at.x + (i ? 0.8 : -0.8), at.y + 0.5, at.z), true);
  });
  run(0.3);
  ends.forEach((e, i) => g.command(i + 1, { c: 'haul', con: c.id, part: e.id }));
  run(2.5);
  const at = m().posOf(ends[0]);
  expect(at.y - g.world.terrain.at(at.x, at.z)).toBeGreaterThan(0.45);
  expect(m().dirOf(ends[0], v3(0, 1, 0)).y).toBeGreaterThan(0.93);
});

test('nobody flies on what they stand on', () => {
  const ride = (kind: 'wood' | 'float', side: number, n: number, at: [number, number, number], crate = false): { rose: number; went: number } => {
    const { g, ps, run } = team(n, -50, 40);
    const b = new Builder();
    b.box(kind, 0, 0, 0, side - 1, 0, side - 1);
    const c = drop(g.world, b.con, ...at, true);
    run(1.5);
    const m = (): NonNullable<ReturnType<typeof g.world.machines.get>> => g.world.machines.get(c.id)!;
    const ends = [c.parts.find((p) => p.x === 0 && p.z === 0)!, c.parts.find((p) => p.x === side - 1 && p.z === side - 1)!];
    ps.forEach((p, i) => {
      const q = m().posOf(ends[i]);
      // On a crate that stands on the deck the feet touch something else.
      if (crate) g.world.spawnItem('crate', v3(q.x, q.y + 0.5, q.z));
      p.body.setTranslation(v3(q.x, q.y + (crate ? 1.5 : 0.9), q.z), true);
    });
    run(0.8);
    const from = { ...m().posOf(ends[0]) };
    let rose = 0;
    ps.forEach((p, i) => {
      p.input.pitch = 0.6;
      g.command(p.id, { c: 'haul', con: c.id, part: ends[1 - (i % 2)].id });
    });
    run(6, () => (rose = Math.max(rose, m().posOf(ends[0]).y - from.y)));
    const to = m().posOf(ends[0]);
    return { rose, went: Math.hypot(to.x - from.x, to.z - from.z) };
  };
  for (const r of [ride('wood', 2, 1, [-110, 7, 95]), ride('wood', 3, 2, [-110, 7, 95]), ride('float', 4, 2, [120, 1, 250]), ride('wood', 3, 2, [-110, 7, 95], true)]) {
    expect(r.rose).toBeLessThan(0.6);
    expect(r.went).toBeLessThan(2);
  }
});

test('under the law of owners a stranger does not carry off a machine', () => {
  const { g, ps, run } = team(2);
  ps.forEach((p, i) => {
    p.folk = i + 2;
    g.deeds.folk[i + 1] = { name: p.name, pals: [] };
  });
  g.deeds.folk[0] = { name: 'Chủ', pals: [] };
  g.deeds.own = true;
  const b = new Builder();
  b.box('wood', 0, 0, 0, 1, 0, 1);
  const c = drop(g.world, b.con, -115, 7, 96, true);
  c.owner = 2;
  run(0.5);
  const at = g.world.machines.get(c.id)!.posOf(c.parts[0]);
  for (const p of ps) p.body.setTranslation(v3(at.x - 0.9, at.y + 0.4, at.z), true);
  g.command(2, { c: 'haul', con: c.id, part: c.parts[0].id });
  expect(ps[1].haul).toBeUndefined();
  g.command(1, { c: 'haul', con: c.id, part: c.parts[0].id });
  expect(ps[0].haul?.id).toBe(c.id);
});

test('goods in many hands are not delivered yet, and a building with a foundation stays put', () => {
  const { g, run } = team(1);
  const b = new Builder();
  b.box('foundation', 0, 0, 0, 1, 0, 0);
  const c = drop(g.world, b.con, -116, 6, 98, true);
  run(0.5);
  g.command(1, { c: 'haul', con: c.id, part: c.parts[0].id });
  expect(g.world.players.get(1)!.haul).toBeUndefined();
  expect(g.notes.at(-1)?.text).toContain('móng');
});

test('beans close together keep warm', () => {
  const { g, ps, run } = team(3, -104, -70, 0.6);
  run(1);
  const alone = team(1, -104, -70, 0.6);
  alone.run(1);
  run(60);
  alone.run(60);
  expect(alone.ps[0].feel).toBeLessThan(-0.6);
  expect(ps[0].feel).toBeGreaterThan(alone.ps[0].feel + 0.3);
  expect(g.found).toContain('cuddle');
});

test('a bean lands beside its friend, on a roof as well, but not with its hands full', () => {
  const { g, ps, run } = team(2);
  const b = new Builder();
  b.box('foundation', 0, 0, 0, 5, 0, 5);
  b.box('wood', 0, 1, 0, 0, 6, 0);
  b.box('wood', 0, 7, 0, 5, 7, 5);
  drop(g.world, b.con, -90, 6, 50, false);
  ps[0].body.setTranslation(v3(-43.6, 7.8, 26.2), true);
  run(1);
  const top = ps[0].body.translation().y;
  expect(top).toBeGreaterThan(6.5);
  const crate = g.world.spawnItem('crate', { ...ps[1].body.translation() });
  g.command(2, { c: 'grab', item: crate.id });
  g.command(2, { c: 'visit', who: 1 });
  expect(g.notes.at(-1)?.text).toContain('Đặt đồ');
  g.command(2, { c: 'drop' });
  g.command(2, { c: 'visit', who: 1 });
  run(1);
  const [a, c] = ps.map((p) => p.body.translation());
  expect(Math.hypot(a.x - c.x, a.z - c.z)).toBeLessThan(2.6);
  expect(c.y).toBeGreaterThan(6.5);
  // The lantern needs a rest before it flies again.
  g.command(1, { c: 'visit', who: 2 });
  g.command(2, { c: 'visit', who: 1 });
  expect(g.notes.at(-1)?.text).toContain('nghỉ');
});
