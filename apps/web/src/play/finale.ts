import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { PADS, SKY, smoothstep, v3, type Vec } from '@starlight/sim';
import type { Fx } from '../view/fx';
import type { Sound } from './sound';

/** How long the camera leaves the player for, and when fireworks end, s. */
const TOUR = 13;
const SHOW = 34;
/** Middle of the great lantern. */
const LAMP = v3(SKY.x, SKY.h + 4.2, SKY.z - 6);
/** Whoever is farther away than this only sees the fireworks: they may be flying something. */
const NEAR = 60;

const mix = (a: Vec, b: Vec, k: number): Vec => v3(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);

/** What happens once the great lantern burns: a turn around it, then a look back over the lit islands, under fireworks. */
export class Finale {
  /** Seconds since the lantern was lit, 0 when nothing goes on. */
  private t = 0;
  private skipped = false;
  /** The player's own view, where the film starts. */
  private first: { p: Vec; look: Vec } | null = null;

  get on(): boolean {
    return this.t > 0;
  }
  start(me: Vec): void {
    if (this.t) return;
    this.t = 0.01;
    this.first = null;
    this.skipped = Math.hypot(me.x - LAMP.x, me.y - LAMP.y, me.z - LAMP.z) > NEAR;
  }
  /** The camera is on its way, or rests on the islands behind the last page. */
  tour(page: boolean): boolean {
    return !this.skipped && this.t > 0.9 && (this.t < TOUR || page);
  }
  /** Any key takes the player back, but not one that was still being pressed for the landing. */
  skip(): boolean {
    if (!this.tour(false) || this.t < 2.4) return false;
    // The next step passes the end of the tour, so the last page still comes.
    this.t = TOUR - 1e-4;
    return true;
  }

  /** Returns true at the moment the last page should open. */
  step(dt: number, eye: Vec, fx: Fx, sound: Sound): boolean {
    if (!this.t) return false;
    const was = this.t;
    this.t += dt;
    if (Math.floor(was * 3.2) !== Math.floor(this.t * 3.2) && this.t < SHOW - 4) {
      // Shells rise from the sky island, from the islands below it, and near whoever is watching.
      const a = Math.random() * 6.28;
      const pick = Math.random();
      const pad = PADS[Math.floor(Math.random() * PADS.length)];
      const [x, y, z, r] = !this.tour(false) && pick < 0.5 ? [eye.x, Math.max(1, eye.y - 2), eye.z, 26] : pick < (this.t > 5 ? 0.62 : 0.9) ? [SKY.x, SKY.h, SKY.z, 15] : [pad.x, pad.h + 4, pad.z, pad.r];
      fx.shell(v3(x + Math.cos(a) * r, y, z + Math.sin(a) * r), v3(Math.cos(a) * 0.25, 0.97, Math.sin(a) * 0.25), 1 + Math.floor(Math.random() * 8), (p) => sound.bang(p), true);
    }
    const open = was < TOUR && this.t >= TOUR;
    if (this.t > SHOW) this.t = 0;
    return open;
  }

  /** Where the lens is and what it looks at. `own` is the view the player would have. */
  film(cam: FreeCamera, own: { pos: Vec; yaw: number; pitch: number }): void {
    const t = this.t - 0.9;
    if (!this.first) {
      const { pos: p, yaw, pitch } = own;
      const flat = 14 * Math.cos(pitch);
      this.first = { p: v3(p.x, p.y, p.z), look: v3(p.x + Math.sin(yaw) * flat, p.y + 14 * Math.sin(pitch), p.z + Math.cos(yaw) * flat) };
    }
    const { p: from, look } = this.first;
    // Once around the lantern, rising, until the islands lie behind it.
    const a0 = Math.atan2(from.z - LAMP.z, from.x - LAMP.x);
    const north = -Math.PI / 2 + 0.16;
    const way = Math.atan2(Math.sin(north - a0), Math.cos(north - a0));
    const turn = smoothstep(0, 1, Math.min(1, t / 8.2));
    const a = a0 + way * turn + Math.max(0, t - 8.2) * 0.012;
    const out = 12 + 21 * smoothstep(3.5, 10.5, t);
    const path = v3(LAMP.x + Math.cos(a) * out, LAMP.y - 1.4 + 8 * smoothstep(1, 8, t) + 21 * smoothstep(5, 11, t), LAMP.z + Math.sin(a) * out);
    const aim = mix(LAMP, v3(-22, 15, -36), smoothstep(5.5, 11, t));
    const go = smoothstep(0, 2.2, t);
    const p = mix(from, path, go);
    const l = mix(look, aim, go);
    cam.position.set(p.x, p.y, p.z);
    cam.setTarget(cam.position.clone().set(l.x, l.y, l.z));
    cam.fov = 0.9;
  }
}
