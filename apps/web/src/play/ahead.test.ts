import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror, type ClientMsg, type ServerMsg } from '@starlight/net';
import { Builder, buildPreset, girth, gridCentre, GROWTH, idleInput, resourceNodes, Terrain, type Player, type PlayerInput, type World } from '@starlight/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { Ahead } from './ahead';
import type { Link } from './link';

let terrain: Terrain;
let nodes: ReturnType<typeof resourceNodes>;
beforeAll(async () => {
  await RAPIER.init();
  terrain = new Terrain();
  nodes = resourceNodes(terrain);
});

/** Every way over the line takes so long, and up to so much more, s. */
const LINE = 0.012;
const MORE = 0.009;
/** So long somebody stands there first. */
const LEAD = 1.5;
interface Seen {
  t: number;
  x: number;
  y: number;
  z: number;
  /** Where the news has it. */
  news: { x: number; y: number; z: number };
  /** Where the town has it once the keys of this moment are heard. */
  town: { x: number; y: number; z: number };
  /** Where the picture has the machine that somebody drives, if there is one. */
  deck?: { x: number; y: number; z: number };
}
const goes = (i: PlayerInput, yaw: number): void => void Object.assign(i, { mx: Math.sin(yaw), mz: Math.cos(yaw), yaw, run: true });

/** A shared town on a line that takes its time, and 60 pictures a second of the own bean in it. */
function play(at: { x: number; z: number }, secs: number, keys: (t: number, i: PlayerInput) => void, set?: (w: World, p: Player, host: Host) => (() => void) | void): Seen[] {
  let seed = 7;
  const late = (): number => LINE + ((seed = (seed * 16807) % 2147483647) / 2147483647) * MORE;
  const down: { at: number; m: ServerMsg }[] = [];
  const up: { at: number; m: ClientMsg }[] = [];
  const host = new Host(RAPIER, 3, true);
  const mirror = new Mirror();
  const ahead = new Ahead();
  let real = 0;
  let clock = 0;
  const peer = host.join((m) => down.push({ at: Math.max(down.at(-1)?.at ?? 0, clock + late()), m: structuredClone(m) }), 'An', 1);
  if (typeof peer === 'string') throw new Error(peer);
  const w = host.game.world;
  const p = w.players.get(peer.id)!;
  w.wish = { season: 1, kind: 'clear' };
  p.body.setTranslation({ x: at.x, y: terrain.ground(at.x, 60, at.z) + 0.7, z: at.z }, true);
  const each = set?.(w, p, host);
  const link = { online: true, send: (m: ClientMsg) => up.push({ at: Math.max(up.at(-1)?.at ?? 0, real + late()), m }) } as unknown as Link;
  const town: [number, { x: number; y: number; z: number }][] = [];
  const seen: Omit<Seen, 'town'>[] = [];
  let [came, newest] = [0, 0];
  for (let k = 0; k < (secs + LEAD + 0.2) * 60; k++) {
    real += 1 / 60;
    const input = idleInput();
    if (real > LEAD) keys(real - LEAD, input);
    each?.();
    ahead.say(link, input, real);
    for (; clock < real; clock += 1 / 120) {
      while (up.length && up[0].at <= clock) host.receive(peer.id, up.shift()!.m);
      host.advance(1 / 120);
      town.push([clock, { ...p.body.translation() }]);
    }
    for (; down.length && down[0].at <= real; down.shift()) {
      const { m, at: then } = down[0];
      if (m.t === 'snap' && m.time > newest) [newest, came] = [m.time, then];
      mirror.take(m);
    }
    mirror.frame(1 / 60, 0.135 - Math.min(0.1, real - came), 1.6);
    const me = mirror.players.get(mirror.you);
    const news = { ...me?.track.p ?? { x: 0, y: 0, z: 0 } };
    ahead.frame(mirror, terrain, nodes, real, 1 / 60);
    const decks = [...mirror.cons.values()].filter((c) => c.live).map((c) => c.bodies.values().next().value!.p);
    const deck = me && decks.sort((a, b) => Math.hypot(a.x - me.track.p.x, a.z - me.track.p.z) - Math.hypot(b.x - me.track.p.x, b.z - me.track.p.z))[0];
    if (me && real > LEAD && real < LEAD + secs) seen.push({ t: real - LEAD, x: me.track.p.x, y: me.track.p.y, z: me.track.p.z, news, deck: deck && { ...deck } });
  }
  return seen.map((s) => ({ ...s, town: town.find(([t]) => t >= s.t + LEAD + LINE + MORE / 2)![1] }));
}
/** So far the picture is off on the ground, m: for all but a twentieth of the time. */
const off = (seen: Seen[]): number => seen.map((s) => Math.hypot(s.x - s.town.x, s.z - s.town.z)).sort((a, b) => a - b)[Math.floor(seen.length * 0.95)];
/** The market square has room to all sides here. */
const SQUARE = { x: 14, z: 44 };
const wall = (w: World): void => {
  const b = new Builder();
  b.box('wood', 0, 0, -5, 0, 5, 5);
  b.con.id = w.id();
  b.con.pos = gridCentre(-6, 6, 80);
  w.rebuild(b.con);
  w.setLive(b.con, false);
};

/** Something of wood that stands: from the middle of one block, so many blocks long, high and deep. */
const wood = (at: [number, number, number], size: [number, number, number]) => (w: World): void => {
  const b = new Builder();
  b.box('wood', 0, 0, 0, size[0] - 1, size[1] - 1, size[2] - 1);
  b.con.id = w.id();
  b.con.pos = gridCentre(...at);
  w.rebuild(b.con);
  w.setLive(b.con, false);
};
/** A friend drives off, with the bean on the floor of the cart or at another place. */
const cart = (from?: { x: number; y: number; z: number }, kind: 'cart' | 'hawker' = 'cart') => (w: World, p: Player, host: Host): (() => void) => {
  const c = buildPreset(kind);
  c.id = w.id();
  c.pos = gridCentre(-160, 8, 80);
  w.rebuild(c);
  w.setLive(c, true);
  const friend = host.join(() => {}, 'Bình', 5);
  if (typeof friend === 'string') throw new Error(friend);
  let n = 0;
  return () => {
    if (++n === 30) {
      const posOf = (q: (typeof c.parts)[number]) => w.machines.get(c.id)!.posOf(q);
      w.sit(w.players.get(friend.id)!, c.id, c.parts.find((q) => q.kind === 'seat')!.id);
      const floor = from ?? posOf(c.parts.find((q) => q.kind === 'wood' && q.x === c.parts[0].x + 2 && q.z === c.parts[0].z + 1)!);
      p.body.setTranslation({ x: floor.x, y: floor.y + (from ? 0 : 1), z: floor.z }, true);
    }
    const input = idleInput();
    if (n > 90) input.drive.fwd = 1;
    host.receive(friend.id, { t: 'input', input });
  };
};
/** The largest change of speed over the ground from one picture to the next, m/s. */
const jerk = (seen: Seen[]): number => {
  const v = seen.slice(1).map((s, k) => [(s.x - seen[k].x) * 60, (s.z - seen[k].z) * 60]);
  return Math.max(...v.slice(1).map((s, k) => Math.hypot(s[0] - v[k][0], s[1] - v[k][1])));
};

describe('the own bean in a shared town', () => {
  it('takes its first step and stands still at once', () => {
    const seen = play(SQUARE, 2, (t, i) => t > 0.2 && t < 1 && goes(i, Math.PI));
    const first = seen.find((s) => Math.abs(s.z - seen[0].z) > 0.03)!;
    expect(first.t).toBeLessThan(0.2 + 0.07);
    const end = seen.at(-1)!;
    const stands = seen.find((s) => s.t > 1 && Math.hypot(s.x - end.x, s.z - end.z) < 0.05)!;
    expect(stands.t).toBeLessThan(1 + 0.2);
    expect(Math.hypot(end.x - end.town.x, end.z - end.town.z)).toBeLessThan(0.03);
  });
  it('is where the town will have it when the keys are heard', () => {
    expect(off(play({ x: -80, z: 40 }, 4, (t, i) => goes(i, t * 1.6)))).toBeLessThan(0.2);
    // Up Wind hill.
    expect(off(play({ x: 22, z: -8 }, 4, (t, i) => t % 2 < 1.4 && goes(i, Math.PI)))).toBeLessThan(0.25);
  });
  it('hops with the key and comes down once', () => {
    const seen = play(SQUARE, 1.6, (t, i) => void (i.jump = t > 0.2 && t < 0.3));
    const floor = seen[0].y;
    expect(seen.find((s) => s.y > floor + 0.05)!.t).toBeLessThan(0.2 + 0.05);
    expect(Math.max(...seen.map((s) => s.y - floor))).toBeGreaterThan(0.85);
    const downs = seen.filter((s, i) => i > 0 && seen[i - 1].y > floor + 0.1 && s.y <= floor + 0.1);
    expect(downs).toHaveLength(1);
    expect(Math.max(...seen.map((s) => Math.abs(s.y - s.town.y)))).toBeLessThan(0.25);
  });
  it('hops on for a key pressed just before it is down', () => {
    // The first hop ends at 0.75 s.
    const seen = play(SQUARE, 1.8, (t, i) => void (i.jump = (t > 0.2 && t < 0.25) || (t > 0.72 && t < 0.77)));
    const high = seen[0].y + 0.4;
    expect(seen.filter((s, i) => i > 0 && seen[i - 1].y < high && s.y >= high)).toHaveLength(2);
    expect(Math.max(...seen.map((s) => Math.abs(s.y - s.town.y)))).toBeLessThan(0.35);
  });
  it('still jumps just behind an edge', () => {
    const ramp = (w: World, p: Player): void => {
      const b = new Builder();
      b.box('foundation', 0, 0, 0, 6, 2, 6);
      b.con.id = w.id();
      b.con.pos = gridCentre(20, 6, 84);
      w.rebuild(b.con);
      p.body.setTranslation({ x: 11, y: 5.4, z: 43.5 }, true);
    };
    const keys = (tap: number) => (t: number, i: PlayerInput): void => {
      goes(i, Math.PI / 2);
      i.jump = t > tap && t < tap + 0.05;
    };
    const walks = play(SQUARE, 1.2, keys(9), ramp);
    const edge = walks.find((s) => s.y < walks[0].y - 0.05)!.t;
    const seen = play(SQUARE, 1.2, keys(edge - 0.02), ramp);
    expect(Math.max(...seen.map((s) => s.y))).toBeGreaterThan(walks[0].y + 0.6);
    expect(Math.max(...seen.map((s) => Math.abs(s.y - s.town.y)))).toBeLessThan(0.45);
  });
  it('goes down a bank and over its edge without a jolt', () => {
    const seen = play({ x: -25, z: 24 }, 1.2, (_, i) => goes(i, -Math.PI / 2));
    // Nothing but the feet on uneven ground ever brings it up, and a fall never gets ahead of itself.
    const steps = seen.slice(1).map((s, k) => s.y - seen[k].y);
    expect(Math.max(...steps.filter((_, k) => seen[k].news.y > 0.8))).toBeLessThan(0.12);
    expect(Math.min(...steps)).toBeGreaterThan(-0.3);
  });
  it('is never thrown about, wherever on the islands it runs and hops', () => {
    let seed = 4 * 48271;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    /** The largest change of speed from one picture to the next, m/s. */
    const jolt = (at: { x: number; y: number; z: number }[]): number => {
      const v = at.slice(1).map((s, k) => [s.x - at[k].x, s.y - at[k].y, s.z - at[k].z].map((d) => d * 60));
      return Math.max(...v.slice(1).map((s, k) => Math.hypot(...s.map((x, i) => x - v[k][i]))));
    };
    const worse: number[] = [];
    while (worse.length < 24) {
      const [x, z] = [-110 + rnd() * 160, -75 + rnd() * 140];
      if (terrain.at(x, z) < 1) continue;
      const [yaw, turn, hops] = [rnd() * 6.28, (rnd() - 0.5) * 2, rnd() < 0.5];
      const seen = play({ x, z }, 3, (t, i) => {
        if (t % 1.5 < 1.1) goes(i, yaw + turn * t);
        i.jump = hops && t % 0.7 < 0.08;
      });
      worse.push(jolt(seen) - jolt(seen.map((s) => s.town)));
    }
    worse.sort((a, b) => a - b);
    expect(worse[12]).toBeLessThan(1);
    expect(worse[23]).toBeLessThan(15);
  }, 30000);
  it('does not go into a wall', () => {
    const seen = play({ x: -8, z: 40 }, 2.5, (_, i) => goes(i, Math.PI / 2 + 0.3), wall);
    const most = Math.max(...seen.map((s) => s.town.x));
    expect(seen.at(-1)!.z - seen[0].z).toBeLessThan(-1);
    expect(Math.max(...seen.map((s) => s.x))).toBeLessThan(most + 0.06);
    expect(Math.max(...seen.map((s) => s.x))).toBeGreaterThan(most - 0.06);
    expect(off(seen)).toBeLessThan(0.45);
  });
  it('nor into one that has come up on an island since', () => {
    const b = GROWTH.find((g) => g.kind === 'stall' && g.pad === 'village')!;
    const [s, c] = [Math.sin(b.yaw), Math.cos(b.yaw)];
    const from = b.half![2] + 3;
    const seen = play({ x: b.x + s * from, z: b.z + c * from }, 2.5, (t, i) => goes(i, b.yaw + Math.PI), (_w, _p, host) => {
      host.game.regulars.village = { on: true, grade: 1, days: 0, got: 0, day: -1 };
    });
    const nearest = Math.min(...seen.map((q) => (q.x - b.x) * s + (q.z - b.z) * c));
    expect(nearest).toBeGreaterThan(b.half![2] + 0.2);
    expect(nearest).toBeLessThan(b.half![2] + 0.8);
    expect(Math.max(...seen.map((q) => Math.hypot(q.x - q.town.x, q.z - q.town.z)))).toBeLessThan(0.3);
  });
  it('goes round trunks and rocks as the town does, running and hopping', () => {
    let seed = 11 * 48271;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dry = nodes.filter((n) => terrain.at(n.x, n.z) > 1);
    for (const hops of [false, true]) {
      const [jerks, offs]: [number[], number[]] = [[], []];
      while (jerks.length < 20) {
        const n = dry[Math.floor(rnd() * dry.length)];
        const yaw = rnd() * 6.28;
        // Not at the middle of it: which way round is a toss of the coin there.
        const side = (rnd() < 0.5 ? -1 : 1) * (0.2 + rnd() * 0.8) * (girth(n).r + 0.3);
        const from = { x: n.x - Math.sin(yaw) * 3.5 + Math.cos(yaw) * side, z: n.z - Math.cos(yaw) * 3.5 - Math.sin(yaw) * side };
        if (terrain.at(from.x, from.z) < 1) continue;
        const seen = play(from, 1.6, (t, i) => (goes(i, yaw), void (i.jump = hops && t > 0.3 && (t - 0.3) % 0.62 < 0.08)));
        jerks.push(jerk(seen));
        offs.push(off(seen));
      }
      const mid = (l: number[], part: number): number => l.sort((a, b) => a - b)[Math.floor(l.length * part)];
      expect(mid(jerks, 0.5), hops ? 'hopping' : 'running').toBeLessThan(6);
      expect(mid(jerks, 0.9), hops ? 'hopping' : 'running').toBeLessThan(9);
      expect(mid(offs, 0.5), hops ? 'hopping' : 'running').toBeLessThan(0.35);
    }
  }, 30000);
  it('comes past what stands in the town without a jolt', () => {
    // From where, which way, when it hops for the first time, and how fast it turns.
    const ways: Record<string, [number, number, number, number, number]> = {
      'over a banner': [118.13, 74.6, 0.23, 0.36, -0.25], 'past a lantern': [19.3, -51.56, 3.77, 0, 0.64], 'past a tree in blossom': [33.6, 24.16, 3.21, 0, 0.33], 'over a fence': [-64.16, 15.4, 0.42, 0.22, -0.79],
      'over black glass': [122.22, -51.92, 0.3, 0.08, 0.71], 'over a bean of snow': [-107.79, -90.39, 0.41, 0.24, -0.44], 'round a kumquat': [33.19, 34.44, 3.17, 0, -0.77], 'round a barrel': [36.38, 53.32, 4.04, 0, 0.34],
    };
    for (const [name, [x, z, yaw, hop, turn]] of Object.entries(ways)) {
      const seen = play({ x, z }, 2.4, (t, i) => (goes(i, yaw + turn * t), void (i.jump = hop > 0 && t > hop && (t - hop) % 0.62 < 0.08)));
      expect(jerk(seen), name).toBeLessThan(6);
      expect(off(seen), name).toBeLessThan(0.3);
    }
  });
  it('stops once at a wall, however low', () => {
    for (const high of [2, 3, 4]) for (const deep of [1, 2, 4]) {
      const seen = play({ x: -59, z: 44 }, 1.5, (_, i) => goes(i, Math.PI), wood([-128, 6, 80], [21, high, deep]));
      expect(jerk(seen), `${high} blocks high, ${deep} deep`).toBeLessThan(6);
      expect(Math.max(...seen.map((s) => s.y)) - seen[0].y).toBeLessThan(0.05);
    }
  });
  it('stops once at a pig or a heavy chest on the ground', () => {
    for (const kind of ['pig', 'chest', 'heavy'] as const) for (const run of [true, false]) {
      const seen = play(SQUARE, 1.6, (_, i) => (goes(i, Math.PI), void (i.run = run)), (w) => void w.spawnItem(kind, { x: SQUARE.x, y: 3.8, z: 40 }));
      expect(jerk(seen), `${kind}, ${run ? 'running' : 'walking'}`).toBeLessThan(8);
    }
  });
  it('brushes past a friend without a jolt', () => {
    const friend = (x: number, z: number, yaw?: number) => (w: World, _p: Player, host: Host): (() => void) => {
      const f = host.join(() => {}, 'Bình', 5);
      if (typeof f === 'string') throw new Error(f);
      w.players.get(f.id)!.body.setTranslation({ x, y: 4.2, z }, true);
      let n = 0;
      return () => {
        const input = idleInput();
        if (++n > LEAD * 60 && yaw !== undefined) goes(input, yaw);
        host.receive(f.id, { t: 'input', input });
      };
    };
    const ways: Record<string, ReturnType<typeof friend>> = { 'leans in': friend(10.7, 44, Math.PI + 0.3), crosses: friend(7, 41, Math.PI / 2), 'comes at an angle': friend(7.5, 37.5, Math.PI / 4), 'stands there': friend(10.3, 40) };
    for (const [name, set] of Object.entries(ways)) expect(jerk(play({ x: 10, z: 44 }, 1.3, (_, i) => goes(i, Math.PI), set)), name).toBeLessThan(2.5);
  });
  it('stays with the news while something else moves it', () => {
    const seen = play(SQUARE, 1, (_, i) => goes(i, 0), (w, p) => {
      const b = new Builder();
      const seat = b.put('seat', 0, 0, 0);
      b.con.id = w.id();
      b.con.pos = gridCentre(28, 6, 88);
      w.rebuild(b.con);
      expect(w.sit(p, b.con.id, seat.id)).toBe(true);
    });
    expect(seen.every((s) => s.x === s.news.x && s.y === s.news.y && s.z === s.news.z)).toBe(true);
  });
  it('goes on evenly on the cart of a friend, and off it', () => {
    const ways: Record<string, (t: number, i: PlayerInput) => void> = {
      'walks on it': (t, i) => void (t > 1.5 && t < 1.75 && Object.assign(i, { mx: 1 })),
      'hops on it': (t, i) => void (i.jump = t > 1.5 && t < 1.6),
      'hops off': (t, i) => void Object.assign(i, { mz: t > 1.45 && t < 2.2 ? -1 : 0, jump: t > 1.5 && t < 1.6 }),
      'walks off and on': (t, i) => void Object.assign(i, { mz: t > 1.5 && t < 3 ? -1 : 0 }),
    };
    for (const [name, keys] of Object.entries(ways)) {
      const seen = play({ x: -78, z: 40 }, 3.4, keys, cart());
      // It really goes along, and the last speed of all is that of the news.
      expect(Math.max(...seen.map((s, i) => (i ? (s.x - seen[i - 1].x) * 60 : 0))), name).toBeGreaterThan(5);
      const jolts = seen.slice(2).map((c, i) => Math.hypot(c.x - 2 * seen[i + 1].x + seen[i].x, c.z - 2 * seen[i + 1].z + seen[i].z) * 60);
      expect(Math.max(...jolts), name).toBeLessThan(3);
    }
  });
  it('is at once where the town puts it, and stays there', () => {
    for (const to of [{ x: -78, z: 40 }, { x: 22, z: -8 }]) {
      const seen = play(SQUARE, 3, (t, i) => t < 1 && goes(i, Math.PI), (_, p) => {
        let n = 0;
        return () => void (++n === 150 && p.body.setTranslation({ x: to.x, y: terrain.ground(to.x, 60, to.z) + 0.7, z: to.z }, true));
      });
      for (const s of seen.filter((s) => Math.hypot(s.news.x - to.x, s.news.z - to.z) < 1)) expect(Math.hypot(s.x - to.x, s.z - to.z), `at ${s.t}`).toBeLessThan(1);
      expect(seen.at(-1)!.news.x).toBeCloseTo(to.x, 0);
    }
  });
  it('takes its first step at once on a cart at full speed, too', () => {
    const at = 2;
    const across = (s: Seen, seen: Seen[]): number => s.z - s.deck!.z - (seen[0].z - seen[0].deck!.z);
    for (const way of [1, -1]) {
      const seen = play({ x: -78, z: 40 }, 3, (t, i) => void (t > at && t < at + 0.2 && Object.assign(i, { mz: way })), cart());
      const n = seen.findIndex((s) => s.t >= at) - 1;
      const before = seen[n];
      expect((before.x - seen[n - 1].x) * 60).toBeGreaterThan(4);
      const first = seen.find((s) => s.t > at && Math.abs(across(s, seen) - across(before, seen)) > 0.03)!;
      expect(first.t - at, `towards ${way}`).toBeLessThan(0.08);
    }
  });
  it('hops along on one, past its counter and its posts', () => {
    for (const yaw of [0.75, 1]) {
      const seen = play({ x: -78, z: 40 }, 3, (t, i) => {
        if (t > 1 && t < 2) goes(i, yaw * Math.PI);
        i.jump = t > 1 && (t - 1) % 0.8 < 0.08;
      }, cart(undefined, 'hawker'));
      expect(jerk(seen), `towards ${yaw}`).toBeLessThan(3);
    }
  });
  it('walks on off one as fast as its legs, no faster', () => {
    for (const yaw of [0, Math.PI]) {
      const seen = play({ x: -78, z: 40 }, 3.2, (t, i) => void (t > 1.4 && Object.assign(i, { mx: Math.sin(yaw), mz: Math.cos(yaw), yaw })), cart());
      const pace = seen.slice(1).map((s, k) => Math.hypot(s.x - seen[k].x, s.z - seen[k].z) * 60);
      expect(Math.max(...pace), `towards ${yaw}`).toBeLessThan(8.5);
      expect(jerk(seen), `towards ${yaw}`).toBeLessThan(1.5);
    }
  });
  it('tiptoes to the edge of one and stays there', () => {
    const seen = play({ x: -78, z: 40 }, 3.5, (t, i) => void (t > 1 && t < 3 && Object.assign(i, { mx: -1, yaw: -Math.PI / 2, slow: true })), cart());
    const out = seen.map((s) => s.deck!.x - s.x);
    expect(Math.max(...out) - out.at(-1)!).toBeLessThan(0.05);
    expect(out.at(-1)! - out[60]).toBeGreaterThan(1);
  });
  it('stands still when something on one holds it up, and when the key comes up', () => {
    const seen = play({ x: -78, z: 40 }, 4, (t, i) => void (t > 1 && t < 3.2 && Object.assign(i, { mx: 1, yaw: Math.PI / 2, slow: true })), cart(undefined, 'hawker')).filter((s) => s.t > 2.3);
    for (const l of [seen.map((s) => s.y), seen.map((s) => s.x - s.deck!.x)]) expect(Math.max(...l) - Math.min(...l)).toBeLessThan(0.05);
  });
  it('falls from a coast into the sea in one go', () => {
    for (const [x, z, yaw] of [[-20, 20, -1.95], [55, 22, 2.6]]) {
      const seen = play({ x, z }, 2.2, (t, i) => t > 0.2 && goes(i, yaw));
      const wet = seen.findIndex((s) => s.y < -0.5);
      expect(wet, `from ${x} ${z}`).toBeGreaterThan(0);
      const v = seen.slice(1).map((s, k) => (s.y - seen[k].y) * 60);
      const first = v.findIndex((u) => u < -5);
      // It gets faster and faster up to the water, and only that slows it down.
      for (let k = first + 1; k < wet + 6; k++) expect(v[k] - v[k - 1], `from ${x} ${z} at ${seen[k].t.toFixed(2)} s`).toBeLessThan(seen[k].y > 0 ? 2 : 3);
      for (let k = first + 1; k < wet + 6; k++) expect(v[k], `from ${x} ${z} at ${seen[k].t.toFixed(2)} s`).toBeLessThan(-2);
    }
  });
  it('is not taken along by a wheel that turns below it', () => {
    for (const [x, at] of [[-144, 1.3], [-141, 1.9], [-138, 2.1], [-135, 2.3]]) {
      const top = { x: x / 2 + 0.75, y: 6, z: 43.75 };
      const drive = cart(top);
      const seen = play(top, 4, (t, i) => {
        if (t > at && t < at + 0.55) goes(i, Math.PI);
        i.jump = t > at + 0.05 && t < at + 0.15;
      }, (w, p, host) => {
        wood([x, 6, 86], [4, 4, 4])(w);
        return drive(w, p, host);
      });
      expect(jerk(seen), `from ${x} at ${at} s`).toBeLessThan(8);
    }
  });
  it('nor by one that rolls past under a hop, when a friend drives into the bean', () => {
    for (const [kind, x, z] of [['cart', -77, 41.5], ['cart', -76.5, 41.5], ['hawker', -79, 39.5], ['hawker', -76.5, 41]] as const) {
      const seen = play({ x, z }, 4, (t, i) => void (i.jump = t % 0.7 < 0.1), cart({ x, y: terrain.ground(x, 6, z) + 0.7, z }, kind));
      expect(jerk(seen), `${kind} at ${x} ${z}`).toBeLessThan(2.5);
    }
  });
});

describe('what is told to the town', () => {
  const told = (online: boolean, inputs: [number, Partial<PlayerInput>][]): ClientMsg[] => {
    const sent: ClientMsg[] = [];
    const ahead = new Ahead();
    for (const [t, i] of inputs) ahead.say({ online, send: (m: ClientMsg) => sent.push(m) } as unknown as Link, { ...idleInput(), ...i }, t);
    return sent;
  };
  it('a key at once, a look now and then', () => {
    const sent = told(true, [[1, {}], [1.008, { yaw: 1 }], [1.016, { yaw: 1, jump: true }], [1.024, { yaw: 1 }], [1.032, { yaw: 2 }], [1.06, { yaw: 2 }]]);
    expect(sent.map((m) => m.t === 'input' && [m.n, m.input.jump, m.input.yaw])).toEqual([[1, false, 0], [2, true, 1], [3, false, 1], [4, false, 2]]);
  });
  it('everything, without a number, in the own town', () => {
    expect(told(false, [[1, {}], [1.008, {}]]).map((m) => m.t === 'input' && m.n)).toEqual([undefined, undefined]);
  });
});
