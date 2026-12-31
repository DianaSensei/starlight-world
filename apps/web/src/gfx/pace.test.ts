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
function play(pace: Pace, hz: number, cost: (ratio: number, t: number) => number, seconds: number, queue = 3, took = 4, behind: (t: number) => number = () => 0): Run {
  const beat = (pace.beat = 1000 / hz);
  const out: Run = { gaps: [], lag: [], sizes: [[pace.ratio, 0]] };
  let free = 0;
  let last = 0;
  let busy = 0;
  let on: number[] = [];
  let marks: number[] = [];
  let t = 0;
  pace.waits = () => (marks = marks.filter((end) => end > t)).length;
  for (let n = 1; n * beat < seconds * 1000; n++) {
    t = n * beat;
    on = on.filter((end) => end > t);
    if (on.length >= queue || busy > t || !pace.due(t)) continue;
    if (last) out.gaps.push(t - last);
    last = t;
    // So long the page needs to say what is to be drawn. What it cannot do in time comes at a later refresh.
    pace.took = took;
    busy = t + took;
    free = Math.max(free, busy) + cost(pace.ratio, t);
    on.push(free);
    marks.push(free + behind(t));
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
const FAST = 1000 / 120;
const quick = (p: Pace): Pace => Object.assign(p, { all: true });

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
  it('ends a try that fails before it shows', () => {
    for (const [hz, queue] of [[60, 2], [60, 3], [120, 2], [120, 3]] as const) {
      const run = play(new Pace(2, 1.5), hz, mac, 1800, queue);
      const tries = run.sizes.filter(([r], i) => i && r > run.sizes[i - 1][0]).length;
      const late = run.gaps.filter((g) => g > SIXTY + 1).length;
      expect(tries).toBeGreaterThan(4);
      expect(late / tries).toBeLessThan(4);
    }
  });
  it('does not let pictures wait behind a queue, though none comes late', () => {
    // The larger size does well for ten seconds. Then the way leads into a busier part of the town, where it is a little more than the card can do.
    for (const hz of [60, 120]) {
      let since = 0;
      const run = play(new Pace(1.68, 1.5), hz, (r, t) => {
        if (r > 1.5) since ||= t;
        return since && r > 1.5 && t > since + 10000 ? 18 : 13;
      }, 45, 14);
      expect(run.sizes.map(([r]) => r)).toEqual([1.5, 1.68, 1.5]);
      expect(share(run.gaps, (g) => g < SIXTY + 1)).toBe(1);
      expect(run.lag.filter((l) => l > 80).length).toBeLessThan(20);
    }
  });
  it('goes back by no more than it has to', () => {
    // A size that had been good for long is a little too much in a new part of the town.
    const run = play(new Pace(2, 1.6, 1.6, [1.65]), 60, (r) => 3.5 + 5.4 * r * r, 20, 6);
    expect(run.sizes.length).toBeLessThan(4);
    expect(run.sizes.at(-1)![0]).toBeGreaterThan(1.45);
    expect(share(run.gaps.slice(300), (g) => g < SIXTY + 1)).toBe(1);
  });
  it('keeps the queue short as well when there is no smaller size', () => {
    // As many pictures as the card can do, and the hand no further behind than it has to be.
    for (const [cost, rate] of [[17.5, 57], [20, 50]] as const) {
      const run = play(new Pace(1), 60, () => cost, 40, 6);
      expect(1000 / mean(run.gaps.slice(600))).toBeCloseTo(rate, 0);
      expect(share(run.lag.slice(600), (l) => l < 80)).toBe(1);
    }
  });
  it('tells a card that stood still for once from one with too much to do', () => {
    // A new place brings a new shader, and all that waits behind it is late by no fault of the size.
    for (const hz of [60, 120]) for (const still of [60, 100, 160, 230, 400]) for (const each of [11, 13, 14]) {
      let n = 0;
      const run = play(new Pace(1.5), hz, (_, t) => (t > 6000 * (n + 1) && ++n ? still : each), 40, 6);
      expect(n).toBeGreaterThan(4);
      expect(Math.min(...run.sizes.map(([r]) => r)), `${still} ms at ${hz} Hz with ${each} ms for each`).toBe(1.5);
    }
  });
  it('does not take a slow moment in a new place for too much to do', () => {
    // As seen when a bean came to the woods: more and more pictures wait before the card is through with it, some 0.4 s later.
    for (const hz of [60, 120]) for (const [size, long] of [[1.5, 150], [1.5, 250], [1, 150], [1, 250]] as const) {
      const pace = new Pace(size);
      const run = play(pace, hz, (_, t) => (t % 9000 > 8000 && t % 9000 < 8000 + long ? 30 : 9), 60, 14);
      expect(run.sizes, `${long} ms at ${hz} Hz`).toEqual([[size, 0]]);
      expect(pace.every * pace.beat).toBeCloseTo(SIXTY, 1);
      expect(share(run.gaps, (g) => g < SIXTY + 1)).toBeGreaterThan(0.995);
    }
  });
  it('nor in the middle of a try, though some come late at the end of it', () => {
    // To make the picture smaller while many wait stops the game until the card is through with all of them. A browser lets some 14 wait.
    for (const hz of [60, 120]) for (const all of [false, true]) for (const long of [100, 150, 200]) {
      let since = 0;
      const pace = Object.assign(new Pace(1.68, 1.5), { all });
      const run = play(pace, hz, (r, t) => {
        if (r > 1.5) since ||= t;
        return since && t > since + 6000 && t < since + 6000 + long ? (pace.quick ? 16 : 30) : pace.quick ? 6 : 10;
      }, 60, 14);
      expect(run.sizes.map(([r]) => r), `${long} ms at ${hz} Hz, all ${all}`).toEqual([1.5, 1.68]);
    }
  });
  it('lets a card that needs a moment to get going catch up', () => {
    // Some twenty pictures wait three deep, and then no more.
    const run = play(new Pace(2, 1.5), 60, (_, t) => (t > 9000 && t < 9500 ? 18 : t < 9900 ? 14 : 12), 20, 6);
    expect(Math.min(...run.sizes.map(([r]) => r))).toBe(1.5);
  });
  it('makes nothing of marks that always come late', () => {
    // A browser may tell of a picture only some pictures later, though the card has long been through with it.
    for (const hz of [60, 120]) for (const all of [false, true]) for (const behind of [35, 50, 70, 100]) for (const [most, size] of [[2, 1.5], [1, 1]] as const) {
      const run = play(Object.assign(new Pace(most, size), { all }), hz, () => 4, 60, 3, 3, () => behind);
      expect(run.sizes.at(-1)![0], `${behind} ms at ${hz} Hz, all ${all}`).toBe(most);
      expect(share(run.gaps, (g) => g < (all && hz > 60 ? FAST : SIXTY) + 1)).toBeGreaterThan(0.999);
    }
  });
  it('loses no more than one step to marks that come late from some time on', () => {
    for (const hz of [60, 120]) {
      const run = play(new Pace(2, 2), hz, () => 4, 60, 3, 3, (t) => (t < 10000 ? 0 : 70));
      expect(Math.min(...run.sizes.map(([r]) => r))).toBeGreaterThan(2 * 0.95);
      expect(run.gaps.filter((g) => g > SIXTY + 1).length).toBe(0);
    }
  });
  it('ends a try as well when the late ones come a little apart', () => {
    for (const hz of [60, 120]) {
      // The larger size does well for ten seconds. Then the way leads into a busier part of the town, where every 18th picture is far too much.
      let [since, n] = [0, 0];
      const run = play(new Pace(1.68, 1.5), hz, (r, t) => {
        if (r > 1.5) since ||= t;
        return since && r > 1.5 && t > since + 10000 && ++n % 18 === 0 ? 60 : 8;
      }, 45, 2);
      expect(run.sizes[1][0]).toBeGreaterThan(1.5);
      expect(run.sizes[2][0]).toBe(1.5);
      expect(n).toBeLessThan(18 * 3 + 6);
    }
  });
  it('does not try again on the next visit what was too heavy on the last one', () => {
    for (const [hz, all] of [[60, false], [120, false], [120, true]] as const) {
      const cost = all ? (r: number): number => 2.4 + 3.4 * r * r : mac;
      const visit = (sizes: readonly [number, number], tops: readonly [number?, number?]): [Run, Pace] => {
        const p = Object.assign(new Pace(2, ...sizes, tops), { all });
        return [play(p, hz, cost, 300), p];
      };
      const [first, p] = visit([1.5, 1.1], []);
      expect(first.sizes.length).toBeGreaterThan(3);
      const { ratio, heavy } = p.proven;
      expect(heavy).toBeGreaterThan(ratio);
      const [again, q] = visit([ratio, ratio], [heavy, heavy]);
      expect(again.sizes).toEqual([[ratio, 0]]);
      expect(q.proven).toEqual({ ratio, heavy });
      // Closed in the middle of a try, it does not begin with that size either.
      expect(visit([heavy!, heavy!], [heavy, heavy])[0].sizes[0][0]).toBeLessThan(heavy! * 0.95);
    }
  });
  it('forgets that a size was too heavy once it is not any more', () => {
    const p = new Pace(2, 1.5, 1.5, [1.6]);
    play(p, 60, () => 5, 1500);
    expect(p.proven).toEqual({ ratio: 2, heavy: undefined });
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
  it('draws at every refresh where that is wanted, with a size of its own', () => {
    const p = quick(new Pace(1.5));
    expect(share(play(p, 120, () => 4, 20).gaps, (g) => Math.abs(g - FAST) < 0.5)).toBe(1);
    // As heavy as the middle looks: fewer pixels, though in time.
    const run = play(quick(new Pace(2, 1.5, 1.1)), 120, (r) => 3 + 3.4 * r * r, 120);
    expect(share(run.gaps.slice(1500), (g) => Math.abs(g - FAST) < 0.5)).toBeGreaterThan(0.98);
    expect(run.sizes.at(-1)![0]).toBeGreaterThan(1.05);
    expect(run.sizes.at(-1)![0]).toBeLessThan(1.4);
  });
  it('goes back to an even 60 with its sharp picture within seconds when there is no time for more, and seldom tries again', () => {
    // Too much for the card even with the fewest pixels, and too much for the page itself.
    for (const [cost, took] of [[(r: number) => 5.5 + 4.5 * r * r, 4], [() => 3, 9]] as const) {
      const p = quick(new Pace(2, 1.45, 1.1));
      const run = play(p, 120, cost, 3600, 3, took);
      let at = 0;
      const swift = run.gaps.map((g) => [(at += g), g]).filter(([, g]) => g < FAST + 1).map(([t]) => t);
      // It tries at the start and after 15 and 30 minutes more, and each time it knows within 15 seconds.
      expect(swift.filter((t) => t > 15000 && t < 900000).length).toBeLessThan(30);
      expect(swift.length * FAST).toBeLessThan(45000);
      expect(share(run.gaps, (g) => Math.abs(g - SIXTY) < 1)).toBeGreaterThan(0.97);
      expect(p.quick).toBe(false);
      expect(p.ratio).toBeGreaterThan(1.3);
    }
  });
  it('takes less care of edges before it gives up', () => {
    const p = quick(new Pace(2, 1.5, 1.1));
    const run = play(p, 120, (r) => (p.lean ? 3.4 : 5.4) + 4.4 * r * r, 60);
    expect([p.quick, p.lean, p.ratio]).toEqual([true, true, 1]);
    expect(share(run.gaps.slice(-3000), (g) => Math.abs(g - FAST) < 0.5)).toBeGreaterThan(0.98);
    p.all = false;
    expect(p.lean).toBe(false);
  });
  it('takes the choice back at once, and finds the size it had before', () => {
    const p = quick(new Pace(2, 1.5, 1.1));
    play(p, 120, () => 3, 2);
    expect([p.quick, p.every, p.ratio]).toEqual([true, 1, 1.1]);
    p.all = false;
    expect([p.quick, p.every, p.ratio]).toEqual([false, 2, 1.5]);
  });
  it('has nothing to choose on a usual screen, and notices a faster one', () => {
    const p = quick(new Pace(2, 1.5, 1.1));
    expect([p.choice, p.quick, p.every, p.ratio]).toEqual([false, false, 1, 1.5]);
    p.beat = 1000 / 144;
    expect([p.choice, p.quick, p.every, p.ratio]).toEqual([true, true, 1, 1.1]);
  });
  it('notices when the window goes to another screen', () => {
    const p = new Pace(1);
    play(p, 60, () => 5, 10);
    p.due(20000);
    for (let i = 1; i < 200; i++) p.due(20000 + (i * 1000) / 144);
    expect(p.beat).toBeCloseTo(1000 / 144);
    expect(p.every).toBe(2);
  });
  it('does not blame the machine for a slower screen', () => {
    const p = quick(new Pace(2, 1.5, 1.1));
    let t = 0;
    const on = (hz: number, seconds: number): void => {
      for (let i = 0; i < hz * seconds; i++) {
        p.due((t += 1000 / hz));
        p.took = 4;
      }
    };
    on(120, 10);
    expect([p.quick, p.choice]).toEqual([true, true]);
    on(60, 20);
    expect([p.quick, p.choice, p.tired]).toEqual([false, false, false]);
    on(120, 3);
    expect([p.quick, p.choice]).toEqual([true, true]);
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

  it('tells how the last ten seconds looked', () => {
    const p = new Pace(1);
    expect(p.lately).toBeNull();
    play(p, 60, () => 7, 30);
    expect(p.lately!.rate).toBeCloseTo(60, 0);
    expect(p.lately!.late).toBe(0);
    // One picture a second comes a refresh late.
    const q = quick(new Pace(1));
    play(q, 120, (_r, t) => (t % 1000 < 8.4 ? 14 : 2), 30, 1);
    expect(q.lately!.rate).toBeGreaterThan(110);
    expect(q.lately!.rate).toBeLessThan(120);
    expect(q.lately!.late).toBeGreaterThan(0.004);
    expect(q.lately!.late).toBeLessThan(0.02);
  });
});
