import type { Mirror } from '@starlight/net';
import { ELDER_PACE, elderAt, type Vec } from '@starlight/sim';
import type { Voice } from './reel';

/** The bell carries this far over the water, m, and its breath. */
const RINGS = 75;
const BLOWS = 34;
/** Water between the bell and the ear keeps most of it. */
const WALL = 0.22;

/** The old turtle can be heard before it is seen: a small bell at its neck, and a deep breath when it comes up. */
export class TurtleSound {
  private next = 0;
  private n = 0;
  private low = false;

  constructor(private readonly voice: Voice) {}

  frame(m: Mirror, ear: Vec, right: { x: number; z: number }, now: number): void {
    const { p, speed } = elderAt(m.shown);
    const [dx, dy, dz] = [p.x - ear.x, p.y - ear.y, p.z - ear.z];
    const d = Math.hypot(dx, dy, dz);
    const side = (0.7 * (dx * right.x + dz * right.z)) / Math.max(4, d);
    const near = (reach: number): number => Math.max(0, 1 - d / reach) ** 1.5;
    const under = p.y < -0.9;
    if (this.low && !under && ear.y > 0) {
      const v = near(BLOWS);
      if (v > 0.01) this.voice.from(side, () => {
        this.voice.hiss(760, 0.75, 0.3 * v, 'bandpass', 420);
        this.voice.tone(96, 0.5, 0.07 * v, 'sine', 58);
      });
    }
    this.low = under;
    if (now < this.next) return;
    const go = speed / ELDER_PACE;
    // Two strokes of the clapper with every beat of the flippers, one of them weak; at rest only a swell moves it.
    const weak = this.n++ % 2 === 1;
    this.next = now + (go > 0.3 ? (weak ? 1.25 : 0.42) : weak ? 3.4 : 0.6) * (0.92 + Math.random() * 0.16);
    const v = near(RINGS) * (weak ? 0.5 : 1) * (0.45 + 0.55 * go) * (under === ear.y < 0 ? 1 : WALL);
    if (v < 0.01) return;
    // Under water its high notes are lost.
    const deep = under || ear.y < 0;
    const f = weak ? 1108 : 1175;
    this.voice.from(side, () => {
      this.voice.tone(f, 1.1, 0.075 * v, 'sine', f * 0.998);
      this.voice.tone(f * 2.02, 0.55, (deep ? 0.008 : 0.034) * v, 'sine', f * 2.01);
      if (!deep) this.voice.tone(f * 2.76, 0.28, 0.02 * v, 'sine', f * 2.75);
    });
  }
}
