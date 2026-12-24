import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Toll } from './bell';
import { Bot } from './bots';
import { Builder } from './builder';
import type { Construct, Part } from './construct';
import { Game } from './game';
import { DIRS } from './grid';
import { HOOKS, raiseLookout } from './lookout';
import { v3 } from './math';
import { kgOf, type PartKind } from './parts';
import { idleInput, type Player } from './players';
import { buildPreset } from './presets';
import { holdRope, type Rope } from './rope';
import { DAY_SECONDS, wind } from './terrain';
import { drive } from './testkit';
import { climateAt } from './weather';

beforeAll(() => RAPIER.init());

/** Bells of these notes in a row, a metre apart, a bean's height above a yard without wind. */
function row(notes: number[]): { g: Game; c: Construct; bells: Part[]; me: Player } {
  const g = new Game(RAPIER);
  g.sandbox = true;
  g.world.wish = { season: 1, kind: 'clear' };
  const b = new Builder(v3(-67.75, 2.75, 42.25));
  for (let i = 0; i < notes.length * 2; i++) b.put('foundation', i, 0, 0);
  const bells = notes.map((n, i) => {
    b.box('iron', i * 2, 1, 0, i * 2, 5, 0);
    b.put('iron', i * 2, 5, 1);
    return b.put('bell', i * 2, 4, 1, { cfg: n });
  });
  Object.assign(b.con, { id: g.world.id(), live: true });
  g.world.rebuild(b.con);
  const me = g.world.addPlayer(1, 'Đậu', 1);
  me.body.setTranslation(v3(-67.5, 3.7, 44.4), true);
  return { g, c: b.con, bells, me };
}
/** Everything that rang in these seconds. */
function listen(g: Game, secs: number, each?: (t: number) => void): Toll[] {
  const out: Toll[] = [];
  for (let i = 0; i < secs * 60; i++) {
    each?.(i / 60);
    g.tick();
    for (const e of g.world.events) if (e.t === 'toll') out.push(e);
    g.world.events = [];
  }
  return out;
}

describe('a bell', () => {
  it('is smaller and lighter the higher its note', () => {
    const kg = [0, 1, 2, 3, 4, 5, 6, 7].map((cfg) => kgOf({ kind: 'bell', cfg }));
    expect(kg[0]).toBe(60);
    expect(kg[7]).toBeLessThan(4);
    for (let i = 1; i < 8; i++) expect(kg[i]).toBeLessThan(kg[i - 1]);
  });

  it('rings by hand, sends its signal for a moment, and is no trouble once it hangs still', () => {
    const { g, c, bells } = row([3]);
    listen(g, 1);
    const m = g.world.machines.get(c.id)!;
    g.command(1, { c: 'use', con: c.id, part: bells[0].id });
    const first = listen(g, 0.3);
    expect(first[0]).toMatchObject({ how: 'hand', note: 3, by: 1 });
    expect(m.signal.get(bells[0].id)).toBe(1);
    listen(g, 0.5);
    expect(m.signal.get(bells[0].id) ?? 0).toBe(0);
    listen(g, 25);
    expect(m.effort.has(-bells[0].id)).toBe(false);
  });

  it('rings on a rope from the ground, the largest one too', () => {
    for (const note of [0, 7]) {
      const { g, c, bells, me } = row([note]);
      const w = g.world;
      listen(g, 0.4);
      const r: Rope = { id: w.id(), len: 6, goal: 6, a: { k: 'part', c: c.id, id: bells[0].id, at: v3() }, hands: new Map(), pull: 0, load: 0, slip: 0 };
      w.ropes.set(r.id, r);
      holdRope(w, me, r, 3.4);
      const heard = listen(g, 7, (t) => (me.input = { ...idleInput(), roll: t % 1.1 < 0.5 }));
      expect(heard.filter((e) => e.how === 'rope').length, `note ${note}`).toBeGreaterThan(1);
    }
  });

  it('says who hit it with what they threw, and from how far', () => {
    const { g, bells, c } = row([0]);
    const w = g.world;
    const at = w.machines.get(c.id)!.posOf(bells[0]);
    listen(g, 0.5);
    const it = w.spawnItem('crate', v3(at.x, at.y, at.z + 3));
    it.flung = { by: 1, at: v3(at.x, at.y, at.z + 14), t: w.time };
    w.itemBody(it.id)!.setLinvel(v3(0, 1.2, -9), true);
    const hit = listen(g, 2).find((e) => e.how === 'hit');
    expect(hit).toMatchObject({ by: 1 });
    expect(hit!.far).toBeGreaterThan(12);
    expect(g.found).toContain('bullseye');
  });

  it('hums along with one of its own note, and with no other', () => {
    const { g, c, bells } = row([2, 2, 4]);
    listen(g, 1);
    g.command(1, { c: 'use', con: c.id, part: bells[0].id });
    const hums = listen(g, 1).filter((e) => e.how === 'hum');
    expect([...new Set(hums.map((e) => e.p))]).toEqual([bells[1].id]);
    expect(g.found).toContain('hum');
  });

  it('makes a chord with two others', () => {
    const { g, c, bells } = row([0, 2, 3]);
    listen(g, 1);
    for (const b of bells) g.command(1, { c: 'use', con: c.id, part: b.id });
    listen(g, 0.5);
    expect(g.found).toContain('chord');
  });
});

describe('the carillon', () => {
  it('plays the scale under the feet of a bean, and every note lights its lantern', () => {
    const g = new Game(RAPIER);
    g.sandbox = true;
    const w = g.world;
    const me = w.addPlayer(1, 'Đậu', 1);
    g.world.wish = { season: 1, kind: 'clear' };
    const con = buildPreset('keys');
    Object.assign(con, { id: w.id(), live: true, pos: v3(-65.75, 2.75, 42.25) });
    w.rebuild(con);
    const m = w.machines.get(con.id)!;
    const keys = con.parts.filter((p) => p.kind === 'plate').map((p) => m.posOf(p));
    me.body.setTranslation(v3(keys[0].x, keys[0].y + 0.9, keys[0].z + 0.1), true);
    const lit = new Set<number>();
    const lamps = con.parts.filter((p) => p.kind === 'lamp');
    const notes = listen(g, 2.6, (t) => {
      me.input = { ...idleInput(), mz: t > 0.8 && me.body.translation().z > keys[7].z ? -0.7 : 0 };
      for (const [i, l] of lamps.entries()) if ((m.effort.get(l.id) ?? 0) > 0.5) lit.add(i);
    });
    expect(notes.filter((e) => e.how === 'wire').map((e) => e.note)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(lit.size).toBe(8);
  });
});

describe('the storm bell', () => {
  const lookout = (g: Game): Construct => [...g.world.constructs.values()].find((c) => c.name === 'Chòi gác')!;
  const hung = (g: Game): Part[] => lookout(g).parts.filter((p) => p.kind === 'bell');
  const put = (b: Bot, kind: PartKind, x: number, y: number, z: number, yaw = 0): Part => {
    const c = lookout(b.g);
    const on = [3, 2, 0, 1, 4, 5].map((d) => c.parts.find((p) => p.x === x + DIRS[d].x && p.y === y + DIRS[d].y && p.z === z + DIRS[d].z)).find(Boolean);
    b.cmd({ c: 'place', kind, con: c.id, x, y, z, dir: 2, yaw, paint: 1, on: on?.id });
    return lookout(b.g).parts.find((p) => p.x === x && p.y === y && p.z === z)!;
  };

  it('comes up with a winch and a switch on the floor of the lookout', async () => {
    const b = await Bot.at('bell');
    b.go(-46.9, 8.8, 30.8);
    const [winch, lever] = [put(b, 'winch', 2, 11, 2, 1), put(b, 'lever', 1, 11, 1)];
    const c = lookout(b.g).id;
    b.cmd({ c: 'wire', con: c, a: lever.id, b: winch.id });
    b.cmd({ c: 'tie', to: { k: 'part', c, id: winch.id, at: v3() } });
    b.go(-47.2, 3.7, 30.25);
    b.cmd({ c: 'tie', to: { k: 'item', id: b.items()[0], at: v3(0, 0.23, 0) } });
    b.go(-47.2, 8.7, 30.9);
    b.cmd({ c: 'use', con: c, part: lever.id });
    expect(b.run(15, () => b.g.done.includes('bell'))).toBeLessThan(12);
    b.run(1);
    expect(b.log).toEqual([]);
    expect(hung(b.g)).toHaveLength(1);
  });

  it('comes up with the ready-made mast in the yard, whose seat stays on', async () => {
    const b = await Bot.at('bell');
    b.go(-52, 3.7, 33);
    const c = b.stamp('mast', -48.9, 2.6, 30.6);
    b.run(0.5);
    const r = [...b.g.world.ropes.values()][0];
    const id = b.items()[0];
    r.b = { k: 'item', id, at: v3(0, 0.23, 0) };
    b.sit(c);
    const t = b.run(15, () => {
      drive(b.me, { act: 1 });
      return b.g.done.includes('bell');
    });
    expect(t).toBeLessThan(12);
    expect(b.log).toEqual([]);
  });

  it('goes to the store when nothing is left to hang it from', async () => {
    const b = await Bot.at('bell');
    const { g } = b;
    const c = lookout(g);
    // Somebody takes the roof off while the bell is on its way.
    c.parts = c.parts.filter((p) => !HOOKS.some(([x, y, z]) => p.x === x && p.y === y + 1 && p.z === z));
    g.world.rebuild(c);
    const before = g.bag.copper ?? 0;
    g.world.itemBody(b.items()[0])!.setTranslation(v3(-46.5, 8.4, 30.25), true);
    b.run(4, () => g.done.includes('bell'));
    expect(g.done).toContain('bell');
    expect(hung(g)).toHaveLength(0);
    expect(g.bag.copper).toBeGreaterThan(before);
  });

  it('finds a lookout that was taken apart standing again', () => {
    const g = new Game(RAPIER);
    raiseLookout(g);
    g.done = ['first', 'bridge', 'cart', 'pho'];
    g.level = 2;
    g.world.addPlayer(1, 'Đậu', 1);
    const c = lookout(g);
    const all = c.parts.length;
    c.parts = c.parts.filter((p) => p.y < 9);
    g.world.rebuild(c);
    g.command(1, { c: 'accept', id: 'bell' });
    expect(lookout(g).parts).toHaveLength(all);
    for (let i = 0; i < 120; i++) g.tick();
    expect(lookout(g).parts).toHaveLength(all);
  });

  it('is not taken for a warning when somebody has rung it in a breeze', async () => {
    const b = await Bot.at('bell');
    const { g } = b;
    const w = g.world;
    w.wish = { season: 1, kind: 'clear' };
    w.itemBody(b.items()[0])!.setTranslation(v3(-46.5, 8.4, 30.25), true);
    b.run(4, () => g.done.includes('bell'));
    b.go(-46.1, 8.7, 31.2);
    const breeze = (t: number): number => wind(-46.75, 9.75, 30.25, t, climateAt(t, w.wish)).speed;
    // The liveliest moments of a clear day.
    const best = Array.from({ length: DAY_SECONDS / 20 }, (_, i) => DAY_SECONDS * 2 + i * 20).sort((x, y) => breeze(y) - breeze(x)).slice(0, 4);
    for (const t of best) {
      w.time = t - 3;
      const c = lookout(g);
      const heard = [1.2, 1.2, 1.2, 9].flatMap((secs) => {
        g.command(1, { c: 'use', con: c.id, part: hung(g)[0].id });
        return listen(g, secs);
      });
      expect(heard.filter((e) => e.how === 'hand').length).toBe(4);
      expect(heard.filter((e) => e.how === 'wind')).toEqual([]);
    }
    expect(g.found).not.toContain('alarm');
  });

  it('keeps quiet in fair weather, and tells the town once when a storm comes', async () => {
    const b = await Bot.at('bell');
    const { g } = b;
    g.world.wish = { season: 1, kind: 'clear' };
    g.world.itemBody(b.items()[0])!.setTranslation(v3(-46.5, 8.4, 30.25), true);
    b.run(4, () => g.done.includes('bell'));
    listen(g, 20);
    g.notes = [];
    expect(listen(g, 40)).toHaveLength(0);
    g.world.wish = { season: 1, kind: 'storm' };
    const told: string[] = [];
    const rung = listen(g, 60, () => told.push(...g.notes.splice(0).map((n) => n.text)));
    expect(rung.length).toBeGreaterThan(3);
    expect(rung.every((e) => e.how === 'wind' || e.how === 'bump')).toBe(true);
    expect(told.filter((x) => x.includes('gió đang mạnh lên'))).toHaveLength(1);
    expect(g.found).toContain('alarm');
  });
});
