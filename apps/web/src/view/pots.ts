import type { Mirror } from '@starlight/net';
import { FAIR, fairAt, qAxis, qMul, qYaw, rotate, smoothstep, v3, wind, type Quat, type Vec } from '@starlight/sim';
import { aim } from './aim';
import type { Batches } from './batches';
import type { Fx } from './fx';
import { rod } from './town';

export type PotKind = 'xu' | 'sweets' | 'flour' | 'water' | 'soot' | 'bell' | 'hen';
export interface PotsState {
  /** What hangs there from left to right, and when each was broken, by the clock of the town; 0 while it is whole. */
  pots: readonly { k: PotKind; t: number }[];
  /** Whoever wears the cloth and holds the stick, 0 for nobody. */
  who: number;
}
export interface Whack {
  who: number;
  at: Vec;
  /** Way the bean faces. */
  dir: number;
  /** Which pot it broke, and which one only got a push; -1 for none. */
  pot: number;
  near: number;
}

/** The frame stands here on the festival ground, and so far apart are the pots, m. */
const [A, B, APART, BEAM] = [6.4, 3, 1.25, 2.55];
const at = (a: number, b: number, y: number): Vec => {
  const p = fairAt(a, b);
  return v3(p.x, FAIR.h + y, p.z);
};
const ropeOf = (i: number): number => [0.36, 0.46, 0.33, 0.5, 0.4][i % 5];
/** From the loop of a pot down to its belly, m. */
const BELLY = 0.42;
const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);
const ALONG = FAIR.yaw;
/** A swing takes so long, s, and the stick meets a pot at that part of it. */
export const SWING = 0.5;
const MEETS = 0.52;
/** Flour and soot stay on a bean for so long, s. */
const COATS = 40;

interface Bob {
  /** How far it hangs out along the frame and across it, rad, and how fast that changes. */
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Turned about its string, rad. */
  yaw: number;
  drip: number;
}
interface Bit {
  model: string;
  p: Vec;
  v: Vec;
  axis: number;
  spin: number;
  turn: number;
  size: number;
  paint: number;
  life: number;
  /** How high it jumps again, 0..1; feathers sail instead. */
  hop: number;
  sails?: boolean;
}

/** Clay pots on strings to be broken blindfold: how they sway, what hints at their contents, and what comes out of them. */
export class PotsView {
  private readonly bobs: Bob[] = Array.from({ length: 5 }, (_, i) => ({ x: 0, z: 0, vx: 0, vz: 0, yaw: i * 1.3, drip: i * 0.3 }));
  private bits: Bit[] = [];
  /** Swings that are going on, by bean: when each began, by the clock of the page. */
  private readonly swings = new Map<number, number>();
  /** Beans that got something over them: what paint, and until when. */
  private readonly coats = new Map<number, { paint: number; until: number }>();
  private late: { t: number; run: () => void }[] = [];
  private time = 0;

  /** The place a pot hangs down to. */
  private belly(i: number): Vec {
    const o = this.bobs[i];
    return this.down(i, ropeOf(i) + BELLY, o);
  }
  private down(i: number, l: number, o: Bob): Vec {
    const knot = at(A + (i - 2) * APART, B, BEAM);
    // Along the frame is (0.8, -0.6), across it (0.6, 0.8).
    const [sx, sz] = [Math.sin(o.x) * l, Math.sin(o.z) * l];
    return v3(knot.x + 0.8 * sx + 0.6 * sz, knot.y - Math.cos(o.x) * Math.cos(o.z) * l, knot.z - 0.6 * sx + 0.8 * sz);
  }

  draw(b: Batches, fx: Fx, s: PotsState | undefined, m: Mirror, time: number, dt: number, eye: Vec): void {
    const far = Math.hypot(eye.x - FAIR.x, eye.z - FAIR.z);
    this.time = time;
    this.late = this.late.filter((l) => (l.t > time ? true : (l.run(), false)));
    if (far > 130) return;
    b.get('t_potframe').add(at(A, B, 0), qYaw(ALONG));
    if (!s?.who) this.leaning(b);
    if (s) s.pots.forEach((pot, i) => this.pot(b, fx, s, pot, i, m, time, dt));
    this.fall(b, m, dt);
  }

  /** The stick with the cloth on it leans against the frame when nobody plays. */
  private leaning(b: Batches): void {
    const p = at(A - 3.0, B + 0.42, 0.26);
    const q = qMul(qYaw(ALONG), qMul(qAxis(X, -0.3), qAxis(Z, -0.1)));
    b.get('t_whack').add(p, q, 1.15);
    b.get('t_blind').add(v3(p.x + rotate(q, v3(0, 0.62, 0)).x, p.y + 0.55, p.z + rotate(q, v3(0, 0.62, 0)).z), qMul(q, qAxis(X, 1.2)), 0.55);
  }

  private pot(b: Batches, fx: Fx, s: PotsState, pot: { k: PotKind; t: number }, i: number, m: Mirror, time: number, dt: number): void {
    const o = this.bobs[i];
    const l = ropeOf(i) + 0.4;
    const whole = !pot.t;
    const mid = this.belly(i);
    const w = wind(mid.x, mid.y, mid.z, m.shown, m.sky);
    // A pendulum in the wind; an empty neck is light and dances.
    const g = 9.8 / l;
    const push = (whole ? 0.05 : 0.16) * w.speed * w.speed * 0.1;
    const [ux, uz] = w.speed > 0.01 ? [(0.8 * w.x - 0.6 * w.z) / w.speed, (0.6 * w.x + 0.8 * w.z) / w.speed] : [0, 0];
    // The hen in it cannot sit still.
    const fidget = whole && pot.k === 'hen' && Math.sin(time * 0.9 + i) > 0.93 ? Math.sin(time * 31) * 9 : 0;
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    for (let k = 0; k < steps; k++) {
      const h = Math.min(dt, 0.1) / steps;
      const loss = Math.exp(-(whole ? 0.32 : 1.1) * h);
      o.vx = (o.vx + (-g * Math.sin(o.x) + ux * push * g + fidget) * h) * loss;
      o.vz = (o.vz + (-g * Math.sin(o.z) + uz * push * g) * h) * loss;
      o.x += o.vx * h;
      o.z += o.vz * h;
    }
    o.yaw += (Math.sin(time * 0.35 + i * 2.1) * 0.25 + o.vx * 0.3) * dt;
    const knot = at(A + (i - 2) * APART, B, BEAM);
    const top = this.down(i, ropeOf(i), o);
    rod(b, knot, top, 0.009, 10, 0);
    // The string goes on straight through the pot.
    const d = v3((knot.x - top.x) / ropeOf(i), (knot.y - top.y) / ropeOf(i), (knot.z - top.z) / ropeOf(i));
    const q = qMul(aim(d), qYaw(o.yaw + i));
    if (!whole) {
      b.get('t_potneck').add(top, q);
      return;
    }
    b.get('t_claypot').add(top, q);
    this.hint(b, fx, pot.k, i, top, q, m, dt);
  }

  /** What a friend who looks closely can tell from outside. */
  private hint(b: Batches, fx: Fx, k: PotKind, i: number, top: Vec, q: Quat, m: Mirror, dt: number): void {
    const o = this.bobs[i];
    const on = (x: number, y: number, z: number): Vec => {
      const r = rotate(q, v3(x, y, z));
      return v3(top.x + r.x, top.y + r.y, top.z + r.z);
    };
    o.drip -= dt;
    const due = o.drip < 0;
    if (due) o.drip = 0.7 + Math.random() * 1.6;
    const under = on(0, -0.63, 0);
    if (k === 'water') {
      if (m.sky.cover > 0.3) for (const [a, l] of [[0.4, 1], [2.1, 0.7], [4.4, 0.85]] as const) b.get('t_icicle').add(on(Math.cos(a) * 0.08, -0.61, Math.sin(a) * 0.08), q, l);
      else if (due) this.bits.push({ model: 'fx_bubble', p: under, v: v3(0, -0.2, 0), axis: 0, spin: 0, turn: 0, size: 0.045, paint: 9, life: 0.62, hop: 0 });
    } else if (k === 'flour') {
      if (due) fx.add({ p: under, v: v3(0, -0.25, 0), size: 0.05, grow: 0.1, paint: 9, life: 1.1, g: 0.5 });
    } else if (k === 'soot') {
      if (due) fx.add({ p: under, v: v3(0, -0.3, 0), size: 0.045, grow: 0.08, paint: 10, life: 1.1, g: 0.6 });
    } else if (k === 'hen') {
      b.get('t_feather').add(on(0.1, -0.22, 0.13), qMul(q, qMul(qYaw(0.7), qAxis(Z, 0.9))), 1);
      b.get('t_feather').add(on(-0.14, -0.3, 0.12), qMul(q, qMul(qYaw(2.4), qAxis(Z, 0.5))), 0.8);
    } else if (k === 'sweets') {
      b.get('t_sweet').add(on(0.03, -0.215, 0.05), qMul(q, qMul(qYaw(0.6), qAxis(Z, 0.8))), 1.1, 1.1, 1.1, 8);
      b.get('t_sweet').add(on(-0.05, -0.22, -0.02), qMul(q, qMul(qYaw(2.2), qAxis(Z, 0.6))), 1.1, 1.1, 1.1, 4);
    } else if (k === 'xu' && due && Math.random() < 0.6) fx.sparks(on(0, -0.2, 0), 2, 0.35, 3, 0.5, 1, 0.03);
  }

  /** Somebody swung the stick. The pot breaks when the stick is there. */
  event(fx: Fx, e: Whack, s: PotsState | undefined, m: Mirror): void {
    this.swings.set(e.who, this.time);
    this.late.push({ t: this.time + SWING * MEETS, run: () => {
      const [fx0, fz0] = [Math.sin(e.dir), Math.cos(e.dir)];
      const kick = (i: number, v: number): void => {
        const o = this.bobs[i];
        if (!o) return;
        o.vx += (0.8 * fx0 - 0.6 * fz0) * v;
        o.vz += (0.6 * fx0 + 0.8 * fz0) * v;
      };
      if (e.near >= 0) kick(e.near, 2.6);
      if (e.pot < 0 || !s?.pots[e.pot]) return;
      // The beam shakes with it.
      this.bobs.forEach((o, i) => i !== e.pot && (o.vx += (Math.random() - 0.5) * 1.1));
      this.burst(fx, s.pots[e.pot].k, this.belly(e.pot), fx0, fz0, m, e.who);
      kick(e.pot, 5);
    } });
  }

  private burst(fx: Fx, k: PotKind, c: Vec, dx: number, dz: number, m: Mirror, who: number): void {
    const r = (n: number): number => (Math.random() - 0.5) * 2 * n;
    const toss = (model: string, n: number, size: number, o: Partial<Bit> & { up?: number; out?: number } = {}): void => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28;
        const out = (o.out ?? 1.7) * (0.35 + Math.random() * 0.8);
        const [cx, cz] = [Math.cos(a), Math.sin(a)];
        this.bits.push({ model, p: v3(c.x + cx * 0.15, c.y + r(0.15), c.z + cz * 0.15), v: v3(cx * out + dx * 1.1, (o.up ?? 1.2) * (0.3 + Math.random()), cz * out + dz * 1.1), axis: Math.random() * 6.28, spin: r(14), turn: Math.random() * 6.28, size: size * (0.7 + Math.random() * 0.6), paint: 0, life: 14 + Math.random() * 6, hop: 0.32, ...o });
      }
    };
    toss('t_shard', 17, 1.25);
    toss('t_shard', 10, 0.6, { out: 2.4 });
    fx.puff(c, 5, 1.6, 0, 0.09, 0.5);
    if (k === 'xu') {
      toss('fx_coin', 26, 0.27, { up: 2.6, out: 1.5, hop: 0.45 });
      fx.sparks(c, 24, 3, 3, 0.8, 5);
    } else if (k === 'sweets') for (let i = 0; i < 24; i++) toss('t_sweet', 1, 1.25, { up: 2.4, paint: 1 + (i % 8), hop: 0.4 });
    else if (k === 'flour') {
      fx.puff(c, 46, 2.1, 9, 0.34, 2.6);
      fx.puff(v3(c.x, c.y - 0.6, c.z), 26, 1.3, 9, 0.4, 3.4);
    } else if (k === 'soot') {
      fx.puff(c, 40, 2, 10, 0.32, 2.4);
      fx.puff(v3(c.x, c.y - 0.6, c.z), 20, 1.2, 10, 0.38, 3.2);
    } else if (k === 'water') {
      if (m.sky.cover > 0.3) toss('c_snow', 22, 0.4, { up: 1.6, hop: 0.2 });
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * 6.28;
        const s = Math.random() * 2.2;
        fx.add({ p: { ...c }, v: v3(Math.cos(a) * s + dx, Math.random() * 2.2, Math.sin(a) * s + dz), size: 0.09 + Math.random() * 0.1, grow: 0.2, lit: 0, life: 0.9, g: 9 });
      }
    } else if (k === 'hen') toss('t_feather', 26, 1.1, { up: 2.6, out: 1.4, sails: true, hop: 0, life: 9 });
    if (k !== 'flour' && k !== 'soot') return;
    for (const p of m.players.values()) {
      const d = Math.hypot(p.track.p.x - c.x, p.track.p.z - c.z);
      if (p.id === who || d < 1.7) this.coats.set(p.id, { paint: k === 'flour' ? 9 : 10, until: this.time + COATS });
    }
  }

  /** The paint of a bean that flour or soot came down on, until it has blown off or been washed off. */
  coat(id: number, own: number, wet: boolean): number {
    const c = this.coats.get(id);
    if (!c) return own;
    if (wet || this.time > c.until) this.coats.delete(id);
    return c.paint;
  }
  /** How the stick is held: 0 ready, and up to 1 through a swing. */
  stick(id: number): number {
    const t = this.swings.get(id);
    if (t === undefined) return 0;
    const u = (this.time - t) / SWING;
    if (u > 1) this.swings.delete(id);
    return Math.min(1, u);
  }

  /** Pieces on their way down, and on the ground. */
  private fall(b: Batches, m: Mirror, dt: number): void {
    const h = Math.min(dt, 0.05);
    let n = 0;
    for (const x of this.bits) {
      x.life -= dt;
      if (x.life <= 0) continue;
      this.bits[n++] = x;
      const floor = FAIR.h + 0.025;
      if (x.p.y > floor || x.v.y > 0) {
        x.v.y -= (x.sails ? 2.2 : 9.8) * h;
        if (x.sails) {
          const w = wind(x.p.x, x.p.y, x.p.z, m.shown, m.sky);
          const k = Math.min(1, h * 2.2);
          x.v.x += (w.x * 0.35 + Math.sin(x.life * 3 + x.axis) * 0.5 - x.v.x) * k;
          x.v.z += (w.z * 0.35 + Math.cos(x.life * 3 + x.axis) * 0.5 - x.v.z) * k;
          x.v.y = Math.max(x.v.y, -0.5);
        }
        x.p.x += x.v.x * h;
        x.p.y += x.v.y * h;
        x.p.z += x.v.z * h;
        x.turn += x.spin * h;
        if (x.p.y < floor) {
          x.p.y = floor;
          x.v.y = -x.v.y * x.hop > 0.5 ? -x.v.y * x.hop : 0;
          x.v.x *= 0.55;
          x.v.z *= 0.55;
          x.spin *= 0.5;
          // It comes to lie flat.
          if (!x.v.y) x.turn = Math.round(x.turn / Math.PI) * Math.PI;
        }
      }
      const s = x.size * smoothstep(0, 0.8, x.life);
      b.get(x.model).add(x.p, qMul(qYaw(x.axis), qAxis(X, x.turn)), s, s, s, x.paint, 1);
    }
    this.bits.length = n;
  }
}
