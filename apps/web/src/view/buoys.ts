import type { Mirror } from '@starlight/net';
import { addScaled, BUOYS, laneOf, qAxis, qMul, qYaw, rotate, smoothstep, v3, type Buoy, type Quat, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Ripples } from '../gfx/ripple';
import type { Batches } from './batches';
import { partPose } from './machines';
import { lampColor } from './town';

const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);
/** Seen from so far, m. Beyond that a light would be smaller than a grain of the haze. */
const SEEN = 330;
/** A basket is so large compared with its model, and so wide, m. */
const SIZE = 0.95;
const WIDE = 0.8;
/** Hulls and swimmers push it aside, so far at most, m. What still lies over it then presses it under, so deep. */
const GIVES = 3.4;
const DIPS = 1.5;
/** Its line pulls it back like a spring: 1/s², and water slows it, 1/s. */
const PULLS = 3.2;
const DRAGS = 1.9;
/** What is nearer than that to a buoy is looked at closely, m. */
const NEAR = 14;
/** Where its lanterns hang, seen from the foot of the mast, and how large they are. */
const HOOK = v3(0.575, 2.02, 0);
const LAMP = 0.52;
const STRING = 0.66;
/** A wave of light runs along each lane from the quay outwards: once in so many seconds, and so much later at each buoy. */
const WAVE = 6;
const LATER = 0.42;

interface Drift {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** How far it is pressed under, 0..1. */
  under: number;
}

/** Lantern buoys along the sea lanes: basket boats with a mast, which bob, sway in the wind and give way to whatever runs into them. */
export class BuoyView {
  private readonly drift: Drift[] = BUOYS.map(() => ({ x: 0, z: 0, vx: 0, vz: 0, under: 0 }));

  draw(b: Batches, m: Mirror, eye: Vec, time: number, dt: number, night: number, spots: LampSpot[], wake: Ripples | null): void {
    const dark = smoothstep(0.03, 0.35, Math.max(night, 0.6 * (m.sky.gale ?? 0), 0.4 * m.sky.rain));
    const rough = 1 + 1.4 * m.sky.gale;
    BUOYS.forEach((buoy, i) => {
      const far = Math.hypot(buoy.x - eye.x, buoy.z - eye.z);
      if (far > SEEN) return;
      const d = this.drift[i];
      this.step(m, buoy, d, far < 90, dt);
      const t = time * 0.95 + i * 2.3;
      const at = v3(buoy.x + d.x, -0.12 + 0.055 * rough * Math.sin(t) - DIPS * d.under, buoy.z + d.z);
      // It leans away from what drags it along, and with the swell.
      const lean = qMul(qAxis(X, 0.045 * rough * Math.sin(t * 1.1) + d.vz * 0.09 + 0.5 * d.under), qAxis(Z, 0.055 * rough * Math.sin(t * 0.83) - d.vx * 0.09));
      const q = qMul(lean, qYaw(buoy.yaw + 0.22 * Math.sin(t * 0.17)));
      const lanes = buoy.to.map(laneOf);
      b.lay('t_thung', at, q, SIZE, SIZE, SIZE, lanes[0].paint, 1);
      b.lay('t_beacon', at, q, SIZE, SIZE, SIZE, lanes[0].paint, 1);
      if (far < 60) wake?.box(at, q, 0.62, 0.4, 0.62);
      // The light swells and fades, it never blinks.
      const phase = (((time - buoy.no * LATER) / WAVE) % 1 + 1) % 1;
      const wave = smoothstep(0, 0.1, phase) * smoothstep(0.34, 0.12, phase);
      for (const side of [-1, 1]) {
        const { paint } = side < 0 ? lanes[0] : lanes.at(-1)!;
        this.lamp(b, addScaled(at, rotate(q, v3(HOOK.x * side, HOOK.y, HOOK.z)), SIZE), q, side, paint, dark, wave, far, time + i, spots);
      }
    });
  }
  private lamp(b: Batches, hook: Vec, q: Quat, side: number, paint: number, dark: number, wave: number, far: number, time: number, spots: LampSpot[]): void {
    // It hangs down whichever way the mast leans, and swings a little by itself.
    const up = rotate(q, v3(0, 1, 0));
    const hang = qMul(qMul(qAxis(X, up.z * 0.4 + 0.07 * Math.sin(time * 1.7 + side)), qAxis(Z, -up.x * 0.4 + 0.06 * Math.sin(time * 1.4 + side * 2))), qYaw(side));
    const at = addScaled(hook, rotate(hang, v3(0, -1, 0)), STRING * LAMP);
    const lit = 0.2 + dark * (0.75 + 0.55 * wave);
    b.lay('t_lantern', at, hang, LAMP, LAMP, LAMP, paint, lit);
    if (dark < 0.03) return;
    // From far away the light in the air grows with the distance, or it would be lost between two grains of the picture.
    const halo = dark * (0.75 + 0.35 * wave) * (1 + far / 70);
    spots.push({ x: at.x, y: at.y - 0.18, z: at.z, k: dark * (1.1 + 0.7 * wave), c: lampColor(paint), r: 9, halo, up: 0 });
  }

  /** Moves it: aside from hulls and swimmers, and back on its line. */
  private step(m: Mirror, buoy: Buoy, d: Drift, near: boolean, dt: number): void {
    const part = Math.min(dt, 0.05);
    if (part <= 0) return;
    d.vx += (-PULLS * d.x - DRAGS * d.vx) * part;
    d.vz += (-PULLS * d.z - DRAGS * d.vz) * part;
    d.x += d.vx * part;
    d.z += d.vz * part;
    let over = 0;
    const push = (x: number, y: number, z: number, r: number): void => {
      if (y > 1.3 || y < -1.4) return;
      const [dx, dz] = [buoy.x + d.x - x, buoy.z + d.z - z];
      const l = Math.hypot(dx, dz);
      const deep = r + WIDE - l;
      if (deep <= 0) return;
      const [nx, nz] = l > 0.01 ? [dx / l, dz / l] : [1, 0];
      const was = { x: d.x, z: d.z };
      d.x += nx * deep;
      d.z += nz * deep;
      const off = Math.hypot(d.x, d.z);
      if (off > GIVES) {
        over = Math.max(over, Math.min(1, (off - GIVES) / 0.5));
        d.x *= GIVES / off;
        d.z *= GIVES / off;
      }
      // It keeps some of the way it was pushed, but is not thrown.
      const k = Math.min(1, part * 9);
      d.vx += (Math.max(-6, Math.min(6, (d.x - was.x) / part)) - d.vx) * k;
      d.vz += (Math.max(-6, Math.min(6, (d.z - was.z) / part)) - d.vz) * k;
    };
    if (near) {
      for (const p of m.players.values()) if (!p.seated) push(p.track.p.x, p.track.p.y, p.track.p.z, 0.32);
      for (const c of m.cons.values()) {
        if (c.anchored) continue;
        const [first] = c.bodies.values();
        if (!first || Math.hypot(first.p.x - buoy.x, first.p.z - buoy.z) > NEAR) continue;
        for (const p of c.parts) {
          const at = partPose(c, p).p;
          push(at.x, at.y, at.z, 0.32);
        }
      }
    }
    d.under += (over - d.under) * Math.min(1, dt * 7);
  }
}
