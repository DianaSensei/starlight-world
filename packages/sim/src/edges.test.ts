import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Builder } from './builder';
import type { CargoKind } from './cargo';
import { Game } from './game';
import { v3, type Vec } from './math';
import type { Player } from './players';
import { drop, makeWorld } from './testkit';

/** Height of the yard, and the front of what is built on it. */
const YARD = 3;
const FRONT = 44;
const y = (p: Player): number => p.body.translation().y;

/** Beans side by side that all face +Z, one for each kind of goods in the list, and something built ahead of them. */
async function scene(at: Vec, loads: readonly (CargoKind | null)[], cell: [number, number, number], build: (b: Builder) => void): Promise<{ g: Game; team: Player[]; run: (secs: number, each?: (t: number) => void) => void }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.sandbox = true;
  const b = new Builder();
  build(b);
  drop(g.world, b.con, ...cell);
  const team = loads.map((load, i) => {
    const p = g.world.addPlayer(i + 1, 'Đậu', 1);
    const x = at.x + i * 1.27;
    p.body.setTranslation(v3(x, at.y, at.z), true);
    if (load) g.world.hold(p, g.world.spawnItem(load, v3(x, at.y + 0.2, at.z + 0.8)).id);
    return p;
  });
  const run = (secs: number, each?: (t: number) => void): void => {
    for (let i = 0; i < secs * 60; i++) {
      each?.(i / 60);
      g.tick();
    }
  };
  run(0.6);
  return { g, team, run };
}
const LOADS = [null, 'crate', 'pig', null, 'crate', 'pig', null, 'crate', 'pig'] as const;
const block = (high: number, wide = 26) => (b: Builder): void => b.box('foundation', 0, 0, 0, wide, high * 2 - 1, 6);
const yard = (loads: readonly (CargoKind | null)[], build: (b: Builder) => void): ReturnType<typeof scene> => scene(v3(-73.6, YARD + 0.7, 40.4), loads, [-150, YARD * 2, FRONT * 2], build);
/** When each of them stood higher than that for the first time, s. */
const climbs = (team: Player[], high: number): { times: number[]; note: (t: number) => void } => {
  const times = team.map(() => Infinity);
  return { times, note: (t) => team.forEach((p, i) => p.grounded && y(p) > high && (times[i] = Math.min(times[i], t))) };
};

test.each([0, 0.5, 1])('out of the water onto a deck %s m above it, with W alone', async (top) => {
  const { team, run } = await scene(v3(66, 0, -20), LOADS, [131, -2, -34], (b) => b.box('foundation', 0, 0, 0, 24, top * 2 + 1, 6));
  const { times, note } = climbs(team, top + 0.45);
  for (const p of team) p.input.mz = 1;
  run(2, note);
  // It takes about a second to swim there.
  expect(Math.max(...times), times.map((t) => t.toFixed(1)).join(' ')).toBeLessThan(1.6);
  expect(team.map((p) => !!p.carry)).toEqual(LOADS.map((l) => !!l));
});

test.each([[1, true], [1, false], [1.5, true]] as const)('a jump clears a metre at a run and at a walk, but never one and a half: %s m, %s', async (high, quick) => {
  const { team, run } = await yard(LOADS, block(high));
  const { times, note } = climbs(team, YARD + high + 0.4);
  run(3, (t) => {
    for (const p of team) Object.assign(p.input, { mz: 1, run: quick, jump: t % 0.9 > 0.45 });
    note(t);
  });
  const told = times.map((t) => t.toFixed(1)).join(' ');
  if (high > 1) expect(Math.min(...times), told).toBe(Infinity);
  else expect(Math.max(...times), told).toBeLessThan(1.6);
});

test('against a wall of blocks the feet stay on the ground, and a jump there is as high as any', async () => {
  const { team, run } = await yard([null], block(3, 8));
  const [p] = team;
  p.input.mz = 1;
  run(1.5);
  expect(p.body.translation().z).toBeGreaterThan(FRONT - 0.3);
  const still = y(p);
  let [low, high] = [still, still];
  run(1.5, () => ([low, high] = [Math.min(low, y(p)), Math.max(high, y(p))]));
  expect(high - low).toBeLessThan(0.02);
  p.input.jump = true;
  run(0.5, () => (high = Math.max(high, y(p))));
  expect(high - still).toBeGreaterThan(0.85);
});

test('a bean that comes down on the very edge gets onto it', async () => {
  const { team, run } = await yard(Array.from({ length: 10 }, () => null), block(1));
  // Their middles this far before the edge, at the height where the belly rests on it.
  const short = team.map((_, k) => 0.12 + k * 0.01);
  team.forEach((p, k) => {
    p.body.setTranslation(v3(p.body.translation().x, YARD + 1 + 0.07 + Math.sqrt(0.26 ** 2 - short[k] ** 2) + 0.02, FRONT - short[k]), true);
    p.body.setLinvel(v3(), true);
    p.input.mz = 1;
  });
  run(0.8);
  expect(short.filter((_, k) => !team[k].grounded || y(team[k]) < YARD + 1.5)).toEqual([]);
});

test('no hopping at an edge with a rail on it, nor onto the head of a friend who swims', async () => {
  const { g, team, run } = await yard([null], block(1, 8));
  const [p] = team;
  g.world.phys.createCollider(RAPIER.ColliderDesc.cuboid(4, 0.6, 0.04).setTranslation(-73, YARD + 1.6, FRONT + 0.05));
  let hops = 0;
  let was = 0;
  p.body.setTranslation(v3(-73, YARD + 1.5, FRONT - 0.27), true);
  p.input.mz = 1;
  run(1.5, () => {
    const v = p.body.linvel().y;
    if (v > was + 1 && y(p) > YARD + 1) hops++;
    was = v;
  });
  expect(hops).toBe(0);
  expect(y(p)).toBeLessThan(YARD + 0.7);

  const sea = await scene(v3(66, 0, -24), [null, null], [131, -2, -34], (b) => b.box('foundation', 0, 0, 0, 1, 1, 1));
  const [me, mate] = sea.team;
  mate.body.setTranslation(v3(66, 0, -23), true);
  me.input.mz = 1;
  let top = -9;
  sea.run(2, () => (top = Math.max(top, y(me))));
  expect(top).toBeLessThan(0.2);
});

test('a floor that somebody goes on building on carries whoever stands on it, and swallows no leap', async () => {
  const { g, team: [p], run } = await scene(v3(-68, YARD + 2.2, 42.5), [null], [-140, 6, 82], block(1));
  const w = g.world;
  expect(p.grounded).toBe(true);
  const floor = [...w.constructs.values()].find((c) => c.parts.every((q) => q.kind === 'foundation'))!;
  const [high, off] = [y(p), { n: 0, low: 9 }];
  // A new coat of paint every tenth of a second puts the whole of it together again.
  run(3, (t) => {
    if (Math.round(t * 60) % 6 === 0) w.rebuild(floor);
    if (!p.grounded) off.n++;
    off.low = Math.min(off.low, y(p));
  });
  expect(off.n).toBe(0);
  expect(off.low).toBeGreaterThan(high - 0.03);
  // The key goes down in the very moment the floor is made anew.
  w.rebuild(floor);
  p.input = { ...p.input, jump: true };
  g.tick();
  g.tick();
  expect(p.body.linvel().y).toBeGreaterThan(5);
});

test('nobody slips off the side of a bridge one block wide, but whoever turns to its edge goes over it', async () => {
  // Walls two metres high as bridges, side by side; every bean walks along its own, some degrees askew.
  const askew = [0, 6, -6, 12, -12, 20, -20, 50, -50, 90];
  const { team, run } = await scene(v3(-80, YARD + 2.8, 38), askew.map((_, i) => (i % 2 ? 'crate' : null)), [-162, YARD * 2, 74], (b) => {
    b.box('foundation', 0, 0, 0, askew.length * 4 - 4, 0, 0);
    for (let i = 0; i < askew.length; i++) b.box('foundation', i * 4, 0, 0, i * 4, 3, 24);
  });
  const middle = (i: number): number => (-162 + i * 4) * 0.5 + 0.25;
  team.forEach((p, i) => p.body.setTranslation(v3(middle(i), YARD + 2.7, 38), true));
  run(0.4);
  const from = team.map((p) => p.body.translation().z);
  const least = team.map(() => Infinity);
  // The runners are at the far end by then.
  run(1.5, () => team.forEach((p, i) => {
    const a = (askew[i] * Math.PI) / 180;
    Object.assign(p.input, { mx: Math.sin(a), mz: Math.cos(a), run: i % 3 === 0 });
    least[i] = Math.min(least[i], y(p));
  }));
  const kept = team.map((p, i) => least[i] > YARD + 2.4 && p.body.translation().z - from[i] > 5);
  expect(kept).toEqual(askew.map((a) => Math.abs(a) < 30));
  // They do not walk on the very rim either.
  team.forEach((p, i) => kept[i] && expect(Math.abs(p.body.translation().x - middle(i))).toBeLessThan(0.24));
});

test('nothing turns the feet on a hillside, however steep: there one goes where one looks', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  const p = g.world.addPlayer(1, 'Đậu', 1);
  p.body.setTranslation(v3(92, g.world.terrain.at(92, -61) + 0.75, -61), true);
  for (let i = 0; i < 30; i++) g.tick();
  const from = p.body.translation();
  const way = v3(Math.sin(4), 0, Math.cos(4));
  Object.assign(p.input, { mx: way.x, mz: way.z });
  for (let i = 0; i < 40; i++) g.tick();
  const at = p.body.translation();
  const [dx, dz] = [at.x - from.x, at.z - from.z];
  // It has run down a metre and more on the way.
  expect(from.y - at.y).toBeGreaterThan(1);
  expect(Math.hypot(dx, dz)).toBeGreaterThan(2);
  expect(Math.abs(dx * way.z - dz * way.x) / Math.hypot(dx, dz)).toBeLessThan(0.01);
});

/** Two walls of blocks with a ditch in between, and beans at the edge of the first who walk so fast, 0..1, towards the other. How many are across, and how high did they get? */
async function ditch(wide: number, pace: number, o: { slow?: boolean; lower?: number } = {}): Promise<{ over: number; high: number }> {
  const top = 2;
  const cells = Math.round(wide * 2);
  const { team, run } = await scene(v3(-73.6, YARD + top + 0.6, FRONT + 1), [null, null, 'crate'], [-150, YARD * 2, FRONT * 2], (b) => {
    b.box('foundation', 0, 0, 0, 12, top * 2 - 1, 5);
    b.box('foundation', 0, 0, 6, 12, 0, 5 + cells);
    b.box('foundation', 0, 0, 6 + cells, 12, top * 2 - 1 - (o.lower ?? 0) * 2, 11 + cells);
  });
  const from = Math.max(...team.map(y));
  let high = 0;
  for (const p of team) Object.assign(p.input, { mz: pace, slow: !!o.slow });
  const far = FRONT + 3 + wide;
  run(4, () => {
    for (const p of team) {
      high = Math.max(high, y(p) - from);
      if (p.grounded && p.body.translation().z > far + 0.5) p.input.mz = 0;
    }
  });
  return { over: team.filter((p) => p.body.translation().z > far - 0.1 && y(p) > YARD + top - (o.lower ?? 0)).length, high };
}

test('a gap of a metre is one long step, also for whoever walks slowly, and it looks like a step', async () => {
  for (const pace of [0.42, 0.5, 0.7, 1]) {
    const r = await ditch(1, pace);
    expect(r.over, `at ${pace}`).toBe(3);
    expect(r.high).toBeLessThan(0.3);
  }
  expect((await ditch(1, 0.5, { lower: 0.5 })).over).toBe(3);
});

test('nobody steps over what is wider than that, nor with careful feet', async () => {
  expect((await ditch(2, 0.5)).over).toBe(0);
  expect((await ditch(1, 1, { slow: true })).over).toBe(0);
});
