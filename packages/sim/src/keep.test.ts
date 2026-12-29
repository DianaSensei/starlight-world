import { expect, test } from 'vitest';
import { Bot } from './bots';
import type { Construct } from './construct';
import { keepOn } from './keep';
import { rotate, v3 } from './math';
import { drive } from './testkit';

/** A deck over the canal, eight cells wide on three rows of piers, and a cart on this bank whose driver has got in. */
async function ready(z: number): Promise<{ b: Bot; c: Construct; at: () => { x: number; y: number; z: number; turned: number } }> {
  const b = await Bot.at('cart');
  b.go(-34, 3.8, 41);
  b.g.sandbox = true;
  const row = (kind: 'foundation' | 'wood', y: number, x0: number, x1: number): void => b.cmd({ c: 'row', kind, con: 0, x: x0, y, z: 76, dir: 2, yaw: 0, paint: 0, to: { x: x1, y, z: 83 } });
  for (const x of [-68, -54]) row('foundation', 5, x, x);
  row('wood', 5, -67, -55);
  for (const x of [-63, -59]) row('foundation', 4, x, x);
  const c = b.stamp('cart', -46, 3, z, 0);
  b.sit(c);
  const at = (): { x: number; y: number; z: number; turned: number } => {
    const m = b.g.world.machines.get(c.id)!;
    const seat = c.parts.find((p) => p.kind === 'seat')!;
    const f = rotate(m.rotOf(seat), v3(0, 0, 1));
    return { ...m.posOf(seat), turned: Math.atan2(f.x, f.z) - Math.PI / 2 };
  };
  return { b, c, at };
}

test('a cart that is a little off finds its way over a bridge by itself', async () => {
  // Nobody touches the wheel; the last two hold a thumb a little crooked on the screen all the way over.
  for (const [off, top, thumb] of [[-1, 3.5, 0], [1.2, 3.5, 0], [0.8, 6, 0], [0, 3.5, 0.3], [0, 3.5, -0.3]]) {
    const { b, at } = await ready(39.75 + off);
    b.run(20, () => {
      drive(b.me, { fwd: b.g.world.speedOf(b.me.seat!.c) > top ? 0 : 1, turn: at().x > -36 ? thumb : 0 });
      return at().x > -24 || at().y < 2.6;
    });
    expect(at().x).toBeGreaterThan(-24);
    expect(at().y).toBeGreaterThan(2.8);
    b.g.world.dispose();
  }
}, 30000);

test('in the open it leaves the wheel alone, and near an edge a key still has the last word', async () => {
  const { b, c, at } = await ready(39.75);
  b.go(-90, 4, 40);
  const other = b.stamp('cart', -84, 3, 40, 0);
  b.sit(other);
  const m = b.g.world.machines.get(other.id)!;
  let most = 0;
  b.run(2.5, () => {
    drive(b.me, { fwd: 1 });
    most = Math.max(most, Math.abs(keepOn(b.g.world, m, b.me.input.drive)));
  });
  expect(most).toBe(0);
  b.sit(c);
  // Held to one side all the way: that is where it goes, bridge or not.
  b.run(6, () => {
    drive(b.me, { fwd: b.g.world.speedOf(c.id) > 2.5 ? 0 : 1, turn: 1 });
    return at().turned > 0.7 || at().y < 2.6;
  });
  expect(Math.abs(at().turned)).toBeGreaterThan(0.5);
  b.g.world.dispose();
}, 30000);

test('whoever lets go of the pedal still steers, to the side of the key', async () => {
  const turned: number[] = [];
  for (const turn of [1, -1]) {
    const b = await Bot.at('cart');
    b.g.sandbox = true;
    b.go(-90, 4, 40);
    const c = b.stamp('cart', -88, 3, 40, 0);
    b.sit(c);
    const m = b.g.world.machines.get(c.id)!;
    const seat = c.parts.find((p) => p.kind === 'seat')!;
    b.run(3, () => {
      drive(b.me, { fwd: 1 });
      return b.g.world.speedOf(c.id) > 6;
    });
    b.run(1, () => {
      drive(b.me, { fwd: 0, turn });
      return false;
    });
    const f = rotate(m.rotOf(seat), v3(0, 0, 1));
    turned.push(Math.atan2(f.x, f.z) - Math.PI / 2);
    // Letting go still brakes.
    expect(b.g.world.speedOf(c.id)).toBeLessThan(3);
    b.g.world.dispose();
  }
  expect(turned[0]).toBeLessThan(-0.4);
  expect(turned[1]).toBeGreaterThan(0.4);
  expect(turned[0] + turned[1]).toBeCloseTo(0, 1);
}, 30000);

test('a cart that comes onto a bridge too fast and lets go stays on it', async () => {
  for (const off of [-1, 0.8, 1.2]) {
    const { b, at } = await ready(39.75 + off);
    let slows = false;
    b.run(20, () => {
      const v = b.g.world.speedOf(b.me.seat!.c);
      slows ||= at().x > -35;
      drive(b.me, { fwd: slows && v > 2.5 ? 0 : 1 });
      return at().x > -24 || at().y < 2.6;
    });
    expect(at().x).toBeGreaterThan(-24);
    expect(at().y).toBeGreaterThan(2.8);
    b.g.world.dispose();
  }
}, 30000);

test('backing up on a bridge a little askew and letting go does not turn it any further', async () => {
  for (const turn of [1, -1]) {
    const { b, c, at } = await ready(39.75);
    const v = (): number => b.g.world.speedOf(c.id);
    const go = (secs: number, fwd: () => number, side: number, end: () => boolean): void => {
      b.run(secs, () => {
        drive(b.me, { fwd: fwd(), turn: side });
        return end();
      });
    };
    go(12, () => (v() > 3.5 ? 0 : 1), 0, () => at().x > -25.5);
    go(3, () => 0, 0, () => v() < 0.2);
    go(1, () => -1, 0, () => false);
    go(0.35, () => -1, turn, () => false);
    const before = at().turned;
    go(3, () => 0, 0, () => v() < 0.2);
    expect(Math.abs(at().turned - before)).toBeLessThan(0.12);
    expect(at().y).toBeGreaterThan(2.8);
    b.g.world.dispose();
  }
}, 30000);
