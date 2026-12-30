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
/** How fast the lens leaves the player at the most, m/s, and turns to the lantern, rad/s: on the way in and out it goes 1.5 times as fast as on average. */
const LEAVES = 9;
const TURNS = 0.6;
/** From here on the lens is away from the player, s, and for so long the picture is dark around a jump to the lantern and back. */
const AWAY = 0.9;
const DARK = 0.35;

const mix = (a: Vec, b: Vec, k: number): Vec => v3(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
/** The short way round. */
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** What happens once the great lantern burns: a turn around it, then a look back over the lit islands, under fireworks. */
export class Finale {
  /** Seconds since the lantern was lit, 0 when nothing goes on. */
  private t = 0;
  private skipped = false;
  /** Whoever watches from afar is not flown there: the picture goes dark, and there it is. */
  private cut = false;
  /** So long the picture stays dark after the way back, s. */
  private back = 0;
  /** The player's own view, where the film starts. */
  private first: { p: Vec; yaw: number; pitch: number; go: number; turn: number } | null = null;
  /** How far the lantern is to the side of that view, never jumping to the other side. */
  private aside = 0;

  get on(): boolean {
    return this.t > 0;
  }
  start(me: Vec): void {
    if (this.t) return;
    this.t = 0.01;
    this.first = null;
    this.cut = false;
    this.skipped = Math.hypot(me.x - LAMP.x, me.y - LAMP.y, me.z - LAMP.z) > NEAR;
  }
  /** Somebody was too far away to see the lantern itself. */
  get missed(): boolean {
    return this.skipped;
  }
  /** Shows it to them after all. */
  again(): void {
    this.t = 0.01;
    this.first = null;
    this.skipped = false;
    this.cut = true;
  }
  /** The picture is dark while the lens jumps. `filming` as of this frame. */
  dark(filming: boolean, dt: number): boolean {
    this.back = filming ? DARK : Math.max(0, this.back - dt);
    return (!filming && this.back > 0) || (this.cut && this.t > 0 && this.t < AWAY + DARK);
  }
  /** The camera is on its way, or rests on the islands behind the last page. */
  tour(page: boolean): boolean {
    return !this.skipped && this.t > AWAY && (this.t < TOUR || page);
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
    const t = this.t - AWAY;
    const from = this.first?.p ?? own.pos;
    // Once around the lantern, rising, until the islands lie behind it.
    const a0 = Math.atan2(from.z - LAMP.z, from.x - LAMP.x);
    const way = wrap(-Math.PI / 2 + 0.16 - a0);
    const a = a0 + way * smoothstep(0, 1, Math.min(1, t / 8.2)) + Math.max(0, t - 8.2) * 0.012;
    const out = 12 + 21 * smoothstep(3.5, 10.5, t);
    const path = v3(LAMP.x + Math.cos(a) * out, LAMP.y - 1.4 + 8 * smoothstep(1, 8, t) + 21 * smoothstep(5, 11, t), LAMP.z + Math.sin(a) * out);
    const aim = mix(LAMP, v3(-22, 15, -36), smoothstep(5.5, 11, t));
    // It turns by angles: a point to look at that moves from here to there may pass right by the lens, which whips the view around.
    const toward = v3(aim.x - path.x, aim.y - path.y, aim.z - path.z);
    const yaw = Math.atan2(toward.x, toward.z);
    const pitch = Math.atan2(toward.y, Math.hypot(toward.x, toward.z));
    if (!this.first) {
      this.aside = wrap(yaw - own.yaw);
      this.first = { p: { ...own.pos }, yaw: own.yaw, pitch: own.pitch, go: Math.max(2.2, Math.hypot(path.x - from.x, path.y - from.y, path.z - from.z) / LEAVES), turn: Math.max(2.2, Math.abs(this.aside) / TURNS) };
    }
    const { first } = this;
    this.aside += wrap(yaw - first.yaw - this.aside);
    const p = this.cut ? path : mix(first.p, path, smoothstep(0, first.go, t));
    const k = smoothstep(0, first.turn, t);
    const [y, up] = this.cut ? [yaw, pitch] : [first.yaw + this.aside * k, first.pitch + (pitch - first.pitch) * k];
    cam.position.set(p.x, p.y, p.z);
    cam.setTarget(cam.position.clone().set(p.x + Math.sin(y) * Math.cos(up) * 14, p.y + Math.sin(up) * 14, p.z + Math.cos(y) * Math.cos(up) * 14));
    cam.fov = 0.9;
  }
}
