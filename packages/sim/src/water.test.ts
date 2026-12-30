import { expect, test } from 'vitest';
import { Builder } from './builder';
import type { Player } from './players';
import { drive, drop, find, makeWorld, pilot, run } from './testkit';
import { HARBOURS, QUAY_H } from './terrain';
import { rotate, v3 } from './math';

const pos = (p: Player): { x: number; y: number; z: number } => p.body.translation();

test('a swimmer pulls itself onto every landing stage', async () => {
  for (const h of HARBOURS) {
    const w = await makeWorld();
    const p = w.addPlayer(1, 'Thử', 1);
    p.body.setTranslation(v3(h.x + h.dir * 4, 0, h.z), true);
    run(w, 1);
    expect(p.swim).toBe(true);
    p.input.mx = -h.dir;
    run(w, 3.5);
    expect((h.x - pos(p).x) * h.dir).toBeGreaterThan(0.4);
    expect(pos(p).y).toBeGreaterThan(QUAY_H + 0.4);
    w.dispose();
  }
});

test('a swimmer climbs aboard a raft, but not up a cliff', async () => {
  const w = await makeWorld();
  const p = w.addPlayer(1, 'Thử', 1);
  const raft = new Builder();
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) raft.put('float', x, 0, z);
  const c = drop(w, raft.con, 140, 0, 100);
  run(w, 2);
  const at = w.machines.get(c.id)!.posOf(c.parts[24]);
  p.body.setTranslation(v3(at.x - 4, 0, at.z), true);
  p.input.mx = 1;
  run(w, 4, (t) => void (t > 0.5 && p.grounded && (p.input.mx = 0)));
  expect(p.floor).not.toBeNull();
  expect(pos(p).y).toBeGreaterThan(0.6);
  // The rock beside the market basin stands 3 m tall.
  p.body.setTranslation(v3(53, 0, 43.5), true);
  p.input.mx = 0;
  p.input.mz = -1;
  run(w, 3);
  expect(pos(p).y).toBeLessThan(1);
  w.dispose();
});

test('whoever gets out of the water straight into a seat does not swim any more', async () => {
  const w = await makeWorld();
  const p = w.addPlayer(1, 'Thử', 1);
  const raft = new Builder();
  raft.box('float', -2, 0, -2, 2, 0, 2);
  raft.put('seat', 0, 1, 0, { yaw: 1 });
  const c = drop(w, raft.con, 140, 0, 100);
  run(w, 2);
  const at = w.machines.get(c.id)!.posOf(find(c, 'seat'));
  for (const down of [0, 1]) {
    p.body.setTranslation(v3(at.x - 3, -0.1, at.z), true);
    p.input.drive.down = down;
    run(w, 1.5);
    expect([p.swim, !!p.dive?.under]).toEqual([true, down > 0]);
    expect(w.sit(p, c.id, find(c, 'seat').id)).toBe(true);
    p.input.drive.down = 0;
    run(w, 1);
    expect([p.swim, !!p.dive?.under]).toEqual([false, false]);
    w.standUp(p);
  }
  // On a wreck deep down it rests between two strokes, and nothing pulls it up when it leaves.
  const wreck = new Builder();
  wreck.box('iron', -1, 0, -1, 1, 0, 1);
  wreck.put('seat', 0, 1, 0, { yaw: 1 });
  const d = drop(w, wreck.con, 160, 0, 100);
  run(w, 6);
  const deep = w.machines.get(d.id)!.posOf(find(d, 'seat'));
  expect(deep.y).toBeLessThan(-4);
  p.body.setTranslation(v3(deep.x - 1.5, deep.y + 0.5, deep.z), true);
  p.input.drive.down = 1;
  run(w, 0.6);
  w.sit(p, d.id, find(d, 'seat').id);
  p.input.drive.down = 0;
  run(w, 1);
  expect(p.swim).toBe(false);
  w.standUp(p);
  run(w, 3);
  expect(p.dive?.under).toBe(true);
  expect(pos(p).y).toBeLessThan(deep.y + 2);
  w.dispose();
});

test('parts that are let go deep down come up calmly and float', async () => {
  for (const [name, parts] of [
    ['a float', [['float', 0, 0, 0]]],
    ['four floats', [['float', 0, 0, 0], ['float', 1, 0, 0], ['float', 0, 0, 1], ['float', 1, 0, 1]]],
    ['a float on iron', [['iron', 0, 0, 0], ['float', 0, 1, 0]]],
    ['wood', [['wood', 0, 0, 0]]],
  ] as const) {
    const w = await makeWorld();
    const b = new Builder();
    for (const [k, x, y, z] of parts) b.put(k, x, y, z);
    const c = drop(w, b.con, 160, -16, 120);
    const m = w.machines.get(c.id)!;
    const y = (): number => m.posOf(c.parts[0]).y;
    let top = -99;
    run(w, 12, () => void (top = Math.max(top, y())));
    expect(top, name).toBeLessThan(1.1);
    expect(y(), name).toBeGreaterThan(-0.6);
    w.dispose();
  }
});

test('a stubby raft with two propellers keeps its bow down at full throttle', async () => {
  const w = await makeWorld();
  const b = new Builder();
  b.box('float', 0, 0, 0, 2, 0, 4);
  b.box('wood', 0, 1, 0, 2, 1, 4);
  const seat = b.put('seat', 0, 2, 2, { yaw: 1 });
  b.put('battery', 0, 2, 0);
  for (const z of [1, 3]) b.wire(seat, b.put('prop', 0, -1, z, { dir: 0, on: b.at(0, 0, z) }));
  const c = drop(w, b.con, -80, 0, 238);
  run(w, 1.5);
  const p = pilot(w, c);
  const m = w.machines.get(c.id)!;
  const at = m.posOf(seat);
  drive(p, { fwd: 1 });
  let low = 1;
  run(w, 8, () => void (low = Math.min(low, rotate(m.bodyOf(seat).rotation(), v3(0, 1, 0)).y)));
  expect(low).toBeGreaterThan(Math.cos(0.35));
  expect(Math.hypot(m.posOf(seat).x - at.x, m.posOf(seat).z - at.z)).toBeGreaterThan(35);
  w.dispose();
});
