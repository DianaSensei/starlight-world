import type { Mirror } from '@starlight/net';
import { addScaled, dist, drift, fairOn, marchOf, qAxis, qMul, qYaw, rotate, smoothstep, tapping, v3, walkerAt, WALKERS, wind, type Quat, type Terrain, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import { aim } from './aim';
import type { Batches } from './batches';
import { drawBean, room } from './beans';
import { outfit, passer } from './wear';
import type { Fx } from './fx';
import { lampColor } from './town';

/** Lanterns by kind: the star sits on top of its stick, the others hang from the tip. How far below the candle is, m. */
const KINDS = [{ model: 't_starlamp', hangs: 0 }, { model: 't_carplamp', hangs: 0.2 }, { model: 't_harelamp', hangs: 0.27 }] as const;
/** Kind and paint of what the children carry; the first has the drum. */
const CARRIED = [[0, 0], [0, 1], [1, 6], [0, 3], [2, 9], [0, 4], [1, 1], [0, 8], [2, 3]] as const;
const HATS = ['h_band', undefined, 'h_flower', undefined, 'h_cap', 'h_flower', undefined, 'h_cone', undefined] as const;
/** Paints that look good with a candle behind them, for players by the colour of their body. */
const GLOWS = [3, 1, 2, 3, 4, 5, 6, 7, 8, 3, 1] as const;
const X = v3(1, 0, 0);
/** A light lands on the water after so long, s, and is lost from sight this far out from the festival ground, m. */
const LANDS = 1.7;
const FAINT = 62;
const GONE = 78;
/** From the ground a lantern is seen this far, m. */
const SEEN = 170;

/** What hangs on a string swings: how far off the plumb line, and how fast. */
interface Swing {
  x: number;
  z: number;
  vx: number;
  vz: number;
  at: Vec;
  go: Vec;
  /** The flame as it is shown, 0..1. */
  fire: number;
  /** When it was drawn last. */
  time: number;
}
interface Light extends Vec {
  from: Vec;
  t: number;
  no: number;
}

/** The lantern walk of the autumn festival: children with their lanterns, those in the hands of players, and the lights on the sea. */
export class MarchView {
  private readonly swings = new Map<number, Swing>();
  private lights: Light[] = [];
  private shown = 0;
  private no = 0;
  /** What the frame needs once more when the players are drawn. */
  private now: { b: Batches; m: Mirror; fx: Fx; time: number; dt: number; dark: number; spots: LampSpot[] } | undefined;

  constructor(private readonly terrain: Terrain) {}

  /** A candle was lit or went out, or a light is set on the water. */
  event(fx: Fx, e: { t: 'lamp'; at: Vec; who: number; k: number } | { t: 'float'; at: Vec; to: Vec; who: number }): void {
    if (e.t === 'float') {
      this.lights.push({ ...e.to, from: { ...e.at }, t: this.shown, no: ++this.no });
      return;
    }
    const s = this.swings.get(e.who);
    const at = s && dist(s.at, e.at) < 3 ? v3(s.at.x, s.at.y, s.at.z) : v3(e.at.x, e.at.y + 0.7, e.at.z);
    if (e.k) return fx.sparks(at, 9, 0.7, 3, 0.6, -0.4, 0.05);
    // The wick smokes on for a moment.
    for (let i = 0; i < 9; i++) fx.add({ p: v3(at.x, at.y + i * 0.02, at.z), v: v3((Math.random() - 0.5) * 0.25, 0.45 + i * 0.07, (Math.random() - 0.5) * 0.25), size: 0.035 + i * 0.006, grow: 0.09, paint: 9, lit: 0.8, life: 0.9 + i * 0.12, g: -0.25, drag: 0.8 });
  }

  draw(b: Batches, fx: Fx, m: Mirror, eye: Vec, me: Vec | undefined, time: number, dt: number, night: number, spots: LampSpot[]): void {
    const dark = 0.25 + 0.75 * smoothstep(0.08, 0.5, night);
    this.now = { b, m, fx, time, dt, dark, spots };
    const past = m.shown - this.shown;
    this.shown = m.shown;
    this.sail(b, m, past, time, dark, spots, eye);
    const march = marchOf(m.shown, m.town?.wish);
    if (!march) return;
    for (let i = 0; i < WALKERS; i++) {
      const w = walkerAt(march, i);
      if (w.here <= 0.01 || Math.hypot(w.x - eye.x, w.z - eye.z) > SEEN) continue;
      const size = (0.7 + 0.05 * ((i * 3) % 4)) * w.here;
      // They look round at whoever walks beside them.
      const body = v3(w.x, this.terrain.at(w.x, w.z) + 0.62 * size, w.z);
      const r = room(body, eye, me);
      if (r < 0.05) continue;
      const [kind, paint] = CARRIED[i];
      const s = size * r;
      const at = v3(body.x, body.y - 0.62 * size * (1 - r), body.z);
      const glad = march.phase === 'shore' && !w.lamp && i > 0;
      const drums = i === 0 && march.phase !== 'ready' && march.phase !== 'shore';
      if (!i) b.get('t_kiddrum').add(addScaled(v3(at.x, at.y - 0.2 * s, at.z), v3(Math.sin(w.yaw), 0, Math.cos(w.yaw)), 0.44 * s), qMul(qYaw(w.yaw), qAxis(X, 0.18)), s);
      drawBean(b, {
        at, face: w.yaw, speed: w.speed, phase: (march.s - i) * 5.1, grounded: true, color: 1 + ((i * 5 + 1) % 9), hat: m.sky.rain > 0.2 ? 'h_leaf' : HATS[i], wears: outfit(passer(i + 1), i, m.sky.rain > 0.2, m.sky.season[3] > 0.5), time: time + i * 1.7, size: s, emote: glad ? 2 : 0,
        taps: i ? undefined : drums ? [tapping(march.t, 0), tapping(march.t, 1)] : [0.5, 0.5],
        holds: w.lamp ? (hand, turn) => this.hold(-1 - i, kind, paint, hand, qMul(turn, qYaw(i % 2 ? 0.5 : -0.7)), 1, s) : undefined,
      });
    }
  }

  /** The lantern of a player, `burns` as it comes over the line. */
  carry(p: { id: number; color: number; lamp: number }, hand: Vec, turn: Quat): void {
    // Out to the right, where the body does not hide it from whoever looks over the shoulder.
    this.hold(p.id, p.id % KINDS.length, GLOWS[p.color % GLOWS.length], hand, qMul(turn, qYaw(-0.85)), p.lamp === 3 ? 1 : p.lamp === 2 ? 0.42 : 0, 1);
  }
  /** One's own, seen from the inside: held out to the right, clear of the middle of the view. */
  own(p: { id: number; color: number; lamp: number }, eye: Vec, yaw: number): void {
    const turn = qYaw(yaw);
    this.carry(p, add(eye, rotate(turn, v3(-0.5, -0.62, 1.05))), turn);
  }

  private hold(id: number, kind: number, paint: number, hand: Vec, turn: Quat, fire: number, s: number): void {
    const { b, m, time, dt, dark, spots } = this.now!;
    const { model, hangs } = KINDS[kind];
    const lean = qMul(turn, qAxis(X, hangs ? 0.66 : 0.36));
    const long = (hangs ? 0.84 : 0.42) * s;
    b.get('t_lampstick').add(hand, lean, s, long, s);
    const tip = addScaled(hand, rotate(lean, v3(0, 1, 0)), long + (hangs ? 0 : 0.27 * s));
    let w = this.swings.get(id);
    if (!w || time - w.time > 0.5 || dist(w.at, tip) > 3) this.swings.set(id, (w = { x: 0, z: 0, vx: 0, vz: 0, at: tip, go: v3(), fire, time }));
    this.swing(w, tip, wind(tip.x, tip.y, tip.z, m.shown, m.sky), time, dt);
    w.fire += (fire - w.fire) * Math.min(1, dt * 6);
    // A weak flame ducks and jumps.
    const wild = 0.05 + 0.6 * smoothstep(0.75, 0.3, w.fire);
    const flame = w.fire * (1 - wild * (0.5 + 0.5 * Math.sin(time * 13 + id * 2.1) * Math.sin(time * 21.7 + id)));
    const l = Math.hypot(w.x, 1, w.z);
    const q = hangs ? qMul(aim(v3(-w.x / l, 1 / l, -w.z / l)), turn) : qMul(lean, qAxis(X, -0.36));
    b.get(model).add(tip, q, s, s, s, paint, 0.04 + 1.5 * flame);
    if (flame < 0.03) return;
    const at = hangs ? addScaled(tip, rotate(q, v3(0, -1, 0)), hangs * s) : tip;
    spots.push({ x: at.x, y: at.y, z: at.z, k: 1.5 * flame * dark * s, c: lampColor(paint), r: 7.5 * (0.6 + 0.4 * w.fire), halo: 0.75 * flame * dark * s, up: 0 });
  }
  /** A weight on a string: the hand drags it along, air pushes it. */
  private swing(w: Swing, tip: Vec, air: { x: number; z: number }, time: number, dt: number): void {
    w.time = time;
    if (dt <= 0) return;
    const go = v3((tip.x - w.at.x) / dt, 0, (tip.z - w.at.z) / dt);
    const k = Math.min(1, dt * 14);
    const next = v3(w.go.x + (go.x - w.go.x) * k, 0, w.go.z + (go.z - w.go.z) * k);
    const part = Math.min(dt, 0.05);
    for (const a of ['x', 'z'] as const) {
      const v = a === 'x' ? 'vx' : 'vz';
      const pull = Math.max(-26, Math.min(26, (next[a] - w.go[a]) / dt)) * 1.6 - (air[a] - next[a]) * 0.9;
      w[v] += (-32 * w[a] - 3.4 * w[v] - pull) * part;
      w[a] = Math.max(-0.8, Math.min(0.8, w[a] + w[v] * part));
    }
    w.go = next;
    w.at = tip;
  }

  /** Lights on the water: they glide down from the hand, then the land breeze has them. */
  private sail(b: Batches, m: Mirror, past: number, time: number, dark: number, spots: LampSpot[], eye: Vec): void {
    if (Math.abs(past) > 5) this.lights = [];
    this.lights = this.lights.filter((f) => {
      const age = m.shown - f.t;
      let [p, k] = [v3(f.x, 0, f.z), 1];
      if (age < LANDS) {
        const u = age / LANDS;
        const e = u * u * (3 - 2 * u);
        p = v3(f.from.x + (f.x - f.from.x) * e, f.from.y * (1 - e * e) + 0.35 * Math.sin(Math.PI * u), f.from.z + (f.z - f.from.z) * e);
      } else {
        drift(f, m.shown, m.sky, Math.max(0, past));
        const out = -fairOn(f.x, f.z).b;
        if (out > GONE || age > 420 || this.terrain.at(f.x, f.z) > 0) return false;
        k = 1 - smoothstep(FAINT, GONE, out);
        p = v3(f.x, 0.035 + 0.02 * Math.sin(time * 1.3 + f.no), f.z);
      }
      if (Math.hypot(p.x - eye.x, p.z - eye.z) > 220) return true;
      const s = 1.5 * k;
      const rock = 0.06 * Math.sin(time * 1.1 + f.no * 1.9);
      const flick = 1 - 0.12 * (0.5 + 0.5 * Math.sin(time * 11 + f.no * 3) * Math.sin(time * 17 + f.no));
      b.get('t_lotuslamp').add(p, qMul(qAxis(X, rock), qYaw(f.no + time * 0.13)), s, s, s, 0, 0.25 + 1.25 * flick * k);
      spots.push({ x: p.x, y: p.y + 0.3, z: p.z, k: 1.15 * flick * k * dark, c: [1, 0.56, 0.34], r: 5, halo: 0.85 * k * dark });
      return true;
    });
  }
}
const add = (a: Vec, d: Vec): Vec => v3(a.x + d.x, a.y + d.y, a.z + d.z);
