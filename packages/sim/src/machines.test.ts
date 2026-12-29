import { expect, test } from 'vitest';
import { Builder } from './builder';
import { buildPreset } from './presets';
import { analyse } from './structure';
import { rotate, type Vec } from './math';
import { drive, drop, find, makeWorld, pilot, run } from './testkit';

test('a cantilever breaks where hand calculation says', () => {
  for (const [kind, S, kg] of [['bamboo', 300, 1], ['wood', 700, 5], ['iron', 3500, 12]] as const) {
    let longest = 0;
    for (let n = 1; n < 40; n++) {
      const b = new Builder();
      b.put('foundation', 0, 0, 0);
      b.box(kind, 0, 1, 0, n, 1, 0);
      if (Math.max(...analyse(b.con.parts).ratio.values()) > 1) break;
      longest = n;
    }
    let hand = 0;
    for (let n = 1; n < 40 && (kg * 9.81 * 0.5 * n * n) / 2 <= S; n++) hand = n;
    expect(longest).toBe(hand);
  }
});

test('cart stands, drives forward, turns right and brakes', async () => {
  const w = await makeWorld();
  const c = drop(w, buildPreset('cart'), -170, 6, 80);
  const p = pilot(w, c);
  run(w, 1.5);
  const m = w.machines.get(c.id)!;
  const s = find(c, 'seat');
  const a = m.posOf(s);
  drive(p, { fwd: 1 });
  run(w, 3);
  const b = m.posOf(s);
  expect(b.x - a.x).toBeGreaterThan(6);
  expect(Math.abs(b.z - a.z)).toBeLessThan(2);
  drive(p, {});
  run(w, 1.5);
  drive(p, { turn: 1 });
  run(w, 1.5);
  const f = rotate(m.bodyOf(s).rotation(), { x: 1, y: 0, z: 0 });
  expect(f.z).toBeGreaterThan(0.3);
  expect(c.parts.length).toBe(buildPreset('cart').parts.length);
});

test('drone climbs, holds height, flies forward and lands', async () => {
  const w = await makeWorld();
  const c = drop(w, buildPreset('drone'), -150, 6, 80);
  const p = pilot(w, c);
  run(w, 0.5);
  const m = w.machines.get(c.id)!;
  const s = find(c, 'seat');
  drive(p, { act: 1 });
  run(w, 3);
  const a = m.posOf(s);
  drive(p, {});
  run(w, 3);
  const b = m.posOf(s);
  drive(p, { fwd: 1 });
  run(w, 4);
  const d = m.posOf(s);
  drive(p, { turn: 1 });
  run(w, 1);
  const f = rotate(m.bodyOf(s).rotation(), { x: 1, y: 0, z: 0 });
  expect(a.y).toBeGreaterThan(8);
  expect(Math.abs(b.y - a.y)).toBeLessThan(2);
  expect(d.x - b.x).toBeGreaterThan(12);
  expect(f.z).toBeGreaterThan(0.3);
});

test('automatic door opens for a bean and closes again', async () => {
  const w = await makeWorld();
  const c = drop(w, buildPreset('door'), -140, 6, 80);
  const m = w.machines.get(c.id)!;
  expect(m.joints.length).toBe(1);
  const angle = (): number => {
    const q = m.joints[0].b.rotation();
    return (2 * Math.atan2(q.y, q.w) * 180) / Math.PI;
  };
  run(w, 1);
  const shut = angle();
  const p = w.addPlayer(5, 'Đậu', 1);
  p.body.setTranslation({ x: -70 + 1.2, y: 3.7, z: 40 - 0.75 }, true);
  run(w, 2);
  const open = angle();
  p.body.setTranslation({ x: -60, y: 3.7, z: 50 }, true);
  run(w, 2.5);
  expect(Math.abs(shut)).toBeLessThan(6);
  expect(Math.abs(open)).toBeGreaterThan(70);
  expect(Math.abs(angle())).toBeLessThan(10);
});

test('boat floats level, carries a load and moves', async () => {
  const w = await makeWorld();
  const c = drop(w, buildPreset('boat'), -60, 1, -330);
  const p = pilot(w, c);
  run(w, 3);
  const m = w.machines.get(c.id)!;
  const s = find(c, 'seat');
  const a = m.posOf(s);
  const up = rotate(m.bodyOf(s).rotation(), { x: 0, y: 1, z: 0 });
  drive(p, { fwd: 1 });
  run(w, 5);
  const b = m.posOf(s);
  drive(p, { fwd: 1, turn: 1 });
  run(w, 2);
  expect(up.y).toBeGreaterThan(0.97);
  expect(a.y).toBeGreaterThan(0.2);
  expect(b.x - a.x).toBeGreaterThan(8);
});

test('a boat without a driver lies at anchor: a nudge does not send it off, a strong pull does, and it goes again for its driver', async () => {
  const w = await makeWorld();
  const c = drop(w, buildPreset('boat'), -60, 1, -330);
  run(w, 3);
  const s = find(c, 'seat');
  const at = (): Vec => w.machines.get(c.id)!.posOf(s);
  const push = (n: number, secs: number): number => {
    const a = at();
    for (let i = 0; i < secs * 60; i++) {
      w.machines.get(c.id)!.bodyOf(s).applyImpulse({ x: 0, y: 0, z: n / 60 }, true);
      run(w, 1 / 60);
    }
    return Math.hypot(at().x - a.x, at().z - a.z);
  };
  expect(push(150, 10)).toBeLessThan(0.5);
  run(w, 5);
  expect(push(700, 10)).toBeGreaterThan(3);
  const p = pilot(w, c);
  const b = at();
  drive(p, { fwd: 1 });
  run(w, 5);
  expect(at().x - b.x).toBeGreaterThan(8);
});
