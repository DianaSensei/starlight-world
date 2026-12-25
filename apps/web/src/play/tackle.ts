import type { Mirror } from '@starlight/net';
import { clamp, type Vec, type WorldEvent } from '@starlight/sim';
import { endPoint } from '../view/ropes';
import { Run, type Voice } from './reel';

/** Line that runs between two clicks of a reel, m: on its way in, and out against the brake, which rattles. */
const IN = 0.13;
const OUT = 0.17;
/** Reels are heard this far, m. */
const REACH = 26;
/** Share of what tears a line from which on it sings. */
const SINGS = 0.55;

interface Reel {
  in: Run;
  out: Run;
  next: number;
}

/** Fishing: reels that click and rattle, lines that sing before they tear, and everything that splashes, bites and flaps. */
export class TackleSound {
  private readonly reels = new Map<number, Reel>();
  private you = 0;

  constructor(private readonly voice: Voice) {}

  frame(m: Mirror, ear: Vec, right: { x: number; z: number }, now: number, dt: number): void {
    this.you = m.you;
    for (const id of this.reels.keys()) if (!m.casts.has(id)) this.reels.delete(id);
    for (const c of m.casts.values()) {
      const r = m.ropes.get(c.id);
      if (!r) continue;
      const by = r.hands[0]?.[0];
      const at = by ? m.players.get(by)?.track.p : r.b && endPoint(m, r.b);
      if (!at) continue;
      const v = Math.max(0, 1 - Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z) / REACH) ** 1.5;
      let reel = this.reels.get(c.id);
      if (!reel) this.reels.set(c.id, (reel = { in: new Run(-r.len, IN), out: new Run(r.len, OUT), next: 0 }));
      const [comes, goes] = [reel.in.to(-r.len, dt), reel.out.to(r.len, dt)];
      if (v < 0.02) continue;
      const [dx, dz] = [at.x - ear.x, at.z - ear.z];
      const side = 0.7 * ((dx * right.x + dz * right.z) / Math.max(4, Math.hypot(dx, dz)));
      const pull = r.load / 100;
      // While the hook flies the line only whispers off the spool.
      if (c.k !== 'air' && comes && reel.in.v > 0.05) this.voice.from(side, () => this.click(v, reel.in.n));
      if (goes && reel.out.v > 0.05) this.voice.from(side, () => this.rattle(v * (c.k === 'air' ? 0.3 : 0.55 + pull), reel.out.n));
      if (pull < SINGS || now < reel.next) continue;
      const k = clamp((pull - SINGS) / (1 - SINGS), 0, 1);
      reel.next = now + (0.55 - 0.42 * k) * (0.7 + Math.random() * 0.6);
      this.voice.from(side, () => this.sings(v, k));
    }
  }
  private click(v: number, n: number): void {
    const f = n % 2 ? 1720 : 1540;
    this.voice.tone(f, 0.018, 0.045 * v, 'triangle', f * 0.55);
    this.voice.hiss(3300, 0.014, 0.1 * v, 'bandpass', 2100);
  }
  private rattle(v: number, n: number): void {
    const f = n % 2 ? 2240 : 2010;
    this.voice.tone(f, 0.018, 0.075 * v, 'square', f * 0.7);
    this.voice.hiss(4600, 0.02, 0.2 * v, 'bandpass', 3000);
  }
  /** Thin and high, and higher the nearer it is to tearing; the cane creaks below it. */
  private sings(v: number, k: number): void {
    const f = 1250 + 900 * k + Math.random() * 120;
    this.voice.tone(f, 0.18, 0.045 * v * (0.5 + k), 'triangle', f * 1.12);
    this.voice.tone(170 + 60 * k, 0.1, 0.07 * v, 'sawtooth', 210 + 120 * k);
    this.voice.hiss(900 + 500 * k, 0.09, 0.14 * v, 'bandpass', 1500);
  }

  /** `v`: how loud it is here. False for what has nothing to do with fishing. */
  event(e: WorldEvent, v: number): boolean {
    const s = this.voice;
    switch (e.t) {
      case 'cast':
        s.hiss(700, 0.26, (0.12 + 0.14 * e.k) * v, 'bandpass', 2900);
        s.hiss(4200, 0.5 + 0.5 * e.k, 0.035 * v, 'bandpass', 2200, 0.16);
        return true;
      case 'plop':
        s.tone(640, 0.08, 0.17 * v, 'sine', 230);
        s.tone(390, 0.1, 0.07 * v, 'sine', 610, 0.06);
        s.hiss(1700, 0.11, 0.1 * v, 'lowpass', 500);
        return true;
      case 'nib':
        // Out there nobody would hear it: the own rod tells the hands, the cane ticks.
        s.tone(760, 0.05, 0.06 * v * e.k, 'sine', 470);
        if (e.who === this.you) s.tone(980, 0.03, 0.05 * e.k, 'triangle', 620);
        return true;
      case 'bite':
        s.tone(330, 0.2, 0.24 * v, 'sine', 96);
        s.hiss(1500, 0.2, 0.18 * v, 'lowpass', 380);
        // The little bell at the tip of the own rod.
        if (e.who === this.you) for (const [i, f] of [1568, 2093, 1568, 2093].entries()) s.tone(f, 0.13, 0.055, 'triangle', f, i * 0.085);
        return true;
      case 'strike':
        s.hiss(1300, 0.15, 0.17 * v, 'bandpass', 3800);
        return true;
      case 'hook':
        s.hiss(1300, 0.3, 0.22 * v, 'lowpass', 420);
        if (e.who === this.you) for (const [i, f] of [392, 587].entries()) s.tone(f, 0.14, 0.08, 'triangle', f, i * 0.08);
        return true;
      case 'missed':
        s.tone(310, 0.24, 0.07 * v, 'triangle', 170);
        return true;
      case 'snag':
        s.tone(190, 0.1, 0.13 * v, 'triangle', 120);
        s.hiss(620, 0.12, 0.12 * v, 'lowpass', 260);
        return true;
      case 'catch':
        if (e.kind === 'fish_dep') {
          for (const [i, f] of [233, 220, 208, 175].entries()) s.tone(f, i > 2 ? 0.5 : 0.17, 0.07 * v, 'sawtooth', f * (i > 2 ? 0.88 : 0.97), i * 0.19);
          return true;
        }
        for (const [i, f] of (e.best ? [523, 659, 784, 1047, 1319] : [523, 659, 784]).entries()) s.tone(f, 0.17, 0.075 * v, 'triangle', f, i * 0.075);
        return true;
      case 'splash':
        if (e.k === undefined) return false;
        s.hiss(1500 - 500 * e.k, 0.22 + 0.4 * e.k, (0.08 + 0.26 * e.k) * v, 'lowpass', 380);
        s.tone(190 - 70 * e.k, 0.13, 0.13 * e.k * v, 'sine', 60);
        return true;
      case 'flop':
        s.hiss(820, 0.05, (0.12 + 0.24 * e.k) * v, 'lowpass', 230);
        s.tone(185 - 60 * e.k, 0.07, (0.07 + 0.16 * e.k) * v, 'triangle', 78);
        return true;
      case 'puffs':
        s.tone(180, 0.32, 0.07 * v, 'sawtooth', 560);
        s.hiss(900, 0.3, 0.12 * v, 'bandpass', 2600);
        return true;
      case 'ink':
        s.hiss(2800, 0.28, 0.24 * v, 'bandpass', 600);
        s.tone(240, 0.2, 0.07 * v, 'sawtooth', 110);
        return true;
      case 'zap':
        for (let i = 0; i < 4; i++) s.hiss(5600, 0.035, 0.3 * v, 'highpass', 3200, i * 0.045 + Math.random() * 0.015);
        s.tone(98, 0.26, 0.2 * v, 'sawtooth', 72);
        s.tone(2100, 0.06, 0.05 * v, 'square', 320);
        return true;
      case 'weigh':
        // The ring of the hook, and the spring that settles.
        s.tone(1240, 0.3, 0.06 * v, 'triangle', 1205);
        s.tone(2490, 0.16, 0.025 * v, 'sine', 2440);
        for (let i = 0; i < 4; i++) s.tone(380 - 24 * i, 0.09, 0.05 * v * 0.72 ** i, 'triangle', 300, 0.05 + i * 0.21);
        return true;
      case 'gut':
        for (let i = 0; i < 4; i++) {
          s.hiss(1300, 0.03, 0.17 * v, 'lowpass', 320, i * 0.12);
          s.tone(250, 0.045, 0.13 * v, 'triangle', 140, i * 0.12);
        }
        return true;
      default:
        return false;
    }
  }
}
