import { FALLS, trimOf, type Vec } from '@starlight/sim';
import type { ConView, Mirror } from '@starlight/net';
import { breeze, IRONS } from '../ui/gauge';

/** What the water and the wind do around the listener, each 0..1. */
export interface Wash {
  /** Water going past a hull. */
  hull: number;
  /** Wind held by sails. */
  cloth: number;
  /** Sails that point into the wind and only shake. */
  flap: number;
}

export const STILL: Wash = { hull: 0, cloth: 0, flap: 0 };

/** Sounds of the boat somebody rides in. */
export function washOf(m: Mirror, c: ConView | undefined, me: Vec, ground: number, speed: number): Wash {
  if (!c || me.y > 2.4 || ground > -0.25) return STILL;
  const air = breeze(m, c, me);
  let open = 0;
  let n = 0;
  if (air) for (const p of c.parts) if (p.kind === 'sail') {
    open += trimOf(c.effort.get(p.id) ?? 0).open;
    n++;
  }
  const full = air && n ? (open / n) * Math.min(1, air.speed / 9) : 0;
  const luff = air && Math.abs(air.to) > IRONS;
  return { hull: 0.18 + 0.82 * Math.min(1, speed / 7), cloth: luff ? 0 : full, flap: luff ? full : 0 };
}

interface Bed {
  g: GainNode;
  pan: StereoPannerNode;
}

/** Sounds that never stop: the falls of the sky island, a hull in the water, wind in a sail. */
export class WaterSound {
  private readonly deep: Bed;
  private readonly spray: Bed;
  private readonly hull: Bed;
  private readonly cloth: Bed;
  private lapAt = 0;
  private flapAt = 0;

  constructor(
    private readonly c: AudioContext,
    private readonly out: AudioNode,
    private readonly noise: AudioBuffer,
  ) {
    this.deep = this.bed('lowpass', 340, 0.4, 0.71);
    this.spray = this.bed('bandpass', 1900, 0.35, 1.13);
    this.hull = this.bed('bandpass', 760, 0.5, 0.86);
    this.cloth = this.bed('bandpass', 210, 0.9, 0.52);
  }

  /** Every bed plays the same noise at its own pace, so no two sound alike. */
  private bed(type: BiquadFilterType, freq: number, q: number, rate: number): Bed {
    const s = this.c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.playbackRate.value = rate;
    const f = this.c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.c.createGain();
    g.gain.value = 0;
    const pan = this.c.createStereoPanner();
    s.connect(f).connect(g).connect(pan).connect(this.out);
    s.start(0, rate);
    return { g, pan };
  }
  private set(b: Bed, v: number, side: number, t: number): void {
    b.g.gain.setTargetAtTime(v, t, 0.18);
    b.pan.pan.setTargetAtTime(side, t, 0.12);
  }

  frame(ear: Vec, right: { x: number; z: number }, w: Wash): void {
    const t = this.c.currentTime;
    let deep = 0;
    let spray = 0;
    let side = 0;
    for (const f of FALLS) {
      const dx = f.x - ear.x;
      const dz = f.z - ear.z;
      const flat = Math.hypot(dx, dz);
      // The water roars where it lands, and only rustles on the way down.
      const foot = Math.hypot(flat, ear.y);
      const near = Math.hypot(flat, Math.max(0, ear.y - f.y, -ear.y));
      const a = Math.max(0, 1 - foot / 85) ** 2;
      const b = Math.max(0, 1 - near / 45) ** 2;
      deep += a;
      spray += a * 0.45 + b * 0.55;
      side += (a + b) * ((dx * right.x + dz * right.z) / Math.max(6, flat));
    }
    side = Math.max(-0.7, Math.min(0.7, side / Math.max(0.05, deep + spray)));
    this.set(this.deep, Math.min(1, deep) * 0.34, side, t);
    this.set(this.spray, Math.min(1, spray) * 0.1, side, t);
    this.set(this.hull, w.hull * w.hull * 0.13 * (0.8 + 0.2 * Math.sin(t * 2.3)), 0, t);
    this.set(this.cloth, w.cloth * 0.16 * (0.75 + 0.25 * Math.sin(t * 0.9) * Math.sin(t * 2.7)), 0, t);
    if (w.hull && t > this.lapAt) {
      // Slow slaps at rest, a quick patter at speed.
      this.lapAt = t + (1.5 - w.hull) * (0.6 + Math.random() * 0.7);
      this.puff(420 + Math.random() * 380, 0.16 + Math.random() * 0.12, 0.09 + 0.1 * w.hull, 'lowpass', 160);
    }
    if (w.flap > 0.05 && t > this.flapAt) {
      this.flapAt = t + 0.11 + Math.random() * 0.13;
      this.puff(900 + Math.random() * 700, 0.09, 0.2 * w.flap, 'bandpass', 380);
    }
  }
  private puff(freq: number, dur: number, vol: number, type: BiquadFilterType, to: number): void {
    const t = this.c.currentTime;
    const s = this.c.createBufferSource();
    s.buffer = this.noise;
    const f = this.c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const pan = this.c.createStereoPanner();
    pan.pan.value = Math.random() - 0.5;
    s.connect(f).connect(g).connect(pan).connect(this.out);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }
}
