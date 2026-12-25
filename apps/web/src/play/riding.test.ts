import type { Mirror } from '@starlight/net';
import { v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import type { Eye } from './camera';
import { Riding } from './riding';

const STEP = 1 / 60;
/** Drives a machine that heads for +z at 8 m/s; `mouse`: does the hand move the view at this time, s? Tells where the view points in the end. */
function drive(yaw: number, seconds: number, mouse: (t: number) => number | null): { yaw: number; pitch: number } {
  const seat = { id: 1, kind: 'seat', x: 0, y: 0, z: 0, g: 0, dir: 2, yaw: 0, cfg: {} };
  const body = { p: v3(), q: { x: 0, y: 0, z: 0, w: 1 } };
  const con = { id: 5, parts: [seat], byId: new Map([[1, seat]]), bodies: new Map([[0, body]]) };
  const m = { cons: new Map([[5, con]]) } as unknown as Mirror;
  const eye = { yaw, pitch: 0.3 };
  const riding = new Riding(eye as unknown as Eye);
  // The mouse has rested for long before somebody sits down.
  let idle = 5;
  riding.frame(m, false, body.p, idle, false, STEP);
  for (let t = 0; t < seconds; t += STEP) {
    body.p.z += 8 * STEP;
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
