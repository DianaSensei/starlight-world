import type { Mirror } from '@starlight/net';
import { add, addScaled, rotate, sub, v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import type { Eye } from './camera';
import { Riding } from './riding';

const STEP = 1 / 60;
/** Drives a machine that heads for +z at 8 m/s, or sits in one that stands with its back to a wall that takes so much of the room for the lens; `mouse`: does the hand move the view at this time, s? Tells where the view points in the end. */
function drive(yaw: number, seconds: number, mouse: (t: number) => number | null, squeezed?: (yaw: number) => number): { yaw: number; pitch: number } {
  const seat = { id: 1, kind: 'seat', x: 0, y: 0, z: 0, g: 0, dir: 2, yaw: 0, cfg: {} };
  const body = { p: v3(), q: { x: 0, y: 0, z: 0, w: 1 } };
  const con = { id: 5, parts: [seat], byId: new Map([[1, seat]]), bodies: new Map([[0, body]]) };
  const m = { cons: new Map([[5, con]]) } as unknown as Mirror;
  const eye = { yaw, pitch: 0.3, hub: v3(), squeezed: 0 };
  const riding = new Riding(eye as unknown as Eye);
  // The mouse has rested for long before somebody sits down.
  let idle = 5;
  riding.frame(m, false, body.p, idle, false, STEP);
  for (let t = 0; t < seconds; t += STEP) {
    if (squeezed) eye.squeezed = squeezed(eye.yaw);
    else body.p.z += 8 * STEP;
    const to = mouse(t);
    if (to !== null) [eye.yaw, idle] = [to, 0];
    else idle += STEP;
    riding.frame(m, true, body.p, idle, false, STEP);
  }
  return eye;
}
/** Which way that seat looks. */
const AHEAD = drive(0, 12, () => null).yaw;

test('the view comes round behind the machine when nobody moves the mouse, even from the front of it', () => {
  for (const off of [1, -1.5, 3]) expect(Math.cos(drive(AHEAD + off, 9, () => null).yaw - AHEAD)).toBeGreaterThan(0.99);
});
test('whoever looks aside or up is left alone for a good while', () => {
  const aside = drive(AHEAD, 5, (t) => (t < 3 ? AHEAD + 1.2 : null));
  expect(aside.yaw).toBeCloseTo(AHEAD + 1.2, 1);
  expect(aside.pitch).toBeCloseTo(0.3, 1);
  expect(Math.abs(drive(AHEAD, 12, (t) => (t < 3 ? AHEAD + 1.2 : null)).yaw - AHEAD)).toBeLessThan(0.1);
});
test('whoever looks back on purpose goes on doing so', () => {
  expect(drive(AHEAD, 12, (t) => (t < 3 ? AHEAD + 3 : null)).yaw).toBeCloseTo(AHEAD + 3, 5);
});

/** A cart of three metres, its seat at the front end, that turns on the spot by `rate`, rad/s, or drives in a circle at `ahead`, m/s. */
function round(rate: number, ahead: number, seconds: number): { turned: number; sways: number; bean: number } {
  const part = (id: number, kind: string, x: number) => ({ id, kind, x, y: 0, z: 0, g: 0, dir: 2, yaw: 1, cfg: {} });
  const parts = [...Array.from({ length: 5 }, (_, i) => part(2 + i, 'wood', i)), part(1, 'seat', 5)];
  const body = { p: v3(), q: { x: 0, y: 0, z: 0, w: 1 } };
  const con = { id: 5, parts, byId: new Map(parts.map((p) => [p.id, p])), bodies: new Map([[0, body]]) };
  const m = { cons: new Map([[5, con]]) } as unknown as Mirror;
  const eye = { yaw: Math.PI / 2, pitch: -0.2, hub: v3(), squeezed: 0 };
  const riding = new Riding(eye as unknown as Eye);
  const middle = v3(1.25, 0, 0);
  const at = v3();
  let turned = 0;
  const lens: number[] = [];
  const bean: number[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const a = rate * t;
    body.q = { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) };
    const nose = rotate(body.q, v3(1, 0, 0));
    Object.assign(at, addScaled(at, nose, ahead * STEP));
    body.p = sub(at, rotate(body.q, middle));
    const seat = add(body.p, rotate(body.q, v3(2.5, 0, 0)));
    const was = eye.yaw;
    riding.frame(m, true, seat, 9, false, STEP);
    turned = Math.max(turned, Math.abs(eye.yaw - was) / STEP);
    if (t > seconds - 3) lens.push(seat.x + eye.hub.x), bean.push(seat.x);
  }
  const wide = (a: number[]): number => Math.max(...a) - Math.min(...a);
  return { turned, sways: wide(lens), bean: wide(bean) };
}
test('while a machine turns on the spot the view stands still, and only the bean goes round in it', () => {
  for (const rate of [2.7, -1.6]) {
    const r = round(rate, 0, 8);
    expect(r.bean).toBeGreaterThan(2);
    expect(r.turned).toBe(0);
    expect(r.sways).toBeLessThan(0.15);
  }
  // In a bend it still comes along behind the machine.
  expect(round(0.6, 5, 8).turned).toBeGreaterThan(0.5);
});

test('in a seat that stands, the view turns only when a wall leaves the lens no room, and only until there is some', () => {
  expect(drive(AHEAD + 3, 12, () => null, () => 0).yaw).toBe(AHEAD + 3);
  // The wall is on the side the seat looks to.
  const behind = (yaw: number): number => (Math.cos(yaw - AHEAD) < 0.2 ? 1 : 0);
  const { yaw } = drive(AHEAD + 3, 12, () => null, behind);
  expect(Math.cos(yaw - AHEAD)).toBeGreaterThan(0.15);
  expect(Math.cos(yaw - AHEAD)).toBeLessThan(0.6);
  // Who has turned to it lately looks where they want.
  expect(drive(AHEAD, 5, (t) => (t < 3 ? AHEAD + 3 : null), behind).yaw).toBeCloseTo(AHEAD + 3, 5);
});
