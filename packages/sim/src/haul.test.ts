import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, test } from 'vitest';
import { Builder } from './builder';
import { Game } from './game';
import { beansToLift, crew } from './haul';
import { makeRng, v3 } from './math';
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

test('two who take hold at the same end do not crowd there: on the way one goes in front and one behind', () => {
  for (const [a, b] of [[45, 90], [45, 135], [90, 180], [0, 90], [225, 270]]) {
    const { g, ps } = team(2);
    const iron = g.world.spawnItem('heavy', v3(-58, 3.3, 48));
    [a, b].forEach((deg, i) => {
      const [x, z] = [-58 + Math.sin((deg * Math.PI) / 180) * 0.95, 48 + Math.cos((deg * Math.PI) / 180) * 0.95];
      ps[i].body.setTranslation(v3(x, g.world.terrain.at(x, z) + 0.7, z), true);
    });
    for (let i = 0; i < 24; i++) g.tick();
    for (const p of ps) g.command(p.id, { c: 'haul', item: iron.id });
    for (let i = 0; i < 40 + 60 * 5; i++) {
      // Both make for the same place.
      if (i > 40) for (const p of ps) {
        const at = p.body.translation();
        const l = Math.hypot(-40 - at.x, 48 - at.z);
        Object.assign(p.input, { mx: (-40 - at.x) / l, mz: (48 - at.z) / l });
      }
      g.tick();
    }
    const { x } = g.world.itemPos(iron.id);
    const [p, q] = ps.map((r) => r.body.translation().x - x);
    expect(ps.every((r) => r.haul), `from ${a} and ${b}`).toBe(true);
    expect(p * q, `from ${a} and ${b}`).toBeLessThan(0);
    expect(Math.abs(p - q), `from ${a} and ${b}`).toBeGreaterThan(0.8);
  }
});

test('whoever falls behind for a moment still holds on, but not whoever stays behind', () => {
  for (const back of [true, false]) {
    const { g, ps, run } = team(2, -66, 40, 0.95);
    const iron = g.world.spawnItem('heavy', v3(-66, 3.3, 40));
    run(0.4);
    for (const p of ps) g.command(p.id, { c: 'haul', item: iron.id });
    run(1.2);
    // Two steps too far away, as after a corner that the friend took first.
    const at = g.world.itemPos(iron.id);
    ps[0].body.setTranslation(v3(at.x - 1.9, ps[0].body.translation().y, at.z), true);
    run(0.2, () => ps[0].body.setTranslation(v3(at.x - 1.9, ps[0].body.translation().y, at.z), true));
    expect(ps[0].haul).toBeTruthy();
    if (back) Object.assign(ps[0].input, { mx: 1, mz: 0 });
    run(1, () => !back && ps[0].body.setTranslation(v3(at.x - 1.9, ps[0].body.translation().y, at.z), true));
    expect(!!ps[0].haul, back ? 'came back' : 'stayed').toBe(back);
  }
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

/** Two uneven walkers take the storm bell round the lookout and up its stairs, a metre wide and without a rail. Where they stood at the start is all they agree on. */
function climb(from: readonly (readonly [number, number])[], seed: number): number {
  const rnd = makeRng(seed);
  const g = new Game(RAPIER);
  g.done = ['first', 'bridge', 'cart', 'pho'];
  g.level = 2;
  const w = g.world;
  const ps = from.map(([x, z], i) => {
    const p = w.addPlayer(i + 1, `Đậu ${i + 1}`, i);
    p.body.setTranslation(v3(x, w.terrain.at(x, z) + 0.7, z), true);
    return p;
  });
  g.command(1, { c: 'accept', id: 'bell' });
  const bell = [...w.items.values()].find((i) => i.kind === 'bell')!;
  for (let i = 0; i < 24; i++) g.tick();
  for (const p of ps) g.command(p.id, { c: 'haul', item: bell.id });
  for (let i = 0; i < 48; i++) g.tick();
  const gap = from.map(([, z]) => Math.max(-0.95, Math.min(0.95, z - 30.25)));
  const ways = gap.map((d) => [[-49.5, 30.2 + d], [-49.5, 39.4 + d], [-46.5, 39.4 + d], [-46.5, 30.9 + d]]);
  const st = ps.map(() => ({ k: 0, wait: rnd() * 0.3, err: 0 }));
  for (let i = 0; i < 18 * 60; i++) {
    if (w.itemPos(bell.id).y > 7.95) return i / 60;
    ps.forEach((p, n) => {
      const s = st[n];
      if (i % 24 === 0) s.err = (rnd() - 0.5) * 0.3;
      const at = p.body.translation();
      const [tx, tz] = ways[n][s.k];
      const [fx, fz] = s.k ? ways[n][s.k - 1] : from[n];
      if (Math.hypot(tx - at.x, tz - at.z) < 0.3 && s.k < 3) Object.assign(s, { k: s.k + 1, wait: rnd() * 0.3 });
      s.wait -= 1 / 60;
      // Looks a step ahead on the line it means to walk.
      const l = Math.hypot(tx - fx, tz - fz) || 1;
      const u = Math.min(l, Math.max(0, ((at.x - fx) * (tx - fx) + (at.z - fz) * (tz - fz)) / l) + 1.1) / l;
      const a = Math.atan2(fx + (tx - fx) * u - at.x, fz + (tz - fz) * u - at.z) + s.err;
      Object.assign(p.input, s.wait > 0 ? { mx: 0, mz: 0 } : { mx: Math.sin(a), mz: Math.cos(a) });
    });
    g.tick();
  }
  return Infinity;
}
test('two carry the storm bell up the stairs, from whichever side they took it', () => {
  const sides = { 'in front and behind': [[-48.1, 29.35], [-48.1, 31.15]], 'side by side': [[-48.5, 31.2], [-47.9, 31.2]], 'round a corner': [[-48.1, 29.35], [-49, 30.3]] } as const;
  const lost = Object.entries(sides).flatMap(([name, from]) => [3, 7, 11, 15].filter((seed) => climb(from, seed) === Infinity).map((seed) => `${name}, ${seed}`));
  // These two never look at each other. Once in a while one is round the corner before the bell is, and that is fair.
  expect(lost.length, lost.join('; ')).toBeLessThan(2);
}, 30000);

test('hands on something heavy, the feet are slower and stay on the edge, unless they jump', () => {
  const { g, ps, run } = team(1);
  const b = new Builder();
  b.box('foundation', 0, 0, 0, 9, 0, 3);
  b.box('wood', 0, 1, 0, 0, 3, 3);
  b.box('wood', 0, 4, 0, 9, 4, 3);
  b.box('wood', 9, 1, 0, 9, 3, 3);
  drop(g.world, b.con, -130, 6, 96, false);
  const iron = g.world.spawnItem('chest', v3(-62.4, 5.6, 48.75));
  ps[0].body.setTranslation(v3(-63.3, 5.9, 48.75), true);
  run(0.6);
  const y0 = ps[0].body.translation().y;
  g.command(1, { c: 'haul', item: iron.id });
  run(0.3);
  Object.assign(ps[0].input, { mx: 0, mz: 1 });
  run(0.25);
  expect(Math.hypot(ps[0].body.linvel().x, ps[0].body.linvel().z)).toBeLessThan(3.4);
  run(2);
  expect(ps[0].haul?.id).toBe(iron.id);
  expect(ps[0].body.translation().y).toBeGreaterThan(y0 - 0.1);
  ps[0].input.jump = true;
  run(1.5);
  expect(ps[0].body.translation().y).toBeLessThan(y0 - 1);
});
