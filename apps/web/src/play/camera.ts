import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mirror } from '@starlight/net';
import { addScaled, BUILDINGS, clamp, cross, dist, norm, smoothstep, sub, v3, type ResourceNode, type Terrain, type Vec } from '@starlight/sim';
import { pick } from './pick';

/** Heads of leaves: middle, half width and half height. */
interface Crown {
  at: Vec;
  r: number;
  h: number;
}
const CROWNS: readonly Crown[] = BUILDINGS.filter((b) => b.kind === 'banyan' || b.kind === 'blossom').map((b) => (b.kind === 'banyan' ? { at: v3(b.x, b.y + 5.7, b.z), r: 4.7, h: 2.4 } : { at: v3(b.x, b.y + 2.75, b.z), r: 1.75, h: 1.3 }));
/** Where the way back enters leaves that the lens would end up in; `max` when it does not. */
function leaves(nodes: readonly ResourceNode[], from: Vec, dir: Vec, max: number): number {
  let best = max;
  const test = (at: Vec, r: number, h: number): void => {
    const d = v3(from.x - at.x, ((from.y - at.y) * r) / h, from.z - at.z);
    if (Math.hypot(d.x, d.y, d.z) > max * (r / h) + r) return;
    const e = v3(dir.x, (dir.y * r) / h, dir.z);
    const a = e.x * e.x + e.y * e.y + e.z * e.z;
    const b = d.x * e.x + d.y * e.y + d.z * e.z;
    const c = d.x * d.x + d.y * d.y + d.z * d.z - r * r;
    const q = b * b - a * c;
    // A bean among the leaves itself has no way out of them.
    if (q <= 0 || c <= 0) return;
    const [t0, t1] = [(-b - Math.sqrt(q)) / a, (-b + Math.sqrt(q)) / a];
    if (t0 > 0 && t0 < best && t1 > max) best = t0;
  };
  for (const c of CROWNS) test(c.at, c.r, c.h);
  for (const n of nodes) if (n.mat === 'wood') test(v3(n.x, n.y + 2.45 * n.s, n.z), 1.6 * n.s, 1.3 * n.s);
  return best;
}

/** With less room than this behind the bean the other shoulder is tried, metres; with less than that behind both, its eyes. */
const TIGHT = 1.8;
const SHUT = 0.9;

const lerpV = (a: Vec, b: Vec, t: number): Vec => v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
/** It takes the lens so long up to a kite, s. */
const RISES = 0.8;
/** The lens moves in behind a cloth that is being tied so fast, m/s. */
const GOES_IN = 15;

/** Camera behind the shoulder: the reticle is where hands and tools point. */
export class Eye {
  yaw = 2.6;
  pitch = -0.16;
  /** Wanted distance behind the bean; 0 looks through its eyes. */
  zoom = 4.2;
  readonly pos: Vec = v3(0, 5, 0);
  dir: Vec = v3(0, 0, 1);
  /** Distance along the ray to the bean, so tools skip what is behind it. */
  near = 0;
  /** The bean is under water, and the lens goes there with it. */
  diving = false;
  /** A cloth is over the eyes of the bean: the lens goes behind it, too, and stays there. */
  blind = false;
  shake = 0;
  /** A short pull closer, as a nod to something well done. */
  nod = 0;
  /** How many times closer the lens of the pocket camera brings things. */
  tele = 1;
  /** That camera looks back at whoever holds it. */
  self = false;
  /** Something else worth seeing, such as the hook of a crane for its driver: the view moves over to have both in it. */
  heed: Vec | null = null;
  private readonly lean: Vec = v3();
  private dip = 0;
  private dipV = 0;
  private dist = 4.2;
  private readonly focus: Vec = v3(0, 4, 0);
  private started = false;
  private lift = 0;
  private side = 0;
  /** -1 while the lens looks over the other shoulder because of a wall behind this one, 0 through the eyes when there is no room at all. */
  private hand = 1;
  /** Field of view without the pocket camera, and how far its lens has come. */
  private base = 1.02;
  private near1 = 1;

  constructor(private readonly cam: FreeCamera) {}

  look(dx: number, dy: number, speed: number): void {
    const k = (0.0023 * speed) / Math.max(1, this.tele);
    this.yaw -= dx * k;
    this.pitch = clamp(this.pitch - dy * k, -1.45, 1.4);
  }
  wheel(d: number): void {
    if (this.blind) return;
    this.zoom = clamp(this.zoom + d, 0, 16);
    if (this.zoom < 1.2 && d < 0) this.zoom = 0;
    else if (this.zoom < 1.2 && d > 0) this.zoom = 1.8;
  }

  /** Knees give a little when the feet hit the ground. */
  land(speed: number): void {
    this.dipV -= Math.min(2.6, speed * 0.16);
  }

  /** Behind the menu: swings to and fro before a bean, which stands in the free part of the screen, right of the menu that ends at `edge`, px. */
  circle(terrain: Terrain, me: Vec, time: number, edge: number): void {
    const a = 0.55 + Math.sin(time * 0.13) * 0.35;
    const x = me.x + Math.sin(a) * 4.6;
    const z = me.z + Math.cos(a) * 4.6;
    Object.assign(this.pos, { x, y: Math.max(me.y + 0.7, terrain.ground(x, me.y + 1, z) + 0.4), z });
    const { cam } = this;
    cam.position.set(x, this.pos.y, z);
    const free = clamp(edge / innerWidth, 0, 0.8);
    const left = 4.6 * Math.tan(0.45) * (innerWidth / innerHeight) * (2 * Math.max(0.53, free + 0.38 * (1 - free)) - 1);
    cam.setTarget(cam.position.clone().set(me.x - Math.cos(a) * left, me.y + 0.55, me.z + Math.sin(a) * left));
    cam.fov = 0.9;
  }

  /** Is nothing that stands there for good between two places? */
  sees: (a: Vec, b: Vec) => boolean = () => true;

  /** `carrier`: construct the bean rides in; `extra`: more distance to see all of it. */
  update(m: Mirror, terrain: Terrain, nodes: readonly ResourceNode[], at: Vec, dt: number, extra: number, carrier: number, fast: number, building: boolean): void {
    const { heed, lean } = this;
    this.sees = (a, b) => {
      const hit = pick(m, terrain, nodes, a, norm(sub(b, a)), { max: dist(a, b) - 0.3, things: true });
      return !hit || hit.t === 'person';
    };
    const k1 = Math.min(1, dt * 2.5);
    const far = heed ? Math.min(0.5, 6 / Math.max(1, dist(heed, at))) : 0;
    for (const a of ['x', 'y', 'z'] as const) lean[a] += ((heed ? heed[a] - at[a] : 0) * far - lean[a]) * k1;
    const want = v3(at.x + lean.x, at.y + 0.42 + lean.y, at.z + lean.z);
    if (!this.started || Math.hypot(want.x - this.focus.x, want.y - this.focus.y, want.z - this.focus.z) > 8) {
      Object.assign(this.focus, want);
      this.started = true;
    }
    // Sideways follow is immediate; steps up and down are softened.
    this.focus.x = want.x;
    this.focus.z = want.z;
    this.focus.y += (want.y - this.focus.y) * Math.min(1, dt * (Math.abs(want.y - this.focus.y) > 0.8 ? 30 : 14));
    this.dir = v3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = norm(cross(this.dir, v3(0, 1, 0)));
    const goal = this.blind || this.zoom <= 0 ? 0 : this.zoom + extra;
    // Over the head while building, so floors run straight ahead of the feet; over the shoulder otherwise.
    const side = goal > 0 && !carrier && !this.self ? (building ? 0.12 : clamp(goal * 0.13, 0.25, 0.55)) : 0;
    this.side += (side * this.hand - this.side) * Math.min(1, dt * 8);
    const shoulder = this.side;
    const up = this.self ? -0.42 : goal > 0 && this.hand ? clamp(goal * 0.1, 0.12, 0.5) + (carrier ? 0.6 + extra * 0.05 : building ? 0.35 : 0) : -0.02;
    this.lift += (up - this.lift) * Math.min(1, dt * 8);
    const step = Math.min(dt, 0.03);
    this.dipV += (-this.dip * 260 - this.dipV * 24) * step;
    this.dip += this.dipV * step;
    const pivot = v3(this.focus.x + right.x * shoulder, this.focus.y + this.lift + this.dip, this.focus.z + right.z * shoulder);
    const back = v3(-this.dir.x, -this.dir.y, -this.dir.z);
    const room = (from: Vec): number => {
      const hit = pick(m, terrain, nodes, from, back, { max: goal + 0.4, things: true, skipCon: carrier || undefined, water: false });
      const l = hit && hit.t !== 'person' ? Math.max(0.5, hit.d - 0.3) : goal;
      return Math.max(Math.min(l, 1.4), leaves(nodes, from, back, l));
    };
    let free = goal > 0 ? room(pivot) : 0;
    if (goal < TIGHT || carrier) this.hand = 1;
    else if (free < TIGHT || this.hand < 1) {
      // Something is right behind: look over the other shoulder if there is more room, and back again once there is.
      const over = (s: number): number => room(v3(this.focus.x + right.x * s, this.focus.y + 0.3, this.focus.z + right.z * s));
      // From further back than whatever is behind the head, that thing would hide the bean.
      const head = over(0) + 0.3;
      const [usual, other] = [Math.min(head, over(side)), Math.min(head, over(-side))];
      free = Math.min(free, head);
      if (Math.max(usual, other) < (this.hand ? SHUT : SHUT + 0.3)) this.hand = free = 0;
      else this.hand = usual > (this.hand < 0 ? Math.max(TIGHT, other - 0.5) : other - 0.8) ? 1 : -1;
    }
    this.dist += (free - this.dist) * Math.min(1, dt * (free < this.dist ? 25 : 6));
    if (goal <= 0) this.dist = this.blind ? Math.max(0, this.dist - dt * GOES_IN) : 0;
    const p = addScaled(pivot, back, this.dist);
    const floor = terrain.ground(p.x, p.y + 1, p.z) + 0.25;
    if (p.y < floor) p.y = floor;
    // While the bean floats, the lens stays out of the water instead of cutting through its surface.
    if (this.diving) p.y = Math.min(p.y, at.y < -0.7 ? -0.25 : p.y);
    else if (at.y > -1.8 && p.y < 0.32) p.y = 0.32;
    else if (Math.abs(p.y) < 0.2 && at.y <= -1.8) p.y = p.y > 0 ? 0.2 : -0.2;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const k = this.shake * this.shake * 0.35;
    this.pos.x = p.x + (Math.random() - 0.5) * k;
    this.pos.y = p.y + (Math.random() - 0.5) * k;
    this.pos.z = p.z + (Math.random() - 0.5) * k;
    this.near = this.dist * 0.92;
    this.cam.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.cam.setTarget(new Vector3(this.pos.x + this.dir.x, this.pos.y + this.dir.y, this.pos.z + this.dir.z));
    this.nod = Math.max(0, this.nod - dt * 1.1);
    const fov = 1.02 + clamp(fast / 60, 0, 0.22) - 0.13 * Math.sin(Math.min(1, this.nod) * Math.PI);
    this.near1 += (this.tele - this.near1) * Math.min(1, dt * 14);
    this.base += (fov - this.base) * Math.min(1, dt * 4);
    this.cam.fov = 2 * Math.atan(Math.tan(this.base / 2) / this.near1);
  }
  /** Somewhere in the sky to look from for a while, how far the lens has gone there, 0..1, and the place itself. */
  private aloft = 0;
  private there: { from: Vec; to: Vec } | null = null;
  /** After everything else in a frame: takes the lens to a place that something else has the view from, and back when that is no longer wanted. */
  borrow(place: { from: Vec; to: Vec } | null, dt: number): void {
    this.there = place ?? this.there;
    this.aloft = clamp(this.aloft + (place ? dt : -dt) / RISES, 0, 1);
    if (!this.there || !this.aloft) return void (this.there = null);
    const { from, to } = this.there;
    const u = smoothstep(0, 1, this.aloft);
    const { pos } = this;
    Object.assign(pos, lerpV(pos, from, u));
    const d = norm(sub(to, pos));
    const at = lerpV(this.dir, d, u);
    this.cam.position.set(pos.x, pos.y, pos.z);
    this.cam.setTarget(new Vector3(pos.x + at.x, pos.y + at.y, pos.z + at.z));
  }
  get inside(): boolean {
    return this.dist < 0.75 && !this.aloft;
  }
}
