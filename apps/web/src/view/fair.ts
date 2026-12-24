import type { Mirror } from '@starlight/net';
import { clapAt, COMING, dancerAt, FAIR, fairAt, fairOf, FIRST, OPEN, pairAt, PAIRS, PITCH, qAxis, qMul, qYaw, smoothstep, v3, wind, type Fair, type FairKind, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Batches } from './batches';
import { drawBean, room, sashOf } from './beans';
import { outfit, passer } from './wear';
import type { Fx } from './fx';
import { lampColor, rod } from './town';

const at = (a: number, b: number, y = 0): Vec => {
  const p = fairAt(a, b);
  return v3(p.x, FAIR.h + y, p.z);
};
const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);
/** Turns the X of a model along the long side of the ground, or towards the market. */
const ALONG = FAIR.yaw;
const ACROSS = FAIR.yaw - Math.PI / 2;

/** Flags round the ground, in the order in which people put them up. The side towards the market stays open in the middle. */
const FLAGS = ([[5.6, 9], [-6.4, 9], [12.9, 8.9], [-12.9, 8.9], [12.9, -8.9], [-12.9, -8.9], [4.4, -8.9], [-4.4, -8.9]] as const).map(([a, b]) => at(a, b));
const TALL = 1.36;
/** Strings between their tops, and two across the ground, where lanterns hang among the pennants. */
const STRINGS = ([[0, 2, 0], [1, 3, 0], [2, 4, 0], [3, 5, 0], [4, 6, 0], [5, 7, 0], [6, 7, 0], [0, 6, 1], [1, 7, 1], [0, 1, 1]] as const).map(([p, q, lamps]) => {
  const [a, b] = [FLAGS[p], FLAGS[q]];
  const long = Math.hypot(b.x - a.x, b.z - a.z);
  return { a: v3(a.x, a.y + 3.7 * TALL, a.z), b: v3(b.x, b.y + 3.7 * TALL, b.z), long, sag: 0.35 + long * 0.045, lamps: !!lamps };
});
/** Paints of pennants and lanterns, and of the middle of the flags. */
const PAINTS: Record<FairKind, readonly number[]> = { sap: [8, 4, 2, 9], kite: [7, 3, 9, 6], lantern: [1, 2, 3, 1], ice: [7, 9, 1, 6] };
const FOLK = ['h_cone', 'h_band', 'h_flower', 'h_cap', 'h_cone', 'h_leaf', 'h_wool', 'h_flower'] as const;

/** Every pair has a colour of its own, so that one sees which two belong together. */
const ENDS = [1, 3, 5, 7, 8, 2] as const;

/** What the page knows about its own dance: pairs in a row, and until when to show it, by the clock of the page, ms. */
export const steps = { n: 0, until: 0 };

/** The festival ground: flags and pennants, and the people who clap the poles. */
export class FairView {
  /** How far each of the clappers has come to its place, 0..1. */
  private readonly here = Array.from({ length: PAIRS * 2 }, () => 0);
  private song = 0;

  /** Somebody danced through a pair, or was caught. */
  event(fx: Fx, e: { at: Vec; who: number; n: number }, you: number): void {
    if (e.who === you) Object.assign(steps, { n: e.n, until: performance.now() + (e.n ? 4000 : 1500) });
    if (!e.n) fx.puff(e.at, 12, 2.6, 0, 0.09, 0.6);
    else fx.sparks(v3(e.at.x, e.at.y + 0.25, e.at.z), Math.min(16, 3 + e.n), 1.6, 1 + (e.n % 8), 0.5, 2);
  }

  draw(b: Batches, m: Mirror, dt: number, time: number, night: number, eye: Vec, me: Vec | undefined, spots: LampSpot[]): void {
    const far = Math.hypot(eye.x - FAIR.x, eye.z - FAIR.z);
    if (far > 230) return;
    const fair = fairOf(m.shown, m.town?.wish);
    if (fair) this.dress(b, fair, m, time, night, spots);
    if (far < 120) this.poles(b, m, fair, dt, time, eye, me);
  }

  private dress(b: Batches, fair: Fair, m: Mirror, time: number, night: number, spots: LampSpot[]): void {
    const paints = PAINTS[fair.kind];
    const all = FLAGS.length + STRINGS.length;
    /** How far thing number `i` is put up: one after the other. */
    const up = (i: number): number => smoothstep(0, 1, fair.up * (all + 1) - i);
    FLAGS.forEach((p, i) => {
      const k = up(i);
      if (k <= 0) return;
      const w = wind(p.x, p.y + 5, p.z, m.shown, m.sky);
      // It turns with the wind, and flutters about that.
      const yaw = Math.atan2(-w.z, w.x) + 0.12 * Math.sin(time * 0.8 + i * 1.9);
      b.get('t_fairflag').add(p, qMul(qAxis(X, (1 - k) * 1.35), qYaw(yaw)), TALL, TALL * (0.3 + 0.7 * k), TALL, paints[i % paints.length]);
    });
    STRINGS.forEach((s, i) => {
      const k = up(FLAGS.length + i);
      if (k <= 0) return;
      const n = Math.round(s.long / 0.62);
      const lit = fair.on || fair.up >= 1 ? smoothstep(0.12, 0.5, night) : 0;
      const spot = (u: number): Vec => {
        const swing = Math.sin(time * 0.9 + i + u * 3) * 0.05 * (1 + m.sky.gale * 3) * Math.sin(Math.PI * u);
        return v3(s.a.x + (s.b.x - s.a.x) * u + swing, s.a.y + (s.b.y - s.a.y) * u - 4 * s.sag * u * (1 - u) * (2 - k), s.a.z + (s.b.z - s.a.z) * u + swing);
      };
      const parts = Math.ceil(s.long / 1.6);
      for (let j = 0; j < parts; j++) rod(b, spot(j / parts), spot((j + 1) / parts), 0.011, 10, 0);
      const yaw = Math.atan2(-(s.b.z - s.a.z), s.b.x - s.a.x);
      for (let j = 1; j < n; j++) {
        const p = spot(j / n);
        if (s.lamps && j % 4 === 2) {
          const paint = paints[(j >> 2) % paints.length] === 9 ? 3 : paints[(j >> 2) % paints.length];
          const size = 0.62 * k;
          b.get(j % 8 === 2 ? 't_lantern' : 't_lantern3').add(v3(p.x, p.y - 0.03, p.z), qMul(qAxis(X, Math.sin(time * 1.2 + j) * 0.08), qAxis(Z, Math.cos(time + j * 1.7) * 0.08)), size, size, size, paint, 0.05 + lit * (0.95 + 0.05 * Math.sin(time * 8 + j)));
          if (lit > 0.05) spots.push({ x: p.x, y: p.y - 0.25, z: p.z, k: 1.9 * lit * k, c: lampColor(paint), r: 12, halo: 0.8, up: 0.2 });
        } else {
          // The gale lifts them, a breeze only plays with them.
          const blow = 0.18 * Math.sin(time * 2.3 + j * 1.3 + i) + m.sky.gale * (0.7 + 0.3 * Math.sin(time * 7 + j));
          b.get('t_pennant').add(v3(p.x - Math.cos(yaw) * 0.12, p.y - 0.01, p.z + Math.sin(yaw) * 0.12), qMul(qYaw(yaw), qAxis(X, blow)), k, k, k, paints[j % paints.length]);
        }
      }
    });
  }

  /** The poles lie there all the time; people come running when somebody wants to dance. */
  private poles(b: Batches, m: Mirror, fair: Fair | undefined, dt: number, time: number, eye: Vec, me: Vec | undefined): void {
    const on = m.town?.sap;
    if (on !== undefined) this.song = on;
    const s = m.shown - this.song;
    const c = clapAt(on === undefined ? -1 : s);
    // Twice on the ground, with a hop in between, then together.
    const beat = c.u * 3;
    const lift = c.n < 0 ? 0 : beat < 1 ? 0.08 * Math.sin(Math.PI * beat) : beat < 1.9 ? 0.1 * Math.sin((Math.PI * (beat - 1)) / 1.9) : 0.1 * Math.sin((Math.PI * (beat - 1)) / 2);
    for (const side of [-1, 1]) {
      b.get('t_sapbeam').add(at(FIRST + ((PAIRS - 1) / 2) * PITCH, side * 1.74), qYaw(ALONG));
      b.get('t_sapmat').add(at(FIRST + (side < 0 ? -1.42 : (PAIRS - 1) * PITCH + 1.42), 0), qYaw(ALONG));
    }
    for (let i = 0; i < PAIRS; i++) {
      const mid = pairAt(i);
      for (const side of [-1, 1]) {
        const [seatA, seatB] = [i * 2, i * 2 + 1];
        const held = Math.min(this.here[seatA], this.here[seatB]) > 0.98 ? 1 : 0;
        const off = side * (held ? c.gap : OPEN);
        // The whole row rings: a pole just after the clap still trembles.
        const shiver = held && c.u > 0.667 && c.u < 0.8 ? Math.sin(time * 90) * 0.006 : 0;
        b.get('t_sapole').add(v3(mid.x + 0.8 * off, FAIR.h + 0.195 + lift * held + shiver, mid.z - 0.6 * off), qYaw(ACROSS), 1, 1, 1, ENDS[i]);
      }
      for (const side of [-1, 1]) {
        const no = i * 2 + (side > 0 ? 1 : 0);
        const want = on === undefined || s < -COMING - 1 ? 0 : 1;
        // The nearest sit down first.
        const pace = 1 / (1.25 + i * 0.13);
        const was = this.here[no];
        this.here[no] = Math.max(0, Math.min(1, was + (want ? 1 : -0.8) * dt * pace));
        const k = this.here[no];
        if (k <= 0) continue;
        const [a1, b1] = [FIRST + i * PITCH, side * 2.44];
        // They come along behind the rows from the open middle of the ground.
        const run = 1 - k;
        const p = at(a1 + run * (12 - i * 1.1), b1 + side * Math.min(0.9, run * 5));
        const sits = k >= 0.999;
        const size = (0.86 + 0.06 * ((no * 5) % 4)) * Math.min(1, k * 6);
        const body = v3(p.x, p.y + (sits ? 0.44 : 0.62) * size, p.z);
        const r = room(body, eye, me);
        if (r < 0.05) continue;
        const inward = side > 0 ? ACROSS + Math.PI * 1.5 : ACROSS + Math.PI / 2;
        const face = sits ? inward : ALONG + (want ? -Math.PI / 2 : Math.PI / 2);
        const cold = m.sky.season[3] > 0.5;
        drawBean(b, {
          at: v3(body.x, body.y - 0.62 * size * (1 - r), body.z), face, speed: sits ? 0 : 4.5, phase: time * 13 + no, grounded: true, seated: sits, color: 1 + ((no * 4) % 9), hat: m.sky.rain > 0.2 ? 'h_leaf' : cold ? 'h_wool' : FOLK[no % FOLK.length], wears: outfit(passer(no * 2), no, m.sky.rain > 0.2, cold), rests: sits,
          size: size * r, time: time + no * 0.7, clap: sits && c.n >= 0 ? { apart: c.gap, up: lift } : sits ? { apart: OPEN, up: 0 } : undefined,
        });
      }
    }
    if (on === undefined || s < -0.3) return;
    // One of them shows how it is done, two while the festival is on.
    const party = !!fair?.on && fair.kind === 'sap';
    for (let no = 0; no < (party ? 2 : 1); no++) {
      const d = dancerAt(s, no);
      const size = no ? 0.84 : 0.96;
      const body = v3(d.p.x, d.p.y + 0.62 * size + d.hop, d.p.z);
      const r = room(body, eye, me);
      if (r < 0.05) continue;
      drawBean(b, { at: body, face: d.yaw, speed: 0.6, phase: c.n * Math.PI + c.u * 5, grounded: d.hop < 0.03, color: no ? 8 : 4, hat: no ? 'h_flower' : 'h_band', sash: sashOf(no ? 8 : 4), emote: 0, time, size: size * r, vy: 0 });
    }
  }
}
