import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Builder } from './builder';
import type { Construct } from './construct';
import { forecast, HILL } from './forecast';
import { Game } from './game';
import { CELL } from './grid';
import { buildPreset, PRESETS, type PresetId } from './presets';
import { drive, drop, find, makeWorld, pilot, run } from './testkit';
import { headway } from './workshop';

/** A plain truck facing +X with bricks stacked from the tail. */
function truck(motors: number, wheels: number, bricks: number, batteries = 1): Construct {
  const b = new Builder();
  b.box('wood', 0, 0, -1, 5, 0, 1);
  const seat = b.put('seat', 5, 1, 0, { yaw: 1 });
  for (let i = 0; i < batteries; i++) b.put('battery', 4, 1, i - 1);
  const spots = (wheels === 6 ? [0, 3, 5] : [0, 5]).flatMap((x) => [1, -1].map((s) => [x, s] as const));
  spots.forEach(([x, s], i) => {
    const w = b.put(i < motors ? 'motor' : 'wheel', x, 0, 2 * s, { dir: s > 0 ? 4 : 5 });
    if (i < motors) b.wire(seat, w);
  });
  for (let n = 0; n < bricks; n++) b.put('brick', Math.floor(n / 3) % 4, 1 + Math.floor(n / 12), (n % 3) - 1);
  return b.con;
}
/** Metres a second up a plane after a run-up. */
async function up(c: Construct, degrees: number): Promise<number> {
  const w = await makeWorld();
  const a = (degrees * Math.PI) / 180;
  const q = { x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) };
  const o = { x: -170, y: 40, z: 80 };
  w.phys.createCollider(w.R.ColliderDesc.cuboid(60, 0.5, 8).setTranslation(o.x + 0.5 * Math.sin(a), o.y - 0.5 * Math.cos(a), o.z).setRotation(q).setFriction(0.9));
  c.id = w.id();
  c.rot = q;
  c.pos = { x: o.x - 0.4 * Math.sin(a), y: o.y + 0.4 * Math.cos(a), z: o.z };
  w.rebuild(c);
  w.setLive(c, true);
  const p = pilot(w, c);
  const seat = find(c, 'seat');
  run(w, 0.5);
  drive(p, { fwd: 1 });
  run(w, 1);
  const from = w.machines.get(c.id)!.posOf(seat).x;
  run(w, 3);
  return (w.machines.get(c.id)!.posOf(seat).x - from) / Math.cos(a) / 3;
}

test.concurrent.each([
  { name: 'light', motors: 4, wheels: 4, bricks: 3 },
  { name: 'heavy', motors: 4, wheels: 4, bricks: 6 },
  { name: 'very heavy', motors: 4, wheels: 4, bricks: 12 },
  { name: 'two motors', motors: 2, wheels: 4, bricks: 3 },
  { name: 'six motors on one battery', motors: 6, wheels: 6, bricks: 6 },
])('a $name truck climbs what is said, and not much more', async ({ motors, wheels, bricks }) => {
  const make = (): Construct => truck(motors, wheels, bricks);
  const { climb } = forecast(make())!;
  expect(climb).toBeGreaterThan(10);
  expect(await up(make(), climb - 6)).toBeGreaterThan(0.3);
  expect(await up(make(), climb + 7)).toBeLessThan(0.1);
});

test.concurrent.each([[0.9, true], [1.35, false]] as const)('the road up to Đồi Gió: %f of the load that is promised', async (share, arrives) => {
  await makeWorld();
  const g = new Game(RAPIER);
  const make = (bricks: number): Construct => {
    const b = new Builder();
    b.box('wood', 0, 0, 0, 2, 0, 5);
    const seat = b.put('seat', 1, 1, 4);
    b.put('battery', 1, 1, 2);
    for (const z of [0, 5]) for (const [x, dir] of [[3, 0], [-1, 1]] as const) b.wire(seat, b.put('motor', x, 0, z, { dir }));
    const free = [...Array(18).keys()].map((i) => [i % 3, Math.floor(i / 3)]).filter(([x, z]) => !b.at(x, 1, z)).sort((p, q) => Math.abs(p[1] - 2.5) - Math.abs(q[1] - 2.5));
    for (const [x, z] of free.slice(0, bricks)) b.put('brick', x, 1, z);
    return b.con;
  };
  const con = make(Math.round((forecast(make(0))!.carry * share) / 40));
  // The road runs north, towards -Z.
  con.rot = { x: 0, y: 1, z: 0, w: 0 };
  const road = (z: number): number => 22 + 2 * Math.sin(z * 0.08);
  const c = drop(g.world, con, Math.round(road(14) / CELL) + 1, Math.ceil(g.world.terrain.ground(road(14), 99, 14) / CELL) + 1, 31);
  const p = pilot(g.world, c);
  const seat = find(c, 'seat');
  let y = 0;
  for (let i = 0; i < 60 * 40 && y < 24; i++) {
    const m = g.world.machines.get(c.id)!;
    const at = m.posOf(seat);
    y = at.y;
    const d = m.dirOf(seat, { x: 0, y: 0, z: 1 });
    const e = Math.atan2(road(at.z - 5) - at.x, -5) - Math.atan2(d.x, d.z);
    drive(p, { fwd: 1, turn: Math.max(-1, Math.min(1, -1.5 * Math.atan2(Math.sin(e), Math.cos(e)))) });
    g.tick();
  }
  expect(y >= 24).toBe(arrives);
}, 20000);

test('six motors ask for more than one battery gives', () => {
  expect(forecast(truck(6, 6, 0))!.served).toBeCloseTo(2 / 3);
  expect(forecast(truck(6, 6, 0, 2))!.served).toBe(1);
  expect(forecast(truck(4, 4, 0))!.minutes).toBeCloseTo(10);
});

test('nothing is wrong with the ready-made machines, and they do what they are for', () => {
  for (const id of Object.keys(PRESETS) as PresetId[]) {
    const f = forecast(buildPreset(id));
    if (f) expect({ id, driver: f.driver, loose: f.loose, tips: f.tips, sideways: f.sideways, drags: f.drags, tumbles: f.tumbles, short: f.served < 1 }).toEqual({ id, driver: true, loose: 0, tips: null, sideways: false, drags: false, tumbles: false, short: false });
  }
  // Eight crates, the pot of phở in its box, the lantern core.
  expect(forecast(buildPreset('cart'))!.carry).toBeGreaterThan(120);
  expect(forecast(buildPreset('hillvan'))!.climb).toBeGreaterThan((Math.atan(HILL) * 180) / Math.PI);
  expect(forecast(buildPreset('boat'))!.floats).toBeGreaterThan(800);
  expect(forecast(buildPreset('lifter'))!.lifts).toBeGreaterThan(45);
  expect(forecast(buildPreset('crane'))).toBeNull();
});

test('a truck with its weight behind the wheels is said to fall on its tail, and does', async () => {
  const b = new Builder();
  b.box('wood', -4, 0, -1, 5, 0, 1);
  b.put('seat', 5, 1, 0, { yaw: 1 });
  for (const x of [0, 5]) for (const s of [1, -1] as const) b.put('wheel', x, 0, 2 * s, { dir: s > 0 ? 4 : 5 });
  expect(forecast(b.con)!.tips).toBeNull();
  for (const z of [-1, 0, 1]) b.put('brick', -4, 1, z);
  expect(forecast(b.con)!.tips).toBe('back');
  const w = await makeWorld();
  const c = drop(w, b.con, -170, 7, 80);
  run(w, 3);
  expect(w.machines.get(c.id)!.dirOf(find(c, 'seat'), { x: 1, y: 0, z: 0 }).y).toBeGreaterThan(0.05);
});

test('a driver who looks across the wheels gets nowhere', async () => {
  for (const yaw of [0, 1, 2, 3]) {
    const b = new Builder();
    b.box('wood', 0, 0, -1, 5, 0, 1);
    const seat = b.put('seat', 3, 1, 0, { yaw });
    b.put('battery', 2, 1, 0);
    for (const x of [0, 5]) for (const s of [1, -1] as const) b.wire(seat, b.put('motor', x, 0, 2 * s, { dir: s > 0 ? 4 : 5 }));
    expect(headway(b.con.parts)).toBe('x');
    const across = yaw % 2 === 0;
    expect(forecast(b.con)!.sideways).toBe(across);
    const w = await makeWorld();
    const c = drop(w, b.con, -170, 7, 80);
    const p = pilot(w, c);
    run(w, 1);
    const from = w.machines.get(c.id)!.posOf(seat);
    drive(p, { fwd: 1 });
    run(w, 2);
    const to = w.machines.get(c.id)!.posOf(seat);
    expect(Math.hypot(to.x - from.x, to.z - from.z) < 0.5).toBe(across);
  }
});

test('two wheels, or wheels on one side, do not stand', () => {
  const b = new Builder();
  b.box('wood', 0, 0, 0, 2, 0, 2);
  b.put('seat', 1, 1, 1, { yaw: 1 });
  b.put('wheel', 0, 0, 3, { dir: 4 });
  b.put('wheel', 2, 0, 3, { dir: 4 });
  // Facing +X, the right hand is at +Z.
  expect(forecast(b.con)!.tips).toBe('left');
  b.put('wheel', 0, 0, -1, { dir: 5 });
  b.put('wheel', 2, 0, -1, { dir: 5 });
  expect(forecast(b.con)!.tips).toBeNull();
  b.put('wood', 1, -1, 1);
  expect(forecast(b.con)!.drags).toBe(true);
});

const raft = (bricks: number, x = 3, z = 3): Builder => {
  const b = new Builder();
  b.box('bamboo', 0, 1, 0, 6, 1, 6);
  for (const u of [0, 6]) for (const v of [0, 6]) b.box('float', u, 0, v, u, 0, v === 0 ? 1 : 5);
  const cells = [...Array(49).keys()].map((i) => [i % 7, Math.floor(i / 7)]).sort((p, q) => Math.hypot(p[0] - x, p[1] - z) - Math.hypot(q[0] - x, q[1] - z));
  for (const [u, v] of cells.slice(0, bricks)) b.put('brick', u, 2, v);
  return b;
};
test('a raft carries what is said before it goes under, and leans to the heavy side', async () => {
  const float = async (b: Builder): Promise<{ y: number; lean: number }> => {
    const w = await makeWorld();
    const c = drop(w, b.con, -60, 1, -330);
    run(w, 12);
    const m = w.machines.get(c.id)!;
    const mid = b.at(3, 1, 3)!;
    return { y: m.posOf(mid).y, lean: m.dirOf(mid, { x: 0, y: 0, z: 1 }).y };
  };
  const { floats } = forecast(raft(0).con)!;
  const light = raft(Math.round((floats! * 0.8) / 40));
  expect(forecast(light.con)).toMatchObject({ tips: null });
  expect(forecast(light.con)!.floats).toBeGreaterThan(0);
  expect((await float(light)).y).toBeGreaterThan(0.1);
  const full = raft(Math.round((floats! * 1.15) / 40));
  expect(forecast(full.con)!.floats).toBeLessThan(0);
  expect((await float(full)).y).toBeLessThan(0);
  const lopsided = raft(6, 3, 6);
  expect(forecast(lopsided.con)!.tips).toBe('front');
  expect((await float(lopsided)).lean).toBeLessThan(-0.05);
});

test('fans lift what is said', async () => {
  for (const [bricks, flies] of [[0, true], [1, false]] as const) {
    const con = buildPreset('drone');
    if (bricks) con.parts.push({ ...con.parts[0], id: 999, kind: 'brick', x: 0, y: -1, z: 0 });
    expect(forecast(con)!.lifts! > 0).toBe(flies);
    const w = await makeWorld();
    const c = drop(w, con, -150, 9, 80);
    const p = pilot(w, c);
    run(w, 1);
    const y = w.machines.get(c.id)!.posOf(find(c, 'seat')).y;
    drive(p, { act: 1 });
    run(w, 3);
    expect(w.machines.get(c.id)!.posOf(find(c, 'seat')).y - y > 2).toBe(flies);
  }
});
