import { describe, expect, it } from 'vitest';
import { Pace } from './pace';

interface Run {
  /** Times between pictures, ms. */
  gaps: number[];
  /** From the start of a picture, when the hand is read, until the card has finished it, ms. */
  lag: number[];
  /** Every size, and when it was taken, ms. */
  sizes: [number, number][];
}
/**
 * A screen of so many refreshes a second, and a card that needs `cost` ms for a picture of a size, one after the other.
 * The browser asks for no new picture as long as `queue` of them wait.
 */
function play(pace: Pace, hz: number, cost: (ratio: number, t: number) => number, seconds: number, queue = 3): Run {
  const beat = (pace.beat = 1000 / hz);
  const out: Run = { gaps: [], lag: [], sizes: [[pace.ratio, 0]] };
  let free = 0;
  let last = 0;
  let on: number[] = [];
  for (let n = 1; n * beat < seconds * 1000; n++) {
    const t = n * beat;
    on = on.filter((end) => end > t);
    if (on.length >= queue || !pace.due(t)) continue;
    if (last) out.gaps.push(t - last);
    last = t;
    // The page needs 4 ms to say what is to be drawn.
    pace.took = 4;
    free = Math.max(free, t + 4) + cost(pace.ratio, t);
    on.push(free);
    out.lag.push(free - t);
    if (pace.ratio !== out.sizes.at(-1)![0]) out.sizes.push([pace.ratio, t]);
  }
  return out;
}
const share = (l: number[], ok: (x: number) => boolean): number => l.filter(ok).length / l.length;
const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
/** So long a Mac with a fine screen needed for the best looks: 21 ms at two pixels for one, 8 at one for one. */
const mac = (r: number): number => 3.5 + 4.4 * r * r;
const SIXTY = 1000 / 60;

describe('the pace of pictures', () => {
  it('finds a size that comes in even steps on a fine screen within seconds, and stays there', () => {
    for (const hz of [60, 120]) for (const queue of [2, 3, 4]) {
      const run = play(new Pace(2), hz, mac, 60, queue);
      const later = Math.round(run.gaps.length * 0.15);
      expect(share(run.gaps.slice(later), (g) => Math.abs(g - SIXTY) < 1)).toBeGreaterThan(0.995);
      expect(run.sizes.length).toBeLessThan(4);
      expect(run.sizes.at(-1)![0]).toBeGreaterThan(1.5);
      expect(run.sizes.at(-1)![1]).toBeLessThan(8000);
      // Nothing waits in the queue any more.
      expect(share(run.lag.slice(later), (l) => l < 22)).toBeGreaterThan(0.99);
    }
  });
  it('draws at every refresh of a usual screen', () => {
    const run = play(new Pace(1), 60, () => 7, 30);
    expect(share(run.gaps, (g) => Math.abs(g - SIXTY) < 1)).toBe(1);
    expect(run.sizes).toHaveLength(1);
  });
  it('gives a strong card all the pixels there are, and goes back to them after a hard minute', () => {
    const run = play(new Pace(2), 60, (r, t) => (t > 20000 && t < 40000 ? 6 : 2) * r * r, 600);
    expect(Math.min(...run.sizes.map(([r]) => r))).toBeLessThan(1.7);
    expect(run.sizes.at(-1)![0]).toBe(2);
  });
  it('tries a size that was too heavy less and less often', () => {
    const run = play(new Pace(2), 60, mac, 3600);
    expect(run.sizes.length).toBeLessThan(24);
    expect(share(run.gaps, (g) => Math.abs(g - SIXTY) < 1)).toBeGreaterThan(0.995);
  });
  it('leaves room for views that are heavier than others: the hand never pulls at a queue for long', () => {
    const run = play(new Pace(2, 1.5), 120, (r, t) => mac(r) * (1 + 0.2 * Math.sin(t / 1300)), 600);
    expect(share(run.lag, (l) => l < 30)).toBeGreaterThan(0.96);
    expect(run.sizes.at(-1)![0]).toBeGreaterThan(1.4);
  });
  it('gives up no pixels for a stumble now and then', () => {
    const run = play(new Pace(2, 1.5), 60, (r, t) => mac(r) + (t % 5000 < 17 ? 60 : 0), 600);
    expect(Math.min(...run.sizes.map(([r]) => r))).toBe(1.5);
  });
  it('does not halve the pictures of a weak card, but takes the next even step where that costs little', () => {
    // 20 ms on a usual screen: 50 a second, though not even; every second refresh would be 30.
    expect(mean(play(new Pace(1), 60, () => 20, 40).gaps.slice(1000))).toBeLessThan(21);
    // 27 ms there, and 20 ms on a fast one: even steps of 33 and of 25.
    for (const [hz, cost, step] of [[60, 27, 1000 / 30], [120, 20, 25]] as const) {
      const run = play(new Pace(1), hz, () => cost, 40);
      expect(share(run.gaps.slice(-300), (g) => Math.abs(g - step) < 1)).toBe(1);
    }
    // Back to 60 when the card has time again.
    const back = play(new Pace(1), 60, (_, t) => (t < 30000 ? 27 : 6), 600);
    expect(share(back.gaps.slice(-300), (g) => Math.abs(g - SIXTY) < 1)).toBe(1);
  });
  it('draws at every refresh for light looks', () => {
    const run = play(new Pace(1.5, 1.5, true), 120, () => 4, 20);
    expect(share(run.gaps, (g) => Math.abs(g - 1000 / 120) < 0.5)).toBe(1);
  });
  it('notices when the window goes to another screen', () => {
    const p = new Pace(1);
    play(p, 60, () => 5, 10);
    p.due(20000);
    for (let i = 1; i < 200; i++) p.due(20000 + (i * 1000) / 144);
    expect(p.beat).toBeCloseTo(1000 / 144);
    expect(p.every).toBe(2);
  });
  it('makes nothing of a pause, nor of a page that is slow itself', () => {
    const p = new Pace(2);
    for (let i = 1; i < 600; i++) p.due(i * SIXTY);
    expect(p.due(90000)).toBe(true);
    expect(p.step).toBeGreaterThan(1000);
    for (let i = 1; i < 600; i++) {
      p.due(90000 + i * 2 * SIXTY);
      p.took = 21;
    }
    expect(p.ratio).toBe(2);
  });
});
