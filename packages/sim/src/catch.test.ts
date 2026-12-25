import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Builder } from './builder';
import { girthOf, isFish, weightOf, type FishKind } from './cargo';
import { kgText } from './catch';
import type { Command } from './command';
import type { WorldEvent } from './events';
import { FISH, SPECIES, worth } from './fish';
import { Game } from './game';
import { dist, v3, type Vec } from './math';
import type { Player } from './players';
import { loadGame, saveGame } from './save';
import { hatch, mouthOf, resize, still, type Fish } from './swim';
import { drop, find } from './testkit';
import { SCALES } from './town';

beforeAll(() => RAPIER.init());

interface Shore {
  g: Game;
  p: Player;
  heard: WorldEvent[];
  run: (s: number, each?: () => void) => void;
  cmd: (c: Command) => string | undefined;
  /** A live fish at a place. */
  fish: (kind: FishKind, kg: number, at?: Vec) => Fish;
  /** One that has been landed and lies still. */
  dead: (kind: FishKind, kg: number, at?: Vec) => number;
}
function shore(x = -70, z = 40): Shore {
  const g = new Game(RAPIER);
  const w = g.world;
  w.wish = { season: 1, kind: 'clear' };
  const p = w.addPlayer(1, 'Tí', 0);
  p.body.setTranslation(v3(x, w.terrain.at(x, z) + 0.65, z), true);
  const heard: WorldEvent[] = [];
  const run: Shore['run'] = (s, each) => {
    for (let i = 0; i < s * 60; i++) {
      each?.();
      g.tick();
      heard.push(...w.events);
      w.events = [];
    }
  };
  const cmd: Shore['cmd'] = (c) => {
    g.notes = [];
    g.command(1, c);
    return g.notes.find((q) => q.kind === 'bad')?.text;
  };
  const front = (): Vec => {
    const me = p.body.translation();
    return v3(me.x + 0.3, me.y + 0.3, me.z + 1.1);
  };
  const fish: Shore['fish'] = (kind, kg, at = front()) => {
    const f = Object.assign(hatch(w, kind, kg, girthOf(kind, kg), at, 0), { mood: 'flees' as const });
    run(0.05);
    return f;
  };
  const dead: Shore['dead'] = (kind, kg, at = front()) => {
    const f = fish(kind, kg, at);
    f.counted = true;
    still(w, f);
    return f.id;
  };
  run(0.5);
  return { g, p, heard, run, cmd, fish, dead };
}
const heardOf = <K extends WorldEvent['t']>(b: Shore, t: K): Extract<WorldEvent, { t: K }>[] => b.heard.filter((e): e is Extract<WorldEvent, { t: K }> => e.t === t);

describe('a fish on land', () => {
  it('throws itself about, tires, and counts for whoever picks it up first', () => {
    const b = shore();
    const f = b.fish('fish_hong', 2);
    b.run(4);
    expect(heardOf(b, 'flop').length).toBeGreaterThan(2);
    expect(f.wind).toBeLessThan(0.95);
    expect(b.cmd({ c: 'grab', item: f.id })).toBeUndefined();
    b.run(0.2);
    expect(b.p.carry).toBe(f.id);
    expect(b.g.book.fish_hong).toMatchObject({ n: 1, who: 'Tí' });
    b.cmd({ c: 'drop' });
    b.run(0.3);
    b.cmd({ c: 'grab', item: f.id });
    b.run(0.2);
    expect(b.g.book.fish_hong?.n).toBe(1);
  });

  it('stays where it fell on a slope, and hangs by its mouth from a rope', () => {
    const b = shore();
    const { terrain } = b.g.world;
    const steep = (x: number, z: number): number => Math.hypot(terrain.at(x + 0.5, z) - terrain.at(x - 0.5, z), terrain.at(x, z + 0.5) - terrain.at(x, z - 0.5));
    const me = b.p.body.translation();
    const slope: Vec[] = [];
    for (let x = -110; x < -50; x += 1.5) for (let z = 20; z < 90; z += 1.5) if (terrain.at(x, z) > 1 && steep(x, z) > 0.3 && steep(x, z) < 0.42 && steep(x + 1, z) < 0.45 && steep(x - 1, z) < 0.45 && steep(x, z + 1) < 0.45 && steep(x, z - 1) < 0.45) slope.push(v3(x, terrain.at(x, z), z));
    expect(slope.length).toBeGreaterThan(0);
    const at = slope.sort((p, q) => dist(p, me) - dist(q, me))[0];
    const id = b.dead('fish_ngu', 40, v3(at.x, at.y + 0.6, at.z));
    b.run(1);
    const fell = { ...b.g.world.itemPos(id) };
    b.run(4);
    expect(dist(b.g.world.itemPos(id), fell)).toBeLessThan(0.15);
    b.p.body.setTranslation(v3(fell.x + 1, terrain.at(fell.x + 1, fell.z) + 0.65, fell.z), true);
    b.run(0.3);
    b.g.sandbox = true;
    expect(b.cmd({ c: 'tie', to: { k: 'item', id, at: v3(0, 0.3, 0) } })).toBeUndefined();
    const end = [...b.g.world.ropes.values()][0].a;
    expect(end).toEqual({ k: 'item', id, at: mouthOf(girthOf('fish_ngu', 40)) });
  });
  it('swims away when it is put back, and that is found out', () => {
    const b = shore();
    const f = b.fish('fish_hong', 2);
    b.cmd({ c: 'grab', item: f.id });
    b.run(0.2);
    b.g.world.letGo(b.p);
    b.g.world.itemBody(f.id)!.setTranslation(v3(-72, -0.6, 95), true);
    b.run(1);
    expect(b.g.found).toContain('fish_free');
    b.run(6);
    expect(b.g.world.items.has(f.id)).toBe(false);
  });

  it('is a ball with spines if it is a puffer, and small again under water', () => {
    const b = shore();
    const w = b.g.world;
    const f = b.fish('fish_noc', 1);
    const r = girthOf('fish_noc', 1);
    b.run(0.5);
    expect(f.puffed).toBe(true);
    expect(w.items.get(f.id)!.r).toBeGreaterThan(r * 1.8);
    expect(b.g.found).toContain('fish_puff');
    // It weighs no more than before.
    expect(w.itemCollider(f.id)!.mass()).toBeCloseTo(1, 2);
    w.itemBody(f.id)!.setTranslation(v3(-72, -1, 95), true);
    b.run(0.5);
    expect(f.puffed).toBe(false);
    expect(w.items.get(f.id)!.r).toBeCloseTo(r, 4);
  });

  it('gives a shock if it is a ray, and that charges a battery beside it', () => {
    const b = shore();
    const w = b.g.world;
    const f = b.fish('fish_duoi', 5);
    expect(b.cmd({ c: 'grab', item: f.id })).toMatch('giật');
    expect(b.p.carry).toBe(0);
    expect(heardOf(b, 'zap').length + w.events.filter((e) => e.t === 'zap').length).toBeGreaterThan(0);
    let high = 0;
    b.run(0.4, () => void (high = Math.max(high, b.p.body.translation().y)));
    expect(high).toBeGreaterThan(w.terrain.at(-70, 40) + 1.4);
    const kit = new Builder();
    kit.put('battery', 0, 0, 0);
    const { x, y, z } = w.itemPos(f.id);
    drop(w, kit.con, Math.round(x * 2), Math.round(y * 2), Math.round(z * 2) + 1);
    const cell = find(kit.con, 'battery');
    cell.wh = 0;
    f.zapped = -9;
    f.wind = 1;
    b.run(3);
    expect(cell.wh).toBeGreaterThan(20);
    // After a few it has nothing left, and lets itself be picked up.
    f.wind = 0.05;
    const me = b.p.body.translation();
    w.itemBody(f.id)!.setTranslation(v3(me.x, me.y, me.z + 0.9), true);
    expect(b.cmd({ c: 'grab', item: f.id })).toBeUndefined();
  });

  it('squirts ink into the face of whoever lifts a squid out of the light', () => {
    const b = shore();
    const f = b.fish('fish_muc', 1.2);
    f.lit = true;
    b.cmd({ c: 'grab', item: f.id });
    b.run(0.2);
    expect(b.p.dust?.k).toBe('soot');
    expect(heardOf(b, 'ink')).toHaveLength(1);
    expect(b.g.found).toContain('fish_lamp');
  });
});

describe('the scale', () => {
  const by = (): Shore => {
    const s = SCALES[0];
    const b = shore(s.x, s.z);
    b.run(0.3);
    return b;
  };
  it('pays for the fish in the arms by its weight, once', () => {
    const b = by();
    const id = b.dead('fish_thu', 7);
    b.cmd({ c: 'grab', item: id });
    b.run(0.1);
    const xu = b.g.xu;
    expect(b.cmd({ c: 'weigh' })).toBeUndefined();
    b.run(0.1);
    expect(b.g.xu - xu).toBe(worth('fish_thu', 7));
    expect(heardOf(b, 'weigh')[0]).toMatchObject({ kind: 'fish_thu', kg: 7, who: 1, xu: b.g.xu - xu });
    expect(b.g.world.items.has(id)).toBe(false);
    expect(b.p.carry).toBe(0);
    expect(b.cmd({ c: 'weigh' })).toMatch('Ôm cá');
  });

  it('takes one from the ground beside it that nobody can lift', () => {
    const b = by();
    b.dead('fish_nuc', 0.4);
    b.dead('fish_ngu', 60);
    const xu = b.g.xu;
    b.cmd({ c: 'weigh' });
    expect(b.g.xu - xu).toBe(worth('fish_ngu', 60));
  });

  it('takes the one that two carry, whatever else lies there', () => {
    const b = by();
    const w = b.g.world;
    const at = b.p.body.translation();
    w.addPlayer(2, 'Tèo', 1).body.setTranslation(v3(at.x + 1.1, at.y, at.z + 1.4), true);
    b.dead('fish_ngu', 40, v3(at.x - 1.4, at.y + 0.3, at.z));
    const id = b.dead('fish_ngu', 31);
    b.cmd({ c: 'haul', item: id });
    b.g.command(2, { c: 'haul', item: id });
    b.run(0.6);
    expect(b.p.haul?.id).toBe(id);
    b.cmd({ c: 'weigh' });
    b.run(0.2);
    expect(heardOf(b, 'weigh')[0]).toMatchObject({ kind: 'fish_ngu', kg: 31 });
    expect([...w.players.values()].some((p) => p.haul)).toBe(false);
  });

  it('pays less for the tenth of a kind, and nothing for a puffer or a sandal', () => {
    const b = by();
    const got: number[] = [];
    for (let i = 0; i < 12; i++) {
      b.dead('fish_nuc', 0.8);
      const xu = b.g.xu;
      b.cmd({ c: 'weigh' });
      got.push(b.g.xu - xu);
    }
    expect(got[11]).toBeLessThan(got[0] * 0.65);
    expect(got[11]).toBeGreaterThan(0);
    for (const kind of ['fish_noc', 'fish_dep'] as const) {
      const id = b.dead(kind, FISH[kind].kg[1]);
      expect(b.cmd({ c: 'weigh' })).toBeTruthy();
      b.g.world.removeItem(id);
    }
  });
});

describe('a gaff', () => {
  /** On the quay of the market, with a beaten tuna in the water below. */
  const quay = (kg: number, beans: number): { b: Shore; id: number } => {
    const b = shore();
    const w = b.g.world;
    for (let i = 2; i <= beans; i++) w.addPlayer(i, `Đậu ${i}`, i);
    for (const p of w.players.values()) p.body.setTranslation(v3(49.7, 2.3, 52.6 - p.id * 1.1), true);
    b.run(0.4);
    const f = hatch(w, 'fish_ngu', kg, girthOf('fish_ngu', kg), v3(52.4, -0.2, 50.8), 0);
    still(w, f);
    b.run(0.3);
    return { b, id: f.id };
  };
  it('brings one up over the edge, and nobody has to get wet', () => {
    const { b, id } = quay(31, 1);
    const w = b.g.world;
    const at = { ...b.p.body.translation() };
    expect(w.itemPos(id).y).toBeLessThan(0.3);
    expect(b.cmd({ c: 'haul', item: id })).toBeUndefined();
    b.run(3);
    expect(b.p.haul?.id).toBe(id);
    expect(b.p.haul?.gaff).toBeUndefined();
    expect(b.p.swim).toBe(false);
    expect(dist(b.p.body.translation(), at)).toBeLessThan(0.7);
    expect(w.itemPos(id).y).toBeGreaterThan(at.y - 0.6);
    // Off to the scale with it.
    b.run(6, () => {
      const me = b.p.body.translation();
      const [x, z] = [SCALES[0].x + 0.4 - me.x, SCALES[0].z - 1.6 - me.z];
      const l = Math.hypot(x, z);
      Object.assign(b.p.input, { mx: l > 0.4 ? x / l : 0, mz: l > 0.4 ? z / l : 0 });
    });
    expect(b.p.haul?.id).toBe(id);
    expect(b.cmd({ c: 'weigh' })).toBeUndefined();
    b.run(0.1);
    expect(heardOf(b, 'weigh')[0]).toMatchObject({ kind: 'fish_ngu', kg: 31 });
  });
  it('is not enough for one with the heaviest, but two manage', () => {
    const { b, id } = quay(62, 2);
    const w = b.g.world;
    b.cmd({ c: 'haul', item: id });
    b.run(2.5);
    expect(w.itemPos(id).y).toBeLessThan(0.6);
    b.g.command(2, { c: 'haul', item: id });
    b.run(3.5);
    expect(w.itemPos(id).y).toBeGreaterThan(b.p.body.translation().y - 0.6);
    expect([...w.players.values()].every((p) => p.haul?.id === id && !p.swim)).toBe(true);
  });
  it('holds a live one, which would swim off otherwise', () => {
    const { b } = quay(20, 1);
    const w = b.g.world;
    const f = Object.assign(hatch(w, 'fish_ngu', 34, girthOf('fish_ngu', 34), v3(52.4, -0.5, 50.8), 0), { mood: 'flees', wet: true, until: w.time + 9 });
    expect(b.cmd({ c: 'haul', item: f.id })).toMatch('Trượt');
    Object.assign(f, { mood: 'hooked', wind: 0.1 });
    expect(b.cmd({ c: 'haul', item: f.id })).toBeUndefined();
    b.run(9);
    expect(w.items.has(f.id)).toBe(true);
    expect(b.p.haul?.id).toBe(f.id);
    expect(heardOf(b, 'catch')).toHaveLength(1);
  });
});

describe('a fish in the kitchen', () => {
  it('becomes pieces by its weight, fresh ones more', () => {
    const b = shore();
    const w = b.g.world;
    const kit = new Builder();
    const stove = kit.put('stove', 0, 0, 0);
    const me = b.p.body.translation();
    drop(w, kit.con, Math.round(me.x * 2) + 3, Math.round((me.y - 0.4) * 2), Math.round(me.z * 2));
    b.run(0.3);
    const cut = (kind: FishKind, kg: number, fresh: number): number => {
      const id = b.dead(kind, kg);
      w.items.get(id)!.fresh = fresh;
      b.cmd({ c: 'grab', item: id });
      const had = { ...b.g.bag };
      b.cmd({ c: 'use', con: kit.con.id, part: stove.id });
      const mat = kind === 'fish_muc' ? 'squid' : 'fish';
      return (b.g.bag[mat] ?? 0) - (had[mat] ?? 0);
    };
    expect(cut('fish_thu', 5, 1)).toBe(10);
    expect(cut('fish_thu', 5, 0)).toBe(4);
    expect(cut('fish_muc', 1, 1)).toBe(2);
    expect(cut('fish_nuc', 0.2, 1)).toBe(1);
    expect(cut('fish_noc', 1, 1)).toBe(0);
    expect(cut('fish_dep', 0.18, 1)).toBe(0);
  });

  it('goes off in the sun and is gone in the end, but keeps on ice', () => {
    const b = shore();
    const w = b.g.world;
    const [warm, cold] = [b.dead('fish_nuc', 0.4), b.dead('fish_nuc', 0.4)];
    b.run(20, () => {
      w.items.get(warm)!.temp = 34;
      w.items.get(cold)!.temp = 0;
    });
    const [a, c] = [w.items.get(warm)!.fresh!, w.items.get(cold)!.fresh!];
    expect(1 - a).toBeGreaterThan(5 * (1 - c));
    w.items.get(warm)!.fresh = 0.001;
    b.run(2);
    expect(w.items.has(warm)).toBe(false);
    expect(w.items.has(cold)).toBe(true);
  });
});

describe('a saved town', () => {
  it('knows its records, and finds its fish where they lay', () => {
    const b = shore();
    const w = b.g.world;
    b.g.book = { fish_ngu: { n: 3, kg: 51.5, who: 'Tí' } };
    const id = b.dead('fish_thu', 6);
    w.items.get(id)!.fresh = 0.6;
    w.items.get(id)!.temp = 4;
    b.run(0.5);
    const g = new Game(RAPIER);
    loadGame(g, JSON.parse(JSON.stringify(saveGame(b.g))));
    expect(g.book).toEqual(b.g.book);
    const all = [...g.world.items.values()].filter((i) => isFish(i.kind));
    expect(all).toHaveLength(1);
    expect(weightOf(all[0])).toBeCloseTo(6, 3);
    expect(all[0].fresh).toBeCloseTo(0.6, 2);
    expect(all[0].temp).toBeCloseTo(4, 0);
    expect(g.world.itemCollider(all[0].id)!.mass()).toBeCloseTo(6, 2);
  });
  it('does not keep the air that a puffer has swallowed', () => {
    const b = shore();
    const f = b.fish('fish_noc', 1);
    b.run(1);
    expect(f.puffed).toBe(true);
    const g = new Game(RAPIER);
    loadGame(g, JSON.parse(JSON.stringify(saveGame(b.g))));
    const it = [...g.world.items.values()].find((i) => i.kind === 'fish_noc')!;
    expect(weightOf(it)).toBeCloseTo(1, 3);
    expect(g.world.itemCollider(it.id)!.mass()).toBeCloseTo(1, 2);
  });
});

it('writes weights the way people here do', () => {
  expect(kgText(2.34)).toBe('2,3 kg');
  expect(kgText(41.7)).toBe('42 kg');
});
it('rewards the whole book', () => {
  const b = shore();
  b.g.book = Object.fromEntries(SPECIES.slice(1).map((k) => [k, { n: 1, kg: 1, who: 'Tí' }]));
  const f = b.fish(SPECIES[0], 0.4);
  b.cmd({ c: 'grab', item: f.id });
  b.run(0.2);
  expect(b.g.found).toContain('fish_all');
  resize(b.g.world, b.g.world.items.get(f.id)!, 0.1);
});
