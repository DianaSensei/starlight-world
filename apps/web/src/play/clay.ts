import type { Mirror } from '@starlight/net';
import { bellyAt, CALLERS, clothOf, cordOf, DOWN, FAIR, swayOf, whole, type Pot, type PotKind, type Vec, type WorldEvent } from '@starlight/sim';
import type { Voice } from './reel';
import type { Shout } from './shout';

/** Pots, sticks and shouts are heard this far, m. */
const REACH = 24;
/** What a pot holds is only heard from nearby, m. */
const NEAR = 11;
/** Below this lean of its string a pot is quiet, rad, and with this one it is as loud as it can be. */
const STILL = 0.035;
const WILD = 0.42;
/** The words friends call, by their number. */
const WORDS: readonly Shout[] = ['trai', 'phai', 'toi', 'lui', 'quay', 'dap'];
/** Voices of the two children, Hz: she is small, he is a little rascal. */
const KIDS = [[372], [268]] as const;
/** So much louder than they are written, so that all of them are heard above the feast. */
const PLAIN: Record<PotKind, number> = { xu: 3.2, sweets: 2.8, flour: 3.6, soot: 4, water: 1.3, bell: 2.4, hen: 2.6 };
const GOOD: ReadonlySet<PotKind> = new Set(['xu', 'sweets', 'hen']);

type PotEvent = Extract<WorldEvent, { t: 'whack' | 'pot' | 'call' }>;
const near = (d: number, reach: number): number => Math.max(0, 1 - d / reach) ** 1.5;
const any = (from: number, to: number): number => from + Math.random() * (to - from);

/**
 * All that somebody with a cloth over the eyes has to go by: words from friends, what rattles in the pots as they swing,
 * and where in the round it comes from.
 */
export class ClaySound {
  private readonly side: number[] = [];
  private readonly idle: number[] = [];
  private ready = false;
  /** How loud it is at the ear, 0..1: music makes way for it. */
  loud = 0;

  constructor(private readonly voice: Voice, private readonly say: (word: Shout, voices: readonly number[], v: number) => void) {}

  frame(m: Mirror, ear: Vec, now: number): void {
    const s = m.pots;
    const far = Math.hypot(FAIR.x - ear.x, FAIR.h - ear.y, FAIR.z - ear.z);
    this.loud = 0;
    if (!s || far > 45) return;
    // Loading the shape of a head takes a moment; the first word must not get lost in it.
    if (!this.ready) this.voice.around(ear, () => this.voice.tone(40, 0.02, 0.0002));
    this.ready = true;
    if (s.cloths.length) this.loud = clothOf(s, m.you) ? 0.6 : 0.3 * near(far, 45);
    s.pots.forEach((p, i) => {
      if (!whole(p, m.shown)) return;
      const { a, b } = swayOf(p, i, m.shown);
      // Along the way of its last push: contents slide to the other side each time it comes through the middle.
      const x = a * p.a + b * p.b;
      const was = this.side[i];
      this.side[i] = Math.sign(x) || was;
      const at = bellyAt(p, i, m.shown);
      const v = near(Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z), NEAR);
      if (v < 0.01) return;
      if (was && was !== this.side[i]) {
        const lean = this.lean(p, i, m.shown);
        if (lean > STILL) this.voice.around(at, () => this.rattle(p.k, v * (0.3 + 0.7 * Math.min(1, lean / WILD))));
      }
      if (now < (this.idle[i] ??= now + any(1, 5))) return;
      this.idle[i] = now + (p.k === 'water' ? any(1.6, 2.6) : any(3.5, 7));
      if (p.k === 'hen') this.voice.around(at, () => this.cluck(1.3 * v));
      else if (p.k === 'water' && m.sky.cover < 0.3) this.voice.around({ x: at.x, y: FAIR.h, z: at.z }, () => this.voice.tone(any(1300, 1700), 0.05, 0.12 * v, 'sine', 820));
    });
  }
  /** How far it swings out just now, rad. */
  private lean(p: Pot, i: number, now: number): number {
    const w = Math.sqrt(9.81 / (cordOf(i) + 0.33));
    return Math.hypot(p.la, p.lb, Math.hypot(p.a, p.b) / w) * Math.exp(-0.32 * Math.max(0, now - p.at));
  }

  /** What is in it, for those who listen. */
  private rattle(k: PotKind, near: number): void {
    const { voice } = this;
    const v = near * PLAIN[k];
    voice.tone(any(150, 175), 0.1, 0.035 * v, 'sawtooth', 128);
    switch (k) {
      case 'xu': for (let i = 0; i < 4; i++) voice.tone(any(2300, 4100), 0.09, 0.085 * v, 'triangle', undefined, i * 0.035 + any(0, 0.03)); break;
      case 'sweets': for (let i = 0; i < 5; i++) {
        const when = i * 0.03 + any(0, 0.02);
        voice.hiss(any(1300, 2100), 0.022, 0.42 * v, 'bandpass', 900, when);
        voice.tone(any(620, 860), 0.03, 0.08 * v, 'triangle', 480, when);
      } break;
      case 'flour': voice.hiss(420, 0.2, 0.2 * v, 'lowpass', 180); break;
      case 'soot': voice.hiss(900, 0.16, 0.12 * v, 'bandpass', 420); break;
      case 'water':
        voice.tone(any(250, 300), 0.17, 0.17 * v, 'sine', 520);
        voice.tone(any(380, 440), 0.12, 0.1 * v, 'sine', 700, 0.09);
        voice.hiss(760, 0.2, 0.18 * v, 'bandpass', 420);
        break;
      case 'bell':
        voice.tone(1318, 0.8, 0.09 * v, 'sine');
        voice.tone(3640, 0.3, 0.035 * v, 'sine');
        break;
      case 'hen': this.cluck(v); break;
    }
  }
  private cluck(v: number): void {
    const f = any(360, 420);
    this.voice.tone(f, 0.06, 0.075 * v, 'square', f * 0.7);
    this.voice.tone(f * 1.08, 0.09, 0.06 * v, 'square', f * 0.66, 0.13);
  }

  event(e: PotEvent, ear: Vec): void {
    const v = near(Math.hypot(e.at.x - ear.x, e.at.y - ear.y, e.at.z - ear.z), e.t === 'pot' ? 42 : REACH);
    if (v < 0.01) return;
    if (e.t === 'call') return this.voice.around(e.at, () => this.say(WORDS[e.w], e.who < 0 ? KIDS[-1 - e.who] : [205 + ((e.who * 37) % 5) * 24], 0.9 * v));
    if (e.t === 'pot') return this.voice.around(e.at, () => this.crash(e.k, v));
    const tip = { x: e.at.x + Math.sin(e.yaw) * 1.1, y: e.at.y + 0.6, z: e.at.z + Math.cos(e.yaw) * 1.1 };
    this.voice.around(tip, () => {
      const { voice } = this;
      voice.hiss(480, 0.2, 0.42 * v, 'bandpass', 2700, 0.07);
      if (e.pot >= 0) return;
      // Clay that is only brushed answers; nothing at all is just a stick on the ground.
      if (e.near >= 0) {
        voice.tone(560, 0.09, 0.24 * v, 'triangle', 430, DOWN * 0.8);
        voice.hiss(1700, 0.04, 0.2 * v, 'bandpass', 900, DOWN * 0.8);
      } else {
        voice.tone(130, 0.09, 0.26 * v, 'triangle', 80, DOWN + 0.05);
        voice.hiss(700, 0.06, 0.26 * v, 'lowpass', 240, DOWN + 0.05);
      }
    });
  }

  private crash(k: PotKind, near: number): void {
    const { voice } = this;
    const v = 0.8 * near;
    voice.tone(250, 0.13, 0.4 * v, 'triangle', 84);
    voice.hiss(3300, 0.13, 0.55 * v, 'bandpass', 1300);
    voice.hiss(1100, 0.24, 0.35 * v, 'lowpass', 260);
    // Shards ring for a moment, and again on the ground.
    for (let i = 0; i < 9; i++) voice.tone(any(900, 3000), any(0.04, 0.12), 0.07 * v, 'triangle', undefined, i * 0.018 + any(0, 0.02));
    for (let i = 0; i < 11; i++) voice.tone(any(700, 2100), 0.035, 0.07 * v, 'triangle', 600, 0.42 + i * 0.05 + any(0, 0.05));
    switch (k) {
      case 'xu': for (let i = 0; i < 20; i++) voice.tone(any(2100, 4400), any(0.08, 0.2), 0.07 * v * (1 - i / 26), 'triangle', undefined, 0.3 + i * 0.055 + any(0, 0.05)); break;
      case 'sweets': for (let i = 0; i < 18; i++) voice.hiss(any(1200, 2400), 0.025, 0.34 * v * (1 - i / 24), 'bandpass', 800, 0.34 + i * 0.045 + any(0, 0.05)); break;
      case 'flour':
      case 'soot': voice.hiss(1100, 0.75, 0.5 * v, 'lowpass', 150, 0.03); break;
      case 'water': for (let i = 0; i < 10; i++) voice.tone(any(300, 700), 0.08, 0.09 * v, 'sine', any(800, 1300), 0.2 + i * 0.06); break;
      case 'hen': for (let i = 0; i < 9; i++) voice.hiss(any(500, 800), 0.06, 0.3 * v * (1 - i / 11), 'bandpass', 300, 0.05 + i * 0.075); break;
    }
    // The children have an opinion about what came out.
    const good = GOOD.has(k);
    KIDS.forEach(([f], n) => {
      for (let i = 0; i < (good ? 2 : 5); i++) setTimeout(() => voice.around(CALLERS[n], () => this.say(good ? 'do' : 'ha', [good ? f : f * (1.16 - 0.05 * i)], 0.75 * v)), 500 + n * 60 + i * (good ? 400 : 165 + n * 14));
    });
  }
}
