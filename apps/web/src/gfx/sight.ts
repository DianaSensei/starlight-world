import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Vec } from '@starlight/sim';
import type { Thinner } from './thinner';

/** Still things are sorted again once the eye has moved or turned this much, so the view is kept wider by as much. */
const STEP = 1.5;
const TURN = 0.06;
/** Things smaller than this for their distance are under a pixel. */
const DOT = 0.0012;
/** Shadows are drawn up to here. */
const SHADE = 115;
/** What is smaller than this for its distance has a shadow of a few pixels, which nobody misses. */
const SPECK = 0.004;
/** Nothing that gives way as a pole does is higher, m. */
const HIGHEST = 5;

/** Scenery stands on the ground, or at most this high above it, m. */
export const LOW = 3;

/** Wet stone shines a lantern back nearly straight towards the eye: no further to the side than this, rad. */
const ASTRAY = 0.56;

/** Asked for thousands of things in every picture, where `Math.hypot` takes several times as long. */
const span = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);

/** What the camera can see. Models outside are not sent to the graphics card, unless their shadow falls into the view. */
export class Sight {
  /** How deep into the view each shadow map reaches, nearest first. */
  bands: readonly number[] = [];
  /** What casts shadows, by mesh. */
  readonly casters = new Map<unknown, { shade(map: number): boolean; whole(): void }>();
  /** Changes when still things need sorting again. */
  turn = 0;
  /** Makes what is far away lighter, where there is one. */
  thinner: Thinner | null = null;
  /** How wide a dot of the picture is one metre away, m. */
  dot = 0;
  private readonly at = new Vector3(0, -1e4, 0);
  private readonly f = new Vector3(0, 0, 1);
  private readonly r = new Vector3(1, 0, 0);
  private readonly u = new Vector3(0, 1, 0);
  private readonly lastF = new Vector3(0, 0, 0);
  private readonly lastAt = new Vector3(0, -1e4, 0);
  private lastTan = 0;
  private lastSun = new Vector3(0, -1, 0);
  private sun: Vec = { x: 0, y: -1, z: 0 };
  /** How far a shadow reaches for each metre of height. */
  private long = 1;
  private tx = 1;
  private ty = 1;
  /** The corners of the picture are this much further away than its middle. */
  private corner = 1;
  private kx = 1;
  private ky = 1;
  /** Where the eye looks over the ground, and how far to the side of that something still shines back from it, as a cosine. */
  private hx = 0;
  private hz = 1;
  private side = -1;

  /** `sun` points the way the light travels; `high`: how many dots the picture has from top to bottom. */
  update(c: FreeCamera, aspect: number, sun: Vector3, high = 1080): void {
    this.at.copyFrom(c.position);
    c.getDirectionToRef(FORWARD, this.f);
    c.getDirectionToRef(SIDE, this.r);
    c.getDirectionToRef(HIGH, this.u);
    const t = Math.tan(c.fov / 2);
    this.dot = (2 * t) / high;
    this.ty = t + TURN * (1 + t * t);
    this.tx = t * aspect + TURN * (1 + t * t * aspect * aspect);
    this.corner = Math.hypot(1, this.tx, this.ty);
    this.kx = Math.hypot(1, this.tx);
    this.ky = Math.hypot(1, this.ty);
    const flat = Math.hypot(this.f.x, this.f.z);
    this.hx = this.f.x / (flat || 1);
    this.hz = this.f.z / (flat || 1);
    // Whoever looks down sees more to the side at the lower edge of the picture, and all around with the own feet in it.
    const ahead = flat - this.ty * Math.max(0, -this.f.y);
    this.side = ahead > 0.1 ? Math.cos(Math.atan2(this.tx, ahead) + ASTRAY) : -1;
    const l = sun.length() || 1;
    this.sun = { x: sun.x / l, y: sun.y / l, z: sun.z / l };
    this.long = Math.min(5, 1 / Math.max(0.05, -this.sun.y));
    if (Vector3.Distance(this.at, this.lastAt) < STEP && Vector3.Dot(this.f, this.lastF) > Math.cos(TURN * 0.8) && Math.abs(t - this.lastTan) < 0.02 && Vector3.Dot(sun, this.lastSun) / l > 0.999) return;
    this.lastAt.copyFrom(this.at);
    this.lastF.copyFrom(this.f);
    this.lastTan = t;
    this.lastSun.copyFrom(sun).normalize();
    this.turn++;
  }

  private ball(x: number, y: number, z: number, r: number): boolean {
    const { f, r: s, u } = this;
    const deep = x * f.x + y * f.y + z * f.z;
    if (deep < -r) return false;
    const w = Math.max(0, deep);
    return Math.abs(x * s.x + y * s.y + z * s.z) < w * this.tx + r * this.kx && Math.abs(x * u.x + y * u.y + z * u.z) < w * this.ty + r * this.ky;
  }

  /** How far from a ball its shadow may lie, when there is ground no more than `high` metres below it. */
  private trail(r: number, high: number): number {
    return Math.min(high > LOW ? 45 : 28, (r * 2 + high) * this.long);
  }
  /** The nearest shadow map that the shadow of a ball falls into: one more than there are for none. */
  band(p: Vec, r: number, high = LOW): number {
    const { at, sun, bands } = this;
    const x = p.x - at.x;
    const y = p.y - at.y;
    const z = p.z - at.z;
    const t = Math.min(Math.max(0, -(x * sun.x + y * sun.y + z * sun.z)), this.trail(r, high));
    const d = span(x + sun.x * t, y + sun.y * t, z + sun.z * t) - r - STEP;
    if (r < d * SPECK) return bands.length;
    let i = 0;
    while (i < bands.length && d > bands[i] * this.corner) i++;
    return i;
  }

  /** How much of its size something has that gives way from `d` metres on: 1 out there, 0 where the eye is almost inside. `tall`: what counts is how far its middle line is. */
  room(p: Vec, d: number, tall = false): number {
    const k = Math.min(1, Math.max(0, (Math.hypot(p.x - this.at.x, tall ? 0 : p.y - this.at.y, p.z - this.at.z) / d - 0.3) / 0.7));
    return k * k * (3 - 2 * k);
  }

  near(p: Vec, d: number, tall = false): boolean {
    return (p.x - this.at.x) ** 2 + (tall ? Math.max(0, Math.abs(p.y - this.at.y) - HIGHEST) : p.y - this.at.y) ** 2 + (p.z - this.at.z) ** 2 < d * d;
  }

  /** Whether a thing `wide` metres large is shown by the model for eyes `from` to `far` metres away: one of its models at any time, never two and never none.
   * Still things keep to where the eye was when they were last sorted, for not all of them are sorted in the same picture. */
  level(p: Vec, wide: number, from: number, far: number, still: boolean): boolean {
    const eye = still ? this.lastAt : this.at;
    const d = span(p.x - eye.x, p.y - eye.y, p.z - eye.z) - wide;
    return d <= far && (!from || d > from);
  }

  /** How far away a place is, m. Still things are told how near it may come before they are sorted again. */
  off(p: Vec, still: boolean): number {
    return span(p.x - this.at.x, p.y - this.at.y, p.z - this.at.z) - (still ? STEP : 0);
  }

  /** How far away the nearest place in a box is, m. */
  gap(low: Vec, high: Vec): number {
    const { x, y, z } = this.at;
    return span(Math.max(0, low.x - x, x - high.x), Math.max(0, low.y - y, y - high.y), Math.max(0, low.z - z, z - high.z));
  }

  /** Whether wet ground in the picture can shine back a lantern that hangs there. */
  shines(p: Vec): boolean {
    const x = p.x - this.at.x;
    const z = p.z - this.at.z;
    return x * this.hx + z * this.hz >= this.side * Math.sqrt(x * x + z * z);
  }

  /** A ball around the thing. */
  sees(p: Vec, r: number, cast: boolean, high = LOW): boolean {
    const x = p.x - this.at.x;
    const y = p.y - this.at.y;
    const z = p.z - this.at.z;
    const d = span(x, y, z);
    if (d < r + 4) return true;
    if (r < d * DOT) return false;
    const wide = r + STEP;
    if (this.ball(x, y, z, wide)) return true;
    if (!cast || d - r > SHADE) return false;
    // The shadow lies along the light, from the thing down to the ground.
    const half = this.trail(r, high) / 2;
    return this.ball(x + this.sun.x * half, y + this.sun.y * half, z + this.sun.z * half, wide + half);
  }
}
// The scene is right-handed: a camera looks along -Z.
const FORWARD = new Vector3(0, 0, -1);
const SIDE = new Vector3(1, 0, 0);
const HIGH = new Vector3(0, 1, 0);
