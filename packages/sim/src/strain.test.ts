import { expect, test } from 'vitest';
import { Bot } from './bots';
import { Builder } from './builder';
import { isAligned, type Construct } from './construct';
import { drawLookout, ON_TOP, raiseLookout } from './lookout';
import { add, dist, sub, v3, type Vec } from './math';
import type { PartKind } from './parts';
import { measure, stepBreaks } from './strain';
import { analyse, WALKER } from './structure';
import { drive } from './testkit';

const newest = (b: Bot): Construct => [...b.g.world.constructs.values()].at(-1)!;
/** Wooden boards laid by dragging, level with both banks of the canal. */
function boards(b: Bot, x0: number, x1: number, z0 = 79, z1 = 81, y = 6): Construct {
  b.go(-38, 4, 40.25);
  b.g.sandbox = true;
  b.cmd({ c: 'row', kind: 'wood', con: 0, x: x0, y, z: z0, dir: 2, yaw: 0, paint: 0, to: { x: x1, y, z: z1 } });
  b.g.sandbox = false;
  return newest(b);
}
function walk(b: Bot, to: number, limit = 8): string[] {
  const said: string[] = [];
  b.me.input.mx = 1;
  b.run(limit, () => {
    for (const n of b.g.notes.splice(0)) said.push(n.text);
    const p = b.me.body.translation();
    return p.x > to || p.y < 0.5;
  });
  b.me.input.mx = 0;
  b.run(1);
  for (const n of b.g.notes.splice(0)) said.push(n.text);
  return said;
}

test('boards that hang over the canal carry nobody until something holds them up', async () => {
  const b = await Bot.at('bridge');
  // From one bank only: it stays where it was put, and goes down with the first who walks on it.
  const c = boards(b, -72, -58);
  b.run(2);
  expect(c.live).toBe(false);
  b.go(-37.5, 5, 40.25);
  const said = walk(b, -24);
  expect(b.me.body.translation().y).toBeLessThan(0.5);
  expect(said.join()).toContain('chưa có móng');
  b.g.world.dispose();
});

test('boards that lie on both banks are a bridge, as weak as they are long', async () => {
  const b = await Bot.at('bridge');
  const c = boards(b, -70, -51);
  b.go(-37.5, 5, 40.25);
  const said = walk(b, -24);
  expect(b.me.body.translation().x).toBeGreaterThan(-24.5);
  expect(c.live).toBe(true);
  expect(c.parts.length).toBe(60);
  expect(said.join()).toContain('gác lên hai đầu');
  // Five crates in the middle are too much for one layer of wood, foundation or not.
  const w = b.g.world;
  for (let i = 0; i < 5; i++) w.spawnItem('crate', v3(-30.6 + (i % 3) * 0.6, 4 + (i > 2 ? 0.6 : 0), 40.25));
  b.run(3);
  expect(newest(b).parts.length).toBeLessThan(60);
  b.g.world.dispose();
});

test('boards that break as soon as they are let go are not called a bridge', async () => {
  const b = await Bot.at('bridge');
  const c = boards(b, -70, -51);
  b.go(-34, 5, 40.25);
  b.run(1);
  expect(c.live).toBe(false);
  for (let i = 0; i < 6; i++) b.g.world.spawnItem('crate', v3(-30.6 + (i % 3) * 0.6, 4 + (i > 2 ? 0.6 : 0), 40.25));
  b.g.notes.splice(0);
  b.run(3);
  const said = b.g.notes.map((n) => n.text).join();
  expect(c.live).toBe(true);
  expect(c.parts.length).toBeLessThan(60);
  expect(said).toContain('chỉ được giữ tạm');
  expect(said).not.toContain('gác lên hai đầu');
  b.g.world.dispose();
});

test('a machine held close above the ground can be stood on and loaded', async () => {
  const b = await Bot.at('cart');
  const c = b.stamp('cart', -62, 3, 44);
  b.go(-61.5, 5, 44.2);
  b.run(1.5);
  expect(b.me.grounded).toBe(true);
  for (const id of b.items().slice(0, 4)) b.load(id, v3(-61.6 + Math.random() * 0.01, 4.6, 44.2));
  b.run(1.5);
  expect(c.live).toBe(false);
  b.g.world.dispose();
});

test('whoever stands on a floating raft builds on without lifting it out of the water', async () => {
  const b = await Bot.at('boat');
  const w = b.g.world;
  b.go(49, 2, 50);
  b.cmd({ c: 'row', kind: 'float', con: 0, x: 104, y: 0, z: 98, dir: 2, yaw: 0, paint: 0, to: { x: 110, y: 0, z: 102 } });
  const c = newest(b);
  b.go(53.5, 1.6, 50.2);
  b.run(3);
  // Nothing holds a raft up over deep water but the water itself.
  expect(c.live).toBe(true);
  expect(b.me.grounded).toBe(true);
  const y = w.machines.get(c.id)!.posOf(c.parts[0]).y;
  const p = c.parts.find((q) => q.x === c.parts[0].x + 1 && q.z === c.parts[0].z + 1)!;
  b.cmd({ c: 'place', kind: 'wood', con: c.id, x: p.x, y: p.y + 1, z: p.z, dir: 2, yaw: 0, paint: 0, on: p.id });
  let up = -9;
  b.run(1, () => void (up = Math.max(up, w.machines.get(c.id)!.posOf(c.parts[0]).y)));
  expect(c.live).toBe(true);
  expect(up - y).toBeLessThan(0.1);
  w.dispose();
});

/** The boat of the story on the open sea, its driver in the seat and the goods on the deck. */
async function loadedBoat(): Promise<{ b: Bot; c: Construct }> {
  const b = await Bot.at('boat');
  const c = b.stamp('boat', 60, 0, 48);
  b.sit(c);
  b.run(1.5);
  const m = b.g.world.machines.get(c.id)!;
  const deck = c.parts.filter((p) => p.kind === 'wood');
  for (const [i, id] of b.items().entries()) {
    const at = m.posOf(deck.find((p) => p.x === deck[0].x + (i % 3) && p.z === deck[0].z + 1 + Math.floor(i / 3))!);
    b.load(id, v3(at.x, at.y + 0.6, at.z));
  }
  b.run(1.5);
  return { b, c };
}

test('a loaded boat that is stopped by hand lies at anchor until its driver gives gas again', async () => {
  const { b, c } = await loadedBoat();
  const w = b.g.world;
  const at = (): Vec => w.machines.get(c.id)!.posOf(c.parts[0]);
  drive(b.me, { fwd: 1 });
  b.run(2);
  b.cmd({ c: 'live', con: c.id, on: false });
  const [there, high] = [at(), b.items().map((id) => w.itemPos(id).y)];
  // The key for gas is still down: that does not count as wanting to go on.
  b.run(3);
  expect(c.live).toBe(false);
  expect(dist(at(), there)).toBeLessThan(0.01);
  expect(b.items().map((id, i) => Math.abs(w.itemPos(id).y - high[i]) < 0.1)).toEqual([true, true, true, true, true, true]);
  drive(b.me, {});
  b.run(1);
  expect(c.live).toBe(false);
  drive(b.me, { fwd: 1 });
  b.run(2);
  expect(c.live).toBe(true);
  expect(dist(at(), there)).toBeGreaterThan(1);
  w.dispose();
}, 20000);

test('a cart on a ferry stops with the ferry, and so do the goods in the cart', async () => {
  const b = await Bot.at('boat');
  const w = b.g.world;
  b.go(58, 1, 47);
  b.cmd({ c: 'row', kind: 'float', con: 0, x: 120, y: 0, z: 90, dir: 2, yaw: 0, paint: 0, to: { x: 127, y: 0, z: 97 } });
  const ferry = newest(b);
  const cart = b.stamp('cart', 62, 1, 47);
  for (const c of [ferry, cart]) b.cmd({ c: 'live', con: c.id, on: true });
  b.run(1.5);
  const pos = (c: Construct, p = c.parts[0]): Vec => w.machines.get(c.id)!.posOf(p);
  const deck = cart.parts.find((p) => p.kind === 'wood')!;
  const crate = w.spawnItem('crate', add(pos(cart, deck), v3(0, 0.7, 0))).id;
  b.run(1);
  const goods = w.itemBody(crate)!;
  for (const o of [ferry, cart].flatMap((c) => [...w.machines.get(c.id)!.bodies.values()]).concat(goods)) o.setLinvel({ x: 4, y: 0, z: 0 }, true);
  b.run(0.1);
  const at = (): Vec[] => [pos(cart, deck), goods.translation()].map((p) => sub(p, pos(ferry)));
  const was = at();
  b.cmd({ c: 'live', con: ferry.id, on: false });
  b.run(1.5);
  expect(ferry.live).toBe(false);
  at().forEach((p, i) => expect(dist(p, was[i])).toBeLessThan(0.12));
  w.dispose();
}, 20000);

test('what neither water nor ground carries does not stay where it was stopped, and whoever stopped it is told', async () => {
  for (const [y, word] of [[0, 'nước không đỡ nổi'], [6, 'không có gì đỡ']] as const) {
    const b = await Bot.at('great');
    const w = b.g.world;
    b.go(58, 1, 47);
    // Six floats carry some 720 kg.
    b.cmd({ c: 'row', kind: 'float', con: 0, x: 120, y, z: 97, dir: 2, yaw: 0, paint: 0, to: { x: 122, y, z: 98 } });
    const c = newest(b);
    b.cmd({ c: 'live', con: c.id, on: false });
    b.g.notes = [];
    const at = w.machines.get(c.id)!.posOf(c.parts[0]);
    for (let i = 0; i < 12; i++) w.spawnItem('heavy', v3(at.x + (i % 3) * 0.5, at.y + 0.5 + Math.floor(i / 6) * 0.48, at.z + (Math.floor(i / 3) % 2) * 0.5));
    const said: string[] = [];
    b.run(2, () => {
      for (const n of b.g.notes.splice(0)) said.push(n.text);
      return c.live;
    });
    b.run(0.2);
    for (const n of b.g.notes.splice(0)) said.push(n.text);
    expect(c.live).toBe(true);
    expect(said.join()).toContain(word);
    w.dispose();
  }
}, 20000);

test('boards that settled a little go back into the grid, so a foundation still joins them', async () => {
  const b = await Bot.at('bridge');
  const c = boards(b, -90, -80, 90, 93, 7);
  b.go(-42.5, 5.5, 45.6);
  b.cmd({ c: 'live', con: c.id, on: true });
  b.run(1.5);
  b.go(-42.5, 4, 49);
  b.cmd({ c: 'live', con: c.id, on: false });
  expect(isAligned(c)).toBe(true);
  for (const k of ['x', 'z'] as const) expect(Math.abs(c.pos[k] * 2 - 0.5 - Math.round(c.pos[k] * 2 - 0.5))).toBeLessThan(1e-6);
  const p = c.parts[0];
  b.cmd({ c: 'place', kind: 'foundation', con: c.id, x: p.x - 1, y: p.y, z: p.z, dir: 2, yaw: 0, paint: 0, on: p.id });
  expect(b.g.world.machines.get(c.id)!.anchored).toBe(true);
  b.g.world.dispose();
});

test('the lookout stands, can be climbed, and an open lantern carries its crate into the ring', async () => {
  const { con } = drawLookout();
  for (const p of con.parts) if (p.y >= 10 && p.y <= 11) for (const v of analyse(con.parts, new Map([[p.id, WALKER * 2]])).ratio.values()) expect(v).toBeLessThan(1);
  const b = await Bot.at('first');
  raiseLookout(b.g);
  const crate = b.items()[1];
  b.g.world.itemBody(crate)!.setTranslation(ON_TOP, true);
  b.go(ON_TOP.x + 0.35, 4, 39);
  b.me.input.mz = -1;
  b.run(8, () => b.me.body.translation().z < ON_TOP.z + 0.6);
  b.me.input.mz = 0;
  b.run(0.3);
  expect(b.me.body.translation().y).toBeGreaterThan(8.4);
  b.cmd({ c: 'grab', item: crate });
  Object.assign(b.me.input, { mx: -1, yaw: -Math.PI / 2 });
  b.run(0.3);
  b.me.input.jump = true;
  b.run(0.05);
  b.me.input.jump = false;
  b.run(0.25);
  b.me.input.jump = true;
  b.run(5, (t) => t > 0.5 && b.me.grounded);
  const p = b.me.body.translation();
  expect(Math.hypot(p.x + 60, p.z - 32)).toBeLessThan(2.5);
  b.g.world.dispose();
}, 20000);

test('the ground carries what lies on it and what stands on it: one foundation is enough for a floor, and a post is a pillar', async () => {
  const b = await Bot.at('bridge');
  const w = b.g.world;
  b.g.sandbox = true;
  const box = (kind: PartKind, x: number, y: number, z: number, x1 = x, z1 = z, y1 = y): void => b.cmd({ c: 'row', kind, con: 0, x, y, z, dir: 2, yaw: 0, paint: 0, to: { x: x1, y: y1, z: z1 } });
  // On the grass: ten blocks square, fixed at one corner, and at the other one a bean and a safe.
  b.go(-69, 4.6, 43);
  box('foundation', -140, 6, 84);
  box('wood', -139, 6, 84, -131);
  for (let z = 85; z < 94; z++) box('wood', -140, 6, z, -131, z);
  const floor = newest(b);
  // Beside it a gallery two metres up: held by a foundation at one end, by a post on the grass at the other. Its twin lacks the post.
  const gallery = (z: number, post: boolean): Construct => {
    box('foundation', -140, 6, z, -140, z, 9);
    box('wood', -139, 9, z, -130, z);
    if (post) box('wood', -130, 8, z, -130, z, 6);
    return newest(b);
  };
  const [held, bare] = [gallery(97, true), gallery(100, false)];
  expect([floor, held, bare].map((c) => c.parts.length)).toEqual([100, 17, 14]);
  b.go(-65.3, 4.4, 46.8);
  w.spawnItem('heavy', v3(-66, 4.2, 46.6));
  for (const z of [48.75, 50.25]) w.spawnItem('crate', v3(-65.25, 5.6, z));
  b.run(3);
  expect(floor.parts.length).toBe(100);
  expect(held.parts.length).toBe(17);
  expect(bare.parts.length).toBeLessThan(14);
  w.dispose();
});

test('a building is never weaker for the ground that it lies on', () => {
  // Rows of columns of different heights on a stone, some of which reach the ground: any load, any place.
  let seed = 5;
  const rnd = (n: number): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  };
  let [weaker, firmer] = [0, 0];
  for (let k = 0; k < 400; k++) {
    const b = new Builder();
    const [long, wide, high] = [3 + rnd(9), 1 + rnd(4), 1 + rnd(3)];
    const kind = (['wood', 'bamboo', 'iron'] as const)[rnd(3)];
    b.box('foundation', 0, 0, 0, 0, high, 0);
    b.box(kind, 1, high, 0, long, high, wide - 1);
    for (let x = 1; x <= long; x++) for (let z = 0; z < wide; z++) if (!rnd(6)) b.box(kind, x, rnd(high + 1), z, x, high, z);
    const { parts } = b.con;
    const lies = new Set(parts.filter((p) => p.y === 0).map((p) => p.id));
    const load = new Map([0, 1, 2].map(() => [parts[rnd(parts.length)].id, 20 + rnd(150)]));
    const [stones, both] = [undefined, lies].map((on) => Math.max(...analyse(parts, load, on).ratio.values()));
    if (both > stones + 1e-6) weaker++;
    if (both < stones - 1e-6) firmer++;
  }
  expect(weaker).toBe(0);
  expect(firmer).toBeGreaterThan(100);
});

test('a joint gives in to what stays on it, not to jolts that come one by one', async () => {
  const b = await Bot.at('bridge');
  const w = b.g.world;
  b.go(-69, 4.6, 43);
  b.g.sandbox = true;
  const row = (kind: PartKind, x: number, y: number, x1 = x, y1 = y): void => b.cmd({ c: 'row', kind, con: 0, x, y, z: 97, dir: 2, yaw: 0, paint: 0, to: { x: x1, y: y1, z: 97 } });
  row('foundation', -140, 6, -140, 9);
  row('wood', -139, 9, -136);
  const arm = newest(b);
  // And boards from bank to bank, let go: those have no foundation.
  const plank = boards(b, -70, -51);
  w.setLive(plank, true);
  b.run(1);
  for (const [c, press, x] of [[arm, w.press, -67.75], [plank, w.bear, -30.25]] as const) {
    const n = c.parts.length;
    const m = w.machines.get(c.id)!;
    const [[at]] = [...m.partOf].sort(([, p], [, q]) => Math.abs(m.posOf(p).x - x) - Math.abs(m.posOf(q).x - x));
    const worst = (newtons: number): number => {
      press.set(at, newtons);
      return Math.max(...measure(w, c.id)!.ratio.values());
    };
    const [a, more] = [worst(200), worst(400)];
    // Half as much again as the joints can bear.
    const jolt = 200 + ((1.5 - a) / (more - a)) * 200;
    const look = (newtons: number): void => {
      press.set(at, newtons);
      stepBreaks(w);
    };
    for (let i = 0; i < 6; i++) for (const newtons of [jolt, 0]) look(newtons);
    expect(c.parts.length).toBe(n);
    look(jolt);
    look(jolt);
    expect(c.parts.length).toBeLessThan(n);
  }
  w.dispose();
});

test('a weak block between strong ones is not torn off alone', () => {
  // A seat at the foot of an iron mast: what bends the mast passes it by.
  const mast = (seat: boolean): number => {
    const b = new Builder();
    b.box('foundation', 0, 0, 0, 2, 0, 0);
    b.box('iron', 0, 1, 0, 0, 10, 0);
    b.box('iron', 1, 10, 0, 5, 10, 0);
    const end = b.at(5, 10, 0)!;
    if (seat) b.put('seat', 1, 1, 0);
    const s = analyse(b.con.parts, new Map([[end.id, 60]]));
    return Math.max(...s.ratio.values());
  };
  expect(mast(false)).toBeLessThan(0.9);
  expect(mast(true)).toBeLessThan(mast(false) + 0.02);
});
