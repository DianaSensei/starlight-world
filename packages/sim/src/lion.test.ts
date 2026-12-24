import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from './game';
import { AT_ONCE, CLOTH, lionOf, lionStand, LIONS, luckAt, mouthAt, SHOULDERS, STALLS } from './lion';
import { dist, v3, type Vec } from './math';
import type { Player } from './players';
import { DAY_SECONDS, FAIR, fairAt, START_HOUR } from './terrain';

beforeAll(() => RAPIER.init());

const FLOOR = FAIR.h + 0.62;
const whims = (g: Game, v: number): void => void Object.assign(g, { whim: () => v });
/** A clear autumn evening on the festival ground, with so many beans beside the first lion. */
function evening(n: number, h = 18.5): { g: Game; ps: Player[]; run: (s: number, each?: () => void) => void } {
  const g = new Game(RAPIER);
  const w = g.world;
  w.time = (3 * 24 + h - START_HOUR) * (DAY_SECONDS / 24);
  w.wish = { season: 2, kind: 'clear' };
  whims(g, 0.9);
  const ps = Array.from({ length: n }, (_, i) => w.addPlayer(i + 1, ['Mai', 'Lan', 'Vy'][i], i + 1));
  const s = lionStand(0);
  ps.forEach((p, i) => p.body.setTranslation(v3(s.x + 0.5 * i, FLOOR, s.z + 1.2 + 0.7 * i), true));
  const run = (secs: number, each?: () => void): void => {
    for (let i = 0; i < secs * 60; i++) {
      each?.();
      g.tick();
    }
  };
  run(0.3);
  return { g, ps, run };
}
/** On open ground, one behind the other. */
function pair(n = 2, h?: number): ReturnType<typeof evening> & { at: (p: Player) => Vec; spring: (p: Player) => void } {
  const e = evening(n, h);
  for (const p of e.ps.slice(0, 2)) e.g.command(p.id, { c: 'lion', i: 0 });
  const o = fairAt(0, 0);
  e.ps.forEach((p, i) => p.body.setTranslation(v3(o.x + 1.2 * i, FLOOR, o.z), true));
  e.run(0.4);
  return { ...e, at: (p) => p.body.translation(), spring: (p) => e.g.command(p.id, { c: 'spring', t: e.g.world.time }) };
}
/** The highest that somebody gets while it runs, over the ground. */
function top(run: (s: number, each?: () => void) => void, p: Player, s = 1): number {
  let y = -9;
  run(s, () => (y = Math.max(y, p.body.translation().y - FLOOR)));
  return y;
}

describe('getting into a lion', () => {
  it('gives the first one the head and the second one the tail', () => {
    const { g, ps } = evening(3);
    const w = g.world;
    for (const p of ps) g.command(p.id, { c: 'lion', i: 0 });
    expect(w.lions!.out.map((l) => [l.i, l.head, l.tail])).toEqual([[0, 1, 2]]);
    expect(g.notes.at(-1)?.text).toMatch(/đủ đầu đủ đuôi/);
    // Whoever has the tail gets the head when that is gone, and at last the lion goes home.
    g.command(1, { c: 'lion', i: 0 });
    expect(w.lions!.out.map((l) => [l.head, l.tail])).toEqual([[2, 0]]);
    g.command(2, { c: 'lion', i: 0 });
    expect(w.lions!.out).toEqual([]);
  });
  it('is not possible from far away, nor with a number that no lion has', () => {
    const { g, ps } = evening(1);
    for (const i of [-1, LIONS, 0.5, NaN]) g.command(1, { c: 'lion', i });
    expect(g.world.lions!.out).toEqual([]);
    ps[0].body.setTranslation(v3(14, FLOOR, 30), true);
    g.command(1, { c: 'lion', i: 0 });
    expect(g.world.lions!.out).toEqual([]);
    expect(g.notes.at(-1)?.text).toMatch(/Xa quá/);
  });
  it('leaves no hand for other things, and ends in the water and when somebody goes home', () => {
    const { g, ps, run, at } = pair();
    const it = g.world.spawnItem('crate', v3(at(ps[0]).x, FLOOR, at(ps[0]).z + 0.8));
    g.command(1, { c: 'grab', item: it.id });
    expect(ps[0].carry).toBe(0);
    ps[0].body.setTranslation(v3(-45, 0, 60), true);
    ps[1].body.setTranslation(v3(-46, 0, 60), true);
    run(1.5);
    expect(g.world.lions!.out).toEqual([]);
    const e = pair();
    e.g.world.removePlayer(1);
    e.run(0.2);
    expect(e.g.world.lions!.out.map((l) => [l.head, l.tail])).toEqual([[2, 0]]);
  });
});

describe('the cloth', () => {
  it('keeps both together, and the one drags the other', () => {
    const { ps, run, at } = pair();
    const from = { ...at(ps[1]) };
    ps[0].input = { ...ps[0].input, mx: -0.8, mz: 0.6, run: true };
    let far = 0;
    run(2, () => (far = Math.max(far, dist(at(ps[0]), at(ps[1])))));
    expect(far).toBeLessThan(CLOTH + 0.25);
    expect(dist(at(ps[1]), from)).toBeGreaterThan(3);
    // Pulled apart by both, nobody gets anywhere.
    ps[1].input = { ...ps[1].input, mx: 0.8, mz: -0.6, run: true };
    run(0.5);
    const mid = { ...at(ps[0]) };
    run(1);
    expect(dist(mid, at(ps[0]))).toBeLessThan(0.6);
    expect(dist(at(ps[0]), at(ps[1]))).toBeLessThan(CLOTH + 0.25);
  });
});

describe('leaping', () => {
  it('goes high when both let go at once, and no further than the cloth when one jumps alone', () => {
    const a = pair();
    a.spring(a.ps[0]);
    a.run(AT_ONCE * 0.8);
    a.spring(a.ps[1]);
    const [h, t] = [top(a.run, a.ps[0], 0.35), a.at(a.ps[1]).y - FLOOR];
    expect(h).toBeGreaterThan(1.3);
    expect(t).toBeGreaterThan(1.2);
    expect(a.g.found).toContain('lion');
    const b = pair();
    b.spring(b.ps[0]);
    expect(top(b.run, b.ps[0])).toBeLessThan(0.45);
    expect(b.g.found).not.toContain('lion');
  });
  it('stumbles the more the later the other one is', () => {
    const highs = [0, 0.22, 0.32].map((late) => {
      const { ps, run, spring } = pair();
      spring(ps[1]);
      run(late);
      spring(ps[0]);
      return top(run, ps[0]);
    });
    expect(highs[0]).toBeGreaterThan(highs[1] + 0.2);
    expect(highs[1]).toBeGreaterThan(highs[2] + 0.1);
    expect(highs[2]).toBeGreaterThan(0.3);
  });
  it('counts from the key, not from when the news of it comes in', () => {
    const { g, ps, run } = pair();
    const t = g.world.time;
    g.command(1, { c: 'spring', t });
    run(0.3);
    g.command(2, { c: 'spring', t: t + 0.05 });
    expect(top(run, ps[0])).toBeGreaterThan(1.3);
    // Nobody gets away with a time that has not come yet, or is long gone.
    const b = pair();
    b.g.command(1, { c: 'spring', t: b.g.world.time });
    b.run(1.2);
    b.g.command(2, { c: 'spring', t: b.g.world.time - 1.2 });
    expect(top(b.run, b.ps[0])).toBeLessThan(0.45);
    b.g.command(2, { c: 'spring', t: NaN });
    b.g.command(2, { c: 'spring', t: 1e9 });
    b.run(1);
    expect(Number.isFinite(b.at(b.ps[1]).y)).toBe(true);
  });
  it('waits for the friend on a slow line, whose knees seem bent for a while longer', () => {
    const { g, ps, run } = pair();
    for (const p of ps) p.input = { ...p.input, jump: true };
    run(0.3);
    const t = g.world.time;
    ps[0].input = { ...ps[0].input, jump: false };
    g.command(1, { c: 'spring', t: t - 0.12 });
    run(0.36);
    ps[1].input = { ...ps[1].input, jump: false };
    g.command(2, { c: 'spring', t: t - 0.24 });
    expect(lionOf(g.world.lions, 1)!.up).toBe(0);
    expect(top(run, ps[0])).toBeGreaterThan(1.3);
    expect(lionOf(g.world.lions, 1)!.off).toBeLessThan(AT_ONCE);
  });
  it('bends the knees while the key is down', () => {
    const { g, ps, run } = pair();
    ps[1].input = { ...ps[1].input, jump: true };
    run(0.3);
    expect(lionOf(g.world.lions, 1)!.low).toEqual([false, true]);
    expect(ps[1].body.translation().y - FLOOR).toBeLessThan(0.1);
  });
});

describe('on the shoulders', () => {
  const climb = (): ReturnType<typeof pair> => {
    const e = pair();
    e.ps[1].input = { ...e.ps[1].input, jump: true };
    e.run(0.4);
    e.spring(e.ps[0]);
    e.run(0.9);
    return e;
  };
  it('comes down there when the friend has bent its knees, and is carried about', () => {
    const { g, ps, run, at } = climb();
    expect(lionOf(g.world.lions, 1)!.up).toBeGreaterThan(0);
    expect(at(ps[0]).y - at(ps[1]).y).toBeCloseTo(SHOULDERS, 1);
    ps[1].input = { ...ps[1].input, jump: false, mx: -0.8, mz: 0.6 };
    const from = { ...at(ps[0]) };
    run(1.5);
    expect(dist(from, at(ps[0]))).toBeGreaterThan(2);
    expect(at(ps[0]).y - at(ps[1]).y).toBeCloseTo(SHOULDERS, 1);
  });
  it('is thrown up from there by the friend, and gets down by itself', () => {
    const a = climb();
    a.spring(a.ps[1]);
    expect(top(a.run, a.ps[0])).toBeGreaterThan(SHOULDERS + 1.5);
    const b = climb();
    b.spring(b.ps[0]);
    b.run(1.2);
    expect(lionOf(b.g.world.lions, 1)!.up).toBe(0);
    expect(b.at(b.ps[0]).y - FLOOR).toBeLessThan(0.1);
  });
  it('gets tired of it', () => {
    const { g, run } = climb();
    run(13);
    expect(lionOf(g.world.lions, 1)!.up).toBe(0);
  });
  it('works with a child, which is called with the other key', () => {
    const { g, ps, run, at, spring } = pair(1);
    const call = (): void => {
      ps[0].input = { ...ps[0].input, roll: true };
      run(0.1);
      ps[0].input = { ...ps[0].input, roll: false };
      run(0.6);
    };
    call();
    expect(at(ps[0]).y - FLOOR).toBeCloseTo(SHOULDERS, 1);
    call();
    expect(at(ps[0]).y - FLOOR).toBeLessThan(0.1);
    call();
    spring(ps[0]);
    expect(top(run, ps[0])).toBeGreaterThan(SHOULDERS + 1.5);
    run(0.5);
    expect(lionOf(g.world.lions, 1)!.up).toBe(0);
    // The child is late now and then.
    spring(ps[0]);
    const best = top(run, ps[0]);
    whims(g, 0.1);
    spring(ps[0]);
    expect(top(run, ps[0])).toBeLessThan(best - 0.4);
  });
});

describe('luck', () => {
  const under = (e: ReturnType<typeof pair>, n: number): Vec => {
    const at = luckAt(e.g.world.lions!.luck[n]);
    const b = STALLS[e.g.world.lions!.luck[n].s];
    // Before it, looking at the stall.
    e.ps.forEach((p, i) => {
      p.face = b.yaw + Math.PI;
      p.input = { ...p.input, yaw: p.face };
      p.body.setTranslation(v3(at.x + Math.sin(b.yaw) * (0.5 + 1.2 * i), b.y + 0.62, at.z + Math.cos(b.yaw) * (0.5 + 1.2 * i)), true);
      p.body.setLinvel(v3(), true);
    });
    e.run(0.3);
    return at;
  };
  it('hangs at five stalls on the evening of a feast, elsewhere every day', () => {
    const { g, run } = evening(1);
    const w = g.world;
    expect(new Set(w.lions!.luck.map((x) => x.s)).size).toBe(5);
    const was = w.lions!.luck.map((x) => x.s).join();
    w.time += DAY_SECONDS;
    run(0.2);
    const now = w.lions!.luck.map((x) => x.s).join();
    w.time += DAY_SECONDS;
    run(0.2);
    expect([now, w.lions!.luck.map((x) => x.s).join()]).not.toEqual([was, was]);
    w.time += DAY_SECONDS / 2;
    run(0.2);
    expect(w.lions!.luck).toEqual([]);
  });
  it('is eaten from the ground, in a leap, and thrown up from the shoulders, and pays once', () => {
    const e = pair();
    const { g, ps, run, spring } = e;
    const w = g.world;
    const xu = g.xu;
    under(e, 0);
    g.command(1, { c: 'snap', t: g.world.time });
    run(0.2);
    expect(w.lions!.luck[0].t).toBeGreaterThan(0);
    expect(g.xu).toBe(xu + 10);
    under(e, 0);
    g.command(1, { c: 'snap', t: g.world.time });
    run(0.5);
    expect(g.xu).toBe(xu + 10);
    // From the ground the next ones are out of reach.
    under(e, 3);
    g.command(1, { c: 'snap', t: g.world.time });
    run(0.5);
    expect(w.lions!.luck[3].t).toBe(0);
    for (const n of [1, 2, 3]) {
      under(e, n);
      if (n > 1) {
        spring(ps[0]);
        spring(ps[1]);
        run(0.2);
      }
      g.command(1, { c: 'snap', t: g.world.time });
      run(1);
      expect(w.lions!.luck[n].t).toBeGreaterThan(0);
    }
    // Nobody leaps up to the last one.
    under(e, 4);
    spring(ps[0]);
    spring(ps[1]);
    run(0.2);
    g.command(1, { c: 'snap', t: g.world.time });
    run(1);
    expect(w.lions!.luck[4].t).toBe(0);
    under(e, 4);
    ps[1].input = { ...ps[1].input, jump: true };
    run(0.3);
    spring(ps[0]);
    run(0.8);
    ps[1].input = { ...ps[1].input, jump: false };
    const b = STALLS[w.lions!.luck[4].s];
    const at = luckAt(w.lions!.luck[4]);
    ps[1].body.setTranslation(v3(at.x + Math.sin(b.yaw) * 0.6, b.y + 0.62, at.z + Math.cos(b.yaw) * 0.6), true);
    run(0.3);
    spring(ps[1]);
    run(0.2);
    g.command(1, { c: 'snap', t: g.world.time });
    run(0.6);
    expect(w.lions!.luck[4].t).toBeGreaterThan(0);
    expect(g.found).toEqual(expect.arrayContaining(['lion_up', 'lion_all']));
  });
  it('is caught by a bite that was right in the picture, though the news of it comes in late', () => {
    for (const honest of [true, false]) {
      const e = pair(2, 18);
      const { g, ps, run, spring } = e;
      under(e, 3);
      spring(ps[0]);
      spring(ps[1]);
      run(0.25);
      const t = g.world.time;
      run(0.35);
      g.command(1, { c: 'snap', t: honest ? t : g.world.time });
      run(0.5);
      expect(g.world.lions!.luck[3].t > 0).toBe(honest);
    }
  });
  it('comes to whoever gets a nip', () => {
    const e = pair(3);
    const { g, ps, run, at } = e;
    const m = mouthAt(at(ps[0]), ps[0].face);
    ps[2].body.setTranslation(v3(m.x, FLOOR, m.z), true);
    run(0.02);
    g.command(1, { c: 'snap', t: g.world.time });
    expect(top(run, ps[2])).toBeGreaterThan(0.15);
    const heard = (): number => g.notes.filter((n) => n.to === 3 && /đớp trúng/.test(n.text)).length;
    expect(heard()).toBe(1);
    // Again and again is fun, but need not be told every time.
    ps[2].body.setTranslation(v3(m.x, FLOOR, m.z), true);
    g.command(1, { c: 'snap', t: g.world.time });
    expect(top(run, ps[2])).toBeGreaterThan(0.15);
    expect(heard()).toBe(1);
  });
});
