import type { Mirror } from '@starlight/net';
import { add, addScaled, carpAt, clamp, dragonAt, FRONT, heading, LEAP, LONG, pearlAt, qAxis, qMul, qYaw, REAR, rotate, SEAT, sinceRoar, smoothstep, spine, v3, type Flight, type Quat, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Ripples } from '../gfx/ripple';
import type { Batches } from './batches';
import type { Fx } from './fx';

const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
/** Where the head is joined to the body and the tuft to the tail, metres behind the nose; two pairs of legs. */
const NECK = 1.45;
const TUFT = LONG - 1.15;
const LEGS = [4.1, 9.3];
/** From one piece of the body to the next, m. */
const EVERY = 0.47;
/** Joints on the head: the jaw, and a whisker on each side. */
const JAW = v3(0, -0.12, 0.42);
const WHISKER = v3(0.2, 0.08, 1.24);
const HIP = v3(0.3, -0.15, 0);
/** It looks at whoever is this near while it rests, m. */
const SEES = 16;
/** Sparks and spray are drawn up to here, m. */
const NEAR = 150;

/** How thick it is there: a slender neck, a full back, a long thin tail. */
const thick = (back: number): number => (0.84 + 0.18 * smoothstep(NECK, 4, back)) * (1 - 0.74 * smoothstep(REAR - 1.6, TUFT + 0.6, back));
const facing = (d: Vec): Quat => qMul(qYaw(Math.atan2(d.x, d.z)), qAxis(X, -Math.asin(clamp(d.y, -1, 1))));
const some = (k: number): number => (Math.random() - 0.5) * k;

/** The dragon that was a carp: strung along its way through the air piece by piece, so it winds like a snake. */
export class DragonView {
  private yaw = 0;
  private pitch = 0;
  private was = 0;
  private fell = false;
  /** The golden carp is not in its pond. */
  away = false;
  private mid: Vec | null = null;

  /** It rests or flies low close by: a reason to cheer. */
  greets(p: { x: number; z: number }): boolean {
    return !!this.mid && this.mid.y < 16 && Math.hypot(this.mid.x - p.x, this.mid.z - p.z) < 32;
  }

  draw(b: Batches, fx: Fx, m: Mirror, eye: Vec, time: number, dt: number, night: number, spots: LampSpot[], wake: Ripples | null): void {
    const t0 = m.town?.dragon;
    this.away = t0 !== undefined && m.shown > t0 - LEAP;
    this.mid = null;
    if (t0 === undefined) return;
    this.carp(b, fx, t0, m.shown, dt, night, spots);
    const f = dragonAt(t0, m.shown);
    if (!f) return;
    const { s, end } = f;
    const rest = 1 - smoothstep(0.3, 3.5, f.speed);
    const since = sinceRoar(t0, m.shown, m.town?.answer);
    const roar = smoothstep(2.6, 1.6, since) * smoothstep(0, 0.35, since);
    const mates = [...m.players.values()].filter((p) => p.flies).map((p) => p.track.p);
    const at = (back: number): Vec => spine(s - back, end);
    this.mid = at(LONG / 2);
    const way = (back: number): Quat => facing(heading(s - back, end));
    const lit = 1 + 0.9 * night;
    for (let back = NECK - 0.25; back < TUFT; back += EVERY * Math.max(0.45, thick(back))) {
      const p = at(back);
      if (p.y < -5) continue;
      const q = way(back);
      const k = thick(back);
      const wide = k * (1 + 0.025 * Math.sin(time * 1.7 - back * 0.5));
      b.get('dragon').add(p, q, wide, wide, k, 0, lit);
      if (back > NECK + 0.8 && !mates.some((o) => Math.hypot(o.x - p.x, o.y - SEAT - p.y, o.z - p.z) < 0.62)) b.get('dragon.crest').add(p, qMul(q, qAxis(Z, 0.12 * Math.sin(time * 3 - back))), k, k * (1 + 0.12 * Math.sin(time * 4.3 - back * 1.3)), k, 0, lit);
      if (Math.abs(p.y) < 1.3) wake?.box(p, q, 0.4, 0.4, 0.3, 0.12);
    }
    LEGS.forEach((back, i) => {
      const p = at(back);
      if (p.y < -5) return;
      const q = way(back);
      for (const k of [1, -1]) {
        // In the air it paddles a little; at rest it lays its paws out in front.
        const swing = (0.2 + 0.2 * Math.sin(time * 2.1 + i * 2 + k)) * (1 - rest) - 0.85 * rest;
        b.get('dragon.leg').add(add(p, rotate(q, v3(HIP.x * k, HIP.y, 0))), qMul(q, qAxis(X, swing)), k, 1, 1, 0, lit);
      }
    });
    const tail = at(TUFT);
    if (tail.y > -5) b.get('dragon.tail').add(tail, qMul(way(TUFT), qMul(qAxis(Y, 0.3 * Math.sin(time * 1.6)), qAxis(X, 0.16 * Math.sin(time * 1.1)))), 1, 1, 1, 0, lit);
    const gem = m.town?.gem ? undefined : pearlAt(f, m.shown);
    this.head(b, m, f, at(NECK), gem, rest, roar, time, dt, lit);
    if (gem && gem.y > -1) {
      b.get('dragon.pearl').add(gem, qMul(qYaw(time * 1.3), qAxis(X, 0.3 * Math.sin(time * 1.9))), 1 + 0.05 * Math.sin(time * 3.7), undefined, undefined, 0, 1 + night);
      spots.push({ x: gem.x, y: gem.y, z: gem.z, k: 1.2 + 1.6 * night, c: [0.6, 0.86, 1], r: 10, halo: 0.5 + 1.3 * night });
    }
    if (night > 0.1) for (const back of [0.4, 5.5, 10]) {
      const p = at(back);
      if (p.y > 0) spots.push({ x: p.x, y: p.y + 0.2, z: p.z, k: 2 * night, c: [1, 0.66, 0.26], r: 11, halo: back < 1 ? 0.9 * night : 0 });
    }
    this.trail(fx, eye, f, at, way, roar, dt);
  }

  private head(b: Batches, m: Mirror, f: Flight, neck: Vec, gem: Vec | undefined, rest: number, roar: number, time: number, dt: number, lit: number): void {
    if (neck.y < -5) return;
    const base = heading(f.s - NECK + 0.6, f.end);
    let to = gem && rest < 0.5 ? gem : undefined;
    let best = rest > 0.5 ? SEES : 0;
    for (const o of m.players.values()) {
      const d = Math.hypot(o.track.p.x - neck.x, o.track.p.y - neck.y, o.track.p.z - neck.z);
      if (o.flies || d > best) continue;
      [best, to] = [d, o.track.p];
    }
    // A bell calls: it turns its head there and roars.
    const bell = m.town?.answer;
    const heeds = !!bell && Math.abs(m.shown - bell.time - 1) < 2;
    if (heeds) to = bell.at;
    let [yaw, pitch] = [0.25 * Math.sin(time * 0.37) * rest, 0.08 * Math.sin(time * 0.9) * rest];
    if (to) {
      const [dx, dy, dz] = [to.x - neck.x, to.y - neck.y, to.z - neck.z];
      const a = Math.atan2(dx, dz) - Math.atan2(base.x, base.z);
      const turn = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(turn) < 2.1) {
        const most = rest > 0.5 || heeds ? 0.85 : 0.35;
        yaw = clamp(turn, -most, most);
        pitch = clamp(-Math.atan2(dy, Math.hypot(dx, dz)) + Math.asin(base.y), -0.4, 0.35);
      }
    }
    const k = Math.min(1, dt * 2.2);
    this.yaw += (yaw - this.yaw) * k;
    this.pitch += (pitch - this.pitch) * k;
    const q = qMul(facing(base), qMul(qAxis(Y, this.yaw), qAxis(X, this.pitch - 0.28 * roar + 0.03 * Math.sin(time * 1.3))));
    const on = (o: Vec): Vec => add(neck, rotate(q, o));
    b.get('dragon.head').add(neck, q, 1, 1, 1, 0, lit);
    b.get('dragon.jaw').add(on(JAW), qMul(q, qAxis(X, 0.1 + 0.05 * Math.sin(time * 1.7) + 0.5 * roar)), 1, 1, 1, 0, lit);
    for (const side of [1, -1]) {
      const wave = qMul(qAxis(Y, side * (0.12 + 0.2 * Math.sin(time * 1.9 + side))), qAxis(Z, side * 0.24 * Math.sin(time * 1.4 + 1.2 * side)));
      b.get('dragon.whisker').add(on(v3(WHISKER.x * side, WHISKER.y, WHISKER.z)), qMul(q, wave), side, 1, 1, 0, lit);
    }
  }

  /** Down the rill and over the edge, gold all the way. */
  private carp(b: Batches, fx: Fx, t0: number, now: number, dt: number, night: number, spots: LampSpot[]): void {
    const c = carpAt(t0, now);
    if (!c) {
      // Where it went in, the sea lights up.
      if (this.fell && now - t0 < 3) this.fountain(fx, v3(this.last.x, 0, this.last.z), 0.7);
      this.fell = false;
      return;
    }
    this.fell = true;
    this.last = c.p;
    const wag = Math.sin(now * 15);
    const q = qMul(facing(c.way), qAxis(Y, 0.16 * wag));
    const size = 1.15;
    b.get('carp').add(c.p, q, size, size, size, 0, 1.5 + night);
    b.get('carp.tail').add(add(c.p, rotate(q, v3(0, 0, -0.38 * size))), qMul(q, qAxis(Y, -0.6 * wag)), size, size, size, 0, 1.5 + night);
    spots.push({ x: c.p.x, y: c.p.y, z: c.p.z, k: 2.4, c: [1, 0.72, 0.3], r: 9, halo: 0.8 + night });
    if (Math.random() < dt * 60) fx.add({ model: 'fx_spark', p: v3(c.p.x + some(0.4), c.p.y + some(0.4), c.p.z + some(0.4)), v: v3(some(0.8), 0.4, some(0.8)), size: 0.07, paint: 3, lit: 4, life: 1.1, g: 0.6 });
    if (Math.abs(c.p.y - 46) < 0.5 && Math.random() < dt * 40) fx.add({ p: { ...c.p }, v: v3(some(2), 1.5 + Math.random() * 1.5, some(2)), size: 0.06, paint: 9, g: 9, life: 0.5, drag: 0.5 });
  }
  private last = v3();

  /** The sea thrown up as something large breaks through. */
  private fountain(fx: Fx, at: Vec, k: number): void {
    for (let i = 0; i < 210 * k; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.6 + Math.random() * 3.4;
      const from = v3(at.x + Math.cos(a) * 0.7, 0.1, at.z + Math.sin(a) * 0.7);
      const v = v3(Math.cos(a) * r, (4 + Math.random() * 9) * k, Math.sin(a) * r);
      if (i % 5) fx.add({ model: 'fx_spark', p: from, v, size: 0.05 + Math.random() * 0.09, paint: 9, lit: 1.1, life: 1.2 + Math.random() * 0.8, g: 9.5, drag: 0.3 });
      else fx.add({ p: from, v, size: 0.16 + Math.random() * 0.2, grow: 0.5, paint: 9, lit: 0, life: 0.9 + Math.random() * 0.8, g: 8, drag: 0.9 });
    }
    fx.sparks(v3(at.x, 0.6, at.z), Math.round(60 * k), 7, 3, 1.6, 4, 0.1);
    fx.flashes.push({ p: v3(at.x, 1.5, at.z), k: 3 * k });
  }

  /** Gold that drifts off its scales, wisps of cloud at its feet, and spray where it comes through the sea or skims it. */
  private trail(fx: Fx, eye: Vec, f: Flight, at: (back: number) => Vec, way: (back: number) => Quat, roar: number, dt: number): void {
    const nose = at(0);
    if (this.was < 0 && nose.y >= 0) this.fountain(fx, v3(nose.x, 0, nose.z), 1);
    this.was = nose.y;
    const mid = at(LONG / 2);
    const far = Math.hypot(mid.x - eye.x, mid.y - eye.y, mid.z - eye.z);
    if (far > NEAR) return;
    const go = Math.min(1, f.speed / 8);
    const many = dt * (6 + 34 * go);
    for (let n = Math.floor(many + Math.random()); n > 0; n--) {
      const back = FRONT + Math.random() * (LONG - FRONT);
      const p = at(back);
      const a = Math.random() * Math.PI * 2;
      const r = 0.5 * thick(back);
      if (p.y > 0.2) fx.add({ model: 'fx_spark', p: v3(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, p.z + some(0.5)), v: v3(Math.cos(a) * 0.5 + some(0.4), 0.2 + some(0.5), some(0.8)), size: 0.035 + Math.random() * 0.05, paint: Math.random() < 0.8 ? 3 : 2, lit: 4, life: 1.2 + Math.random() * 1.4, g: 0.35, drag: 0.8 });
    }
    if (far < 60 && Math.random() < dt * 14 * go) {
      const back = LEGS[Math.random() < 0.5 ? 0 : 1];
      const side = Math.random() < 0.5 ? 1 : -1;
      const p = add(at(back), rotate(way(back), v3(0.6 * side, -0.9, 0.1)));
      if (p.y > 1.5) fx.add({ p, v: v3(some(0.5), -0.1, some(0.5)), size: 0.16 + Math.random() * 0.14, grow: 0.34, paint: 9, lit: 0, life: 0.9 + Math.random() * 0.5, drag: 1 });
    }
    for (let back = 0.6; back < TUFT; back += 1.4) {
      const p = at(back);
      if (Math.abs(p.y) > 1.15 || Math.random() > dt * (Math.abs(p.y) < 0.5 ? 40 : 9)) continue;
      fx.add({ p: v3(p.x + some(0.9), 0.06, p.z + some(0.9)), v: v3(some(2.2), 1.4 + Math.random() * 2.4, some(2.2)), size: 0.08 + Math.random() * 0.08, grow: 0.16, paint: 9, lit: 0, life: 0.7, g: 8, drag: 0.6 });
    }
    // A roar blows gold out of its mouth.
    if (roar > 0.4) {
      const d = heading(f.s, f.end);
      const p = addScaled(add(at(NECK), v3(0, 0.1, 0)), d, 1.3);
      for (let n = 0; n < 3; n++) if (Math.random() < dt * 50) fx.add({ model: 'fx_spark', p: v3(p.x, p.y, p.z), v: v3(d.x * (f.speed + 5) + some(3), d.y * (f.speed + 5) + 0.6 + some(2.4), d.z * (f.speed + 5) + some(3)), size: 0.05 + Math.random() * 0.06, paint: Math.random() < 0.7 ? 3 : 2, lit: 4, life: 0.7 + Math.random() * 0.6, g: 0.8, drag: 1.6 });
    }
  }
}
