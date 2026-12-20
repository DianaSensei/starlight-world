import { ACCEL, DT, FACE_MIN_SPEED, FRICTION, MAX_SPEED, SPEED_POWER_FACTOR, TURN_RATE } from './constants';
import { POWER_SPEED, type Body, type Input } from './types';

/** Makes an untrusted input safe: finite numbers, move length at most 1, shove a real boolean. */
export function sanitizeInput(raw: Partial<Input> | undefined): Input {
  const fin = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  let mx = fin(raw?.mx);
  let mz = fin(raw?.mz);
  const len = Math.hypot(mx, mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  return { mx, mz, shove: raw?.shove === true };
}

/** An angle brought into -PI..PI. */
export function wrapAngle(a: number): number {
  const TAU = Math.PI * 2;
  const w = (((a + Math.PI) % TAU) + TAU) % TAU;
  return w - Math.PI;
}

/** Turns `facing` toward `target`, at most `TURN_RATE` per second. */
export function turnToward(facing: number, target: number): number {
  const d = wrapAngle(target - facing);
  const step = TURN_RATE * DT;
  return wrapAngle(facing + Math.max(-step, Math.min(step, d)));
}

/**
 * One tick of control for a body standing on the floor: the velocity moves toward `input * MAX_SPEED`, by ACCEL while a
 * key is held and by FRICTION while not. A speed above the top (after a shove) wears off the same way.
 * Changes vx, vz and facing only; position and everything else is the round's job.
 */
export function steerBody(b: Body, input: Input): void {
  const top = b.power === POWER_SPEED ? MAX_SPEED * SPEED_POWER_FACTOR : MAX_SPEED;
  const tx = input.mx * top;
  const tz = input.mz * top;
  const dx = tx - b.vx;
  const dz = tz - b.vz;
  const dist = Math.hypot(dx, dz);
  const held = input.mx !== 0 || input.mz !== 0;
  const step = (held ? ACCEL : FRICTION) * DT;
  if (dist <= step) {
    b.vx = tx;
    b.vz = tz;
  } else {
    b.vx += (dx / dist) * step;
    b.vz += (dz / dist) * step;
  }
  if (Math.hypot(b.vx, b.vz) > FACE_MIN_SPEED) b.facing = turnToward(b.facing, Math.atan2(b.vx, b.vz));
}
