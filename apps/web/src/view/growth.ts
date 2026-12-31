import type { Mirror } from '@starlight/net';
import { GROWTH, hourAt, qYaw, smoothstep, STRINGS, v3, type Building, type Growing, type Vec } from '@starlight/sim';
import type { Batches } from './batches';
import { drawBean, room } from './beans';
import type { Fx } from './fx';
import { stands } from './standing';
import { outfit, passer } from './wear';

/** How long a thing takes to come up out of the ground, s, and how long the next one waits for it. */
const RISES = 0.75;
const APART = 0.35;
/** People are drawn so near, m. */
const SEEN = 70;
/** Key of a string of lanterns: they light up like those of an order. */
export const stringKey = (i: number): string => `string${i}`;

const beside = (b: Building, x: number, z: number): Vec => v3(b.x + Math.cos(b.yaw) * x + Math.sin(b.yaw) * z, b.y, b.z - Math.sin(b.yaw) * x + Math.cos(b.yaw) * z);
interface Trader {
  no: number;
  at: Vec;
  yaw: number;
  sells: boolean;
  seed: number;
}
/** Whoever sells stands at the corner of the counter, where the goods do not hide them, and somebody who buys in front of it. */
const TRADERS: readonly Trader[] = GROWTH.flatMap((b, no) => {
  if (b.kind !== 'stall' && b.kind !== 'cart') return [];
  const wide = b.kind === 'stall' ? 2.05 : 1.5;
  const side = no % 2 ? 1 : -1;
  return [
    { no, at: beside(b, side * wide, 1), yaw: b.yaw - side * 0.3, sells: true, seed: no },
    { no, at: beside(b, -side * 0.55, b.kind === 'stall' ? 1.75 : 1.45), yaw: b.yaw + Math.PI + side * 0.35, sells: false, seed: no + 40 },
  ];
});

/** Stalls, houses and lanterns that come up on an island while goods arrive there every day. */
export class GrowthView {
  /** What has come up, and how far the rest has got: below 0 it still waits. */
  private readonly up = new Set<number>();
  private readonly rising = new Map<number, number>();
  private fresh = true;
  /** Strings of lanterns that hang. */
  lit: string[] = [];
  /** Called when something begins to come up. */
  onRise: (at: Vec) => void = () => {};

  /** Another town is shown: what stands there simply stands there. */
  forget(): void {
    this.fresh = true;
  }
  /** True when something has got to its place, or is gone with the last town: what never moves is laid out again then. */
  step(grown: readonly number[], fx: Fx, dt: number): boolean {
    const { up, rising } = this;
    let moved = false;
    if (this.fresh || [...up, ...rising.keys()].some((i) => !grown.includes(i))) {
      moved = this.up.size > 0 || grown.length > 0;
      this.fresh = false;
      up.clear();
      rising.clear();
      for (const i of grown) up.add(i);
    }
    for (const i of grown) if (GROWTH[i] && !up.has(i) && !rising.has(i)) rising.set(i, -APART * [...rising.values()].filter((k) => k < 0.01).length);
    for (const [i, k] of rising) {
      const n = k + dt / (k < 0 ? 1 : RISES);
      if (k <= 0 && n > 0) this.starts(GROWTH[i], fx);
      if (n < 1) rising.set(i, n);
      else {
        rising.delete(i);
        up.add(i);
        moved = true;
      }
    }
    if (!moved) return false;
    stands([...up].flatMap((i) => (GROWTH[i] ? [GROWTH[i]] : [])));
    this.lit = STRINGS.flatMap((s, i) => (up.has(s.a) && up.has(s.b) ? [stringKey(i)] : []));
    return true;
  }
  private starts(b: Growing, fx: Fx): void {
    this.onRise(v3(b.x, b.y + 1, b.z));
    const r = b.half ? Math.max(b.half[0], b.half[2]) : 0.4;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + b.x;
      fx.add({ p: v3(b.x + Math.sin(a) * r, b.y + 0.1, b.z + Math.cos(a) * r), v: v3(Math.sin(a) * 1.1, 0.5, Math.cos(a) * 1.1), size: 0.1, grow: 0.3, paint: 9, life: 0.8, drag: 2 });
    }
  }

  draw(b: Batches, m: Mirror, time: number, eye: Vec, me: Vec | undefined, cheer: (at: Vec) => boolean): void {
    for (const [i, k] of this.rising) {
      if (k <= 0) continue;
      const g = GROWTH[i];
      // A little too far, and back.
      const s = smoothstep(0, 1, k) * (1 + 0.12 * Math.sin(k * Math.PI));
      const n = `t_${g.kind}`;
      if (b.has(n)) b.lay(n, v3(g.x, g.y, g.z), qYaw(g.yaw), s, s, s, g.paint, 1);
    }
    const hour = hourAt(m.shown);
    const wet = m.sky.rain > 0.2;
    const cold = m.sky.season[3] > 0.5;
    for (const t of TRADERS) {
      if (!this.up.has(t.no) || Math.hypot(t.at.x - eye.x, t.at.y - eye.y, t.at.z - eye.z) > SEEN) continue;
      // They come one after the other in the morning and go home at night, and nobody buys in the rain.
      const from = 6 + (t.seed % 7) * 0.2;
      const till = 21.5 + (t.seed % 5) * 0.3;
      const here = smoothstep(from, from + 0.03, hour) * smoothstep(till, till - 0.03, hour) * (t.sells || !wet ? 1 : 0);
      const at = v3(t.at.x, t.at.y + 0.62, t.at.z);
      const k = here * room(at, eye, me);
      if (k < 0.05) continue;
      const near = me ? Math.hypot(me.x - at.x, me.z - at.z) : 99;
      const face = me && t.sells && near < 4 ? Math.atan2(me.x - at.x, me.z - at.z) : t.yaw + 0.12 * Math.sin(time * 0.7 + t.seed);
      drawBean(b, {
        at: v3(at.x, at.y - 0.62 * (1 - k), at.z), face, speed: 0, phase: 0, grounded: true, color: 1 + (t.seed % 9), hat: wet ? 'h_leaf' : cold ? 'h_wool' : ['h_cone', 'h_cap', 'h_band', 'h_bowl', 'h_flower'][t.seed % 5],
        wears: outfit(passer(t.seed), t.seed, wet, cold), emote: cheer(at) ? 2 : t.sells && Math.sin(time * 0.35 + t.seed) > 0.93 ? 1 : 0, time: time + t.seed, size: k,
      });
    }
  }
}
