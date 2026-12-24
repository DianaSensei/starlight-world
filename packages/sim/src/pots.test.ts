import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import type { WorldEvent } from './events';
import { fairOf } from './fair';
import { Game } from './game';
import { makeRng, v3, type Vec } from './math';
import type { Player } from './players';
import { bellyAt, BEAM, CALLERS, callOut, clothOf, DOWN, knotAt, POT_XU, POTS, rattle, SEEKS, STANDS, stepPots, swayOf, takeCloth, TURNS, whack, WORDS, type PotKind } from './pots';
import { DAY_SECONDS, FAIR, fairAt, fairOn, START_HOUR } from './terrain';

beforeAll(() => RAPIER.init());

const at = (h: number, day = 1): number => (day * 24 + h - START_HOUR) * (DAY_SECONDS / 24);
const [LEFT, RIGHT, ON, BACK, ROUND, HIT] = [0, 1, 2, 3, 4, 5];

interface Town {
  g: Game;
  ps: Player[];
  heard: WorldEvent[];
  run: (s: number, each?: () => void) => void;
}
/** Beans at the place where the cloth lies; `h`: hour of the second day, which is dry. */
function town(n = 1, h = 12): Town {
  const g = new Game(RAPIER);
  const w = g.world;
  w.wish = { season: 1, kind: 'clear' };
  w.time = at(h);
  const ps = Array.from({ length: n }, (_, i) => {
    const p = w.addPlayer(i + 1, `Đậu ${i + 1}`, i);
    const s = STANDS[i % 2];
    p.body.setTranslation(v3(s.x + 0.3 * (i >> 1), FAIR.h + 0.65, s.z + 0.3 * (i >> 1)), true);
    return p;
  });
  const heard: WorldEvent[] = [];
  const run = (s: number, each?: () => void): void => {
    for (let i = 0; i < s * 60; i++) {
      each?.();
      g.tick();
      heard.push(...w.events);
      w.events = [];
    }
  };
  run(0.3);
  return { g, ps, heard, run };
}
/** Stands `f` metres before pot `i`, `s` metres beside it, looking across the beam. */
function before(t: Town, p: Player, i: number, f: number, s = 0): number {
  const b = t.g.world.pots!.pots[i];
  const to = bellyAt({ ...b, at: -1e6 }, i, t.g.world.time);
  const { a, b: across } = fairOn(to.x, to.z);
  const q = fairAt(a - s, across - f);
  p.body.setTranslation(v3(q.x, FAIR.h + 0.62, q.z), true);
  p.body.setLinvel(v3(), true);
  p.input.yaw = Math.atan2(0.6, 0.8);
  return p.input.yaw;
}
/** Which pot holds this; hung by hand if the set has none. */
function pot(t: Town, k: PotKind): number {
  const { pots } = t.g.world.pots!;
  const i = pots.findIndex((p) => p.k === k);
  if (i >= 0) return i;
  pots[2].k = k;
  return 2;
}

describe('clay pots', () => {
  it('hang from the beam, swing like a pendulum and come to rest', () => {
    const t = town();
    const { pots } = t.g.world.pots!;
    expect(pots.length).toBe(POTS);
    const now = t.g.world.time;
    for (let i = 0; i < POTS; i++) {
      expect(knotAt(i).y).toBeCloseTo(FAIR.h + BEAM);
      expect(bellyAt({ ...pots[i], at: -1e6 }, i, now).y - FAIR.h).toBeGreaterThan(1.7);
    }
    const p = { k: 'xu' as const, t: 0, at: 100, la: 0, lb: 0, a: 2, b: 0 };
    const lean = (u: number): number => swayOf(p, 0, 100 + u).a;
    expect(lean(0)).toBe(0);
    expect(lean(0.4)).toBeGreaterThan(0.3);
    // A quarter of a turn later it goes back; 0.75 m of string swing once in 1.74 s.
    expect(lean(0.87)).toBeCloseTo(0, 1);
    expect(lean(1.3)).toBeLessThan(-0.2);
    expect(Math.abs(lean(12))).toBeLessThan(0.02);
    expect(lean(40)).toBe(0);
    t.g.world.dispose();
  });

  it('gives cloth and stick to two beans, each by one of the places, and takes them back', () => {
    const t = town(3);
    const [a, b, c] = t.ps;
    const w = t.g.world;
    a.body.setTranslation(v3(FAIR.x - 20, 6, FAIR.z), true);
    expect(takeCloth(t.g, a)).toMatch(/Xa quá/);
    a.body.setTranslation(v3(STANDS[0].x, FAIR.h + 0.65, STANDS[0].z), true);
    expect(takeCloth(t.g, a)).toBeUndefined();
    const { hung } = w.pots!;
    t.run(0.2);
    expect(takeCloth(t.g, b)).toBeUndefined();
    // The second one joins; the set stays as it hangs.
    expect(w.pots!.hung).toBe(hung);
    expect(takeCloth(t.g, c)).toMatch(/Hết khăn/);
    expect(w.pots!.cloths.map((x) => x.who)).toEqual([1, 2]);
    expect(takeCloth(t.g, a)).toBeUndefined();
    expect(w.pots!.cloths.map((x) => x.who)).toEqual([2]);
    // Hands that hold a stick hold nothing else.
    t.g.command(b.id, { c: 'snow' });
    expect(t.g.notes.at(-1)!.text).toMatch(/cầm gậy/);
    w.removePlayer(b.id);
    t.run(0.2);
    expect(w.pots!.cloths.length).toBe(0);
    w.dispose();
  });

  it('hangs in a new order while the bean is turned round, and only then lets it walk, slowly and never off the ground', () => {
    const t = town();
    const [p] = t.ps;
    const w = t.g.world;
    const orders = new Set<string>();
    for (let i = 0; i < 6; i++) {
      takeCloth(t.g, p);
      orders.add(w.pots!.pots.map((x) => x.k).join());
      takeCloth(t.g, p);
      t.run(0.5);
    }
    expect(orders.size).toBeGreaterThan(3);
    takeCloth(t.g, p);
    const from = { ...p.body.translation() };
    const yaw = Math.atan2(0.6, 0.8);
    Object.assign(p.input, { mx: Math.sin(yaw), mz: Math.cos(yaw), run: true, jump: true, yaw: 2 });
    whack(t.g, p, 0);
    expect(clothOf(w.pots, p.id)!.swings).toBe(3);
    t.run(TURNS - 0.2);
    expect(Math.hypot(p.body.translation().x - from.x, p.body.translation().z - from.z)).toBeLessThan(0.05);
    t.run(1.5);
    const gone = Math.hypot(p.body.translation().x - from.x, p.body.translation().z - from.z);
    expect(gone).toBeGreaterThan(1.2);
    expect(gone).toBeLessThan(2.4);
    expect(p.body.translation().y - FAIR.h).toBeLessThan(0.75);
    // It looks where its head turns, not where it goes.
    expect(p.face).toBeCloseTo(2);
    w.dispose();
  });

  it('breaks a pot in front of the stick, pushes one beside it, and leaves the others', () => {
    const t = town();
    const [p] = t.ps;
    const w = t.g.world;
    for (const [f, s, what] of [[0.9, 0, 'hit'], [0.25, 0.2, 'hit'], [1.5, -0.4, 'hit'], [0.9, 0.62, 'near'], [1.95, 0, 'near'], [3, 0, 'miss'], [-1.2, 0, 'miss']] as const) {
      p.body.setTranslation(v3(STANDS[0].x, FAIR.h + 0.65, STANDS[0].z), true);
      takeCloth(t.g, p);
      t.run(TURNS + 0.1);
      for (const x of w.pots!.pots) x.at = -1e6;
      t.heard.length = 0;
      const i = s < 0 ? 4 : 0;
      const yaw = before(t, p, i, f, s);
      whack(t.g, p, yaw);
      const e = w.events.find((x) => x.t === 'whack');
      const got = e?.t === 'whack' ? (e.pot === i ? 'hit' : e.near === i ? 'near' : e.pot < 0 && e.near < 0 ? 'miss' : 'other') : 'none';
      expect(got, `${f} ahead, ${s} beside`).toBe(what);
      t.run(DOWN + 0.2);
      expect(!!w.pots!.pots[i].t).toBe(what === 'hit');
      expect(t.heard.some((x) => x.t === 'pot')).toBe(what === 'hit');
      const { a, b } = swayOf(w.pots!.pots[i], i, w.time);
      if (what === 'near') expect(Math.hypot(a, b)).toBeGreaterThan(0.12);
      if (clothOf(w.pots, p.id)) takeCloth(t.g, p);
      t.run(1.2);
    }
    w.dispose();
  });

  it('ends after three swings, at the first broken pot, when time is over, or far from the ground', () => {
    const t = town();
    const [p] = t.ps;
    const w = t.g.world;
    const on = (): boolean => !!clothOf(w.pots, p.id);
    takeCloth(t.g, p);
    t.run(TURNS + 0.1);
    for (let i = 0; i < 3; i++) {
      whack(t.g, p, before(t, p, 2, -3));
      // Too soon for another one.
      whack(t.g, p, p.input.yaw);
      expect(clothOf(w.pots, p.id)!.swings).toBe(2 - i);
      t.run(0.9);
    }
    t.run(0.6);
    expect(on()).toBe(false);
    expect(t.g.notes.at(-1)!.text).toMatch(/trượt/);
    takeCloth(t.g, p);
    p.body.setTranslation(v3(STANDS[0].x, FAIR.h + 0.65, STANDS[0].z), true);
    takeCloth(t.g, p);
    t.run(TURNS + 0.1);
    whack(t.g, p, before(t, p, 1, 0.9));
    t.run(1.6);
    expect(on()).toBe(false);
    expect(w.pots!.pots.filter((x) => x.t).length).toBe(1);
    expect(t.g.found).toContain('pot');
    // Somebody hangs a new set a little later.
    t.run(10);
    expect(w.pots!.pots.filter((x) => x.t).length).toBe(0);
    p.body.setTranslation(v3(STANDS[0].x, FAIR.h + 0.65, STANDS[0].z), true);
    takeCloth(t.g, p);
    t.run(TURNS + SEEKS + 0.3);
    expect(on()).toBe(false);
    takeCloth(t.g, p);
    const far = fairAt(0, -14);
    p.body.setTranslation(v3(far.x, 5, far.z), true);
    t.run(0.3);
    expect(on()).toBe(false);
    w.dispose();
  }, 20000);

  it('holds money and sweets only during a feast, and less of it after the third', () => {
    const noon = town(1, 12);
    expect(noon.g.world.pots!.pots.map((p) => p.k).sort()).toEqual(['bell', 'flour', 'hen', 'soot', 'water']);
    noon.g.world.dispose();
    const t = town(1, 17);
    const w = t.g.world;
    expect(fairOf(w.time, w.wish)?.on).toBe(true);
    const [p] = t.ps;
    const paid: number[] = [];
    for (let i = 0; i < 4; i++) {
      p.body.setTranslation(v3(STANDS[0].x, FAIR.h + 0.65, STANDS[0].z), true);
      expect(takeCloth(t.g, p)).toBeUndefined();
      const kinds = w.pots!.pots.map((x) => x.k);
      expect(kinds).toContain('xu');
      expect(kinds).toContain('sweets');
      expect(new Set(kinds).size).toBe(POTS);
      t.run(TURNS + 0.1);
      const xu = t.g.xu;
      whack(t.g, p, before(t, p, kinds.indexOf('xu'), 0.9));
      t.run(1.6);
      paid.push(t.g.xu - xu);
    }
    // The first one is a discovery as well.
    expect(paid[0]).toBe(POT_XU + 60);
    expect(paid.slice(1)).toEqual([POT_XU, POT_XU, 5]);
    w.dispose();
  }, 20000);

  it('washes, whitens, blackens, and flour near a flame goes off', () => {
    const t = town(2);
    const [p, o] = t.ps;
    const w = t.g.world;
    const open = (k: PotKind): void => {
      p.body.setTranslation(v3(STANDS[0].x, FAIR.h + 0.65, STANDS[0].z), true);
      expect(takeCloth(t.g, p)).toBeUndefined();
      const i = pot(t, k);
      t.run(TURNS + 0.1);
      const yaw = before(t, p, i, 0.9);
      const to = bellyAt(w.pots!.pots[i], i, w.time);
      // The friend stands right under it, behind the beam.
      const { a, b } = fairOn(to.x, to.z);
      const q = fairAt(a, b + 0.8);
      o.body.setTranslation(v3(q.x, FAIR.h + 0.62, q.z), true);
      whack(t.g, p, yaw);
      t.run(1.6);
    };
    open('flour');
    expect([p.dust?.k, o.dust?.k]).toEqual(['flour', 'flour']);
    open('soot');
    expect([p.dust?.k, o.dust?.k]).toEqual(['soot', 'soot']);
    p.coat = { k: 'soap', s: 20 };
    open('water');
    expect([p.dust, o.dust, p.coat]).toEqual([undefined, undefined, undefined]);
    expect(w.time - p.wet).toBeLessThan(2);
    expect(t.g.found).not.toContain('dust');
    // A star that has just fallen is hot enough.
    const spot = knotAt(0);
    const star = w.spawnItem('star', v3(spot.x, FAIR.h + 0.4, spot.z));
    w.pots!.pots.forEach((x, i) => (x.k = i ? 'soot' : 'flour'));
    p.body.setTranslation(v3(STANDS[0].x, FAIR.h + 0.65, STANDS[0].z), true);
    takeCloth(t.g, p);
    w.pots!.pots.forEach((x, i) => (x.k = i ? 'soot' : 'flour'));
    t.run(TURNS + 0.1);
    whack(t.g, p, before(t, p, 0, 0.9));
    t.run(DOWN + 0.1);
    expect(t.heard.some((e) => e.t === 'boom')).toBe(true);
    expect(t.g.found).toContain('dust');
    expect(p.dust?.k).toBe('soot');
    w.removeItem(star.id);
    // It wears off, and the sea takes it at once.
    p.body.setTranslation(v3(-45, 0, 20), true);
    t.run(1.2);
    expect(p.swim).toBe(true);
    expect(p.dust).toBeUndefined();
    w.dispose();
  }, 20000);

  it('lets a hen out, one that nobody was looking at', () => {
    const t = town();
    const [p] = t.ps;
    const w = t.g.world;
    takeCloth(t.g, p);
    const i = pot(t, 'hen');
    t.run(TURNS + 0.1);
    whack(t.g, p, before(t, p, i, 0.9));
    t.run(DOWN + 0.4);
    const hens = t.g.herd.filter((h) => w.items.get(h)!.kind === 'hen' && Math.hypot(w.itemPos(h).x - knotAt(i).x, w.itemPos(h).z - knotAt(i).z) < 6);
    expect(hens.length).toBe(1);
    expect(t.g.found).toContain('coop');
    expect(t.g.herd.length).toBe(new Set(t.g.herd).size);
    // It stays here, and does not hurry home over the sea.
    t.run(8);
    expect(w.itemPos(hens[0]).y).toBeGreaterThan(2);
    w.dispose();
  }, 20000);

  it('knocks friends and goods aside that stand in the way', () => {
    const t = town(2);
    const [p, o] = t.ps;
    const w = t.g.world;
    takeCloth(t.g, p);
    t.run(TURNS + 0.1);
    const a = fairAt(-4, -1);
    const [b, c] = [fairAt(-4, 0), fairAt(-3.8, -0.1)];
    p.body.setTranslation(v3(a.x, FAIR.h + 0.62, a.z), true);
    o.body.setTranslation(v3(b.x, FAIR.h + 0.62, b.z), true);
    const crate = w.spawnItem('crate', v3(c.x, FAIR.h + 0.3, c.z));
    t.run(0.2);
    const [was, lay] = [{ ...o.body.translation() }, { ...w.itemPos(crate.id) }];
    whack(t.g, p, Math.atan2(b.x - a.x, b.z - a.z));
    t.run(1);
    const far = (x: Vec, y: Vec): number => Math.hypot(x.x - y.x, x.z - y.z);
    expect(far(was, o.body.translation())).toBeGreaterThan(0.6);
    expect(far(lay, w.itemPos(crate.id))).toBeGreaterThan(0.08);
    w.dispose();
  });

  it('can be rattled by those who see, and knocked with the head', () => {
    const t = town(2);
    const [p, o] = t.ps;
    const w = t.g.world;
    t.run(12);
    const still = (i: number): number => {
      const { a, b } = swayOf(w.pots!.pots[i], i, w.time);
      return Math.hypot(a, b);
    };
    expect(still(1)).toBeLessThan(0.02);
    before(t, p, 1, 1);
    rattle(t.g, p, 1);
    t.run(0.35);
    expect(still(1)).toBeGreaterThan(0.15);
    // Not with the cloth on.
    o.body.setTranslation(v3(STANDS[1].x, FAIR.h + 0.65, STANDS[1].z), true);
    takeCloth(t.g, o);
    t.run(TURNS + 10);
    before(t, o, 3, 0.8);
    rattle(t.g, o, 3);
    t.run(0.3);
    expect(still(3)).toBeLessThan(0.03);
    const to = bellyAt(w.pots!.pots[4], 4, w.time);
    p.body.setTranslation(v3(to.x + 0.1, FAIR.h + 0.62, to.z), true);
    t.run(0.2);
    p.input.jump = true;
    t.run(0.5);
    expect(still(4)).toBeGreaterThan(0.03);
    w.dispose();
  }, 20000);

  it('is found by listening: Bống tells the way, and Tèo the opposite', () => {
    const t = town();
    const [p] = t.ps;
    const w = t.g.world;
    takeCloth(t.g, p);
    t.run(TURNS + 0.1);
    w.pots!.pots.forEach((x, i) => (x.k = i === 2 ? 'xu' : 'soot'));
    const words = (put: () => void): (string | undefined)[] => {
      put();
      const n = t.heard.length;
      t.run(3.4, put);
      const said = t.heard.slice(n).flatMap((e) => (e.t === 'call' && e.to === p.id ? [e] : []));
      return [-1, -2].map((who) => said.filter((e) => e.who === who).map((e) => WORDS[e.w]).at(-1));
    };
    expect(words(() => void before(t, p, 2, 3))).toEqual([WORDS[ON], WORDS[HIT]]);
    expect(words(() => void before(t, p, 2, 0.9))).toEqual([WORDS[HIT], WORDS[ROUND]]);
    expect(words(() => void (p.input.yaw = before(t, p, 2, 3) + Math.PI))).toEqual([WORDS[ROUND], WORDS[ON]]);
    // Yaw grows to the left, so somebody who looks too far left has to go right.
    expect(words(() => void (p.input.yaw = before(t, p, 2, 3) + 0.7))).toEqual([WORDS[RIGHT], WORDS[LEFT]]);
    expect(words(() => void (p.input.yaw = before(t, p, 2, 3) - 0.7))).toEqual([WORDS[LEFT], WORDS[RIGHT]]);
    expect(words(() => void before(t, p, 2, 0.05))).toEqual([WORDS[BACK], WORDS[ON]]);
    expect(CALLERS.map((c) => c.name)).toEqual(['Bống', 'Tèo']);
    w.dispose();
  }, 30000);

  it('a friend who calls silences the children, and the find is for both', () => {
    const t = town(2);
    const [p, o] = t.ps;
    const w = t.g.world;
    takeCloth(t.g, p);
    t.run(TURNS + 0.1);
    const side = fairAt(1, 1);
    o.body.setTranslation(v3(side.x, FAIR.h + 0.62, side.z), true);
    before(t, p, 2, 3);
    callOut(t.g, o, ON);
    callOut(t.g, o, LEFT);
    callOut(t.g, p, HIT);
    const n = t.heard.length;
    t.run(3);
    const calls = t.heard.slice(n).flatMap((e) => (e.t === 'call' ? [e] : []));
    expect(calls.map((e) => [e.who, e.w, e.to])).toEqual([[o.id, ON, p.id]]);
    const yaw = before(t, p, 2, 1);
    callOut(t.g, o, HIT);
    t.run(0.5);
    whack(t.g, p, yaw);
    t.run(0.6);
    expect(t.g.found).toContain('pot2');
    w.dispose();
  });

  it('two at once: a friend calls to the one it looks at', () => {
    const t = town(3);
    const [a, b, o] = t.ps;
    takeCloth(t.g, a);
    takeCloth(t.g, b);
    t.run(TURNS + 0.1);
    const put = (p: Player, x: number, y: number): Vec => {
      const q = fairAt(x, y);
      p.body.setTranslation(v3(q.x, FAIR.h + 0.62, q.z), true);
      return v3(q.x, 0, q.z);
    };
    const [pa, pb, po] = [put(a, 2, 0), put(b, 10, 0), put(o, 6, -5)];
    for (const [to, id] of [[pa, a.id], [pb, b.id]] as const) {
      o.input.yaw = Math.atan2(to.x - po.x, to.z - po.z);
      callOut(t.g, o, HIT);
      expect(t.g.world.events.flatMap((e) => (e.t === 'call' && e.who === o.id ? [e.to] : [])).at(-1)).toBe(id);
      t.run(0.5);
    }
    t.g.world.dispose();
  });

  it('can be won by ear alone: most rounds, and not in a moment', () => {
    const g = new Game(RAPIER);
    const w = g.world;
    w.wish = { season: 1, kind: 'clear' };
    const times: number[] = [];
    let won = 0;
    const N = 12;
    for (let seed = 1; seed <= N; seed++) {
      const r = makeRng(seed * 131 + 7);
      w.time = at(12) + seed * 61;
      const p = w.addPlayer(seed, 'An', 0);
      p.body.setTranslation(v3(STANDS[0].x, FAIR.h + 0.65, STANDS[0].z), true);
      takeCloth(g, p);
      p.input.yaw = r() * 6.28;
      // Hears Bống only, about half a second late. Turns a little at each word, half as much when it has gone too far, and walks while it is told to.
      let due = 0;
      let next = -1;
      let step = 0.6;
      let way = 0;
      let turn = 0;
      let walk = 0;
      const from = w.time;
      while (clothOf(w.pots, p.id) && w.time - from < 60) {
        g.tick();
        for (const e of w.events) if (e.t === 'call' && e.who === -1) [next, due] = [e.w, w.time + 0.3 + r() * 0.3];
        w.events = [];
        if (next >= 0 && w.time > due) {
          const side = next === LEFT ? 1 : next === RIGHT ? -1 : 0;
          if (side) step = Math.max(0.12, side === -way ? step / 2 : step);
          if (side) way = side;
          if (next === ROUND) step = 0.6;
          turn = next === ROUND ? 2.5 : side * step * (0.7 + r() * 0.6);
          walk = next === ON ? 1.3 : next === BACK ? -0.3 : 0;
          if (next === HIT) whack(g, p, p.input.yaw);
          next = -1;
        }
        const d = Math.sign(turn) * Math.min(Math.abs(turn), 2 / 60);
        turn -= d;
        p.input.yaw += d;
        const go = Math.sign(walk);
        walk -= Math.sign(walk) * Math.min(Math.abs(walk), 1 / 60);
        Object.assign(p.input, { mx: Math.sin(p.input.yaw) * go, mz: Math.cos(p.input.yaw) * go });
      }
      const hit = w.pots!.pots.filter((x) => x.t > from);
      won += Number(hit.length > 0);
      if (hit.length) times.push(hit[0].t - from - TURNS);
      w.removePlayer(seed);
      stepPots(g);
    }
    times.sort((x, y) => x - y);
    console.log(`by ear: ${won}/${N}, ${times[0]?.toFixed(1)} … ${times[times.length >> 1]?.toFixed(1)} … ${times.at(-1)?.toFixed(1)} s`);
    expect(won / N).toBeGreaterThan(0.6);
    expect(times[times.length >> 1]).toBeGreaterThan(6);
    w.dispose();
  }, 60000);
});
