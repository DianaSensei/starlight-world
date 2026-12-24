import type { Mirror } from '@starlight/net';
import { BEAM, CALLERS, clothOf, cordOf, FAIR, fairAt, knotAt, POTS_A, POTS_B, whole as unbroken, qAxis, qMul, qYaw, rotate, smoothstep, STANDS, swayOf, v3, wind, type Pot, type PotKind, type PotsState, type Quat, type Vec, type WorldEvent } from '@starlight/sim';
import { aim } from './aim';
import type { Batches } from './batches';
import { drawBean, room } from './beans';
import { passer } from './wear';
import type { Fx } from './fx';
import { rod } from './town';

const at = (a: number, b: number, y: number): Vec => {
  const p = fairAt(a, b);
  return v3(p.x, FAIR.h + y, p.z);
};
const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);
const ALONG = FAIR.yaw;
/** A swing takes so long, s: the stick is down halfway through. */
const SWING = 0.5;
/** New pots are pulled up from the ground one after the other, in so many seconds each. */
const HOISTS = 0.8;
/** Two children who call come running from here when somebody plays alone, m/s. */
const FROM = [at(-1.5, 9.4, 0), at(12.2, 9.6, 0)] as const;
const RUNS = 4.6;
const KIDS = [{ color: 8, hat: 'h_cat', size: 0.8 }, { color: 4, hat: 'h_propel', size: 0.84 }] as const;

interface Kid {
  x: number;
  z: number;
  yaw: number;
  out: number;
  step: number;
  /** Calls until then, by the clock of the page. */
  calls: number;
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
  private readonly drips = [0, 0.3, 0.6, 0.9, 1.2];
  private bits: Bit[] = [];
  /** The last swing of each bean: when it began, by the clock of the page, and which way it went. */
  private readonly swings = new Map<number, { t: number; yaw: number }>();
  /** Pots of this set that have been seen to break: that news is a little ahead of the clock of the picture. */
  private broken: { hung: number; i: number[] } = { hung: -1, i: [] };
  private readonly kids: Kid[] = FROM.map((p) => ({ x: p.x, z: p.z, yaw: 0, out: 0, step: 0, calls: 0 }));
  private time = 0;

  draw(b: Batches, fx: Fx, m: Mirror, time: number, dt: number, eye: Vec, me: Vec | undefined): void {
    this.time = time;
    if (Math.hypot(eye.x - FAIR.x, eye.z - FAIR.z) > 130) return;
    const s = m.pots;
    b.get('t_potframe').add(at(POTS_A, POTS_B, 0), qYaw(ALONG));
    // Cloth and stick wait by their posts; whoever plays has them.
    STANDS.forEach((p, i) => {
      b.get('t_potstand').add(p, qYaw(ALONG));
      if (i < STANDS.length - (s?.cloths.length ?? 0)) this.waiting(b, p, m.shown);
    });
    s?.pots.forEach((pot, i) => this.pot(b, fx, s, pot, i, m, time, dt));
    this.children(b, m, time, dt, eye, me);
    this.fall(b, m, dt);
  }

  /** The stick leans on the post, the cloth hangs over it. */
  private waiting(b: Batches, p: Vec, t: number): void {
    const lean = qMul(qYaw(ALONG), qMul(qAxis(X, -0.24), qAxis(Z, -0.1)));
    b.get('t_whack').add(v3(p.x + 0.16, p.y + 0.24, p.z + 0.24), lean, 1);
    b.get('t_blind').add(v3(p.x, p.y + 0.72 + 0.004 * Math.sin(t), p.z), qMul(qYaw(ALONG + 0.5), qAxis(X, 0.42)), 0.62, 0.8, 0.62);
  }

  private pot(b: Batches, fx: Fx, s: PotsState, pot: Pot, i: number, m: Mirror, time: number, dt: number): void {
    const whole = unbroken(pot, m.shown) && !(this.broken.hung === s.hung && this.broken.i.includes(i));
    const knot = knotAt(i);
    const hoist = smoothstep(0, HOISTS, m.shown - s.hung - i * 0.13);
    const cord = cordOf(i) + (BEAM - 0.75 - cordOf(i)) * (1 - hoist);
    const push = swayOf(pot, i, m.shown);
    // The wind only plays with a full pot: it hangs where the rules say. What is left of a broken one dances.
    const w = wind(knot.x, knot.y - 0.6, knot.z, m.shown, m.sky);
    const blow = (whole ? 0.0012 : 0.007) * w.speed;
    const [wa, wb] = [(0.8 * w.x - 0.6 * w.z) * blow, (0.6 * w.x + 0.8 * w.z) * blow];
    const own = whole ? 0.012 : 0.05;
    // A hen cannot sit still.
    const fidget = whole && pot.k === 'hen' ? Math.max(0, Math.sin(time * 0.9 + i) - 0.86) * 0.35 * Math.sin(time * 27) : 0;
    const la = push.a + wa + own * Math.sin(time * 3.1 + i * 1.7) + fidget;
    const lb = push.b + wb + own * Math.sin(time * 2.6 + i * 2.3);
    const [sa, sb] = [Math.sin(la), Math.sin(lb)];
    const d = v3(-(0.8 * sa + 0.6 * sb), Math.cos(la) * Math.cos(lb), -(-0.6 * sa + 0.8 * sb));
    const top = v3(knot.x - d.x * cord, knot.y - d.y * cord, knot.z - d.z * cord);
    rod(b, knot, top, 0.009, 10, 0);
    // The string goes on straight through the pot.
    const l = Math.hypot(d.x, d.y, d.z);
    const q = qMul(aim(v3(d.x / l, d.y / l, d.z / l)), qYaw(i * 2.3 + 0.35 * Math.sin(time * 0.31 + i * 2.1)));
    if (!whole) return b.get('t_potneck').add(top, q);
    b.get('t_claypot').add(top, q);
    if (hoist > 0.99) this.hint(b, fx, pot.k, i, top, q, m, dt);
  }

  /** Two children who call the way as long as no friend does. */
  private children(b: Batches, m: Mirror, time: number, dt: number, eye: Vec, me: Vec | undefined): void {
    const cloth = m.pots?.cloths[0];
    const wanted = !!cloth;
    const player = cloth && m.players.get(cloth.who)?.track.p;
    this.kids.forEach((f, i) => {
      const goal = wanted ? CALLERS[i] : FROM[i];
      const [dx, dz] = [goal.x - f.x, goal.z - f.z];
      const far = Math.hypot(dx, dz);
      const there = far < Math.max(0.05, RUNS * dt * 1.1);
      f.out = Math.max(0, Math.min(1, f.out + (wanted || !there ? 1 : -1) * dt * 3));
      if (f.out <= 0) return;
      let [speed, yaw] = [0, f.yaw];
      if (there) {
        Object.assign(f, { x: goal.x, z: goal.z });
        if (player) yaw = Math.atan2(player.x - f.x, player.z - f.z);
      } else {
        const go = Math.min(1, (RUNS * dt) / far);
        Object.assign(f, { x: f.x + dx * go, z: f.z + dz * go });
        [speed, yaw] = [RUNS, Math.atan2(dx, dz)];
      }
      f.yaw += Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw)) * Math.min(1, dt * 11);
      f.step += speed * dt * 3.4;
      const k = KIDS[i];
      const size = k.size * f.out;
      const body = v3(f.x, FAIR.h + 0.62 * size, f.z);
      const r = room(body, eye, me);
      if (r < 0.05) return;
      drawBean(b, { at: v3(body.x, body.y - 0.62 * size * (1 - r), body.z), face: f.yaw, speed, phase: f.step, grounded: true, color: k.color, hat: k.hat, wears: passer(i * 2 + 3), size: size * r, time: time + i * 0.7, emote: there && time < f.calls ? 2 : 0 });
    });
  }
  /** What just happened at the pots. */
  event(e: Extract<WorldEvent, { t: 'whack' | 'pot' | 'call' }>, fx: Fx, m: Mirror): void {
    if (e.t === 'whack') this.swings.set(e.who, { t: this.time, yaw: e.yaw });
    else if (e.t === 'pot') {
      this.broken = { hung: m.pots?.hung ?? -1, i: this.broken.hung === m.pots?.hung ? [...this.broken.i, e.i] : [e.i] };
      this.burst(fx, e.k, e.at, this.swings.get(e.who)?.yaw ?? 0, m);
    } else if (e.who < 0) this.kids[-1 - e.who].calls = this.time + 0.9;
  }

  /** What a friend who looks closely can tell from outside. */
  private hint(b: Batches, fx: Fx, k: PotKind, i: number, top: Vec, q: Quat, m: Mirror, dt: number): void {
    const on = (x: number, y: number, z: number): Vec => {
      const r = rotate(q, v3(x, y, z));
      return v3(top.x + r.x, top.y + r.y, top.z + r.z);
    };
    this.drips[i] -= dt;
    const due = this.drips[i] < 0;
    if (due) this.drips[i] = 0.7 + Math.random() * 1.6;
    const under = on(0, -0.63, 0);
    if (k === 'water') {
      if (m.sky.cover > 0.3) for (const [a, l] of [[0.4, 1], [2.1, 0.7], [4.4, 0.85]] as const) b.get('t_icicle').add(on(Math.cos(a) * 0.08, -0.61, Math.sin(a) * 0.08), q, l);
      else if (due) this.bits.push({ model: 'fx_bubble', p: under, v: v3(0, -0.2, 0), axis: 0, spin: 0, turn: 0, size: 0.045, paint: 9, life: 0.62, hop: 0 });
    } else if (k === 'flour') {
      if (due) fx.add({ p: under, v: v3(0, -0.25, 0), size: 0.05, grow: 0.1, paint: 9, lit: -1, life: 1.1, g: 0.5 });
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

  /** A pot breaks and lets go of what is in it. */
  private burst(fx: Fx, k: PotKind, c: Vec, yaw: number, m: Mirror): void {
    const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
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
      fx.puff(c, 40, 2.1, 9, 0.32, 1.9, -1);
      fx.puff(v3(c.x, c.y - 0.6, c.z), 22, 1.3, 9, 0.36, 2.5, -1);
    } else if (k === 'soot') {
      fx.puff(c, 36, 2, 10, 0.3, 1.8);
      fx.puff(v3(c.x, c.y - 0.6, c.z), 18, 1.2, 10, 0.34, 2.4);
    } else if (k === 'water') {
      if (m.sky.cover > 0.3) toss('c_snow', 22, 0.4, { up: 1.6, hop: 0.2 });
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * 6.28;
        const s = Math.random() * 2.2;
        fx.add({ p: { ...c }, v: v3(Math.cos(a) * s + dx, Math.random() * 2.2, Math.sin(a) * s + dz), size: 0.09 + Math.random() * 0.1, grow: 0.2, lit: 0, life: 0.9, g: 9 });
      }
    } else if (k === 'hen') toss('t_feather', 26, 1.1, { up: 2.6, out: 1.4, sails: true, hop: 0, life: 9 });
  }

  /** How the stick is held: 0 ready, and up to 1 through a swing. */
  stick(m: Mirror, id: number): number | undefined {
    if (!clothOf(m.pots, id)) return undefined;
    const t = this.swings.get(id)?.t;
    if (t === undefined) return 0;
    return Math.min(1, (this.time - t) / SWING);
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
