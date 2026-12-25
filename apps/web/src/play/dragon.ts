import type { Mirror } from '@starlight/net';
import { dragonAt, LONG, sinceRoar, spine, type Vec } from '@starlight/sim';
import { Swing } from './calm';
import type { Voice } from './reel';
import { ease } from './riding';

/** Its voice reaches every island, m; its flute only those who fly with it or stand by. */
const ROARS = 330;
const PLAYS = 34;
const SWISH = 26;
const PENTA = [0, 2, 4, 7, 9];
/** So long after climbing on the view turns ahead from wherever it was, s. */
const TURNS = 3;
/** Half a beat, s, and the flute that goes with the flight: a digit is a note of the scale, `-` holds it, `.` is a breath. */
const HALF = 0.36;
const TUNE = '4---5-7-|9-----7-|5---7-5-|4-----..|2---4-5-|7-5-4-2-|4-------|......4-|5---7-9-|a-----9-|7-9-7-5-|7-----..|9---7-5-|4-5-4-2-|0-------|--......'.replaceAll('|', '');

/** Turns the view to where the flight goes: at once after climbing on, later only when the mouse rests and nobody looks back on purpose. */
class Outlook {
  private on = 0;
  private readonly swing = new Swing();
  frame(eye: { yaw: number }, p: { flies: boolean; faceNow: number } | undefined, idle: number, dt: number): void {
    this.on = p?.flies ? this.on + dt : 0;
    const eager = this.on < TURNS ? Number(idle > 0.25) : ease(idle);
    if (!p?.flies || !eager) return this.swing.rest();
    const d = Math.atan2(Math.sin(p.faceNow - eye.yaw), Math.cos(p.faceNow - eye.yaw));
    if (this.on < TURNS || Math.abs(d) < 2.4) eye.yaw += this.swing.step(d, dt, 1.1 * eager, 1.7);
  }
}
export const outlook = new Outlook();

/** The dragon: a gong as it breaks out of the sea, its roar, the wind of its body going past, and a flute. */
export class DragonSound {
  private roared = 99;
  private rung = 0;
  private done = -1;
  private gust = 0;
  /** How loud the flute is at the ear, 0..1: other music makes way for it. */
  loud = 0;

  constructor(private readonly voice: Voice) {}

  frame(m: Mirror, ear: Vec, right: { x: number; z: number }, now: number): void {
    this.loud = 0;
    const t0 = m.town?.dragon;
    const f = t0 === undefined ? undefined : dragonAt(t0, m.shown);
    if (!f || t0 === undefined) return void (this.roared = 99);
    const near = Array.from({ length: 6 }, (_, i) => spine(f.s - (i * LONG) / 5, f.end)).map((p) => ({ x: p.x - ear.x, z: p.z - ear.z, d: Math.hypot(p.x - ear.x, p.y - ear.y, p.z - ear.z) })).reduce((a, b) => (b.d < a.d ? b : a));
    const side = (0.7 * (near.x * right.x + near.z * right.z)) / Math.max(6, near.d);
    const since = sinceRoar(t0, m.shown, m.town?.answer);
    if (this.rung !== t0) {
      this.rung = t0;
      if (m.shown - t0 < 2) this.voice.from(side, () => this.gong());
    }
    if (since < this.roared && since < 0.8) {
      const v = Math.max(0, 1 - near.d / ROARS) ** 1.6;
      if (v > 0.01) this.voice.from(side, () => this.roar(v));
    }
    this.roared = since;
    if (now > this.gust && near.d < SWISH && f.speed > 2) {
      const v = (1 - near.d / SWISH) ** 1.5 * Math.min(1, f.speed / 9);
      this.gust = now + 0.75 + Math.random() * 0.4;
      this.voice.from(side, () => this.voice.hiss(300 + 160 * Math.random(), 1.1, 0.16 * v, 'bandpass', 620));
    }
    this.loud = m.players.get(m.you)?.flies ? 1 : Math.max(0, 1 - near.d / PLAYS);
    this.flute((m.shown - t0) / HALF, side * 0.5);
  }
  private flute(beat: number, side: number): void {
    const n = Math.floor(beat);
    if (n === this.done) return;
    const late = n > this.done + 3 || n < this.done;
    this.done = n;
    const v = this.loud ** 1.4;
    if (late || v < 0.02) return;
    const i = n % TUNE.length;
    this.voice.from(side, () => {
      // Below it a zither goes up and down a chord, one string for every half beat.
      const low = [0, 7, 12, 16, 19, 16, 12, 7][n % 8] - (Math.floor(i / 16) % 4 === 2 ? 5 : Math.floor(i / 16) % 4 === 3 ? 3 : 0);
      const g = 146.8 * 2 ** (low / 12);
      this.voice.tone(g, 0.9, 0.05 * v, 'triangle', g);
      const c = TUNE[i];
      if (c === '-' || c === '.') return;
      let long = 1;
      while (TUNE[(i + long) % TUNE.length] === '-' && long < 8) long++;
      const deg = parseInt(c, 16);
      const f = 293.7 * 2 ** ((PENTA[deg % 5] + 12 * Math.floor(deg / 5)) / 12);
      const ring = long * HALF + 0.25;
      // A bamboo flute slides up into the note, with a breath at its start.
      this.voice.tone(f * 0.985, ring, 0.085 * v, 'sine', f);
      this.voice.tone(f * 2.004, ring * 0.8, 0.022 * v, 'triangle', f * 2);
      this.voice.hiss(f * 2.4, 0.16, 0.05 * v, 'bandpass', f * 3);
    });
  }
  /** All islands hear that something has begun. */
  private gong(): void {
    for (const [k, long, vol] of [[1, 5, 0.16], [1.48, 4, 0.09], [2.03, 3.2, 0.07], [2.74, 2.2, 0.045], [3.61, 1.4, 0.03]] as const) this.voice.tone(98 * k, long, vol, 'sine', 97 * k);
    this.voice.hiss(1900, 1.1, 0.06, 'bandpass', 500);
  }
  private roar(v: number): void {
    this.voice.tone(86, 1.7, 0.2 * v, 'sawtooth', 47);
    this.voice.tone(131, 1.3, 0.1 * v, 'sawtooth', 66, 0.06);
    this.voice.tone(236, 0.9, 0.09 * v, 'triangle', 112, 0.1);
    this.voice.tone(54, 1.9, 0.3 * v, 'sine', 36);
    this.voice.hiss(520, 1.7, 0.42 * v, 'bandpass', 170);
  }
}
