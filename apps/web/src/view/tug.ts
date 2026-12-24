import { FAIR, fairAt, qAxis, qMul, qYaw, smoothstep, v3, type Vec } from '@starlight/sim';
import { aim } from './aim';
import type { Batches } from './batches';
import { drawBean, room, type BeanPose } from './beans';
import type { Fx } from './fx';

/** The rope lies along the ground here, m across it. */
export const TUG_B = -5.5;
/** In the hands it is this high, and this low in the middle when nobody pulls, m. */
const HELD = 0.62;
const LOW = 0.3;
/** Its thickness as a multiple of the model, the length of that, and how far it goes on behind the last bean, m. */
const THICK = 1.5;
const PIECE = 0.3;
const TAIL = 1.7;
const X = v3(1, 0, 0);
const HATS = ['h_band', 'h_cone', 'h_flower', 'h_band', 'h_leaf', 'h_cap', 'h_band', 'h_cone'] as const;

/** One place at the rope. */
export interface Hauler {
  x: number;
  z: number;
  yaw: number;
  /** How far it lies back, how hard it heaves just now, and what breath it has, 0..1. */
  lean: number;
  heave: number;
  breath: number;
  slips: boolean;
  /** Id of the bean that stands here, 0 for one of the folk. */
  who: number;
}
export interface Tug {
  /** Where the cloth is, m along the ground, and how tight the rope is, 0..1. */
  x: number;
  tight: number;
  /** The first four pull towards the lower end. */
  places: readonly Hauler[];
}

const at = (a: number, y: number): Vec => {
  const p = fairAt(a, TUG_B);
  return v3(p.x, FAIR.h + y, p.z);
};

/** The tug of war: eight at a rope, with a red cloth in its middle. */
export class TugView {
  private shake = 0;
  private was = 0;

  draw(b: Batches, fx: Fx, t: Tug, time: number, dt: number, eye: Vec, me: Vec | undefined): void {
    // A jerk runs through the rope and dies away.
    this.shake = Math.max(this.shake * Math.exp(-6 * dt), Math.min(1, Math.abs(t.x - this.was) / Math.max(dt, 1e-3) / 1.2));
    this.was = t.x;
    this.rope(b, t, time);
    t.places.forEach((p, i) => {
      if (p.slips && Math.random() < dt * 26) {
        const s = i < 4 ? 1 : -1;
        fx.puff(v3(p.x + s * 0.8 * 0.2, FAIR.h + 0.06, p.z - s * 0.6 * 0.2), 1, 0.9, 0, 0.07, 0.6);
      }
      if (p.who) return;
      const size = 0.88 + 0.05 * ((i * 5) % 4);
      const body = v3(p.x, FAIR.h + 0.62 * size, p.z);
      const r = room(body, eye, me);
      if (r < 0.05) return;
      // Out of breath it trembles.
      const tired = (1 - p.breath) * 0.03 * Math.sin(time * 31 + i * 2);
      drawBean(b, { at: v3(body.x + tired, body.y - 0.62 * size * (1 - r), body.z), face: p.yaw, speed: 0, phase: 0, grounded: true, color: 1 + ((i * 4 + 2) % 9), hat: HATS[i], size: size * r, time: time + i * 0.7, tug: { lean: p.lean, heave: p.heave, side: sideOf(p), up: HELD } });
    });
  }

  private rope(b: Batches, t: Tug, time: number): void {
    const ends = [t.places.slice(0, 4), t.places.slice(4)].map((side) => side.map((p) => 0.8 * (p.x - FAIR.x) - 0.6 * (p.z - FAIR.z)));
    const [lo, hi] = [Math.min(...ends[0]), Math.max(...ends[1])];
    const [near, far] = [Math.max(...ends[0]), Math.min(...ends[1])];
    const high = (a: number): number => {
      const out = a < lo ? lo - a : a > hi ? a - hi : 0;
      if (out) return Math.max(0.045, HELD * (1 - smoothstep(0.05, 0.95, out)));
      const f = Math.max(0, Math.min(1, (a - near) / (far - near)));
      const dip = 4 * f * (1 - f);
      return HELD - (HELD - LOW) * (1 - t.tight) * dip + 0.05 * this.shake * dip * Math.sin(time * 44 + a * 3);
    };
    const [from, to] = [lo - TAIL, hi + TAIL];
    const n = Math.ceil((to - from) / 0.24);
    /** The loose ends lie in a curve. */
    const spot = (i: number): Vec => {
      const a = from + ((to - from) * i) / n;
      const out = Math.max(0, lo - a, a - hi);
      const p = fairAt(a, TUG_B + 0.3 * out * out * Math.sin(out * 2.4) * (a < lo ? 1 : -1));
      return v3(p.x, FAIR.h + high(a), p.z);
    };
    let p = spot(0);
    for (let i = 1; i <= n; i++) {
      const q = spot(i);
      const d = v3(q.x - p.x, q.y - p.y, q.z - p.z);
      const l = Math.hypot(d.x, d.y, d.z);
      b.get('l_rope').add(p, aim(v3(d.x / l, d.y / l, d.z / l)), THICK, (l / PIECE) * 1.03, THICK, 0, 0);
      p = q;
    }
    const c = at(t.x, high(t.x));
    b.get('t_tugcloth').add(c, qMul(qYaw(FAIR.yaw), qAxis(X, 0.12 * Math.sin(time * 1.7) + 0.5 * this.shake * Math.sin(time * 19))), 1, 1, 1, 0);
  }
}
/** How a bean that has hold of the rope stands. */
export function holds(t: Tug | null, id: number): BeanPose['tug'] {
  const p = t?.places.find((x) => x.who === id);
  return p && { lean: p.lean, heave: p.heave, side: sideOf(p), up: HELD };
}
/** On which side of a bean the rope is, seen the way it looks. */
export function sideOf(p: Hauler): number {
  const off = 0.6 * (p.x - FAIR.x) + 0.8 * (p.z - FAIR.z) - TUG_B;
  // Across the ground is (0.6, 0.8); to the right of a bean is (cos, -sin) of its yaw.
  return Math.sign(-off * (0.6 * Math.cos(p.yaw) - 0.8 * Math.sin(p.yaw))) || 1;
}
