import type { PlayerView } from '@starlight/net';
import { v3, type Person, type Vec } from '@starlight/sim';
import { Swing, wrap } from './calm';

/** Two who talk are seen from beside the line between them, so far round, rad, a little from above, and from this near, m. */
const BESIDE = 0.62;
const DOWN = -0.1;
const [NEAR, FAR] = [3.2, 3.7];
/** The box with the words lies over the lower part of the picture: both stand above it when the view looks at a place so far below them, m. On a phone it takes more of the screen. */
const lower = (): number => (innerHeight < 480 ? 2.3 : 1.35);
/** The view goes over the right shoulder. It has to move so far to the left to have both in its middle, m. */
const LEFT = 0.9;
/** Half of what has to be seen of either of them, m. */
const WIDE = 0.36;
/** The view goes there by itself, s, until the player takes it elsewhere, by a turn of so much in all, rad. */
const TURNS = 1.8;
/** No faster than so much, rad/s. */
const SPEED = 1.3;
const TAKES = 0.06;

/** The view while the player talks with somebody, and which way their bean looks then or behind the menu. */
class Meeting {
  /** Way the bean faces, when it is not the way it walks. */
  face: number | undefined;
  /** The talk has put the view where it is: what lies in the middle of it is not meant. */
  leads = false;
  /** More or less distance for the talk, m. */
  extra: number | undefined;
  private who: Person | null = null;
  private t = 0;
  private side = 1;
  private turned = 0;
  private yaw = 0;
  private pitch = 0;
  private to = 0;
  private turn = 0;
  private readonly swing = new Swing();
  private readonly tilt = new Swing();

  /** Turns the look and names the place that has to be in the picture as well. */
  frame(eye: { yaw: number; pitch: number; zoom: number; pos: Vec; sees: (a: Vec, b: Vec) => boolean }, p: PlayerView | undefined, who: Person | null, menu: boolean, dt: number): Vec | null {
    const me = p?.track.p;
    const at = menu ? eye.pos : who;
    if (me && at) this.to = Math.atan2(at.x - me.x, at.z - me.z);
    this.turn += ((at && !p?.strides ? 1 : 0) - this.turn) * Math.min(1, dt * 9);
    this.face = p && this.turn > 0.02 ? p.faceNow + wrap(this.to - p.faceNow) * this.turn : undefined;
    const both = !menu && !!who && !!me && eye.zoom > 0;
    this.extra = both ? Math.max(NEAR, Math.min(FAR, eye.zoom)) - eye.zoom : undefined;
    if (!both) {
      this.who = null;
      this.leads = false;
      return null;
    }
    if (this.who !== who) {
      Object.assign(this, { who, t: 0, turned: 0, leads: true });
      // On the side the view is on already; from right behind, whoever speaks comes to stand on the right.
      this.side = wrap(eye.yaw - this.to) < -0.12 ? -1 : 1;
      // Both have to be in sight from there: a notice board or a wall may stand on that side.
      const free = (s: number): boolean => {
        const yaw = this.to + s * BESIDE;
        const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
        const lens = v3((me.x + who.x) / 2 - sin * NEAR, me.y + 0.9, (me.z + who.z) / 2 - cos * NEAR);
        const whole = (at: Vec, y: number): boolean => [-WIDE, WIDE].every((o) => eye.sees(lens, v3(at.x + cos * o, y, at.z - sin * o)));
        return whole(who, who.y + 0.9) && whole(me, me.y + 0.3);
      };
      if (!free(this.side) && free(-this.side)) this.side = -this.side;
    } else this.turned += Math.abs(wrap(eye.yaw - this.yaw)) + Math.abs(eye.pitch - this.pitch);
    if (this.turned > TAKES) this.leads = false;
    if (this.leads && this.t < TURNS) {
      eye.yaw += this.swing.step(wrap(this.to + this.side * BESIDE - eye.yaw), dt, SPEED, 5);
      eye.pitch += this.tilt.step(DOWN - eye.pitch, dt, SPEED / 2, 5);
    } else {
      this.swing.rest();
      this.tilt.rest();
    }
    this.t += dt;
    this.yaw = eye.yaw;
    this.pitch = eye.pitch;
    return v3(who.x + Math.cos(eye.yaw) * LEFT, me.y - lower(), who.z - Math.sin(eye.yaw) * LEFT);
  }
}
export const meeting = new Meeting();
