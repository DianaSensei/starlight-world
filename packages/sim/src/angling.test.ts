import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { castOf, hookAt, linesOn, ROD, type Cast } from './angling';
import { Builder } from './builder';
import { girthOf, isFish, type FishKind } from './cargo';
import type { Command } from './command';
import type { WorldEvent } from './events';
import { Game } from './game';
import { dist, len, v3 } from './math';
import type { MatId } from './materials';
import type { Player } from './players';
import { buildPreset } from './presets';
import type { Rope } from './rope';
import { DAY_SECONDS, REEFS, START_HOUR } from './terrain';
import { hatch, type Fish } from './swim';
import { drop, find } from './testkit';

beforeAll(() => RAPIER.init());

const at = (h: number, day = 1): number => (day * 24 + h - START_HOUR) * (DAY_SECONDS / 24);
const CORAL = REEFS[0];

interface Boat {
  g: Game;
  ps: Player[];
  heard: WorldEvent[];
  run: (s: number, each?: (t: number) => void) => void;
  cmd: (c: Command, who?: number) => string | undefined;
  /** Throws the hook of a bean out and waits until it lies on the water, where nothing comes to it by chance. */
  out: (k?: number, who?: number, bait?: MatId) => Cast;
  /** Puts a fish right at a hook. */
  bring: (c: Cast, kind: FishKind, kg: number) => Fish;
  /** The same fish, already hooked. */
  hooked: (kind: FishKind, kg: number, who?: number) => { f: Fish; c: Cast; r: Rope };
  /** Reels in like somebody who watches the line, until the fish is in the arms, or for so long. */
  fight: (f: Fish, s: number, who?: number) => boolean;
}
/** Beans on a platform in the sea, their backs to the middle of the map. */
function afloat(n = 1, x = CORAL.x, z = CORAL.z, hour = 12): Boat {
  const g = new Game(RAPIER);
  const w = g.world;
  w.wish = { season: 1, kind: 'clear' };
  w.time = at(hour);
  w.addStatic(v3(x, 0.3, z), v3(3, 0.3, 2));
  const ps = Array.from({ length: n }, (_, i) => {
    const p = w.addPlayer(i + 1, `Đậu ${i + 1}`, i);
    p.body.setTranslation(v3(x + 1.6 * i, 1.3, z + 1.4), true);
    p.input.yaw = p.face = 0;
    p.rod = true;
    return p;
  });
  const heard: WorldEvent[] = [];
  const run = (s: number, each?: (t: number) => void): void => {
    for (let i = 0; i < s * 60; i++) {
      each?.(i / 60);
      g.tick();
      heard.push(...w.events);
      w.events = [];
    }
  };
  const cmd = (c: Command, who = 1): string | undefined => {
    g.notes = [];
    g.command(who, c);
    return g.notes.find((q) => q.kind === 'bad')?.text;
  };
  const out = (k = 0.5, who = 1, bait?: MatId): Cast => {
    expect(cmd({ c: 'cast', k, bait }, who)).toBeUndefined();
    const c = castOf(w, w.players.get(who)!)!;
    run(3, () => c.wet || undefined);
    expect(c.wet).toBeGreaterThan(0);
    c.left = 1e9;
    return c;
  };
  const bring = (c: Cast, kind: FishKind, kg: number): Fish => {
    const h = hookAt(w, c);
    const r = girthOf(kind, kg);
    const f = hatch(w, kind, kg, r, v3(h.x + 0.2, h.y - 0.1, h.z - 2.2 * r), 0);
    Object.assign(f, { line: c.id, until: w.time + 14, tastes: 2 });
    c.fish = f.id;
    return f;
  };
  const hooked: Boat['hooked'] = (kind, kg, who = 1) => {
    const c = out(0.5, who);
    const f = bring(c, kind, kg);
    for (let i = 0; i < 600 && f.mood !== 'hooked'; i++) {
      run(1 / 60);
      if (f.mood === 'holds' && w.time > f.since + 0.2) cmd({ c: 'strike', t: w.time }, who);
    }
    expect(f.mood).toBe('hooked');
    return { f, c, r: w.ropes.get(c.id)! };
  };
  const fight: Boat['fight'] = (f, s, who = 1) => {
    const p = w.players.get(who)!;
    let next = 0;
    run(s, () => {
      const r = w.ropes.get(p.rope);
      if (!r || w.time < next) return;
      next = w.time + 0.2;
      p.input.roll = r.load < (p.input.roll ? 85 : 70);
    });
    p.input.roll = false;
    return p.carry === f.id;
  };
  run(0.6);
  return { g, ps, heard, run, cmd, out, bring, hooked, fight };
}
const heardOf = <K extends WorldEvent['t']>(b: Boat, t: K): Extract<WorldEvent, { t: K }>[] => b.heard.filter((e): e is Extract<WorldEvent, { t: K }> => e.t === t);

describe('the hook', () => {
  it('flies as far as the swing was long, and lies on the water', () => {
    const b = afloat();
    const w = b.g.world;
    const near = b.out(0);
    const d0 = dist(w.itemPos(near.bob), b.ps[0].body.translation());
    b.cmd({ c: 'drop' });
    b.run(0.1);
    expect(w.casts.size + w.ropes.size).toBe(0);
    expect([...w.items.values()].some((i) => i.kind === 'bob')).toBe(false);
    const far = b.out(1);
    expect(d0).toBeGreaterThan(4);
    expect(dist(w.itemPos(far.bob), b.ps[0].body.translation())).toBeGreaterThan(d0 + 9);
    b.run(3);
    // It bobs on the surface, and the line stays slack.
    expect(Math.abs(w.itemPos(far.bob).y)).toBeLessThan(0.12);
    expect(w.ropes.get(far.id)!.pull).toBeLessThan(6);
    expect(heardOf(b, 'plop')).toHaveLength(2);
  });

  it('takes the bait from the bag, and puts it back when nobody ate it', () => {
    const b = afloat();
    b.g.give({ squid: 2 });
    const had = b.g.bag.squid ?? 0;
    const c = b.out(0.5, 1, 'squid');
    expect(c.bait).toBe('squid');
    expect(b.g.bag.squid ?? 0).toBe(had - 1);
    b.cmd({ c: 'rod', on: false });
    b.run(0.1);
    expect(b.g.bag.squid ?? 0).toBe(had);
    expect(b.ps[0].rod).toBe(false);
    // Nothing else goes on a hook.
    b.cmd({ c: 'rod', on: true });
    b.g.give({ stone: 1 });
    expect(b.out(0.5, 1, 'stone').bait).toBeUndefined();
  });

  it('is wound up when it comes close, and stays away from beans who have no rod or no hand free', () => {
    const b = afloat();
    const [p] = b.ps;
    const c = b.out(0.6);
    p.input.roll = true;
    b.run(9);
    expect(b.g.world.casts.has(c.id)).toBe(false);
    expect(p.rope).toBe(0);
    p.input.roll = p.rod = false;
    b.cmd({ c: 'cast', k: 1 });
    expect(b.g.world.casts.size).toBe(0);
  });

  it('does not send anybody rolling into the sea who goes on winding when the float is up', () => {
    const b = afloat();
    const [p] = b.ps;
    b.out(0.3);
    p.input.roll = true;
    const from = { ...p.body.translation() };
    let curled = false;
    b.run(8, () => void (curled ||= p.roll));
    expect(p.rope).toBe(0);
    expect(curled).toBe(false);
    expect(dist(p.body.translation(), from)).toBeLessThan(0.1);
    // Pressed again it does what it always does.
    p.input.roll = false;
    b.run(0.1);
    p.input.roll = true;
    b.run(0.3);
    expect(p.roll).toBe(true);
  });
  it('comes out of the water without the fish that are only curious', () => {
    const b = afloat();
    const f = b.bring(b.out(0.2), 'fish_nuc', 0.4);
    f.tastes = 99;
    b.ps[0].input.roll = true;
    b.run(5);
    expect(b.ps[0].rope).toBe(0);
    expect(f.mood).toBe('flees');
  });
  it('draws in whatever floats, and lets go of a friend after a while', () => {
    const b = afloat(2);
    const w = b.g.world;
    const melon = w.spawnItem('melon', v3(CORAL.x, 0.2, CORAL.z + 11));
    b.run(1);
    const c = b.out(0.35);
    const { x, z } = w.itemPos(c.bob);
    w.itemBody(melon.id)!.setTranslation(v3(x, 0.1, z), true);
    b.ps[0].input.roll = true;
    b.run(0.6);
    expect(c.snag?.k).toBe('goods');
    const far = dist(w.itemPos(melon.id), b.ps[0].body.translation());
    b.run(2.5);
    expect(dist(w.itemPos(melon.id), b.ps[0].body.translation())).toBeLessThan(far - 3);
    b.ps[0].input.roll = false;
    b.cmd({ c: 'drop' });
    b.run(0.1);
    expect(w.items.has(melon.id)).toBe(true);
    // Now somebody stands in the way.
    w.addStatic(v3(CORAL.x, 0.3, CORAL.z + 6.4), v3(1, 0.3, 1));
    b.ps[1].body.setTranslation(v3(CORAL.x, 1.3, CORAL.z + 6.4), true);
    b.run(0.3);
    b.ps[0].input.pitch = -1;
    b.cmd({ c: 'cast', k: 0 });
    b.run(1);
    expect([...w.casts.values()][0]?.snag?.k).toBe('bean');
    expect(b.g.found).toContain('fish_pal');
    b.run(13);
    expect(w.casts.size).toBe(0);
    // Whoever does not want to wait so long takes the hook off, and nobody else can.
    b.cmd({ c: 'cast', k: 0 });
    b.run(1);
    const [again] = w.casts.values();
    expect(again?.snag?.k).toBe('bean');
    b.cmd({ c: 'untie', id: again.id });
    expect(w.casts.size).toBe(1);
    b.cmd({ c: 'untie', id: again.id }, 2);
    expect(w.casts.size + w.ropes.size).toBe(0);
  });

  it('is one of a few: nobody fills the sea with lines', () => {
    const b = afloat();
    const said: (string | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
      said.push(b.cmd({ c: 'cast', k: 0.5 }));
      b.run(2.5);
      b.cmd({ c: 'tie', to: { k: 'still', at: v3(CORAL.x + 0.5 * i - 1, 0.6, CORAL.z + 1.9) } });
      b.run(0.1);
    }
    expect(said.slice(0, 3)).toEqual([undefined, undefined, undefined]);
    expect(said[3]).toMatch('quá nhiều');
  });
});

describe('a bite', () => {
  it('dips the float, then takes it under, and whoever pulls in time has the fish on', () => {
    const b = afloat();
    const w = b.g.world;
    const c = b.out();
    const f = b.bring(c, 'fish_hong', 2);
    b.run(6, () => {
      if (f.mood === 'holds' && w.time > f.since + 0.4) b.cmd({ c: 'strike', t: w.time });
    });
    expect(heardOf(b, 'nib').length).toBe(2);
    expect(heardOf(b, 'bite')).toHaveLength(1);
    expect(heardOf(b, 'hook')).toHaveLength(1);
    expect(f.mood).toBe('hooked');
    expect(c.bob).toBe(0);
    expect(linesOn(w, f.id)).toHaveLength(1);
  });

  it('is over when somebody pulls too early twice, or never', () => {
    const b = afloat();
    const w = b.g.world;
    const c = b.out(0.5, 1, 'rice');
    const f = b.bring(c, 'fish_mu', 5);
    b.run(4, () => void (f.mood === 'tastes' && b.cmd({ c: 'strike', t: w.time })));
    expect(f.mood).toBe('flees');
    expect(c.fish).toBe(0);
    c.left = 1e9;
    b.run(9);
    expect(w.fish.size).toBe(0);
    b.g.give({ rice: 1 });
    c.bait = 'rice';
    b.bring(c, 'fish_hong', 2);
    b.run(6);
    // It has eaten the bait and is gone; the hook still hangs there.
    expect(heardOf(b, 'missed')).toHaveLength(1);
    expect(c.bait).toBeUndefined();
    expect(w.casts.has(c.id)).toBe(true);
  });

  it('counts at the time on the screen of whoever pulls, but not for ever', () => {
    const b = afloat();
    const w = b.g.world;
    const late = (by: number): string => {
      const c = b.out();
      const f = b.bring(c, 'fish_hong', 2);
      f.tastes = 0;
      while (f.mood !== 'holds') b.run(1 / 60);
      while (w.time < f.until + 0.45) b.run(1 / 60);
      b.cmd({ c: 'strike', t: w.time - by });
      const mood = f.mood;
      b.cmd({ c: 'drop' });
      b.run(0.2);
      return mood;
    };
    expect(late(0.4)).toBe('hooked');
    expect(late(0)).not.toBe('hooked');
  });

  it('comes by itself, sooner or later', () => {
    const b = afloat();
    const w = b.g.world;
    b.g.give({ rice: 4 });
    expect(b.cmd({ c: 'cast', k: 0.5, bait: 'rice' })).toBeUndefined();
    b.run(30, () => {
      const f = [...w.fish.values()][0];
      if (f?.mood === 'holds') b.cmd({ c: 'strike', t: w.time });
    });
    expect(heardOf(b, 'hook').length + heardOf(b, 'missed').length).toBeGreaterThan(0);
  });
});

describe('the fight', () => {
  it('ends with a small one in the arms and in the book', () => {
    const b = afloat();
    const { f } = b.hooked('fish_hong', 2.2);
    expect(b.fight(f, 25)).toBe(true);
    expect(b.g.book.fish_hong).toEqual({ n: 1, kg: 2.2, who: 'Đậu 1' });
    expect(b.g.found).toContain('fish');
    expect(heardOf(b, 'catch')).toHaveLength(1);
    expect(b.g.world.ropes.size + b.g.world.casts.size).toBe(0);
  });

  it('tears a line that is held fast, but not one that is let run', () => {
    const fast = afloat(1, 170, 0);
    const one = fast.hooked('fish_ngu', 45);
    one.r.line!.gives = false;
    fast.ps[0].input.roll = true;
    fast.run(12, () => void (one.r.line!.gives = false));
    expect(heardOf(fast, 'snap')).toHaveLength(1);
    expect(fast.g.world.casts.size).toBe(0);
    const loose = afloat(1, 170, 0);
    const two = loose.hooked('fish_ngu', 45);
    const long = two.r.len;
    let most = 0;
    loose.run(6, () => void (most = Math.max(most, two.r.pull)));
    expect(heardOf(loose, 'snap')).toHaveLength(0);
    expect(two.r.len).toBeGreaterThan(long + 2);
    // The reel holds it back all the while, and that makes it tired.
    expect(most).toBeGreaterThan(ROD.tear * 0.4);
    expect(most).toBeLessThan(ROD.tear);
    expect(two.f.wind).toBeLessThan(0.95);
  });

  it('is lost with a slack line', () => {
    const b = afloat();
    const { f, c, r } = b.hooked('fish_hong', 4);
    // As if the angler had walked up to it.
    b.run(12, () => {
      if (!b.g.world.ropes.has(r.id)) return;
      r.len = r.goal = 40;
      r.hands.set(1, 40);
    });
    expect(b.g.world.casts.has(c.id)).toBe(false);
    expect(f.mood).toBe('flees');
    expect(heardOf(b, 'snap')).toHaveLength(0);
  });

  it('goes to whoever is patient: a heavy one gives up in the end, and is beaten even if nobody can lift it', () => {
    const b = afloat(1, 170, 0);
    const { f } = b.hooked('fish_ngu', 36);
    b.fight(f, 75);
    expect(f.wind).toBe(0);
    expect(f.counted).toBe(true);
    expect(b.g.found).toContain('fish_big');
    expect(b.ps[0].carry).toBe(0);
  });

  it('is half as hard with a friend', () => {
    const b = afloat(2, 170, 0);
    const w = b.g.world;
    const { f, r } = b.hooked('fish_ngu', 40);
    b.run(1);
    // The second line comes down beside the fish.
    b.cmd({ c: 'cast', k: 0.4 }, 2);
    const c = castOf(w, b.ps[1])!;
    b.run(4, () => {
      if (!c.wet && c.bob) w.itemBody(c.bob)!.setTranslation(v3(w.itemPos(f.id).x + 1, 0.4, w.itemPos(f.id).z), true);
    });
    expect(c.fish).toBe(f.id);
    expect(linesOn(w, f.id)).toHaveLength(2);
    expect(b.g.found).toContain('fish_two');
    const wind = f.wind;
    b.run(5);
    expect(r.pull + w.ropes.get(c.id)!.pull).toBeGreaterThan(ROD.tear);
    expect(wind - f.wind).toBeGreaterThan(0.12);
  });

  it('goes on in the hands of a friend, rod and all', () => {
    const b = afloat(2);
    const w = b.g.world;
    const { f, c } = b.hooked('fish_hong', 5);
    b.run(1);
    expect(b.cmd({ c: 'pass', who: 2 })).toBeUndefined();
    expect(b.ps.map((p) => p.rod)).toEqual([false, true]);
    expect(castOf(w, b.ps[1])?.id).toBe(c.id);
    // Bad news about the line, and the fish, are for whoever holds it now.
    expect(c.by).toBe(2);
    expect(f.mood).toBe('hooked');
    expect(b.fight(f, 90, 2)).toBe(true);
    expect(b.g.book.fish_hong).toBeTruthy();
  });

  it('pulls an empty boat along', () => {
    const b = afloat(1, 170, 0);
    const w = b.g.world;
    const boat = drop(w, buildPreset('boat'), 340, 0, 40);
    b.run(2);
    const deck = w.machines.get(boat.id)!.posOf(find(boat, 'wood', 7));
    b.ps[0].body.setTranslation(v3(deck.x, deck.y + 1.1, deck.z), true);
    b.run(1);
    const { f } = b.hooked('fish_ngu', 60);
    const from = { ...w.machines.get(boat.id)!.posOf(find(boat, 'wood', 7)) };
    b.run(30, () => {
      f.wind = Math.max(f.wind, 0.6);
      f.runs = true;
      f.until = w.time + 1;
    });
    const now = w.machines.get(boat.id)!.posOf(find(boat, 'wood', 7));
    expect(Math.hypot(now.x - from.x, now.z - from.z)).toBeGreaterThan(6);
  });

  it('goes on without anybody when the line is tied, and rings a bell', () => {
    const b = afloat();
    const w = b.g.world;
    const post = new Builder();
    post.box('iron', 0, 0, 0, 2, 0, 2);
    post.box('wood', 1, 1, 1, 1, 3, 1);
    const bell = post.put('bell', 2, 3, 1);
    drop(w, post.con, Math.round(CORAL.x * 2) - 5, 1, Math.round(CORAL.z * 2) - 2);
    b.run(0.5);
    const c = b.out();
    expect(b.cmd({ c: 'tie', to: { k: 'part', c: post.con.id, id: bell.id, at: v3() } })).toBeUndefined();
    expect(b.ps[0].rope).toBe(0);
    let hooked = false;
    for (let i = 0; i < 6 && !hooked; i++) {
      const f = b.bring(c, 'fish_hong', 2);
      f.tastes = 0;
      b.run(5);
      hooked = f.mood === 'hooked';
    }
    expect(hooked).toBe(true);
    expect(b.g.found).toContain('fish_bell');
    b.run(6);
    expect(heardOf(b, 'toll').length).toBeGreaterThan(0);
    // Whoever comes back takes the line up again.
    expect(b.cmd({ c: 'line', id: c.id })).toBeUndefined();
    expect(castOf(w, b.ps[0])?.id).toBe(c.id);
  });
});

describe('a fish in the water', () => {
  it('neither sinks nor rises, swims as fast as its kind can, and floats up when it is worn out', () => {
    const b = afloat(1, 170, 0);
    const w = b.g.world;
    const f = hatch(w, 'fish_thu', 5, girthOf('fish_thu', 5), v3(170, -3, 20), 0);
    Object.assign(f, { mood: 'hooked', beat: 0, yaw: 0, pitch: 0 });
    // Only the water acts on it here: no rules.
    const swim = (s: number): void => {
      for (let i = 0; i < s * 60; i++) w.step();
    };
    swim(2);
    expect(w.itemPos(f.id).y).toBeCloseTo(-3, 1);
    f.beat = 1;
    f.runs = true;
    swim(3);
    expect(len(w.itemBody(f.id)!.linvel())).toBeGreaterThan(5);
    expect(len(w.itemBody(f.id)!.linvel())).toBeLessThan(6.8);
    Object.assign(f, { beat: 0, runs: false, wind: 0 });
    swim(9);
    expect(w.itemPos(f.id).y).toBeGreaterThan(-0.6);
    expect(f.roll).toBeGreaterThan(0.9);
  });

  it('cannot be caught by hand', () => {
    const b = afloat();
    const w = b.g.world;
    const c = b.out(0);
    const f = b.bring(c, 'fish_hong', 2);
    const { x, z } = b.ps[0].body.translation();
    w.itemBody(f.id)!.setTranslation(v3(x, -0.4, z + 1), true);
    expect(b.cmd({ c: 'grab', item: f.id })).toMatch('Trượt');
    expect(isFish(w.items.get(f.id)!.kind)).toBe(true);
  });
});
