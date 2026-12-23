import { expect, test } from 'vitest';
import { stepBlow } from './air';
import { Builder } from './builder';
import { cargoDef, type CargoKind } from './cargo';
import { rotate, v3, type Vec } from './math';
import { buildPreset } from './presets';
import { bestTrim, packTrim, trimOf } from './sail';
import { nightWind, wind } from './terrain';
import { CALM } from './weather';
import { drive, drop, find, makeWorld, pilot, run } from './testkit';
import type { World } from './world';

const NOON = 1128;
/** Open water between the four eastern islands, in cells. */
const SEA = [150, 0, 0] as const;

/** Turns a boat that lies still so that its bow points `off` radians away from where the wind goes. */
async function afloat(off: number): Promise<{ w: World; go: (secs: number, d?: Parameters<typeof drive>[1]) => void; along: () => number; bow: () => Vec; vel: () => Vec }> {
  const w = await makeWorld();
  w.time = NOON;
  const con = buildPreset('junk');
  const g = wind(75, 1, 0, w.time, w.sky);
  const to = Math.atan2(g.z, g.x) + off;
  con.rot = { x: 0, y: Math.sin(-to / 2), z: 0, w: Math.cos(to / 2) };
  const c = drop(w, con, ...SEA);
  const p = pilot(w, c);
  const m = w.machines.get(c.id)!;
  const body = m.bodies.get(m.mainGroup())!;
  const bow = (): Vec => rotate(body.rotation(), v3(1, 0, 0));
  const vel = (): Vec => body.linvel();
  run(w, 2);
  return { w, bow, vel, along: () => vel().x * bow().x + vel().z * bow().z, go: (secs, d = { fwd: 1 }) => (drive(p, d), run(w, secs)) };
}

test('cloth and yard travel to the clients in one number', () => {
  for (const open of [0.05, 0.5, 1]) for (const a of [-1.32, -0.4, 0, 0.9, 1.32]) {
    const t = trimOf(Math.round(packTrim(open, a) * 100) / 100);
    expect(t.open).toBeCloseTo(open, 1);
    expect(t.a).toBeCloseTo(a, 1);
  }
  expect(trimOf(packTrim(0, 1)).open).toBe(0);
});

test('a junk runs before the wind and across it, but not straight into it', async () => {
  const speed: number[] = [];
  for (const off of [0, Math.PI / 2, Math.PI * 0.7, Math.PI]) {
    const b = await afloat(off);
    b.go(10);
    speed.push(b.along());
    expect(rotate(b.w.machines.values().next().value!.bodies.values().next().value!.rotation(), v3(0, 1, 0)).y).toBeGreaterThan(0.9);
    b.w.dispose();
  }
  expect(speed[0]).toBeGreaterThan(1.8);
  expect(speed[1]).toBeGreaterThan(1.5);
  expect(speed[2]).toBeGreaterThan(0.5);
  // Nothing but the oar is left then.
  expect(speed[3]).toBeLessThan(1.3);
  expect(speed[3]).toBeGreaterThan(0.2);
});

test('a boat close to the wind brings its bow through it and gathers way on the other side', async () => {
  const b = await afloat(Math.PI * 0.72);
  b.go(6);
  // The wind comes from the left or the right of the bow; the sign of this says which.
  const side = (): number => {
    const g = wind(75, 1, 0, b.w.time, b.w.sky);
    return g.z * b.bow().x - g.x * b.bow().z;
  };
  const from = Math.sign(side());
  let t = 0;
  while (side() * from > -2.5 && t < 40) {
    b.go(0.5, { fwd: 1, turn: from > 0 ? -1 : 1 });
    t += 0.5;
  }
  expect(t).toBeLessThan(12);
  b.go(10);
  expect(b.along()).toBeGreaterThan(1);
  b.w.dispose();
});

test('the oar backs a boat away from the quay', async () => {
  const b = await afloat(Math.PI / 2);
  b.go(8, { fwd: -1 });
  expect(b.along()).toBeLessThan(-0.4);
  b.w.dispose();
});

test('without a hand on the sheets the cloth comes down', async () => {
  const b = await afloat(0);
  b.go(12);
  const fast = b.along();
  b.go(12, {});
  expect(b.along()).toBeLessThan(fast * 0.4);
  b.w.dispose();
});

test('the rudder turns the way the key says, and as an oar when the boat lies still', async () => {
  const b = await afloat(Math.PI / 2);
  const yaw = (): number => Math.atan2(b.bow().z, b.bow().x);
  const turned = (from: number): number => Math.atan2(Math.sin(yaw() - from), Math.cos(yaw() - from));
  let was = yaw();
  b.go(6, { turn: 1 });
  // Right of a bow along +X is +Z.
  expect(turned(was)).toBeGreaterThan(0.15);
  b.go(8);
  was = yaw();
  b.go(3, { fwd: 1, turn: -1 });
  expect(turned(was)).toBeLessThan(-0.4);
  b.w.dispose();
});

test('a fan that blows into the sail of its own boat gets it nowhere', async () => {
  const far = async (on: boolean): Promise<number> => {
    const w = await makeWorld();
    w.time = NOON;
    const b = new Builder();
    b.box('float', 0, 0, -1, 4, 0, 1);
    b.box('wood', 0, 1, -1, 4, 1, 1);
    const seat = b.put('seat', 0, 2, 1, { yaw: 1 });
    for (const x of [0, 1]) b.put('battery', x, 2, -1);
    const lever = b.put('lever', 1, 2, 1);
    lever.on = on;
    b.box('wood', 0, 2, 0, 0, 4, 0);
    b.wire(lever, b.put('fan', 1, 4, 0, { dir: 1, on: b.at(0, 4, 0) }));
    b.wire(seat, b.put('sail', 4, 2, 0, { yaw: 1 }));
    const c = drop(w, b.con, ...SEA);
    const p = pilot(w, c);
    drive(p, { fwd: 1 });
    const m = w.machines.get(c.id)!;
    const from = m.posOf(seat).x;
    run(w, 8);
    expect(w.jets.length).toBe(on ? 1 : 0);
    expect(trimOf(m.effort.get(find(c, 'sail').id)!).open).toBeGreaterThan(0.9);
    const to = m.posOf(seat).x;
    w.dispose();
    return to - from;
  };
  const [both, wind0] = [await far(true), await far(false)];
  expect(wind0).toBeGreaterThan(5);
  expect(both).toBeLessThan(wind0);
});

test('the best trim lies halfway between wind and bow', () => {
  expect(bestTrim(1, 0)).toBe(0);
  expect(bestTrim(0, 1)).toBeCloseTo(Math.PI / 4);
});

test('the wind blows the other way at night', () => {
  expect(nightWind(12)).toBe(0);
  expect(nightWind(23)).toBe(1);
  expect(nightWind(3)).toBe(1);
  const day = wind(75, 1, 0, NOON, CALM);
  const night = wind(75, 1, 0, NOON + 720, CALM);
  expect(day.x * night.x + day.z * night.z).toBeLessThan(0);
  expect(wind(14, 5, 36, NOON, CALM).speed).toBeLessThan(wind(75, 5, 0, NOON, CALM).speed * 0.6);
});

/** Lets a fan on a post blow along +X at goods 2 m away, and says how far they went. */
async function blown(kind: CargoKind, floor?: 'ice', wall = false): Promise<number> {
  const w = await makeWorld();
  const b = new Builder();
  b.put('foundation', 0, 0, 0);
  b.put('battery', 0, 1, 0);
  b.put('battery', -1, 1, 0);
  const on = b.put('lever', 0, 2, 0);
  on.on = true;
  b.wire(on, b.put('fan', 1, 1, 0, { dir: 1, on: b.at(0, 1, 0) }));
  b.box('foundation', 1, 0, 0, 2, 0, 0);
  if (floor) b.box(floor, 3, 0, -2, 16, 0, 2);
  else b.box('foundation', 3, 0, -2, 16, 0, 2);
  if (wall) b.box('wood', 3, 1, -1, 3, 2, 1);
  drop(w, b.con, -144, 7, 60);
  const c = [...w.constructs.values()][0];
  const it = w.spawnItem(kind, v3(c.pos.x + 2.6, c.pos.y + 0.25 + cargoDef(kind).r + 0.02, c.pos.z));
  const from = w.itemPos(it.id).x;
  run(w, 5, () => stepBlow(w, 1 / 60, () => undefined));
  const far = w.itemPos(it.id).x - from;
  w.dispose();
  return far;
}

test('a fan rolls melons away, sends crates over ice, and stops at a wall', async () => {
  const far = { melon: await blown('melon'), crate: await blown('crate'), ice: await blown('crate', 'ice'), core: await blown('core'), wall: await blown('melon', undefined, true) };
  expect(far.melon).toBeGreaterThan(2);
  expect(far.crate).toBeLessThan(0.1);
  expect(far.ice).toBeGreaterThan(0.5);
  expect(far.core).toBeLessThan(0.1);
  expect(Math.abs(far.wall)).toBeLessThan(0.1);
});
