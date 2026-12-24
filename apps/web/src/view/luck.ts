import type { Mirror } from '@starlight/net';
import { FAIR, luckAt, qAxis, qMul, qYaw, STALLS, v3, wind, type Luck, type Quat, type Vec, type WorldEvent } from '@starlight/sim';
import type { Batches } from './batches';
import type { Fx } from './fx';
import { rod } from './town';

/** The foot of a rod: so far before its stall and to the side, m. */
const FOOT = [1.42, 1.1] as const;
/** The cord goes from the middle of the lettuce up to its knot, and from there to the tip of the rod, m. */
const KNOT = 0.36;
const CORD = 0.3;
/** Pieces of the string of crackers, how long each is, and how far along the rod they hang, m. */
const PIECES = 5;
const PIECE = 0.2;
const ALONG = 0.52;
/** A string burns so long, s. When the whole market has been eaten, every stall lights another one, one after the other. */
export const BURNS = 2.6;
const AGAIN = [1.3, 0.35] as const;
const SEEN = 110;
const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);

/** When the strings of a stall begin to burn, in world time. */
export function lights(luck: readonly Luck[], n: number): number[] {
  const { t } = luck[n];
  if (!t) return [];
  const last = Math.max(...luck.map((x) => x.t));
  return luck.every((x) => x.t) ? [t, last + AGAIN[0] + n * AGAIN[1]] : [t];
}
/** How much of the string at a stall is left, 0..1, and whether it burns. */
export function stringAt(luck: readonly Luck[], n: number, now: number): { left: number; burns: boolean } {
  const [first, second] = lights(luck, n);
  if (first === undefined || now < first) return { left: 1, burns: false };
  // The second string is hung up once the first is gone.
  const from = second !== undefined && now >= Math.max(first + BURNS + 0.3, second - 1) ? Math.max(second, first + BURNS + 0.6) : first;
  const u = (now - from) / BURNS;
  return { left: u < 0 ? 1 : Math.max(0, 1 - u), burns: u >= 0 && u < 1 };
}
/** The rod of a stall: its foot, its tip, and where the string of crackers hangs from it. */
export function rodAt(l: Pick<Luck, 's' | 'up'>): { foot: Vec; tip: Vec; hook: Vec } {
  const b = STALLS[l.s];
  const at = luckAt(l);
  const side = l.s % 2 ? 1 : -1;
  const [fx, fz] = [Math.sin(b.yaw), Math.cos(b.yaw)];
  const foot = v3(b.x + fx * FOOT[0] + fz * FOOT[1] * side, b.y, b.z + fz * FOOT[0] - fx * FOOT[1] * side);
  const tip = v3(at.x, at.y + KNOT + CORD, at.z);
  const on = (u: number): Vec => v3(foot.x + (tip.x - foot.x) * u, foot.y + (tip.y - foot.y) * u, foot.z + (tip.z - foot.z) * u);
  return { foot, tip, hook: on(ALONG) };
}
function lean(a: Vec, c: Vec): { q: Quat; long: number } {
  const [x, y, z] = [c.x - a.x, c.y - a.y, c.z - a.z];
  const long = Math.hypot(x, y, z);
  return { q: qMul(qYaw(Math.atan2(x, z)), qAxis(X, -Math.asin(y / long))), long };
}

/** What the stalls hang out for a lion: a lettuce with an envelope on a rod, and a string of crackers that burns for whoever eats it. */
export class LuckView {
  private due = 0;
  private flashed = 0;

  /** Torn leaves fly about, and gold comes out of them. */
  event(fx: Fx, e: Extract<WorldEvent, { t: 'luck' }>): void {
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * 6.28;
      const r = 0.6 + Math.random() * 2.2;
      fx.add({ model: 'fx_petal', p: v3(e.at.x + Math.cos(a) * 0.12, e.at.y, e.at.z + Math.sin(a) * 0.12), v: v3(Math.cos(a) * r, 1 + Math.random() * 3.2, Math.sin(a) * r), size: 1 + Math.random() * 1.3, paint: Math.random() < 0.85 ? 4 : 9, g: 5, drag: 2.2, life: 1.6 + Math.random() });
    }
    fx.sparks(e.at, 22, 2.6, 3, 0.8, 4);
    if (e.all) for (const b of STALLS) fx.confetti(v3(b.x + Math.sin(b.yaw) * 1.6, b.y + 2.6, b.z + Math.cos(b.yaw) * 1.6), 26);
  }

  draw(b: Batches, fx: Fx, m: Mirror, eye: Vec, time: number, dt: number): void {
    const luck = m.lions?.luck;
    if (!luck?.length || !b.has('d_luck_green') || Math.hypot(eye.x - FAIR.x - 14, eye.z - FAIR.z - 20) > SEEN) return;
    this.due += dt * 24;
    const pops = Math.floor(this.due);
    this.due -= pops;
    luck.forEach((l, n) => {
      const { foot, tip, hook } = rodAt(l);
      const w = wind(tip.x, tip.y, tip.z, m.shown, m.sky);
      const gone = l.t ? m.shown - l.t : -1;
      // Rid of its load the rod whips up and trembles.
      const whip = gone >= 0 && gone < 1.4 ? 0.16 * Math.sin(gone * 19) * Math.exp(-gone * 3.2) + 0.05 : l.t ? 0.05 : 0.015 * Math.sin(time * 1.6 + n);
      const top = v3(tip.x, tip.y + whip, tip.z);
      const at = lean(foot, top);
      b.lay('d_luck_rod', foot, at.q, 1.15, 1.15, at.long, 0);
      const [ax, az] = [0.05 * w.z * 0.4 + 0.06 * Math.sin(time * 1.9 + n * 2), -0.05 * w.x * 0.4 + 0.06 * Math.cos(time * 1.7 + n)];
      const long = l.t ? CORD : CORD + KNOT;
      const end = v3(top.x - Math.sin(az) * long, top.y - long * Math.cos(ax) * Math.cos(az), top.z + Math.sin(ax) * long);
      const knot = v3(top.x + ((end.x - top.x) * CORD) / long, top.y + ((end.y - top.y) * CORD) / long, top.z + ((end.z - top.z) * CORD) / long);
      rod(b, top, l.t ? end : knot, 0.006, 1, 0.9);
      if (!l.t) b.lay('d_luck_green', end, qMul(qAxis(X, ax), qMul(qAxis(Z, az), qYaw(time * 0.35 + n * 1.3 + 0.5 * Math.sin(time * 0.8 + n)))), 1, 1, 1, 0, 1);
      this.crackers(b, fx, luck, n, hook, m.shown, time, w, pops);
    });
  }

  private crackers(b: Batches, fx: Fx, luck: readonly Luck[], n: number, hook: Vec, now: number, time: number, w: { x: number; z: number }, pops: number): void {
    const { left, burns } = stringAt(luck, n, now);
    const high = Math.min(PIECES, Math.floor((hook.y - STALLS[luck[n].s].y - 0.18) / PIECE));
    const rest = left * high;
    let p = v3(hook.x, hook.y - 0.03, hook.z);
    for (let i = 0; i < Math.ceil(rest); i++) {
      // It dances while it burns.
      const jig = burns ? 0.22 * Math.sin(time * 31 + i * 1.7) : 0;
      const q = qMul(qAxis(X, 0.03 * w.z + 0.05 * Math.sin(time * 2 + i * 0.6 + n) + jig), qAxis(Z, -0.03 * w.x + 0.05 * Math.cos(time * 1.7 + i * 0.6) + jig * 0.7));
      b.lay('d_luck_string', p, q, 1, 1, 1, 0, 1);
      const [sx, cx] = [Math.sin(0.05 * w.z * 0.6 + jig), Math.cos(jig)];
      const part = Math.min(1, rest - i);
      p = v3(p.x + 0.5 * PIECE * sx * part, p.y - PIECE * cx * part, p.z + PIECE * sx * part);
    }
    if (!burns) return;
    for (let i = 0; i < pops; i++) {
      const at = v3(p.x + (Math.random() - 0.5) * 0.16, p.y + (Math.random() - 0.5) * 0.12, p.z + (Math.random() - 0.5) * 0.16);
      // More than three flashes in a second are not safe for everybody: most of the cracks are sparks alone.
      if (time - this.flashed > 0.42 || time < this.flashed) {
        this.flashed = time;
        fx.flashes.push({ p: at, k: 0.6 });
      }
      fx.sparks(at, 7, 3.2, 3, 0.28, 6, 0.05);
      fx.puff(at, 1, 0.8, 9, 0.17, 1.1, 1.7);
      for (let k = 0; k < 4; k++) {
        const a = Math.random() * 6.28;
        const r = 0.8 + Math.random() * 2.4;
        fx.add({ model: 'fx_petal', p: { ...at }, v: v3(Math.cos(a) * r, 0.6 + Math.random() * 2.6, Math.sin(a) * r), size: 0.6 + Math.random() * 0.6, paint: Math.random() < 0.85 ? 1 : 3, g: 4, drag: 2.4, life: 2 + Math.random() * 1.6 });
      }
    }
  }
}
