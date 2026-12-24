import type { Mirror } from '@starlight/net';
import { BEAT, FAIR, fairAt, sideOf, TUG_B, type Vec } from '@starlight/sim';
import type { Voice } from './reel';
import type { Shout } from './shout';

/** The two teams are heard this far, m. */
const REACH = 62;
/** A shout is laid down so much ahead of its moment, s: it takes that long to be loud. */
const AHEAD = 0.05;
/** Something that should have been heard longer ago than this stays silent, s. */
const LATE = 0.3;
/** Pitch of the four voices of either side, Hz, the one that calls first. */
const TEAMS = [[196, 247, 165, 294], [175, 220, 262, 147]] as const;
const CROWD = [262, 330, 196, 294, 233, 392, 175] as const;

/** The tug of war: HÒ and DÔ of both sides right on the beat of the rules, the drum below them, feet that slide, and the crowd. */
export class TugSound {
  /** The DÔ for which each side has been heard to call, and to answer. */
  private readonly called = [0, 0];
  private readonly answered = [0, 0];
  private scrape = 0;
  /** How loud it is at the ear, 0..1: music makes way for it. */
  loud = 0;

  constructor(private readonly voice: Voice, private readonly say: (word: Shout, voices: readonly number[], v: number) => void) {}

  frame(m: Mirror, ear: Vec, right: { x: number; z: number }, now: number): void {
    this.loud = 0;
    const { tug, pull } = m;
    if (!tug || !pull) return;
    const v = this.near(fairAt(pull.x, TUG_B), ear);
    this.loud = v * 0.75;
    if (tug.won) return;
    const mine = tug.at.indexOf(m.you);
    for (const s of [0, 1] as const) {
      const due = tug.call[s];
      const p = fairAt(pull.x + (s ? 3 : -3), TUG_B);
      const pan = this.pan(p, ear, right);
      // One's own team is the one to listen to.
      const k = v * (mine < 0 || sideOf(mine) === s ? 1 : 0.55);
      if (this.called[s] !== due && m.shown > due - BEAT - AHEAD) {
        this.called[s] = due;
        if (m.shown < due - BEAT + LATE && k > 0.01) this.voice.from(pan, () => {
          this.say('ho', TEAMS[s].slice(0, 2), 0.85 * k);
          this.drum(0.4 * k, 1.35);
        });
      }
      if (this.answered[s] !== due && m.shown > due - AHEAD) {
        this.answered[s] = due;
        if (m.shown < due + LATE && k > 0.01) this.voice.from(pan, () => {
          this.say('do', TEAMS[s], k);
          this.drum(k, 1);
        });
      }
    }
    const slides = Math.max(...pull.places.map((p) => (p.slips ? 1 : 0)));
    if (!slides || now < this.scrape || v < 0.02) return;
    this.scrape = now + 0.16 + Math.random() * 0.07;
    // Soles on trodden earth, or on ice.
    const ice = m.sky.cover > 0.3;
    this.voice.hiss(ice ? 3400 : 900, 0.2, (ice ? 0.1 : 0.17) * v, 'bandpass', ice ? 2300 : 520);
  }
  private near(p: { x: number; z: number }, ear: Vec): number {
    return Math.max(0, 1 - Math.hypot(p.x - ear.x, FAIR.h - ear.y, p.z - ear.z) / REACH) ** 1.5;
  }
  private pan(p: { x: number; z: number }, ear: Vec, right: { x: number; z: number }): number {
    const [dx, dz] = [p.x - ear.x, p.z - ear.z];
    return (0.65 * (dx * right.x + dz * right.z)) / Math.max(5, Math.hypot(dx, dz));
  }
  private drum(v: number, up: number): void {
    this.voice.tone(104 * up, 0.45, 0.3 * v, 'sine', 60 * up);
    this.voice.tone(212 * up, 0.2, 0.12 * v, 'triangle', 128 * up);
    this.voice.hiss(850 * up, 0.045, 0.17 * v, 'lowpass', 220);
  }
  /** How well a side heaved together, 0..1, or that it has won. */
  event(e: { what: 'ho' | 'do' | 'won'; k: number }, v: number): void {
    if (e.what === 'do') {
      // The rope groans under all four.
      this.voice.tone(150 + 70 * e.k, 0.26, 0.05 * e.k * v, 'sawtooth', 120);
      this.voice.hiss(420, 0.16, 0.2 * e.k * v, 'lowpass', 160);
    }
    if (e.what !== 'won') return;
    this.voice.tone(70, 0.5, 0.42 * v, 'sine', 38);
    this.voice.hiss(600, 0.4, 0.42 * v, 'lowpass', 140);
    this.say('ho', CROWD, 1.1 * v);
    for (const [i, t] of [0.42, 0.78, 1.14, 1.62].entries()) setTimeout(() => {
      this.say('do', CROWD.map((f) => f * (1 + 0.04 * i)), (1 - 0.12 * i) * v);
      this.drum(0.9 * v, i === 3 ? 1 : 1.35);
    }, t * 1000);
    // Clapping hands, thinner and thinner.
    for (let i = 0; i < 34; i++) setTimeout(() => this.voice.hiss(1500 + Math.random() * 1400, 0.03, 0.13 * (1 - i / 38) * v, 'bandpass'), 500 + i * 85 + Math.random() * 60);
  }
}
