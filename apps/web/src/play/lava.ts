import { CRATER, POOL, reach, shoreOf, STREAMS, streamAt, type Terrain, type Vec } from '@starlight/sim';
import type { Voice } from './reel';

/** Lava is heard this far, m, and its hiss in the sea further. */
const NEAR = 16;
const SEA = 42;

/** Thick bubbles that burst on the streams of the volcano, and water that screams where two of them run into the sea. */
export class LavaSound {
  private spots?: Vec[];
  private mouths: Vec[] = [];
  private next = 0;
  private hiss = 0;

  constructor(private readonly voice: Voice) {}

  frame(t: Terrain, ear: Vec, right: { x: number; z: number }, now: number): void {
    if (Math.hypot(ear.x - CRATER.x, ear.z - CRATER.z) > 90) return;
    this.spots ??= this.find(t);
    if (now > this.next) {
      this.next = now + 0.16 + Math.random() * 0.5;
      const near = this.spots.filter((p) => Math.hypot(p.x - ear.x, p.y - ear.y, p.z - ear.z) < NEAR);
      const p = near[Math.floor(Math.random() * near.length)];
      if (p) this.at(p, ear, right, NEAR, (v) => {
        const f = 62 + Math.random() * 70;
        this.voice.tone(f, 0.16 + Math.random() * 0.12, 0.44 * v, 'sine', f * (1.7 + Math.random()));
        this.voice.hiss(420, 0.12, 0.14 * v, 'lowpass', 160);
        if (Math.random() < 0.3) this.voice.hiss(2600, 0.05, 0.1 * v, 'bandpass', 3400);
      });
    }
    if (now < this.hiss) return;
    this.hiss = now + 0.42;
    for (const p of this.mouths) this.at(p, ear, right, SEA, (v) => {
      this.voice.hiss(2400 + Math.random() * 1500, 0.95, 0.2 * v, 'bandpass', 5200);
      this.voice.hiss(700, 0.8, 0.18 * v, 'lowpass', 380);
    });
  }
  private at(p: Vec, ear: Vec, right: { x: number; z: number }, far: number, play: (v: number) => void): void {
    const [dx, dz] = [p.x - ear.x, p.z - ear.z];
    const d = Math.hypot(dx, p.y - ear.y, dz);
    const v = Math.max(0, 1 - d / far) ** 1.7;
    if (v > 0.01) this.voice.from((0.7 * (dx * right.x + dz * right.z)) / Math.max(3, d), () => play(v));
  }
  private find(t: Terrain): Vec[] {
    const out: Vec[] = [];
    for (let i = 0; i < STREAMS; i++) {
      const sea = shoreOf(i, t);
      for (let r = POOL; r < Math.min(reach(i) - 3, sea ?? 99); r += 2) {
        const { x, z } = streamAt(i, r);
        out.push({ x, y: t.at(x, z), z });
      }
      if (sea) this.mouths.push({ ...streamAt(i, sea), y: 0 });
    }
    return out;
  }
}
