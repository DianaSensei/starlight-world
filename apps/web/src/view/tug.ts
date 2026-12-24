import type { Mirror } from '@starlight/net';
import { FAIR, fairAt, fairOf, fairOn, LINE, lineAt, qAxis, qMul, qYaw, SIDE, smoothstep, tugSpot, TUG_B, v3, wind, type Vec } from '@starlight/sim';
import { aim } from './aim';
import type { Batches } from './batches';
import { drawBean, room, type BeanPose } from './beans';
import type { Fx } from './fx';
import { rod } from './town';

/** In the hands it is this high, and this low in the middle when nobody pulls, m. */
const HELD = 0.62;
const LOW = 0.3;
const LIE = 0.045;
/** Its thickness as a multiple of the model, the length of that, and how far it goes on behind the last bean, m. */
const THICK = 1.5;
const PIECE = 0.3;
const TAIL = 1.7;
const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);
/** Looking along the ground, and towards the market. */
const ALONG = Math.atan2(-0.8, 0.6);
const FACES = Math.atan2(0.6, 0.8);
/** The marks: small flags at both ends of a line across the rope, so far from it and so high, m. After a match they go back this fast, m/s. */
const ASIDE = 1.15;
const FLAG = 0.74;
const BACK = 1.1;
/** On its face this long after the rope went slack, s, and up again. */
const down = (s: number): number => smoothstep(0, 0.34, s) * (1 - smoothstep(LIES, LIES + 0.5, s));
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

/** Those who wait beside the rope for somebody to pull against, by their place on it, and how far from it they stand, m. */
const WAITS = [4, 5, 6] as const;
const OFF = 1.05;
/** Whoever is not needed goes off to this end of the ground, m along it, and how fast they run, m/s. */
const AWAY = 13;
const RUNS = 4.8;
/** The losers lie on the ground until then, s after it was decided. */
const LIES = 2.1;

/** One of the folk on the way to a place, at it, or away from it. */
interface Folk {
  x: number;
  z: number;
  yaw: number;
  /** How much of it is there, 0..1. */
  out: number;
  step: number;
}

/** The tug of war: a rope that lies ready, eight at it, with a red cloth in its middle, and what becomes of them when it is decided. */
export class TugView {
  private shake = 0;
  private was = 0;
  /** Where the cloth is, and how far the rope is up from the ground, 0..1. */
  private x = 0;
  private lift = 0;
  /** How far from the middle the marks stand, m. */
  private line = LINE;
  /** Who had each place until it was decided. */
  private who: number[] = [];
  private readonly folk: Folk[] = Array.from({ length: SIDE * 2 }, () => ({ x: 0, z: 0, yaw: 0, out: 0, step: 0 }));

  draw(b: Batches, fx: Fx, m: Mirror, time: number, dt: number, eye: Vec, me: Vec | undefined): void {
    if (Math.hypot(eye.x - FAIR.x, eye.z - FAIR.z) > 120) return;
    const { tug, pull } = m;
    if (tug && !tug.won) this.who = [...tug.at];
    const since = tug?.won ? m.shown - tug.won.t : -1;
    const ice = m.sky.cover;
    if (ice > 0.04) b.get('t_tugice').add(at(0, 0.012 * ice - 0.03 * (1 - ice)), qYaw(FAIR.yaw), 0.75 + 0.25 * ice, ice, 0.75 + 0.25 * ice);
    this.x += pull ? pull.x - this.x : -this.x * Math.min(1, dt * 1.5);
    this.lift += ((pull && since < 0 ? 1 : 0) - this.lift) * Math.min(1, dt * (since < 0 ? 5 : 9));
    // A jerk runs through the rope and dies away.
    this.shake = Math.max(this.shake * Math.exp(-6 * dt), pull ? Math.min(1, Math.abs(pull.x - this.was) / Math.max(dt, 1e-3) / 1.2) : 0);
    this.was = pull?.x ?? 0;
    const places = pull?.places ?? Array.from({ length: SIDE * 2 }, (_, i) => ({ ...tugSpot(i, this.x), who: 0, lean: 0, heave: 0, breath: 1, slips: false }));
    this.rope(b, { x: this.x, tight: pull?.tight ?? 0, places }, time);
    this.marks(b, m, time, dt);
    const party = !!fairOf(m.shown, m.town?.wish)?.on;
    places.forEach((p, i) => {
      if (p.slips && since < 0 && Math.random() < dt * 26) {
        const s = i < SIDE ? 1 : -1;
        // Dust in summer, chips of ice in winter.
        fx.puff(v3(p.x + s * 0.8 * 0.2, FAIR.h + 0.06, p.z - s * 0.6 * 0.2), ice > 0.3 ? 2 : 1, 0.9, ice > 0.3 ? 9 : 0, ice > 0.3 ? 0.04 : 0.07, 0.6);
      }
      const wanted = !!tug && !p.who && !(tug.won && this.who[i]);
      this.one(b, m, p, i, wanted, since, party && (WAITS as readonly number[]).includes(i), time, dt, eye, me);
    });
  }

  /** One of the folk: pulls, cheers, lies in the dust, waits for a match or is on the way. */
  private one(b: Batches, m: Mirror, p: Hauler, i: number, wanted: boolean, since: number, waits: boolean, time: number, dt: number, eye: Vec, me: Vec | undefined): void {
    const f = this.folk[i];
    const wins = since >= 0 && m.tug!.won!.side === (i < SIDE ? 0 : 1);
    const on = fairOn(p.x, p.z).a;
    const end = i < SIDE ? -1 : 1;
    const goal = wanted ? p : waits ? fairAt(on + 0.4, TUG_B + OFF + 0.25 * (i % 2)) : fairAt(end * AWAY, TUG_B + OFF);
    // In the middle of a match somebody jumps in at once.
    if (f.out <= 0 && (wanted || waits)) Object.assign(f, wanted && m.shown > m.tug!.from - 1 ? { x: p.x, z: p.z, yaw: p.yaw } : { ...fairAt(end * AWAY, TUG_B + OFF), yaw: ALONG });
    const [dx, dz] = [goal.x - f.x, goal.z - f.z];
    const far = Math.hypot(dx, dz);
    const there = far < Math.max(0.05, RUNS * dt * 1.1) || (wanted && f.out === 1 && far < 0.35 && this.lift > 0.9);
    f.out = Math.max(0, Math.min(1, f.out + (wanted || waits || !there ? 1 : -1) * dt * 3));
    if (f.out <= 0) return;
    let [speed, yaw] = [0, p.yaw];
    if (since >= 0 && wanted) {
      // The rope goes slack: one side falls on its face, the other sits down and jumps up again.
      const slid = (wins ? -0.35 : 0.95) * smoothstep(0, 0.4, since);
      Object.assign(f, { x: p.x + Math.sin(p.yaw) * slid, z: p.z + Math.cos(p.yaw) * slid });
      yaw = p.yaw + (wins ? 0.5 * Math.sin(time * 1.3 + i * 2) : 0);
    } else if (there) {
      Object.assign(f, { x: goal.x, z: goal.z });
      if (!wanted) yaw = me && Math.hypot(me.x - f.x, me.z - f.z) < 9 ? Math.atan2(me.x - f.x, me.z - f.z) : FACES + 0.25 * Math.sin(i * 2.6);
    } else {
      const go = Math.min(1, (RUNS * dt) / far);
      Object.assign(f, { x: f.x + dx * go, z: f.z + dz * go });
      [speed, yaw] = [RUNS, Math.atan2(dx, dz)];
    }
    f.yaw += Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw)) * Math.min(1, dt * 11);
    f.step += speed * dt * 3.4;
    const size = (0.88 + 0.05 * ((i * 5) % 4)) * f.out;
    const body = v3(f.x, FAIR.h + 0.62 * size, f.z);
    const r = room(body, eye, me);
    if (r < 0.05) return;
    const pulls = wanted && there && since < 0;
    // Out of breath it trembles.
    const tired = pulls ? (1 - p.breath) * 0.03 * Math.sin(time * 31 + i * 2) : 0;
    const near = me ? Math.hypot(me.x - f.x, me.z - f.z) : 99;
    const calls = !wanted && there && near < 14 && Math.sin(time * 0.9 + i * 2.2) > 0.35;
    drawBean(b, {
      at: v3(body.x + tired, body.y - 0.62 * size * (1 - r), body.z), face: f.yaw, speed, phase: f.step, grounded: true, color: 1 + ((i * 4 + 2) % 9), hat: m.sky.season[3] > 0.5 ? 'h_wool' : HATS[i], sash: i < SIDE ? 1 : 2, size: size * r, time: time + i * 0.7,
      tug: pulls ? { lean: p.lean, heave: p.heave, side: sideOf(p), up: HELD } : undefined, falls: wanted && since >= 0 && !wins ? down(since - i * 0.04) : 0,
      emote: wanted && wins && since > 0.45 ? 2 : calls ? 1 : 0,
    });
  }
  /** How far a bean has fallen on its face, 0..1: the losers, just after it was decided. */
  falls(m: Mirror, id: number): number {
    const won = m.tug?.won;
    const i = won ? this.who.indexOf(id) : -1;
    if (!won || i < 0 || (i < SIDE ? 0 : 1) === won.side) return 0;
    return down((m.shown - won.t) * 1.35);
  }
  /** The beans who won jump with their folk. */
  cheers(m: Mirror, id: number): boolean {
    const won = m.tug?.won;
    const i = won ? this.who.indexOf(id) : -1;
    const t = won ? m.shown - won.t : 0;
    return !!won && i >= 0 && (i < SIDE ? 0 : 1) === won.side && t > 0.45 && t < 3;
  }
  event(fx: Fx, e: { at: Vec; side: 0 | 1; what: 'ho' | 'do' | 'won'; k: number }): void {
    if (e.what === 'do' && e.k > 0.4) fx.puff(v3(e.at.x, FAIR.h + 0.08, e.at.z), Math.round(7 * e.k), 1.5, 0, 0.08, 0.5);
    if (e.what !== 'won') return;
    fx.confetti(v3(e.at.x, e.at.y + 0.9, e.at.z), 46);
    const p = tugSpot(e.side ? 1 : 5, this.x);
    fx.puff(v3(p.x, FAIR.h + 0.1, p.z), 22, 2.4, 0, 0.13, 0.9);
  }

  /** The flags hop along when the marks close in. */
  private marks(b: Batches, m: Mirror, time: number, dt: number): void {
    const to = m.tug ? lineAt(m.tug, m.shown) : LINE;
    const goes = !m.tug?.won && Math.abs(to - this.line) > 1e-5;
    this.line = to < this.line ? to : Math.min(to, this.line + BACK * dt);
    for (const s of [-1, 1]) for (const side of [-1, 1]) {
      const p = fairAt(s * this.line, TUG_B + side * ASIDE);
      const hop = goes ? 0.07 * Math.abs(Math.sin(time * 7 + s + side)) : 0;
      const w = wind(p.x, FAIR.h + 1, p.z, m.shown, m.sky);
      const yaw = Math.atan2(-w.z, w.x) + 0.28 * Math.sin(time * 5.2 + s * 2 + side) + 0.12 * Math.sin(time * 9.1 + side);
      rod(b, v3(p.x, FAIR.h - 0.05 + hop, p.z), v3(p.x, FAIR.h + FLAG + hop, p.z), 0.014, 0, 0);
      b.get('t_pennant').add(v3(p.x, FAIR.h + FLAG - 0.27 + hop, p.z), qMul(qYaw(yaw), qAxis(Z, Math.PI / 2)), 1.05, 1.05, 1.05, 3);
    }
  }

  private rope(b: Batches, t: Tug, time: number): void {
    const ends = [t.places.slice(0, 4), t.places.slice(4)].map((side) => side.map((p) => 0.8 * (p.x - FAIR.x) - 0.6 * (p.z - FAIR.z)));
    const [lo, hi] = [Math.min(...ends[0]), Math.max(...ends[1])];
    const [near, far] = [Math.max(...ends[0]), Math.min(...ends[1])];
    const high = (a: number): number => {
      const out = a < lo ? lo - a : a > hi ? a - hi : 0;
      if (out) return Math.max(LIE, HELD * this.lift * (1 - smoothstep(0.05, 0.95, out)));
      const f = Math.max(0, Math.min(1, (a - near) / (far - near)));
      const dip = 4 * f * (1 - f);
      return LIE + (HELD - (HELD - LOW) * (1 - t.tight) * dip - LIE) * this.lift + 0.05 * this.shake * dip * Math.sin(time * 44 + a * 3);
    };
    const [from, to] = [lo - TAIL, hi + TAIL];
    const n = Math.ceil((to - from) / 0.24);
    /** The loose ends lie in a curve. */
    const spot = (i: number): Vec => {
      const a = from + ((to - from) * i) / n;
      const out = Math.max(0, lo - a, a - hi);
      // On the ground it is never quite straight.
      const p = fairAt(a, TUG_B + 0.3 * out * out * Math.sin(out * 2.4) * (a < lo ? 1 : -1) + 0.09 * (1 - this.lift) * Math.sin(a * 1.3));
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
    const c = at(t.x, high(t.x) + 0.02 * (1 - this.lift));
    // Its ends hang down, or lie on the ground beside the rope.
    b.get('t_tugcloth').add(c, qMul(qYaw(FAIR.yaw), qAxis(X, -1.5 * (1 - this.lift) + 0.12 * this.lift * Math.sin(time * 1.7) + 0.5 * this.shake * Math.sin(time * 19))), 1, 1, 1, 0);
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
