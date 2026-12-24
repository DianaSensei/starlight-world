import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Builder } from './builder';
import { cargoDef, type CargoKind, type KiteKind } from './cargo';
import { BOLT_WH, drawn, strike } from './elements';
import type { WorldEvent } from './events';
import { Game } from './game';
import { airOn, chimes, KITES, lineOf, NOTES, noteOf, type Kite } from './kite';
import { KITE_HIGH, KITES_MOST, LINE_FREE, RACK_SLOTS, rackAt } from './kiting';
import { LINE_MAX } from './line';
import { len, v3 } from './math';
import type { Player } from './players';
import { saveGame } from './save';
import { DAY_SECONDS, START_HOUR, wind } from './terrain';
import { drop, find } from './testkit';
import type { WeatherKind } from './weather';

beforeAll(() => RAPIER.init());

const at = (h: number, day = 1): number => (day * 24 + h - START_HOUR) * (DAY_SECONDS / 24);

interface Field {
  g: Game;
  ps: Player[];
  heard: WorldEvent[];
  run: (s: number, each?: (t: number) => void) => void;
  /** The one kite that is out, and how high it is above whoever holds the line. */
  kite: () => Kite;
  high: () => number;
}
/** Beans on a meadow without trees on a summer afternoon. */
function field(n = 1, sky: WeatherKind = 'clear', x = 35, z = 30): Field {
  const g = new Game(RAPIER);
  const w = g.world;
  w.wish = { season: 1, kind: sky };
  w.time = at(15);
  const ps = Array.from({ length: n }, (_, i) => {
    const p = w.addPlayer(i + 1, `Đậu ${i + 1}`, i);
    p.body.setTranslation(v3(x + 1.5 * i, w.terrain.at(x + 1.5 * i, z) + 0.65, z), true);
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
  run(0.3);
  const kite = (): Kite => [...w.kites.values()][0];
  return { g, ps, heard, run, kite, high: () => w.itemPos(kite().id).y - ps[0].body.translation().y };
}
/** Into the arms, as if from the rack, which is far away. */
function give(f: Field, p: Player, kind: KiteKind): number {
  const w = f.g.world;
  const me = p.body.translation();
  const it = w.spawnItem(kind, v3(me.x, me.y + 0.5, me.z));
  w.kites.set(it.id, { id: it.id, kind, rope: 0, full: 0, still: 0, up: false, by: 0, of: p.id, idle: 0, high: 0, top: 0 });
  w.hold(p, it.id);
  f.run(0.2);
  return it.id;
}
/** What the rules answer to somebody who asks for something they refuse. */
function refusal(f: Field, who: number, c: Parameters<Game['command']>[1]): string | undefined {
  f.g.notes = [];
  f.g.command(who, c);
  return f.g.notes.find((n) => n.kind === 'bad')?.text;
}
/** The way the wind comes from, there where a bean stands. */
function upwind(f: Field, p: Player): { x: number; z: number } {
  const me = p.body.translation();
  const a = wind(me.x, me.y, me.z, f.g.world.time, f.g.world.sky);
  return { x: -a.x / a.speed, z: -a.z / a.speed };
}
function walk(f: Field, p: Player, s: number, fast = false): void {
  f.run(s, () => {
    const u = upwind(f, p);
    Object.assign(p.input, { mx: u.x, mz: u.z, run: fast });
  });
  Object.assign(p.input, { mx: 0, mz: 0, run: false });
}
/** Tosses it upwards, runs against the wind, and lets out line while the kite pulls. */
function launch(f: Field, p: Player, out = 55, s = 26): void {
  const u = upwind(f, p);
  Object.assign(p.input, { yaw: Math.atan2(u.x, u.z), pitch: 0.4 });
  f.g.command(p.id, { c: 'throw' });
  f.run(s, (t) => {
    const w = upwind(f, p);
    const r = lineOf(f.g.world, f.kite()?.id ?? 0);
    Object.assign(p.input, { mx: t < 5 ? w.x : 0, mz: t < 5 ? w.z : 0, run: t < 5, slow: !!r && t > 0.4 && r.len < out });
  });
  p.input.slow = false;
}

describe('the air on paper', () => {
  const d = KITES.kite_ca;
  it('carries it only while its line holds it against the wind', () => {
    const blow = v3(5, 0, 0);
    const out = v3(Math.SQRT1_2, Math.SQRT1_2, 0);
    const sail = airOn(d, blow, 1, out);
    expect(sail.y).toBeGreaterThan(cargoDef('kite_ca').kg * 9.81 * 1.5);
    expect(airOn(d, blow, 0, out).y).toBeCloseTo(0, 5);
    // Going along with the wind it feels none at all.
    expect(len(airOn(d, v3(), 1, out))).toBe(0);
  });
  it('pushes harder the faster it goes, until the bamboo bends', () => {
    const pull = (u: number): number => len(airOn(d, v3(u, 0, 0), 1, v3(0, 1, 0)));
    expect(pull(4)).toBeGreaterThan(pull(2) * 3);
    expect(pull(24)).toBeLessThan(pull(12) * 2);
  });
  it('sings deeper the more line is out, and two flutes a third apart or more go together', () => {
    const notes = Array.from({ length: LINE_MAX }, (_, l) => noteOf(l));
    expect(Math.min(...notes)).toBe(0);
    expect(Math.max(...notes)).toBe(NOTES - 1);
    expect(noteOf(10)).toBeGreaterThan(noteOf(40));
    expect(chimes(0, 0)).toBe(false);
    expect(chimes(0, 1)).toBe(false);
    expect(chimes(0, 5)).toBe(false);
    expect(chimes(0, 2)).toBe(true);
    expect(chimes(0, 8)).toBe(true);
  });
});

describe('the rack', () => {
  it('gives everybody one kite, takes it back and changes it for another', () => {
    const f = field();
    const [p] = f.ps;
    const { g } = f;
    expect(refusal(f, 1, { c: 'kite', kind: 'kite_ca' })).toMatch(/Xa quá/);
    const before = g.world.items.size;
    const to = rackAt('kite_ca');
    p.body.setTranslation(v3(to.x - 0.8, to.y, to.z + 0.6), true);
    f.run(0.3);
    const held = (): CargoKind | undefined => g.world.items.get(p.carry)?.kind;
    for (const { kind } of RACK_SLOTS) {
      g.command(1, { c: 'kite', kind });
      f.run(0.2);
      expect(held()).toBe(kind);
      expect(g.world.kites.size).toBe(1);
    }
    g.command(1, { c: 'kite', kind: RACK_SLOTS[2].kind });
    f.run(0.2);
    expect(held()).toBeUndefined();
    expect(g.world.kites.size).toBe(0);
    expect(g.world.items.size).toBe(before);
  });
  it('has no more than so many', () => {
    const f = field(2);
    const [p, q] = f.ps;
    for (let i = 0; i < KITES_MOST; i++) give(f, q, 'kite_ca');
    expect(f.g.world.kites.size).toBe(KITES_MOST);
    const to = rackAt('kite_den');
    p.body.setTranslation(v3(to.x - 0.8, to.y, to.z + 0.6), true);
    expect(refusal(f, 1, { c: 'kite', kind: 'kite_den' })).toMatch(/hết diều/);
  });
  it('gets a kite back that nobody cares for', () => {
    const f = field();
    const before = f.g.world.items.size;
    give(f, f.ps[0], 'kite_ca');
    f.g.command(1, { c: 'drop' });
    f.run(0.3);
    f.g.command(1, { c: 'drop' });
    f.run(100);
    expect(f.g.world.kites.size).toBe(0);
    expect(f.g.world.items.size).toBe(before);
    expect(f.g.world.ropes.size).toBe(0);
    expect(f.ps[0].line).toBe(false);
  });
});

describe('a kite', () => {
  it('goes up behind a bean that runs, stands high in the wind, and comes down again by its line', () => {
    const f = field();
    const [p] = f.ps;
    const id = give(f, p, 'kite_ca');
    launch(f, p, 60, 42);
    expect(p.rope).toBe(lineOf(f.g.world, id)!.id);
    expect(f.high()).toBeGreaterThan(KITE_HIGH);
    expect(f.kite().up).toBe(true);
    f.run(31);
    expect(f.g.found).toContain('kite_up');
    expect(f.g.stats.kite).toBeGreaterThan(KITE_HIGH);
    // It is festival time in summer, but only in the evening.
    expect(f.g.notes.some((n) => /Hội thả diều/.test(n.text ?? ''))).toBe(false);
    p.input.roll = true;
    f.run(45);
    expect(lineOf(f.g.world, id)!.len).toBeLessThan(12);
    expect(f.high()).toBeLessThan(14);
  });
  it('takes the first metres of line by itself, without a button', () => {
    const f = field();
    const [p] = f.ps;
    const id = give(f, p, 'kite_ca');
    const { x, z } = upwind(f, p);
    Object.assign(p.input, { yaw: Math.atan2(x, z), pitch: 0.3 });
    f.g.command(1, { c: 'throw' });
    const r = (): number => lineOf(f.g.world, id)!.len;
    f.run(0.2);
    expect(r()).toBeLessThan(5);
    walk(f, p, 5, true);
    expect(r()).toBeGreaterThan(9);
    expect(f.high()).toBeGreaterThan(8);
    // It stands there, and no more runs out than the wind can carry.
    f.run(4);
    expect(r()).toBeLessThan(LINE_FREE + 0.1);
    expect(f.high()).toBeGreaterThan(6);
    // Hands that wind it in do not give it back at once.
    p.input.roll = true;
    f.run(1);
    p.input.roll = false;
    const less = r();
    f.run(1.5);
    expect(r()).toBeLessThan(less + 0.1);
  });
  it('lies on the ground until somebody pulls, and its line pays out behind whoever walks off', () => {
    const f = field();
    const [p] = f.ps;
    const id = give(f, p, 'kite_ca');
    p.input.pitch = -0.3;
    f.g.command(1, { c: 'drop' });
    f.run(1);
    walk(f, p, 3.5);
    const r = lineOf(f.g.world, id)!;
    expect(r.len).toBeGreaterThan(13);
    expect(r.pull).toBeLessThan(3);
    expect(f.kite().up).toBe(false);
    f.g.command(1, { c: 'taut' });
    const { len: long } = r;
    walk(f, p, 4, true);
    expect(r.len).toBeCloseTo(long, 1);
    expect(f.high()).toBeGreaterThan(5);
  });
  it('of the big kind goes up at once if a friend holds it far away', () => {
    const f = field(2);
    const [p, q] = f.ps;
    const id = give(f, q, 'kite_sao');
    expect(refusal(f, 1, { c: 'line', id })).toBeUndefined();
    walk(f, p, 4.3);
    const r = lineOf(f.g.world, id)!;
    expect(r.hands.has(1)).toBe(true);
    expect(r.len).toBeGreaterThan(17);
    expect(q.carry).toBe(id);
    const u = upwind(f, q);
    Object.assign(q.input, { yaw: Math.atan2(u.x, u.z), pitch: 0.4 });
    walk(f, p, 0.6, true);
    f.g.command(2, { c: 'throw' });
    walk(f, p, 4, true);
    p.input.slow = true;
    f.run(12);
    expect(f.high()).toBeGreaterThan(15);
    expect(f.g.found).toContain('kite_two');
  });
  it('pulls its reel along when nobody holds it, and whoever catches that has the line again', () => {
    const f = field();
    const [p] = f.ps;
    const id = give(f, p, 'kite_ca');
    launch(f, p, 30, 14);
    const from = { ...p.body.translation() };
    f.g.command(1, { c: 'drop' });
    f.run(1.2);
    const { b } = lineOf(f.g.world, id)!;
    const reel = b?.k === 'item' ? b.id : 0;
    expect(f.g.world.items.get(reel)?.kind).toBe('spool');
    const lies = f.g.world.itemPos(reel);
    expect(Math.hypot(lies.x - from.x, lies.z - from.z)).toBeGreaterThan(1.5);
    expect(p.rope).toBe(0);
    // Runs after it.
    f.run(6, () => {
      const me = p.body.translation();
      const to = f.g.world.items.has(reel) ? f.g.world.itemPos(reel) : me;
      const d = Math.hypot(to.x - me.x, to.z - me.z) || 1;
      Object.assign(p.input, { mx: (to.x - me.x) / d, mz: (to.z - me.z) / d, run: true });
      if (d < 2.5 && !p.rope && f.g.world.items.has(reel)) f.g.command(1, { c: 'grab', item: reel });
    });
    expect(p.rope).toBe(lineOf(f.g.world, id)!.id);
    expect(f.g.world.items.has(reel)).toBe(false);
    expect(f.g.found).toContain('kite_run');
  });
  it('tears its line in a storm if it is the small one, and leaves nothing behind in the hands', () => {
    const f = field(1, 'storm');
    const [p] = f.ps;
    // No lightning meanwhile.
    Object.assign(f.g.world, { rng: () => 0.99 });
    give(f, p, 'kite_ca');
    launch(f, p, 60, 60);
    expect(f.heard.some((e) => e.t === 'snap')).toBe(true);
    expect(p.rope).toBe(0);
    expect(p.line).toBe(false);
    expect(f.g.world.ropes.size).toBe(0);
  });
  it('carries whoever jumps on its line in a strong wind', () => {
    const f = field(1, 'wind');
    const [p] = f.ps;
    give(f, p, 'kite_sao');
    launch(f, p, 45, 20);
    let most = 0;
    f.run(24, (t) => {
      p.input.jump = p.grounded && t % 2.5 < 0.07;
      most = Math.max(most, p.air);
    });
    expect(most).toBeGreaterThan(1.7);
    expect(f.g.found).toContain('kite_hop');
  });
  it('drags a raft across the sea that its line is tied to', () => {
    const f = field(1, 'clear', 75, 0);
    const [p] = f.ps;
    const { g } = f;
    const w = g.world;
    give(f, p, 'kite_sao');
    launch(f, p, 26, 9);
    const me = p.body.translation();
    const b = new Builder();
    b.box('float', 0, 0, 0, 2, 0, 2);
    b.box('bamboo', 2, 1, 1, 2, 2, 1);
    const raft = drop(w, b.con, Math.round(me.x * 2) - 2, 0, Math.round(me.z * 2) - 1);
    const m = w.machines.get(raft.id)!;
    const at = (): { x: number; y: number; z: number } => m.bodies.get(m.mainGroup())!.translation();
    f.run(0.6);
    p.body.setTranslation(v3(at().x, at().y + 1, at().z), true);
    f.run(0.2);
    const from = { ...at() };
    expect(refusal(f, 1, { c: 'tie', to: { k: 'part', c: raft.id, id: find(raft, 'bamboo', 1).id, at: v3(0, 0.2, 0) } })).toBeUndefined();
    expect(p.rope).toBe(0);
    f.run(20);
    expect(Math.hypot(at().x - from.x, at().z - from.z)).toBeGreaterThan(16);
    expect(g.found).toContain('kite_tow');
  });
  it('goes from hand to hand with its line', () => {
    const f = field(2);
    const [p, q] = f.ps;
    const id = give(f, p, 'kite_ca');
    launch(f, p, 25, 10);
    const me = p.body.translation();
    q.body.setTranslation(v3(me.x + 1.4, me.y, me.z), true);
    f.run(0.2);
    const r = lineOf(f.g.world, id)!;
    const long = r.len;
    f.g.command(1, { c: 'pass', who: 2 });
    f.run(1);
    expect([...r.hands.keys()]).toEqual([2]);
    expect([p.rope, q.rope]).toEqual([0, r.id]);
    expect(Math.abs(r.len - long)).toBeLessThan(2.5);
    expect(f.kite().up).toBe(true);
  });
  it('sings together with another one whose line is longer', () => {
    const f = field(2, 'clear', 24, -62);
    const [p, q] = f.ps;
    q.body.setTranslation(v3(30, f.g.world.terrain.at(30, -56) + 0.65, -56), true);
    f.run(0.2);
    const ids = f.ps.map((x) => give(f, x, 'kite_sao'));
    const outs = [30, 46];
    f.ps.forEach((x) => {
      const u = upwind(f, x);
      Object.assign(x.input, { yaw: Math.atan2(u.x, u.z), pitch: 0.4 });
      f.g.command(x.id, { c: 'throw' });
    });
    f.run(26, (t) =>
      [p, q].forEach((x, i) => {
        const u = upwind(f, x);
        const r = lineOf(f.g.world, ids[i]);
        Object.assign(x.input, { mx: t < 2 ? u.x : 0, mz: t < 2 ? u.z : 0, run: t < 2, slow: !!r && t > 0.4 && r.len < outs[i] });
      }),
    );
    expect(chimes(...(ids.map((id) => noteOf(lineOf(f.g.world, id)!.len)) as [number, number]))).toBe(true);
    expect(f.g.found).toContain('kite_chord');
  });
  it('is not saved', () => {
    const f = field();
    give(f, f.ps[0], 'kite_ca');
    launch(f, f.ps[0], 20, 6);
    const s = JSON.stringify(saveGame(f.g));
    expect(s).not.toMatch(/kite_|spool/);
  });
  it('that is gone lets go of the hands', () => {
    const f = field();
    const [p] = f.ps;
    const id = give(f, p, 'kite_ca');
    launch(f, p, 20, 4);
    f.g.world.removeItem(id);
    f.run(0.2);
    expect(p.rope).toBe(0);
    expect(p.line).toBe(false);
    expect(f.g.world.kites.size).toBe(0);
    expect(f.g.world.ropes.size).toBe(0);
  });
});

describe('lightning', () => {
  it('runs down the line of a kite and blackens whoever holds it', () => {
    const f = field();
    const [p] = f.ps;
    const id = give(f, p, 'kite_ca');
    launch(f, p, 40, 16);
    const k = f.g.world.itemPos(id);
    expect(drawn(f.g.world, v3(k.x + 20, 0, k.z)).kite).toBe(id);
    expect(drawn(f.g.world, v3(k.x + 80, 0, k.z)).kite).toBeUndefined();
    strike(f.g, v3(k.x + 20, 0, k.z));
    f.run(0.1);
    expect(p.dust?.k).toBe('soot');
    expect(f.g.world.kites.size).toBe(0);
    expect(f.g.world.ropes.size).toBe(0);
    expect(f.g.found).toContain('kite_bolt');
  });
  it('goes into the battery that the line is tied to', () => {
    const f = field(2);
    const [p] = f.ps;
    const { g } = f;
    const w = g.world;
    const id = give(f, p, 'kite_ca');
    launch(f, p, 40, 14);
    const me = p.body.translation();
    const b = new Builder();
    b.box('wood', 0, 0, 0, 1, 0, 0);
    b.put('battery', 0, 1, 0);
    b.box('bamboo', 1, 1, 0, 1, 2, 0);
    const con = drop(w, b.con, Math.round(me.x * 2) + 1, Math.round((me.y - 0.6) * 2) + 1, Math.round(me.z * 2));
    f.run(0.4);
    const cell = find(con, 'battery');
    cell.wh = 20;
    expect(refusal(f, 1, { c: 'tie', to: { k: 'part', c: con.id, id: find(con, 'bamboo', 1).id, at: v3(0, 0.2, 0) } })).toBeUndefined();
    f.run(0.3);
    const k = w.itemPos(id);
    strike(g, v3(k.x + 10, 0, k.z));
    expect(cell.wh).toBe(Math.min(500, 20 + BOLT_WH));
    expect(p.dust).toBeUndefined();
    expect(w.kites.size).toBe(0);
    expect(g.found).toContain('kite_bolt');
  });
});
