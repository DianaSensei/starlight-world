import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, test } from 'vitest';
import { Builder } from './builder';
import type { Construct, Part } from './construct';
import { Game } from './game';
import { v3, type Vec } from './math';
import { idleInput, type Player } from './players';
import { dropRope, endAt, holdRope, ROPE_BREAK, through, type End, type Rope } from './rope';
import { stepRoping } from './roping';
import { drop } from './testkit';
import type { World } from './world';

beforeAll(() => RAPIER.init());

interface Yard {
  g: Game;
  w: World;
  /** A gantry of iron on the flat: the pulleys under its beam, 4.25 m up. */
  arm: Construct;
  hooks: Part[];
  run: (s: number, each?: (t: number) => void) => void;
}
const AT = { x: -120, y: 6, z: 96 };
/** Pulleys hang under the arm at these cells along it. */
function yard(cells: readonly number[], long = 8): Yard {
  const g = new Game(RAPIER);
  g.sandbox = true;
  const w = g.world;
  for (const i of [...w.items.values()]) w.removeItem(i.id);
  const b = new Builder();
  b.put('foundation', 0, 0, 0);
  b.box('iron', 0, 1, 0, 0, 9, 0);
  // Two blocks deep, so that it takes four times the load.
  b.box('iron', 0, 9, 0, long, 10, 0);
  b.box('iron', long, 8, 0, long, 1, 0);
  b.put('foundation', long, 0, 0);
  const hooks = cells.map((x) => b.put('pulley', x, 8, 0, { dir: 3, on: b.at(x, 9, 0)! }));
  const arm = drop(w, b.con, AT.x, AT.y, AT.z);
  const run = (s: number, each?: (t: number) => void): void => {
    for (let i = 0; i < Math.round(s * 60); i++) {
      each?.(i / 60);
      g.tick();
    }
  };
  return { g, w, arm, hooks, run };
}
const on = (c: Construct, p: Part, at = v3()): End => ({ k: 'part', c: c.id, id: p.id, at });
function rope(w: World, a: End, via: [Construct, Part][], b: End | undefined, len: number): Rope {
  const r: Rope = { id: w.id(), len, goal: len, a, b, via: via.map(([c, p]) => ({ c: c.id, id: p.id, s: 0 })), hands: new Map(), pull: 0, load: 0, slip: 0 };
  w.ropes.set(r.id, r);
  return r;
}
const where = (w: World, c: Construct, p = c.parts[0]): Vec => ({ ...w.machines.get(c.id)!.posOf(p) });
/** So many blocks of iron in a row with a pulley on top of the middle one, which is at cell x. */
function weight(w: World, blocks: number, x: number, y: number, z: number): { c: Construct; block: Part; kg: number } {
  const b = new Builder();
  b.box('iron', 0, 0, 0, blocks - 1, 0, 0);
  const block = b.put('pulley', (blocks - 1) >> 1, 1, 0, { dir: 2 });
  const c = drop(w, b.con, x - ((blocks - 1) >> 1), y, z);
  return { c, block, kg: blocks * 12 + 3 };
}
function stand(p: Player, x: number, z: number): void {
  p.body.setTranslation(v3(x, 3.7, z), true);
  p.body.setLinvel(v3(), true);
}

const low = (w: World, c: Construct): number => w.machines.get(c.id)!.bodyOf(c.parts[0]).worldCom().y;

test('over a pulley one bean lifts what its arms can hold, and no more', () => {
  for (const [kind, top] of [['crate', 6.4], ['heavy', 3.3]] as const) {
    const { w, arm, hooks, run } = yard([4]);
    const me = w.addPlayer(1, 'Mai', 1);
    stand(me, -57.75, 50.5);
    const it = w.spawnItem(kind, v3(-57.75, 3.4, 48.25));
    run(0.3);
    const r = rope(w, { k: 'item', id: it.id, at: v3(0, 0.24, 0) }, [[arm, hooks[0]]], undefined, 9);
    holdRope(w, me, r, 8);
    me.input = { ...idleInput(), roll: true };
    let far = 0;
    run(5, () => void (far = Math.max(far, Math.abs(me.body.translation().z - 50.5), Math.abs(me.body.translation().y - 3.6))));
    if (kind === 'crate') expect(w.itemPos(it.id).y).toBeGreaterThan(top);
    else expect(w.itemPos(it.id).y).toBeLessThan(top);
    // It never touches the pulley, and nobody is pulled off the ground.
    expect(w.itemPos(it.id).y).toBeLessThan(7);
    expect(far).toBeLessThan(0.3);
    if (kind === 'heavy') continue;
    // Feet on the ground hold it without any work.
    me.input = idleInput();
    run(2);
    expect(w.itemPos(it.id).y).toBeGreaterThan(top);
    expect(r.pull).toBeGreaterThan(135);
    expect(r.pull).toBeLessThan(160);
  }
});

test('a pulley on the load halves the pull and takes twice the rope', () => {
  const lift = (double: boolean): { up: number; pull: number; run: number } => {
    const { g, w, arm, hooks, run } = yard([4]);
    const me = w.addPlayer(1, 'Mai', 1);
    stand(me, -57.75, 50.5);
    const load = weight(w, 5, -116, 7, 96);
    run(0.3);
    const beam = arm.parts.find((p) => p.x === 2 && p.y === 9)!;
    const r = double ? rope(w, on(arm, beam), [[load.c, load.block], [arm, hooks[0]]], undefined, 13) : rope(w, on(load.c, load.block), [[arm, hooks[0]]], undefined, 9);
    holdRope(w, me, r, r.len);
    me.input = { ...idleInput(), roll: true };
    run(2.5);
    const [y, s] = [low(w, load.c), r.hands.get(1)!];
    let [sum, n] = [0, 0];
    run(1.5, () => void ([sum, n] = [sum + r.pull, n + 1]));
    expect(arm.parts.length).toBe(37);
    const out = { up: low(w, load.c) - y, pull: sum / n, run: s - r.hands.get(1)! };
    run(2);
    expect(g.found.includes('half')).toBe(double);
    return out;
  };
  const [one, two] = [lift(false), lift(true)];
  // 63 kg are twice what one bean can lift.
  expect(one.up).toBeLessThan(0.05);
  expect(two.up).toBeGreaterThan(0.6);
  expect(two.pull).toBeGreaterThan((63 * 9.81) / 2 - 25);
  expect(two.pull).toBeLessThan((63 * 9.81) / 2 + 40);
  expect(two.run / two.up).toBeGreaterThan(1.8);
  expect(two.run / two.up).toBeLessThan(2.4);
});

/** A winch on a foundation south of the gantry, with a battery and somebody in its seat. */
function engine(w: World, wh = 500): { base: Construct; drum: Part; bat: Part; me: Player } {
  const b = new Builder();
  b.put('foundation', 0, 0, 0);
  const drum = b.put('winch', 0, 1, 0, { dir: 2 });
  const bat = b.put('battery', 1, 0, 0);
  const seat = b.put('seat', 0, 0, 1);
  b.wire(seat, drum);
  const base = drop(w, b.con, -116, 6, 104);
  bat.wh = wh;
  const me = w.addPlayer(1, 'Mai', 1);
  w.sit(me, base.id, seat.id);
  return { base, drum, bat, me };
}
const reel = (p: Player, act: number, down = 0): void => void (p.input = { ...idleInput(), drive: { fwd: 0, turn: 0, act, down } });

test('a winch lifts what a bean cannot, slower the heavier it is, and its brake holds', () => {
  const lift = (blocks: number): number => {
    const { w, arm, hooks, run } = yard([4]);
    const load = weight(w, blocks, -116, 7, 96);
    const { base, drum, bat, me } = engine(w);
    const r = rope(w, on(base, drum), [[arm, hooks[0]]], on(load.c, load.block), 9);
    run(0.5);
    reel(me, 1);
    run(0.7);
    const y = low(w, load.c);
    run(1);
    const up = low(w, load.c) - y;
    // Up at the pulley it stops, whoever keeps pushing the lever.
    run(5.8);
    const top = low(w, load.c);
    const used = 500 - bat.wh!;
    expect(top).toBeGreaterThan(5.8);
    expect(top).toBeLessThan(7);
    expect(used).toBeGreaterThan(1.2);
    expect(used).toBeLessThan(2.2);
    // Nobody at the lever and an empty battery: it stays where it is.
    reel(me, 0);
    bat.wh = 0;
    run(3);
    expect(low(w, load.c)).toBeGreaterThan(top - 0.5);
    reel(me, 0, 1);
    run(2);
    expect(low(w, load.c)).toBeGreaterThan(top - 0.5);
    bat.wh = 5;
    run(2);
    expect(low(w, load.c)).toBeLessThan(top - 1.5);
    expect(arm.parts.length).toBe(37);
    expect(r.pull).toBeLessThan(1600);
    return up;
  };
  const [light, heavy] = [lift(2), lift(6)];
  expect(light).toBeGreaterThan(1.1);
  expect(heavy).toBeGreaterThan(0.7);
  expect(heavy).toBeLessThan(light);
});

test('a car on two pulleys rolls along a cable and comes to rest at its lowest place', () => {
  const { g, w, run } = yard([]);
  const tower = (x: number, h: number): [Construct, Part] => {
    const b = new Builder();
    b.put('foundation', 0, 0, 0);
    b.box('iron', 0, 1, 0, 0, h, 0);
    return [drop(w, b.con, x, 6, 120), b.at(0, h, 0)!];
  };
  const [ta, a] = tower(-140, 11);
  const [tb, b] = tower(-100, 5);
  const d = new Builder();
  d.box('wood', 0, 0, 0, 2, 0, 0);
  const [p1, p2] = [d.put('pulley', 0, 1, 0, { dir: 2 }), d.put('pulley', 2, 1, 0, { dir: 2 })];
  const car = drop(w, d.con, -138, 14, 120);
  const [ea, eb] = [on(ta, a), on(tb, b)];
  const [pa, pb] = [endAt(w, ea)!.p, endAt(w, eb)!.p];
  const r = rope(w, ea, [[car, p1], [car, p2]], eb, Math.hypot(pa.x - pb.x, pa.y - pb.y) + 0.4);
  let [fast, deep] = [0, 99];
  run(14, () => {
    fast = Math.max(fast, w.speedOf(car.id));
    deep = Math.min(deep, low(w, car));
  });
  expect(fast).toBeGreaterThan(4);
  expect(fast).toBeLessThan(12);
  // It hangs below the lower tower, nearer to that one, and lies nearly still.
  const at = where(w, car);
  expect(at.x).toBeGreaterThan(-62);
  expect(at.y).toBeLessThan(pb.y);
  expect(at.y).toBeLessThan(deep + 0.7);
  expect(w.speedOf(car.id)).toBeLessThan(1.6);
  expect(r.via!.length).toBe(2);
  expect(r.via![1].s - r.via![0].s).toBeCloseTo(1, 1);
  expect(g.found).toContain('cable');
  expect(g.found).not.toContain('half');
});

test('feet on the ground hold a load, a hop goes up with it, and a heavy one takes the bean along', () => {
  const { g, w, arm, hooks, run } = yard([4]);
  const me = w.addPlayer(1, 'Mai', 1);
  const up = (kind: 'crate' | 'heavy', hop: boolean): number => {
    stand(me, -57.75, 50.25);
    const it = w.spawnItem(kind, v3(-57.75, 6.2, 48.25));
    const r = rope(w, { k: 'item', id: it.id, at: v3(0, 0.24, 0) }, [[arm, hooks[0]]], undefined, 5.3);
    holdRope(w, me, r, 5.2);
    let top = 0;
    run(2.5, (t) => {
      me.input = { ...idleInput(), jump: hop && t > 1 && t < 1.1 };
      if (t > 0.5) top = Math.max(top, me.body.translation().y);
    });
    w.ropes.clear();
    me.rope = 0;
    w.removeItem(it.id);
    return top;
  };
  expect(up('crate', false)).toBeLessThan(3.8);
  expect(g.found).not.toContain('weight');
  expect(up('crate', true)).toBeGreaterThan(5.5);
  expect(up('heavy', false)).toBeGreaterThan(5.5);
  expect(g.found).toContain('weight');
});

test('a bean hoists the platform it stands on, but only over a pulley', () => {
  const { w, arm, hooks, run } = yard([4]);
  const b = new Builder();
  b.box('wood', 0, 0, 0, 2, 0, 2);
  const post = b.put('wood', 0, 1, 1);
  const deck = drop(w, b.con, -117, 7, 95);
  const me = w.addPlayer(1, 'Mai', 1);
  me.body.setTranslation(v3(-57.75, 4.2, 48.25), true);
  run(0.5);
  const y = me.body.translation().y;
  // Tied to the platform, up over the pulley, and down into the hands of whoever stands on it.
  const r = rope(w, on(deck, post), [[arm, hooks[0]]], undefined, 7);
  holdRope(w, me, r, 6.6);
  me.input = { ...idleInput(), roll: true };
  run(4);
  expect(me.body.translation().y - y).toBeGreaterThan(1);
});

test('a loose end that nobody holds slips out of the pulleys when the load goes far enough', () => {
  const { w, arm, hooks, run } = yard([4]);
  const me = w.addPlayer(1, 'Mai', 1);
  stand(me, -57.75, 50.25);
  const it = w.spawnItem('crate', v3(-57.75, 6, 48.25));
  const r = rope(w, { k: 'item', id: it.id, at: v3(0, 0.24, 0) }, [[arm, hooks[0]]], undefined, 6);
  holdRope(w, me, r, 5.4);
  run(1);
  expect(w.itemPos(it.id).y).toBeGreaterThan(5.4);
  dropRope(w, me);
  run(2);
  // On the ground there is still rope on the other side.
  expect(w.itemPos(it.id).y).toBeLessThan(3.3);
  expect(r.via).toHaveLength(1);
  w.itemBody(it.id)!.setLinvel(v3(0, 4, -11), true);
  run(1.5);
  expect(r.via ?? []).toHaveLength(0);
  expect(w.ropes.has(r.id)).toBe(true);
});

test('a friend on the ground holds a climber who falls', () => {
  const { w, arm, hooks, run } = yard([4]);
  const me = w.addPlayer(1, 'Mai', 1);
  const mate = w.addPlayer(2, 'Tí', 2);
  stand(mate, -57.75, 51);
  me.body.setTranslation(v3(-57.75, 6.2, 48.6), true);
  const r = rope(w, { k: 'bean', id: 1 }, [[arm, hooks[0]]], undefined, 6);
  holdRope(w, mate, r, 5.9);
  let low = 99;
  run(3, () => void (low = Math.min(low, me.body.translation().y)));
  expect(low).toBeGreaterThan(5);
  expect(me.grounded).toBe(false);
  // Letting the rope out brings the climber down softly.
  let fast = 0;
  mate.input = { ...idleInput(), slow: true };
  run(3, () => void (fast = Math.max(fast, -me.body.linvel().y)));
  expect(me.body.translation().y).toBeLessThan(3.8);
  expect(fast).toBeLessThan(2.5);
});

test('tying to a pulley leads the end in hand through it, and a saved town still knows', () => {
  const { g, w, arm, hooks, run } = yard([2, 4]);
  const me = w.addPlayer(1, 'Mai', 1);
  stand(me, -57.75, 50.25);
  run(0.3);
  const tie = (to: End): string => {
    g.notes = [];
    g.command(1, { c: 'tie', to });
    return g.notes.map((n) => n.text).join();
  };
  const still: End = { k: 'still', at: v3(-59.5, 3.1, 50.25) };
  expect(tie(still)).toBe('');
  const r = w.ropes.get(me.rope)!;
  expect(tie(on(arm, hooks[0]))).toBe('');
  expect(me.rope).toBe(r.id);
  expect(r.pays).toBe(1);
  expect(tie(on(arm, hooks[0]))).toMatch(/đã chạy qua/);
  expect(tie(on(arm, hooks[1]))).toBe('');
  expect(r.via!.map((v) => v.id)).toEqual(hooks.map((h) => h.id));
  expect(r.b).toBeUndefined();
  const post = arm.parts.find((p) => p.x === 8 && p.y === 2)!;
  stand(me, -56.5, 49.5);
  run(0.3);
  expect(tie(on(arm, post))).toBe('');
  expect(me.rope).toBe(0);
  const way = through(w, r, endAt(w, r.b!)!);
  expect(r.len).toBeGreaterThan(way * 0.98);
  expect(r.len).toBeLessThan(way * 1.03);
  run(1);
  expect(r.via![0].s).toBeLessThan(r.via![1].s);
  const again = new Game(RAPIER);
  again.load(JSON.parse(JSON.stringify(g.save())));
  const [back] = again.world.ropes.values();
  expect(back.via!.map((v) => v.id)).toEqual(hooks.map((h) => h.id));
  for (let i = 0; i < 120; i++) again.tick();
  expect(back.via!.length).toBe(2);
  expect(Math.abs(back.via![0].s - r.via![0].s)).toBeLessThan(0.3);
  expect(Math.abs(back.pull - r.pull)).toBeLessThan(40);
});

test('what a rope runs through or is tied to may break off or burst at any moment', () => {
  const { g, w, arm, hooks, run } = yard([4]);
  const { c, block } = weight(w, 3, AT.x + 4, AT.y, AT.z);
  const post = new Builder();
  post.put('foundation', 0, 0, 0);
  const foot = post.put('iron', 0, 1, 0);
  const base = drop(w, post.con, AT.x + 4, AT.y, AT.z + 8);
  const r = rope(w, on(base, foot), [[arm, hooks[0]]], on(c, block), 8.4);
  run(1.5);
  expect(r.pull).toBeGreaterThan(200);
  // The middle of the beam falls down together with the pulley, just before somebody looks at what the rope does.
  w.sever(arm, new Set([...arm.parts.filter((p) => p.y >= 9 && p.x >= 3 && p.x <= 5), hooks[0]].map((p) => p.id)));
  stepRoping(g, 0.1);
  let most = 0;
  run(1.5, () => void (most = Math.max(most, r.pull)));
  expect(most).toBeLessThan(ROPE_BREAK / 2);
  expect(w.ropes.has(r.id)).toBe(true);
  const piece = w.machines.get(r.via![0].c)!;
  expect(piece.con).not.toBe(arm);
  expect(piece.byId.has(hooks[0].id)).toBe(true);
  // Down there the pulley breaks off.
  w.sever(piece.con, new Set([hooks[0].id]));
  stepRoping(g, 0.1);
  run(0.1);
  expect(w.machines.get(r.via![0].c)!.con.parts).toHaveLength(1);
  // What one end is tied to is gone, and then the other one.
  w.dropParts(base, new Set([foot.id]));
  stepRoping(g, 0.1);
  run(0.1);
  expect(r.a).toMatchObject({ id: block.id });
  expect(r.b).toBeUndefined();
  w.removeConstruct(c.id);
  stepRoping(g, 0.1);
  run(0.1);
  expect(w.ropes.has(r.id)).toBe(false);
});

test('parts drawn in code never share a number', () => {
  const { w, arm } = yard([4]);
  const { c } = weight(w, 3, AT.x + 4, AT.y, AT.z);
  const ids = [...arm.parts, ...c.parts].map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('a winch that cannot go on slips, and neither the rope nor the gantry breaks', () => {
  const { w, arm, hooks, run } = yard([4]);
  const { base, drum, me } = engine(w);
  const b = new Builder();
  b.put('foundation', 0, 0, 0);
  const ring = b.put('iron', 0, 1, 0);
  const fixed = drop(w, b.con, -116, 6, 96);
  const r = rope(w, on(base, drum), [[arm, hooks[0]]], on(fixed, ring), 9.6);
  let most = 0;
  run(0.5);
  reel(me, 1);
  run(4, () => (most = Math.max(most, r.pull)));
  expect(most).toBeGreaterThan(1000);
  expect(most).toBeLessThan(2200);
  expect(w.ropes.has(r.id)).toBe(true);
  expect(arm.parts.length).toBe(37);
});
