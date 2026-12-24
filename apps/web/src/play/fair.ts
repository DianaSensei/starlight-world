import type { Mirror } from '@starlight/net';
import { CLAP, clapAt, FAIR, SONG, type Vec } from '@starlight/sim';
import type { Voice } from './reel';

/** The poles and the zither are heard this far, m. */
const REACH = 48;
const PENTA = [0, 2, 4, 7, 9];
/** Six half beats for each round of the poles; a digit is a note of the scale, `-` holds it. First the calm part, then the quick one. */
const TUNE = [
  '3-432-', '1-2-3-', '4-5-4-', '3-----', '5-654-', '3-4-5-', '2-3-1-', '0-----', '5-5-6-', '7-6-5-', '6-5-4-', '5-----', '7-654-', '5-4-3-', '2-3-1-', '0-----',
  '345654', '3-4-5-', '343212', '3-----', '565453', '4-3-2-', '123432', '1-----', '787654', '5-6-7-', '654323', '5-----',
].join('');

/** The pole dance: bamboo knocked twice on the ground and once together, and a zither that plays to it. */
export class FairSound {
  /** Half beats since the music began, up to which everything has been played. */
  private done = -1;
  private song = 0;
  /** How loud the dance is at the ear, 0..1: everything else that keeps a beat makes way for it. */
  loud = 0;

  constructor(private readonly voice: Voice) {}

  frame(m: Mirror, ear: Vec, right: { x: number; z: number }): void {
    const at = m.town?.sap;
    this.loud = 0;
    if (at === undefined) return;
    const [dx, dz] = [FAIR.x - 5.2 - ear.x, FAIR.z + 4 - ear.z];
    const d = Math.hypot(dx, dz, FAIR.h - ear.y);
    const v = Math.max(0, 1 - d / REACH) ** 1.5;
    if (m.shown > at - 1) this.loud = v;
    const c = clapAt(m.shown - at);
    const now = c.n < 0 ? -1 : c.n * 6 + Math.floor(c.u * 6);
    if (this.song !== at || now < this.done || now > this.done + 3) {
      this.song = at;
      this.done = now;
      return;
    }
    if (now === this.done) return;
    this.done = now;
    if (v < 0.01) return;
    const beat = c.long / 3;
    this.voice.from((0.6 * (dx * right.x + dz * right.z)) / Math.max(5, d), () => {
      const half = now % 6;
      if (half % 2 === 0) this.knock(half === CLAP * 6, v);
      const note = TUNE[now % (SONG * 6)];
      if (note === '-') return;
      let long = 1;
      while (TUNE[(now + long) % (SONG * 6)] === '-' && long < 6) long++;
      const deg = Number(note);
      const f = 440 * 2 ** ((PENTA[deg % 5] + 12 * Math.floor(deg / 5)) / 12);
      // A plucked string: it starts a little sharp, and rings on over the next note.
      const ring = 0.45 + (long * beat) / 2;
      this.voice.tone(f * 1.012, ring, 0.15 * v, 'triangle', f);
      this.voice.tone(f * 2.004, ring * 0.55, 0.052 * v, 'sine', f * 2);
      this.voice.tone(f * 3.01, ring * 0.25, 0.024 * v, 'sine', f * 3);
      if (half === 0) this.voice.tone(f / 4, 0.5, 0.1 * v, 'sine', f / 4);
    });
  }
  /** Six pairs never knock at quite the same moment. */
  private knock(together: boolean, v: number): void {
    for (let i = 0; i < 4; i++) {
      const f = (together ? 1180 : 610) * (0.9 + Math.random() * 0.2);
      this.voice.tone(f, together ? 0.07 : 0.055, (together ? 0.12 : 0.095) * v, 'triangle', f * 0.72, i * 0.007 + Math.random() * 0.006);
    }
    this.voice.hiss(together ? 3100 : 1500, 0.04, (together ? 0.42 : 0.3) * v, 'bandpass', together ? 1700 : 700);
    if (!together) this.voice.tone(150, 0.08, 0.17 * v, 'sine', 95);
  }
  /** Through another pair, or caught between two poles (0). */
  step(n: number, v: number): void {
    if (n) {
      const f = 880 * 2 ** ((PENTA[(n - 1) % 5] + 12 * (Math.floor((n - 1) / 5) % 2)) / 12);
      this.voice.tone(f, 0.5, 0.09 * v, 'sine', f);
      this.voice.tone(f * 2.76, 0.2, 0.025 * v, 'sine', f * 2.75);
      return;
    }
    this.voice.tone(240, 0.12, 0.3 * v, 'triangle', 110);
    this.voice.hiss(1300, 0.06, 0.3 * v, 'bandpass', 500);
    this.voice.tone(260, 0.34, 0.12 * v, 'sine', 720, 0.05);
  }
}
