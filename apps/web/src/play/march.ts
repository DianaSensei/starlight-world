import type { Mirror } from '@starlight/net';
import { marchOf, TAP, tapAt, walkerAt, type Vec } from '@starlight/sim';
import type { Voice } from './reel';

/** The small drum and the flute are heard this far, m. */
const REACH = 52;
const PENTA = [0, 2, 4, 7, 9];
/** The flute, one digit of the scale or a hold for every step of the drum; then the drum goes on alone for a while. */
const TUNE = '4-4-5-7-|5-4-2---|4-4-5-7-|9-7-5---|7-9-7-5-|4-5-4-2-|0-2-4-5-|4-2-0---'.replaceAll('|', '');
const ALONE = 32;

/** The lantern walk: a small drum in front, a flute behind it, and the breath that takes a flame or gives it back. */
export class MarchSound {
  private done = 0;
  private from = 0;
  private rung = 0;
  /** How loud it is at the ear, 0..1: other music makes way for it. */
  loud = 0;

  constructor(private readonly voice: Voice) {}

  frame(m: Mirror, ear: Vec, right: { x: number; z: number }): void {
    this.loud = 0;
    const march = marchOf(m.shown, m.town?.wish);
    if (!march || march.phase === 'ready' || march.phase === 'shore') return;
    const at = walkerAt(march, 0);
    const [dx, dz] = [at.x - ear.x, at.z - ear.z];
    const d = Math.hypot(dx, dz);
    const near = Math.max(0, 1 - d / REACH) ** 1.6;
    this.loud = near * 0.8;
    const v = near * 1.4;
    const now = Math.floor(march.t / TAP);
    if (Math.abs(this.from - march.from) > 1 || now < this.done || now > this.done + 3) {
      this.from = march.from;
      this.done = now;
      return;
    }
    if (now === this.done) return;
    this.done = now;
    if (v < 0.01) return;
    this.voice.from((0.6 * (dx * right.x + dz * right.z)) / Math.max(4, d), () => {
      this.tap(tapAt(now), v);
      const n = now % (TUNE.length + ALONE);
      const note = TUNE[n];
      if (!note || note === '-') return;
      let long = 1;
      while (TUNE[n + long] === '-') long++;
      const deg = Number(note);
      const f = 523.25 * 2 ** ((PENTA[deg % 5] + 12 * Math.floor(deg / 5)) / 12);
      const ring = long * TAP * 0.92 + 0.08;
      // Blown: a little breath, and it comes up to the note from below.
      this.voice.tone(f * 0.985, ring, 0.075 * v, 'sine', f);
      this.voice.tone(f * 1.003, ring * 0.9, 0.03 * v, 'triangle', f);
      this.voice.tone(f * 2, ring * 0.5, 0.014 * v, 'sine', f * 2.003);
      this.voice.hiss(f * 2.2, 0.07, 0.035 * v, 'bandpass', f * 1.6);
    });
  }
  private tap(what: string, v: number): void {
    if (what === 't') {
      this.voice.tone(186, 0.26, 0.26 * v, 'sine', 118);
      this.voice.tone(392, 0.09, 0.08 * v, 'triangle', 250);
      this.voice.hiss(1500, 0.035, 0.15 * v, 'lowpass', 500);
    } else if (what === 'd') {
      this.voice.tone(262, 0.15, 0.17 * v, 'sine', 190);
      this.voice.hiss(1900, 0.03, 0.1 * v, 'lowpass', 700);
    } else if (what === 'c') {
      this.voice.tone(1050, 0.045, 0.1 * v, 'triangle', 720);
      this.voice.hiss(3000, 0.03, 0.15 * v, 'bandpass', 1800);
    }
  }
  /** A candle takes the flame over, or loses it to the wind. */
  lamp(lit: boolean, v: number): void {
    if (lit) {
      this.voice.hiss(700, 0.3, 0.16 * v, 'bandpass', 2400);
      this.voice.tone(784, 0.4, 0.05 * v, 'sine', 784, 0.12);
      this.voice.tone(1175, 0.55, 0.045 * v, 'sine', 1175, 0.2);
      return;
    }
    this.voice.hiss(900, 0.2, 0.4 * v, 'lowpass', 160);
    this.voice.tone(330, 0.35, 0.05 * v, 'sine', 196, 0.08);
  }
  /** A light touches the water: every one a note higher than the one before, as long as they come close together. */
  float(v: number): void {
    const t = performance.now();
    this.rung = t - this.rungAt < 4000 ? (this.rung + 1) % 10 : 0;
    this.rungAt = t;
    const f = 523.25 * 2 ** ((PENTA[this.rung % 5] + 12 * Math.floor(this.rung / 5)) / 12);
    this.voice.tone(f, 1.5, 0.07 * v, 'sine', f, 1.5);
    this.voice.tone(f * 2.76, 0.5, 0.018 * v, 'sine', f * 2.75, 1.5);
    this.voice.tone(310, 0.12, 0.07 * v, 'sine', 620, 1.45);
  }
  private rungAt = -9e9;
}
