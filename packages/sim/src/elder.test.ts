import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Builder } from './builder';
import { CRAGS, cragR } from './crags';
import { SPRINGS } from './dive';
import { ELDER_LAP, ELDER_PACE, ELDER_REST, elderAt, SHELL } from './elder';
import { Game } from './game';
import type { Player } from './players';
import { CELL } from './grid';
import type { Machine } from './machine';
import { drop, makeWorld, run } from './testkit';
import { rotate, v3 } from './math';
import type { World } from './world';

const pos = (p: Player): { x: number; y: number; z: number } => p.body.translation();
const step = 0.25;
const round = Array.from({ length: ELDER_LAP / step }, (_, i) => ({ t: i * step, ...elderAt(i * step) }));
const settle = (w: World, t: number): void => {
  w.time = t;
  run(w, 0.05);
};

test('the old turtle keeps clear of the ground and of every rock', async () => {
  const w = await makeWorld();
  const near: string[] = [];
  for (const { t, p, q } of round) {
    let room = 99;
    for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
      const o = rotate(q, v3(x * SHELL.x * 0.75, -0.25, z * SHELL.z * 0.75));
      room = Math.min(room, p.y + o.y - w.terrain.at(p.x + o.x, p.z + o.z));
    }
    for (const c of CRAGS) room = Math.min(room, Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) - cragR(c) - 1);
    if (room < 0.7) near.push(`${t} s at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}: ${room.toFixed(2)}`);
  }
  expect(near).toEqual([]);
  w.dispose();
});

test('it swims smoothly and comes up for air in time', () => {
  let [under, longest] = [0, 0];
  for (const [i, a] of round.entries()) {
    const b = round[(i + 1) % round.length];
    expect(Math.hypot(b.p.x - a.p.x, b.p.y - a.p.y, b.p.z - a.p.z) / step, `${a.t} s`).toBeLessThan(ELDER_PACE * 1.25);
    expect(Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))) / step, `${a.t} s`).toBeLessThan(0.75);
    under = a.p.y < -0.9 ? under + step : 0;
    longest = Math.max(longest, under);
  }
  expect(longest).toBeLessThan(23);
  expect(round.filter((r) => r.speed < 0.01).length * step).toBeGreaterThan(2 * ELDER_REST - 1);
  // It carries its riders right through the bubbles.
  for (const n of [0, 1, 2, 7]) expect(Math.min(...round.map((r) => Math.hypot(r.p.x - SPRINGS[n].x, r.p.z - SPRINGS[n].z))), `spring ${n}`).toBeLessThan(0.8);
});

test('a swimmer gets up wherever it meets the shell, also when it does not aim well', async () => {
  const w = await makeWorld();
  const p = w.addPlayer(1, 'Thử', 1);
  const missed: string[] = [];
  for (let a = 0; a < 12; a++) for (const off of [-0.6, 0, 0.6]) {
    settle(w, ELDER_LAP + 1);
    const { p: e, yaw } = w.elder.now;
    const [sin, cos] = [Math.sin(yaw + (a * Math.PI) / 6), Math.cos(yaw + (a * Math.PI) / 6)];
    p.body.setTranslation(v3(e.x - sin * 3.2 + cos * off, -0.1, e.z - cos * 3.2 - sin * off), true);
    p.body.setLinvel(v3(), true);
    p.input.mx = p.input.mz = 0;
    run(w, 0.4);
    expect(p.swim).toBe(true);
    p.input.mx = sin;
    p.input.mz = cos;
    let on = -1;
    run(w, 4, (t) => {
      if (on < 0 && p.floor === w.elder.body.handle && p.grounded) on = t;
      if (on >= 0) p.input.mx = p.input.mz = 0;
    });
    if (on < 0 || p.floor !== w.elder.body.handle) missed.push(`${a * 30} degrees, ${off} m aside: ${on.toFixed(1)}`);
  }
  expect(missed).toEqual([]);
  w.dispose();
}, 20000);

test('keys that are let go late do not take it over the shell and down the other side, a new press does', async () => {
  const w = await makeWorld();
  const p = w.addPlayer(1, 'Thử', 1);
  const on = (): boolean => p.floor === w.elder.body.handle && p.grounded;
  const wrong: string[] = [];
  for (let a = 0; a < 12; a++) for (const run_ of [false, true]) {
    settle(w, ELDER_LAP + 1);
    const { p: e, yaw } = w.elder.now;
    const [sin, cos] = [Math.sin(yaw + (a * Math.PI) / 6), Math.cos(yaw + (a * Math.PI) / 6)];
    p.body.setTranslation(v3(e.x - sin * 3.2, -0.1, e.z - cos * 3.2), true);
    p.body.setLinvel(v3(), true);
    Object.assign(p.input, { mx: 0, mz: 0, run: run_ });
    run(w, 0.4);
    Object.assign(p.input, { mx: sin, mz: cos });
    run(w, 4);
    if (!on()) wrong.push(`${a * 30} degrees, run ${run_}: off after 4 s`);
    Object.assign(p.input, { mx: 0, mz: 0 });
    run(w, 0.2);
    Object.assign(p.input, { mx: sin, mz: cos });
    run(w, 1.6);
    if (on()) wrong.push(`${a * 30} degrees, run ${run_}: does not get off`);
  }
  expect(wrong).toEqual([]);
  w.dispose();
});

test('swimmers climb on, hold on through the dive and get off at the village', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  const w = g.world;
  const sail = (until: () => boolean, each = (): void => {}): void => {
    for (let i = 0; i < ELDER_LAP * 60 && !until(); i++) each(), g.tick();
  };
  const [p, o] = [1, 2].map((i) => w.addPlayer(i, `Đậu ${i}`, i));
  w.time = 2;
  g.tick();
  const e = { ...w.elder.now.p };
  p.body.setTranslation(v3(e.x - 3, -0.1, e.z + 0.4), true);
  o.body.setTranslation(v3(e.x + 3, -0.1, e.z - 0.4), true);
  sail(() => w.time > 2.5);
  p.input.mx = 1;
  o.input.mx = -1;
  sail(() => w.time > 7, () => {
    if (pos(p).x > e.x - 0.35) p.input.mx = 0;
    if (pos(o).x < e.x + 0.35) o.input.mx = 0;
  });
  for (const b of [p, o]) expect(b.floor).toBe(w.elder.body.handle);
  let [low, off, air] = [0, 0, 99];
  sail(() => w.time > 62, () => {
    for (const b of [p, o]) {
      const q = w.elder.now.p;
      low = Math.min(low, pos(b).y);
      off = Math.max(off, Math.hypot(pos(b).x - q.x, pos(b).z - q.z));
      if (b.ride) air = Math.min(air, b.dive!.air);
    }
    // Only one of the two stays on for the second dive.
    if (w.time > 47 && w.time < 48.5) o.input.mx = 1;
    else o.input.mx = 0;
    if (w.time < 45) return;
    off = 0;
  });
  expect(low).toBeLessThan(-2);
  expect(air).toBeGreaterThan(12);
  expect(p.floor).toBe(w.elder.body.handle);
  expect(o.floor).toBeNull();
  expect(elderAt(w.time).speed).toBe(0);
  expect(g.found).toContain('elder');
  expect(g.found).toContain('elder2');
  // The kelp is the longest dive: without the bubbles on the way it would take nearly all the air there is.
  air = 99;
  sail(() => w.time > 112, () => void (air = Math.min(air, p.dive!.air)));
  expect(air).toBeGreaterThan(12);
  expect(p.floor).toBe(w.elder.body.handle);
}, 20000);

test('a rider lets go whenever it wants, and floats up when its air runs out', async () => {
  const w = await makeWorld();
  const p = w.addPlayer(1, 'Thử', 1);
  // In the middle of the long dive.
  const deep = round.find((r) => r.t > ELDER_LAP / 2 && r.p.y < -4.8)!;
  const board = (): void => {
    settle(w, deep.t);
    const e = w.elder.now;
    p.dive = { under: true, air: 25, lung: 25, gasp: false };
    p.body.setTranslation(v3(e.p.x, e.p.y + SHELL.y + 0.45, e.p.z), true);
    p.body.setLinvel(v3(), true);
    run(w, 0.5);
    expect(p.ride).toBeDefined();
  };
  board();
  p.input.mx = 1;
  run(w, 1);
  expect(p.ride).toBeUndefined();
  expect(p.dive!.under).toBe(true);
  p.input.mx = 0;
  board();
  p.dive!.air = 3;
  run(w, 2.5);
  expect(p.ride).toBeUndefined();
  run(w, 2);
  expect(pos(p).y).toBeGreaterThan(-0.6);
  w.dispose();
}, 20000);

test('it shoves a boat aside, and leaves one that is moored tied up and upright', async () => {
  // Swimming at full speed at the surface, a moment after the first dive.
  const t = round.find((r) => r.t > 38 && r.p.y > -0.2 && r.speed > ELDER_PACE * 0.95)!.t;
  const at = elderAt(t + 1).p;
  for (const [half, moored] of [[2, false], [2, true], [4, true]] as const) {
    const w = await makeWorld();
    settle(w, t - 9);
    const raft = new Builder();
    for (let x = -half; x <= half; x++) for (let z = -half; z <= half; z++) raft.put('float', x, 0, z), raft.put(half > 2 && (x + z) % 2 === 0 ? 'brick' : 'wood', x, 1, z);
    const c = drop(w, raft.con, Math.round(at.x / CELL), 0, Math.round(at.z / CELL));
    const n = c.parts.length;
    const mid = c.parts[n >> 1];
    const m = (): Machine => w.machines.get(c.id)!;
    const from = m().posOf(mid);
    const id = w.id();
    if (moored) w.ropes.set(id, { id, len: 9, goal: 9, a: { k: 'part', c: c.id, id: mid.id, at: v3(0, 0.25, 0) }, b: { k: 'still', at: v3(from.x - 6, 0.6, from.z - 5) }, hands: new Map(), pull: 0, load: 0, slip: 0 });
    let [up, most] = [1, 0];
    run(w, 15, () => {
      up = Math.min(up, m().dirOf(mid, v3(0, 1, 0)).y);
      most = Math.max(most, w.ropes.get(id)?.pull ?? 0);
    });
    const to = m().posOf(mid);
    expect(w.constructs.get(c.id)?.parts.length).toBe(n);
    expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(1.5);
    expect(up).toBeGreaterThan(0.95);
    expect(w.ropes.has(id)).toBe(moored);
    // The rope of a light raft holds without a hard jerk.
    if (half === 2) expect(most).toBeLessThan(2500);
    w.dispose();
  }
}, 20000);
