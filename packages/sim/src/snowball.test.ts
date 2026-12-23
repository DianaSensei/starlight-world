import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, test } from 'vitest';
import { Builder } from './builder';
import { sizeOf, weightOf, type Cargo } from './cargo';
import { Game } from './game';
import { v3 } from './math';
import { BALL } from './snowball';
import { drop } from './testkit';

beforeAll(() => RAPIER.init());

/** Winter in the sandbox, and a bean on open ground at the workshops. */
function winter(x = -84, z = 52, season = 3): { g: Game; p: number; run: (s: number) => void } {
  const g = new Game(RAPIER);
  const { id: p } = g.world.addPlayer(1, 'Đậu', 3);
  g.sandbox = true;
  g.command(p, { c: 'sky', season, kind: season === 3 ? 'snow' : 'clear' });
  g.world.players.get(p)!.body.setTranslation(v3(x, g.world.terrain.at(x, z) + 0.7, z), true);
  const run = (s: number): void => {
    for (let i = 0; i < s * 60; i++) g.tick();
  };
  run(1);
  return { g, p, run };
}
const balls = (g: Game): Cargo[] => [...g.world.items.values()].filter((i) => i.kind === 'snow');
const one = (g: Game): Cargo => balls(g)[0];

test('snow is pressed into a ball, but only where it lies', () => {
  const { g, p } = winter();
  g.command(p, { c: 'snow' });
  expect(g.world.players.get(p)!.carry).toBe(one(g).id);
  expect(weightOf(one(g))).toBeLessThan(5);
  const dry = winter(-84, 52, 1);
  dry.g.command(dry.p, { c: 'snow' });
  expect(dry.g.notes.at(-1)?.text).toContain('không có tuyết');
  expect(balls(dry.g)).toHaveLength(0);
});

test('a rolling ball grows and gets heavy', () => {
  const { g, p, run } = winter();
  g.command(p, { c: 'snow' });
  g.command(p, { c: 'drop' });
  run(1);
  const it = one(g);
  const b = g.world.itemBody(it.id)!;
  for (let i = 0; i < 12; i++) {
    b.setLinvel(v3(i % 4 < 2 ? 3 : -3, 0, 0), true);
    run(0.5);
  }
  expect(sizeOf(it)).toBeGreaterThan(BALL + 0.08);
  expect(b.mass()).toBeCloseTo(weightOf(it), 0);
});

test('walking into a ball pushes it along and never throws the bean into the air', () => {
  for (const kind of ['snow', 'melon'] as const) {
    const { g, p, run } = winter(-58, 44);
    const me = g.world.players.get(p)!;
    const it = kind === 'melon' ? g.world.spawnItem('melon', v3(-58, 3.3, 46)) : (g.command(p, { c: 'snow' }), g.command(p, { c: 'drop' }), one(g));
    run(1);
    const start = g.world.itemPos(it.id);
    let top = 0;
    for (let i = 0; i < 240; i++) {
      const o = me.body.translation();
      const b = g.world.itemPos(it.id);
      const l = Math.hypot(b.x - o.x, b.z - o.z) || 1;
      Object.assign(me.input, { mx: (b.x - o.x) / l, mz: (b.z - o.z) / l });
      g.tick();
      const at = me.body.translation();
      top = Math.max(top, at.y - g.world.terrain.at(at.x, at.z));
    }
    const end = g.world.itemPos(it.id);
    expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(4);
    expect(top).toBeLessThan(0.95);
  }
});

test('a thrown ball bursts on a friend, who feels the cold', () => {
  const { g, p, run } = winter();
  const you = g.world.addPlayer(2, 'Bạn', 4).id;
  const me = g.world.players.get(p)!;
  const o = me.body.translation();
  g.world.players.get(you)!.body.setTranslation(v3(o.x, o.y, o.z + 5), true);
  run(0.5);
  Object.assign(me.input, { yaw: 0, pitch: -0.2 });
  g.command(p, { c: 'snow' });
  run(0.6);
  const warm = g.world.players.get(you)!.feel;
  g.command(p, { c: 'throw' });
  run(1);
  expect(balls(g)).toHaveLength(0);
  expect(g.world.players.get(you)!.feel).toBeLessThan(warm - 0.12);
});

test('snow that lands on hot soup takes its heat away', () => {
  const { g, p, run } = winter();
  const me = g.world.players.get(p)!;
  const o = me.body.translation();
  const pot = g.world.spawnItem('pho', v3(o.x, o.y - 0.2, o.z + 2.6));
  run(0.5);
  Object.assign(me.input, { yaw: 0, pitch: -0.32 });
  g.command(p, { c: 'snow' });
  run(0.6);
  g.command(p, { c: 'throw' });
  run(1);
  expect(pot.temp).toBeLessThan(85);
  expect(pot.temp).toBeGreaterThan(50);
  expect(g.found).toContain('thaw');
});

test('a ball set on another freezes to it and gets a face; lifting it off takes the face away', () => {
  const { g, p, run } = winter();
  g.command(p, { c: 'snow' });
  g.command(p, { c: 'drop' });
  run(1);
  const low = one(g);
  g.command(p, { c: 'snow' });
  run(0.4);
  const top = balls(g)[1];
  const at = g.world.itemPos(low.id);
  g.world.letGo(g.world.players.get(p)!);
  g.world.itemBody(top.id)!.setTranslation(v3(at.x, at.y + 0.29, at.z), true);
  g.world.itemBody(top.id)!.setLinvel(v3(), true);
  run(1);
  expect(top.face).toBe(true);
  expect(g.found).toContain('snowman');
  expect(g.world.itemPos(top.id).y - g.world.itemPos(low.id).y).toBeCloseTo(0.24, 1);
  g.command(p, { c: 'grab', item: top.id });
  run(0.3);
  expect(top.face).toBeUndefined();
});

test('summer melts it, and water does so much faster', () => {
  const { g, p, run } = winter();
  g.command(p, { c: 'snow' });
  g.command(p, { c: 'drop' });
  g.command(p, { c: 'sky', season: 1, kind: 'clear' });
  const it = one(g);
  run(20);
  expect(sizeOf(it)).toBeLessThan(BALL - 0.004);
  expect(sizeOf(it)).toBeGreaterThan(BALL * 0.9);
  g.world.itemBody(it.id)!.setTranslation(v3(0, -1, 90), true);
  run(16);
  expect(balls(g)).toHaveLength(0);
});

test('in an icebox it holds the cold at zero, even in summer', () => {
  const { g, p, run } = winter();
  const chest = new Builder();
  chest.put('icebox', 0, 0, 0);
  const c = drop(g.world, chest.con, -160, 6, 104, false);
  const box = c.parts[0].id;
  g.command(p, { c: 'snow' });
  const it = one(g);
  g.world.letGo(g.world.players.get(p)!);
  g.world.fix(it.id, c.id, box, true);
  g.command(p, { c: 'sky', season: 1, kind: 'clear' });
  run(30);
  expect(g.world.boxes.get(`${c.id}:${box}`)!.temp).toBeCloseTo(0, 1);
  expect(g.world.tempAt(g.world.itemPos(it.id))).toBeGreaterThan(24);
  // The heat that leaked in went into melting a little of it.
  const r = g.snow.get(it.id)!.r;
  expect(r).toBeLessThan(BALL);
  expect(r).toBeGreaterThan(BALL * 0.8);
});
