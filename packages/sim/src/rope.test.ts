import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Bot } from './bots';
import { Game } from './game';
import { raiseLookout } from './lookout';
import { dist, v3, type Vec } from './math';
import { idleInput, type Player } from './players';
import { endAt, holdRope, type End, type Rope } from './rope';
import { ROPE_COST } from './roping';
import type { World } from './world';

/** A rope that is there at once. */
function rope(w: World, a: End | undefined, b: End | undefined, len: number): Rope {
  const r: Rope = { id: w.id(), len, goal: len, a, b, hands: new Map(), pull: 0, load: 0, slip: 0 };
  w.ropes.set(r.id, r);
  return r;
}
const still = (x: number, y: number, z: number): End => ({ k: 'still', at: v3(x, y, z) });
const on = (id: number, x = 0, y = 0.24, z = 0): End => ({ k: 'item', id, at: v3(x, y, z) });
const at = (p: Player): Vec => ({ ...p.body.translation() });
const speed = (p: Player): number => {
  const v = p.body.linvel();
  return Math.hypot(v.x, v.y, v.z);
};
function put(p: Player, x: number, y: number, z: number): void {
  p.body.setTranslation(v3(x, y, z), true);
  p.body.setLinvel(v3(), true);
}
const start = async (): Promise<{ b: Bot; w: World; me: Player }> => {
  const b = await Bot.at('first');
  return { b, w: b.g.world, me: b.me };
};

test('a load hangs on its rope with its whole weight', async () => {
  const { b, w } = await start();
  for (const [kind, kg] of [['crate', 15], ['heavy', 70]] as const) {
    const it = w.spawnItem(kind, v3(-60, 12, 50));
    const r = rope(w, still(-60, 15, 50), on(it.id), 3);
    b.run(6);
    expect(15 - endAt(w, r.b!)!.p.y).toBeGreaterThan(2.98);
    expect(15 - endAt(w, r.b!)!.p.y).toBeLessThan(3.1);
    expect(r.pull).toBeGreaterThan(kg * 9.81 * 0.93);
    expect(r.pull).toBeLessThan(kg * 9.81 * 1.07);
    w.ropes.clear();
    w.removeItem(it.id);
  }
});

test('a bean swings like a pendulum, gathers way with its legs, and climbs', async () => {
  const { b, w, me } = await start();
  put(me, -57.2, 13, 50);
  const r = rope(w, still(-60, 16, 50), undefined, 6);
  holdRope(w, me, r, 4.1);
  const turns: number[] = [];
  let was = 0;
  b.run(13, (t) => {
    const v = me.body.linvel().x;
    if (t > 0.5 && Math.sign(v) !== Math.sign(was) && Math.abs(was) > 0) turns.push(t);
    was = v;
  });
  // 2 pi sqrt(l / g) for a rope of 4.1 m, a little longer because it swings wide.
  const period = ((turns[turns.length - 1] - turns[0]) / (turns.length - 1)) * 2;
  expect(period).toBeGreaterThan(3.7);
  expect(period).toBeLessThan(4.7);
  let wide = 0;
  b.run(1, () => void (wide = Math.max(wide, Math.abs(at(me).x + 60))));
  let far = 0;
  b.run(12, () => {
    me.input.mx = Math.sign(me.body.linvel().x) || 1;
    far = Math.max(far, Math.abs(at(me).x + 60));
  });
  expect(far).toBeGreaterThan(wide + 0.4);
  me.input = { ...idleInput(), jump: true };
  b.run(2.5);
  expect(r.hands.get(1)!).toBeLessThan(2);
  expect(me.rope).toBe(r.id);
});

test('a slide is faster the steeper it is, and hands hold back before the knot', async () => {
  const { b, w, me } = await start();
  const tops: number[] = [];
  for (const drop of [1, 3, 6]) {
    const [p, q] = [v3(-68, 14, 50), v3(-52, 14 - drop, 50)];
    const r = rope(w, still(p.x, p.y, p.z), still(q.x, q.y, q.z), dist(p, q) * 0.995);
    put(me, p.x + 1, p.y - 0.6, p.z);
    holdRope(w, me, r, 1);
    let top = 0;
    b.run(9, () => void (top = Math.max(top, speed(me))));
    tops.push(top);
    expect(me.rope, `drop ${drop}`).toBe(r.id);
    expect(speed(me), `drop ${drop}`).toBeLessThan(1.2);
    w.letGo(me);
    w.ropes.clear();
  }
  expect(tops[0]).toBeLessThan(tops[1]);
  expect(tops[1]).toBeLessThan(tops[2]);
  expect(tops[2]).toBeGreaterThan(7);
});

test('off the lookout, down a line to the street, and the hands let go on the ground', async () => {
  const { b, w, me } = await start();
  raiseLookout(b.g);
  const r = rope(w, still(-47.4, 8.05, 30.6), still(-60.5, 3.14, 32), 0);
  r.len = r.goal = dist(endAt(w, r.a!)!.p, endAt(w, r.b!)!.p) * 0.995;
  b.go(-46.9, 8.7, 30.4);
  b.run(0.4);
  b.cmd({ c: 'rope', id: r.id, s: 0.9 });
  me.input = { ...idleInput(), mx: -1, yaw: -Math.PI / 2 };
  let top = 0;
  b.run(2.4, (t) => {
    if (t > 0.5) me.input.mx = 0;
    top = Math.max(top, speed(me));
  });
  expect(top).toBeGreaterThan(6);
  expect(me.rope).toBe(0);
  expect(me.grounded).toBe(true);
  expect(at(me).x).toBeLessThan(-55);
  const { x } = at(me);
  b.run(1);
  expect(Math.abs(at(me).x - x)).toBeLessThan(0.5);
  // Where the line runs no higher than the hands it drags nobody along, and it is let go by walking off.
  b.go(-59.3, 3.7, 31.8);
  b.cmd({ c: 'rope', id: r.id, s: 12 });
  b.run(1.5);
  expect(me.rope).toBe(r.id);
  expect(Math.abs(at(me).x + 59.3)).toBeLessThan(0.1);
  me.input = { ...idleInput(), mz: 1 };
  b.run(1.5);
  expect(me.rope).toBe(0);
});

test('hands that catch a rope from a step away are taken in softly', async () => {
  const { b, w, me } = await start();
  for (const away of [0.6, 1.2, 1.8]) {
    const r = rope(w, still(-60, 16, 50), undefined, 8);
    put(me, -60 + away, 16 - 4.4, 50);
    holdRope(w, me, r, 4);
    let top = 0;
    b.run(1.2, () => void (top = Math.max(top, speed(me))));
    expect(top, `${away} m`).toBeLessThan(5.5);
    expect(me.rope).toBe(r.id);
    w.letGo(me);
    w.ropes.clear();
  }
});

test('a fall that a crate survives tears the rope of an iron one', async () => {
  const { b, w } = await start();
  for (const [kind, holds] of [['crate', true], ['heavy', false]] as const) {
    const it = w.spawnItem(kind, v3(-60, 30, 50));
    const r = rope(w, still(-59.6, 30, 50), on(it.id), 8);
    let snaps = 0;
    b.g.world.events = [];
    for (let i = 0; i < 240; i++) {
      b.g.tick();
      snaps += w.events.filter((e) => e.t === 'snap' && 'rope' in e).length;
      w.events = [];
    }
    expect(w.ropes.has(r.id), kind).toBe(holds);
    expect(snaps).toBe(holds ? 0 : 1);
    w.ropes.clear();
    w.removeItem(it.id);
  }
});

test('a cart tows a cart, whose brakes are off only for that', async () => {
  const b = await Bot.at('cart');
  const w = b.g.world;
  for (const i of [...w.items.values()]) w.removeItem(i.id);
  const [one, two] = [b.stamp('cart', -62, 3, 44), b.stamp('cart', -72, 3, 44)];
  for (const c of [one, two]) b.cmd({ c: 'live', con: c.id, on: true });
  b.run(1);
  const where = (c: { id: number }): Vec => {
    const m = w.machines.get(c.id)!;
    return m.posOf(m.con.parts[0]);
  };
  const from = where(two);
  const r = rope(w, { k: 'part', c: one.id, id: one.parts[0].id, at: v3() }, { k: 'part', c: two.id, id: two.parts[0].id, at: v3() }, 10.5);
  b.sit(one);
  b.me.input.drive = { fwd: 1, turn: 0, act: 0, down: 0 };
  let top = 0;
  b.run(4.5, () => void (top = Math.max(top, w.speedOf(two.id))));
  expect(w.ropes.has(r.id)).toBe(true);
  expect(dist(from, where(two))).toBeGreaterThan(10);
  expect(top).toBeGreaterThan(4);
  // A load that hangs from a parked cart does not make it roll.
  b.me.input.drive = { fwd: 0, turn: 0, act: 0, down: 0 };
  w.standUp(b.me);
  b.run(3);
  w.ropes.clear();
  const at0 = where(two);
  const it = w.spawnItem('heavy', v3(at0.x - 1.5, at0.y + 3, at0.z));
  rope(w, { k: 'part', c: two.id, id: two.parts[0].id, at: v3() }, on(it.id), 2.2);
  b.run(3);
  expect(dist(at0, where(two))).toBeLessThan(0.4);
});

test('one bean pulls a crate up to a deck, but not iron', async () => {
  const { b, w, me } = await start();
  raiseLookout(b.g);
  const rise: number[] = [];
  for (const kind of ['crate', 'heavy'] as const) {
    me.input = { ...idleInput(), yaw: -Math.PI / 2 };
    b.go(-47.3, 8.7, 30.2);
    b.run(0.5);
    const it = w.spawnItem(kind, v3(-47.85, 3.4, 30.2));
    const r = rope(w, on(it.id), undefined, 6);
    holdRope(w, me, r, 5.6);
    b.run(1);
    const low = w.itemPos(it.id).y;
    me.input.roll = true;
    b.run(5);
    rise.push(w.itemPos(it.id).y - low);
    w.letGo(me);
    w.ropes.clear();
    w.removeItem(it.id);
  }
  expect(rise[0]).toBeGreaterThan(3);
  expect(rise[1]).toBeLessThan(0.4);
});

test('tug of war is about the feet', async () => {
  const { b, w, me } = await start();
  const other = w.addPlayer(2, 'Kia', 2);
  const pull = (coat?: 'glue' | 'soap'): number => {
    put(me, -62, 3.7, 50);
    put(other, -57, 3.7, 50);
    b.run(0.3);
    const r = rope(w, undefined, undefined, 5);
    holdRope(w, me, r, 0.2);
    holdRope(w, other, r, 4.8);
    me.coat = coat && { k: coat, s: 60 };
    me.input = { ...idleInput(), mx: -1 };
    other.input = { ...idleInput(), mx: 1 };
    b.run(4);
    const mid = (at(me).x + at(other).x) / 2 + 59.5;
    me.coat = undefined;
    me.input = idleInput();
    other.input = idleInput();
    for (const p of [me, other]) w.letGo(p);
    w.ropes.clear();
    return mid;
  };
  expect(Math.abs(pull())).toBeLessThan(0.6);
  expect(b.g.found).toContain('tug');
  expect(pull('glue')).toBeLessThan(-0.8);
  expect(pull('soap')).toBeGreaterThan(0.8);
});

test('two who drag a load the same way are no tug of war', async () => {
  const { b, w, me } = await start();
  const other = w.addPlayer(2, 'Kia', 2);
  const it = w.spawnItem('heavy', v3(-55, 3.4, 50));
  put(me, -62, 3.7, 50);
  put(other, -60, 3.7, 50);
  b.run(0.3);
  const r = rope(w, on(it.id), undefined, 7.4);
  holdRope(w, me, r, 7.2);
  holdRope(w, other, r, 5.2);
  for (const p of [me, other]) p.input = { ...idleInput(), mx: -1 };
  b.run(4.5);
  expect(r.pull).toBeGreaterThan(300);
  expect(w.itemPos(it.id).x).toBeLessThan(-62);
  expect(b.g.found).not.toContain('tug');
});

test('the loose end is thrown to a friend, who pulls the load on', async () => {
  const { b, w, me } = await start();
  const other = w.addPlayer(2, 'Kia', 2);
  put(me, -60, 3.7, 52);
  put(other, -66, 3.7, 50);
  const it = w.spawnItem('crate', v3(-58.6, 3.4, 50));
  b.run(0.5);
  b.cmd({ c: 'tie', to: on(it.id) });
  const r = w.ropes.get(me.rope)!;
  expect(r.pays).toBe(me.id);
  b.cmd({ c: 'pass', who: 99 });
  expect(me.rope).toBe(r.id);
  b.cmd({ c: 'pass', who: 2 });
  expect([me.rope, other.rope, r.pays]).toEqual([0, r.id, 2]);
  b.run(0.2);
  expect(r.len).toBeGreaterThan(7);
  b.g.command(2, { c: 'taut' });
  const from = w.itemPos(it.id).x;
  other.input = { ...idleInput(), mx: -1 };
  b.run(3);
  expect(from - w.itemPos(it.id).x).toBeGreaterThan(5);
  // Hands that are busy catch nothing.
  other.input = idleInput();
  b.g.command(2, { c: 'pass', who: me.id });
  expect(me.rope).toBe(0);
  b.run(0.5);
  put(me, at(other).x, 3.7, 53);
  const load = w.spawnItem('crate', v3(at(me).x, 3.4, 54));
  b.run(0.4);
  b.cmd({ c: 'grab', item: load.id });
  expect(me.carry).toBe(load.id);
  b.g.notes = [];
  b.g.command(2, { c: 'pass', who: me.id });
  expect(b.g.notes.some((n) => n.text.includes('bận tay'))).toBe(true);
  expect(other.rope).toBe(r.id);
});

test('out of the canal on a rope that a friend holds, over the edge', async () => {
  const { b, w, me } = await start();
  const other = w.addPlayer(2, 'Kia', 2);
  put(me, -34.6, 3.7, 40);
  put(other, -31.5, -0.2, 40);
  b.run(1);
  const r = rope(w, undefined, undefined, 7);
  holdRope(w, me, r, 7);
  holdRope(w, other, r, 1.8);
  other.input = { ...idleInput(), mx: -1, jump: true };
  b.run(2.5);
  expect(other.rope).toBe(0);
  expect(other.grounded).toBe(true);
  expect(at(other).y).toBeGreaterThan(3);
  // The one who holds stands firm.
  expect(at(me).x).toBeLessThan(-34);
  expect(me.rope).toBe(r.id);
});

test('a load comes up a wall and over the edge, a heavy one for two', async () => {
  const { b, w, me } = await start();
  const other = w.addPlayer(2, 'Kia', 2);
  const pull = { ...idleInput(), yaw: Math.PI / 2, roll: true };
  const tops: number[] = [];
  for (const [kind, two] of [['star', false], ['core', false], ['core', true]] as const) {
    put(me, -36, 3.7, 40.2);
    put(other, -36.4, 3.7, two ? 41.4 : 60);
    const it = w.spawnItem(kind, v3(-31, -2.7, 40));
    b.run(1);
    const r = rope(w, on(it.id), undefined, 9);
    holdRope(w, me, r, 8.8);
    me.input = pull;
    if (two) {
      holdRope(w, other, r, 9);
      other.input = pull;
    }
    b.run(10);
    tops.push(w.itemPos(it.id).y);
    me.input = idleInput();
    other.input = idleInput();
    for (const p of [me, other]) w.letGo(p);
    w.ropes.clear();
    w.removeItem(it.id);
  }
  expect(tops[0]).toBeGreaterThan(3);
  expect(tops[1]).toBeLessThan(-2);
  expect(tops[2]).toBeGreaterThan(3);
});

test('two bring a chest out of the canal: one pulls, the other climbs out past the edge and pulls too, and nobody is flung about', async () => {
  const { b, w, me } = await start();
  const other = w.addPlayer(2, 'Kia', 2);
  const it = w.spawnItem('chest', v3(-31, -2.7, 43));
  put(me, -36.6, 3.7, 43);
  put(other, -32, -0.2, 42.5);
  b.run(1);
  const r = rope(w, on(it.id), undefined, 11);
  holdRope(w, me, r, 10.9);
  const pull = { ...idleInput(), yaw: Math.PI / 2, roll: true };
  me.input = pull;
  let fast = 0;
  let high = 0;
  const watch = (): void => {
    fast = Math.max(fast, speed(me), speed(other));
    high = Math.max(high, at(me).y, at(other).y);
  };
  b.run(5, watch);
  // Under water one is enough; the last metre up the wall is too heavy for one.
  const one = w.itemPos(it.id).y;
  expect(one).toBeGreaterThan(-0.5);
  expect(one).toBeLessThan(1);
  holdRope(w, other, r, r.hands.get(1)! * 0.45);
  other.input = { ...idleInput(), mx: -1, jump: true };
  b.run(2.5, watch);
  expect(other.grounded).toBe(true);
  expect(at(other).y).toBeGreaterThan(3);
  other.input = idleInput();
  put(other, -36.6, 3.7, 44.6);
  b.run(0.4);
  holdRope(w, other, r, r.hands.get(1)!);
  other.input = pull;
  b.run(9, watch);
  expect(w.itemPos(it.id).y).toBeGreaterThan(3);
  expect(fast).toBeLessThan(9);
  expect(high).toBeLessThan(5);
  expect(at(me).x).toBeLessThan(-33.8);
});

test('what is pulled up to an edge does not stay there: the rope lifts it right over', async () => {
  for (const off of [0, 0.18, 0.36]) {
    const { b, w, me } = await start();
    const other = w.addPlayer(2, 'Kia', 2);
    const it = w.spawnItem('chest', v3(-31.6, 0.6, 43 + off));
    put(me, -36.2, 3.7, 43 + off * 0.5);
    put(other, -36.6, 3.7, 44.4 - off);
    const r = rope(w, on(it.id), undefined, 11);
    holdRope(w, me, r, 6);
    holdRope(w, other, r, 6.5);
    me.input = other.input = { ...idleInput(), yaw: Math.PI / 2, roll: true };
    b.run(7, () => w.itemPos(it.id).x < -33.6);
    const c = w.itemPos(it.id);
    expect(c.x, `${off}: ${c.y.toFixed(2)} m high`).toBeLessThan(-33.6);
    expect(c.y).toBeGreaterThan(3);
  }
});

test('hands let a rope run when it jerks, and hold on after a deep fall', async () => {
  const { b, w, me } = await start();
  const falls: number[] = [];
  for (const deep of [1, 6, 14]) {
    const r = rope(w, still(-60, 34, 50), undefined, deep + 3);
    put(me, -59.5, 33.5, 50);
    holdRope(w, me, r, deep);
    let most = 0;
    b.run(4, () => void (most = Math.max(most, me.tug?.[0] ?? 0)));
    expect(me.rope, `${deep} m`).toBe(r.id);
    expect(most).toBeLessThan(901);
    falls.push(r.hands.get(1)! - deep);
    w.letGo(me);
    w.ropes.clear();
  }
  expect(falls[0]).toBeLessThan(0.3);
  expect(falls[2]).toBeGreaterThan(falls[0] + 0.5);
});

test('nobody lifts themselves', async () => {
  const { b, w, me } = await start();
  const it = w.spawnItem('heavy', v3(-60, 3.3, 50));
  b.go(-60, 4.4, 50);
  b.run(0.5);
  const y = w.itemPos(it.id).y;
  const r = rope(w, on(it.id, 0.2, 0.2), undefined, 2);
  holdRope(w, me, r, 1.6);
  me.input.roll = true;
  let hi = 0;
  b.run(5, () => void (hi = Math.max(hi, w.itemPos(it.id).y - y)));
  expect(hi).toBeLessThan(0.25);
});

test('tying costs bamboo, untying gives it back, and what cannot be tied is refused', async () => {
  const { b, w, me } = await start();
  b.go(-60, 3.7, 50);
  b.run(0.3);
  const it = w.spawnItem('crate', v3(-60, 3.4, 52));
  b.run(0.5);
  b.g.bag = { bamboo: ROPE_COST.bamboo! + 1 };
  const refused = (to: End): boolean => {
    b.g.notes = [];
    b.g.command(1, { c: 'tie', to });
    return b.g.notes.some((n) => n.kind === 'bad');
  };
  for (const to of [still(-60, 9, 50), on(9999), on(it.id, 0, 3), still(-60, 3.1, 80), { k: 'bean', id: 7 } as const]) expect(refused(to), JSON.stringify(to)).toBe(true);
  expect(w.ropes.size).toBe(0);
  b.cmd({ c: 'tie', to: on(it.id) });
  expect(b.g.bag.bamboo).toBe(1);
  const r = w.ropes.get(me.rope)!;
  // Walking away pays it out; then it keeps its length, and more of it runs through the hands.
  me.input.mz = -1;
  b.run(1.2);
  me.input.mz = 0;
  expect(r.len).toBeGreaterThan(5);
  b.cmd({ c: 'taut' });
  const l = r.len;
  me.input.slow = true;
  b.run(1);
  me.input.slow = false;
  expect(r.len).toBeGreaterThan(l + 1);
  expect(refused(on(it.id, 0.1))).toBe(true);
  expect(r.b).toBeUndefined();
  b.cmd({ c: 'tie', to: still(at(me).x, 3.1, at(me).z - 1) });
  expect(r.b?.k).toBe('still');
  expect(me.rope).toBe(0);
  b.cmd({ c: 'reel', id: r.id, by: -1 });
  b.run(2);
  expect(r.len).toBeLessThan(l + 3);
  b.cmd({ c: 'untie', id: r.id });
  expect(w.ropes.size).toBe(0);
  expect(b.g.bag.bamboo).toBe(ROPE_COST.bamboo! + 1);
});

test('animals come along on a rope', async () => {
  const { b, w, me } = await start();
  for (const kind of ['duck', 'pig', 'hen'] as const) {
    b.go(-62, 3.7, 50);
    b.run(0.3);
    const it = w.spawnItem(kind, v3(-60, 3.6, 50));
    b.run(0.5);
    b.cmd({ c: 'tie', to: on(it.id, 0, 0.1) });
    b.run(0.2);
    b.cmd({ c: 'taut' });
    const from = { ...w.itemPos(it.id) };
    me.input.mz = 1;
    b.run(4.5);
    me.input.mz = 0;
    expect(dist(from, w.itemPos(it.id)), kind).toBeGreaterThan(8);
    b.cmd({ c: 'untie', id: me.rope });
    w.removeItem(it.id);
  }
  expect(b.g.found).toContain('lead');
});

test('a friend with an open lantern on a rope is a kite', async () => {
  const b = await Bot.at('cart');
  const w = b.g.world;
  const other = w.addPlayer(2, 'Kia', 2);
  const high: number[] = [];
  for (const wind of [3, 8]) {
    const r = rope(w, still(0, 3, -100), { k: 'bean', id: 2 }, 12);
    put(other, -10, 8, -100);
    other.input.jump = false;
    b.run(0.1);
    other.input.jump = true;
    // The end of the rope goes at a steady speed over open sea.
    b.run(8, () => void ((r.a as { at: Vec }).at.x += wind / 60));
    high.push(at(other).y);
    w.ropes.clear();
  }
  expect(high[1]).toBeGreaterThan(high[0] + 2);
  expect(high[1]).toBeLessThan(15.5);
  expect(b.g.found).toContain('kite');
});

test('tied round the own waist, the other end stays in the hands', async () => {
  const { b, w, me } = await start();
  b.go(-66, 3.7, 30);
  b.cmd({ c: 'tie', to: { k: 'bean', id: 1 } });
  me.input.mz = 1;
  b.run(1.5);
  me.input.mz = 0;
  const r = w.ropes.get(me.rope)!;
  expect(r.pull).toBeLessThan(5);
  expect(at(me).z).toBeGreaterThan(33);
  b.cmd({ c: 'tie', to: still(at(me).x, 3.1, at(me).z + 1) });
  expect([r.a?.k, r.b?.k]).toEqual(['bean', 'still']);
});

test('nobody is kept on a rope: from around the own waist it comes off under any law', async () => {
  const { b, w, me } = await start();
  const [bo, chi] = [w.addPlayer(2, 'Bo', 2), w.addPlayer(3, 'Chi', 3)];
  for (const [i, p] of [me, bo, chi].entries()) {
    p.folk = i + 2;
    b.g.deeds.folk[i + 1] = { name: p.name, pals: [] };
  }
  b.g.deeds.folk[0] = { name: 'Chủ', pals: [] };
  b.g.deeds.own = true;
  const c = b.stamp('cart', -62, 3, 44);
  c.owner = me.folk;
  const r = rope(w, { k: 'part', c: c.id, id: c.parts[0].id, at: v3() }, { k: 'bean', id: bo.id }, 5);
  for (const p of [bo, chi]) put(p, -61.5, 3.7, 46.5);
  b.run(0.3);
  b.g.command(chi.id, { c: 'untie', id: r.id });
  expect(w.ropes.size).toBe(1);
  expect(b.g.notes.at(-1)?.text).toContain('Đồ của');
  b.g.command(bo.id, { c: 'untie', id: r.id });
  expect(w.ropes.size).toBe(0);
});

test('a rope round the waist stops a walker, and holds a leap from high up', async () => {
  const { b, w, me } = await start();
  b.go(-60, 3.7, 50);
  b.run(0.4);
  rope(w, still(-60, 3.4, 50), { k: 'bean', id: 1 }, 4);
  me.input = { ...idleInput(), mx: 1, run: true };
  b.run(3);
  expect(at(me).x + 60).toBeGreaterThan(3.6);
  expect(at(me).x + 60).toBeLessThan(4.4);
  w.ropes.clear();
  me.input = idleInput();
  put(me, -60, 22, 50);
  const r = rope(w, still(-60, 22, 50), { k: 'bean', id: 1 }, 12);
  let low = 99;
  b.run(4, () => void (low = Math.min(low, at(me).y)));
  expect(w.ropes.has(r.id)).toBe(true);
  expect(low).toBeGreaterThan(7);
});

test('a saved town keeps its ropes, but not those on goods or in hands', async () => {
  const b = await Bot.at('cart');
  const w = b.g.world;
  const c = b.stamp('cart', -62, 3, 44);
  const it = w.spawnItem('crate', v3(-60, 3.4, 52));
  rope(w, { k: 'part', c: c.id, id: c.parts[0].id, at: v3(0, 0.2, 0) }, still(-60, 3.1, 48), 7);
  rope(w, on(it.id), still(-60, 3.1, 47), 6);
  const held = rope(w, on(it.id), undefined, 6);
  holdRope(w, b.me, held, 5);
  const again = new Game(RAPIER);
  again.load(JSON.parse(JSON.stringify(b.g.save())));
  const list = [...again.world.ropes.values()];
  expect(list.map((r) => [r.a?.k, r.b?.k])).toEqual([['part', 'still'], ['still', undefined]]);
  expect(endAt(again.world, list[0].a!)).toBeDefined();
  expect(list[0].len).toBe(7);
});
