import RAPIER from '@dimforge/rapier3d-compat';
import { bellyAt, DAY_SECONDS, earNames, FAIR, FREE_HATS, newEar, STANDS, START_HOUR, tugSpot, TURNS, v3, whole, type WorldEvent } from '@starlight/sim';
import { expect, test } from 'vitest';
import { Host, MAX_PLAYERS } from './host';
import { Mirror } from './mirror';
import type { ServerMsg } from './protocol';

/** Somebody who joins, with their own picture of the town. */
function seat(h: Host, name: string): { m: Mirror; id: number } {
  const m = new Mirror();
  const p = h.join((msg: ServerMsg) => void m.take(JSON.parse(JSON.stringify(msg)) as ServerMsg), name, 1);
  if (typeof p === 'string') throw new Error(p);
  return { m, id: p.id };
}

test('beans who arrive get different free hats as long as there are any', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  // Colours whose usual hat is the same.
  for (let i = 0; i < MAX_PLAYERS; i++) h.join(() => {}, `Đậu ${i}`, i % 2 ? 3 : 8);
  const hats = [...h.game.world.players.values()].map((p) => p.hat);
  expect(new Set(hats.slice(0, FREE_HATS.length)).size).toBe(FREE_HATS.length);
  for (const hat of hats) expect(FREE_HATS).toContain(hat);
  h.game.world.dispose();
});

test('a new town has the lookout for the first order, a saved one keeps what it had', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  expect(h.game.world.constructs.size).toBe(1);
  const con = [...h.game.world.constructs.keys()][0];
  h.game.world.removeConstruct(con);
  const again = new Host(RAPIER, 3, true, h.game.save());
  expect(again.game.world.constructs.size).toBe(0);
  h.game.world.dispose();
  again.game.world.dispose();
});

test('everybody sees who holds which rope, whoever comes later too', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  const seat = (name: string): { m: Mirror; id: number; ropes: number } => {
    const out = { m: new Mirror(), id: 0, ropes: 0 };
    const p = h.join((msg: ServerMsg) => {
      if (msg.t === 'ropes') out.ropes++;
      out.m.take(JSON.parse(JSON.stringify(msg)) as ServerMsg);
    }, name, 1);
    if (typeof p === 'string') throw new Error(p);
    out.id = p.id;
    return out;
  };
  const run = (steps: number): void => {
    for (let i = 0; i < steps; i++) h.step();
  };
  const [a, b] = [seat('An'), seat('Bi')];
  h.game.sandbox = true;
  run(30);
  const at = h.game.world.players.get(a.id)!.body.translation();
  h.receive(a.id, { t: 'cmd', cmd: { c: 'tie', to: { k: 'still', at: v3(at.x + 1, h.game.world.terrain.at(at.x + 1, at.z) + 0.1, at.z) } } });
  run(12);
  const [rope] = b.m.ropes.values();
  expect(rope.hands.map(([who]) => who)).toEqual([a.id]);
  expect(rope.pays).toBe(a.id);
  expect(b.m.players.get(a.id)!.rope).toBe(rope.id);
  // Told once more only when something changes.
  h.receive(a.id, { t: 'cmd', cmd: { c: 'taut' } });
  run(90);
  const told = b.ropes;
  run(120);
  expect(b.ropes).toBe(told);
  const c = seat('Chi');
  expect(c.m.ropes.get(rope.id)?.a?.k).toBe('still');
  run(6);
  expect(c.m.players.get(a.id)!.rope).toBe(rope.id);
  h.receive(b.id, { t: 'cmd', cmd: { c: 'untie', id: rope.id } });
  run(12);
  for (const s of [a, b, c]) expect([s.m.ropes.size, s.m.players.get(a.id)!.rope]).toEqual([0, 0]);
  h.game.world.dispose();
});

test('everybody sees which bells an animal comes to', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  const m = new Mirror();
  h.join((msg: ServerMsg) => void m.take(JSON.parse(JSON.stringify(msg)) as ServerMsg), 'An', 1);
  for (let i = 0; i < 12; i++) h.step();
  const [hen, other] = h.game.herd;
  expect(m.items.get(hen)!.ear).toBe(0);
  h.game.minds.get(hen)!.ear = newEar([[0, 3, 5], [7, 3, 1], [4, 3, 0]]);
  for (let i = 0; i < 12; i++) h.step();
  expect(earNames(m.items.get(hen)!.ear)).toBe('Đô, Mí');
  expect(m.items.get(other)!.ear).toBe(0);
  h.game.world.dispose();
});

test('everybody sees the tug of war: who pulls, where the cloth is, and that it is over', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  const run = (steps: number): void => {
    for (let i = 0; i < steps; i++) h.step();
  };
  const a = seat(h, 'An');
  const spot = tugSpot(5);
  h.game.world.players.get(a.id)!.body.setTranslation(v3(spot.x, FAIR.h + 0.8, spot.z), true);
  run(6);
  h.receive(a.id, { t: 'cmd', cmd: { c: 'tug' } });
  run(3);
  expect(a.m.tug!.at.indexOf(a.id)).toBeGreaterThan(3);
  // Whoever comes later sees the rest of it as well.
  const b = seat(h, 'Bi');
  expect(b.m.tug).toEqual(a.m.tug);
  const { tug } = h.game.world;
  run(Math.ceil((tug!.from - h.game.world.time) * 60) + 3);
  h.receive(a.id, { t: 'cmd', cmd: { c: 'heave', t: h.game.world.time } });
  run(3);
  expect(b.m.tug!.heaved[b.m.tug!.at.indexOf(a.id)]).toBeCloseTo(tug!.from, 0);
  tug!.x = 1.3;
  run(12);
  b.m.frame(0.05, 0);
  expect(b.m.pull!.x).toBeGreaterThan(1);
  expect(b.m.pull!.places.filter((p) => p.who).map((p) => p.who)).toEqual([a.id]);
  h.receive(a.id, { t: 'cmd', cmd: { c: 'tug' } });
  run(3);
  expect(b.m.tug).toBeNull();
  h.game.world.dispose();
});

test('everybody sees the clay pots: who wears a cloth, what is called to them, and which pot breaks', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  const w = h.game.world;
  const run = (steps: number): void => {
    for (let i = 0; i < steps; i++) h.step();
  };
  const put = (id: number, x: number, z: number): void => w.players.get(id)!.body.setTranslation(v3(x, FAIR.h + 0.65, z), true);
  const [a, b] = [seat(h, 'An'), seat(h, 'Bi')];
  put(a.id, STANDS[0].x + 0.5, STANDS[0].z);
  put(b.id, STANDS[1].x, STANDS[1].z);
  run(20);
  h.receive(a.id, { t: 'cmd', cmd: { c: 'cloth' } });
  run(4);
  expect(b.m.pots!.cloths.map((c) => [c.who, c.swings])).toEqual([[a.id, 3]]);
  // One who comes in the middle of it gets it all.
  const c = seat(h, 'Cu');
  expect(c.m.pots).toEqual(b.m.pots);
  const heard: WorldEvent[] = [];
  a.m.onEvents = (e) => heard.push(...e);
  h.receive(b.id, { t: 'cmd', cmd: { c: 'call', w: 2 } });
  run(4);
  expect(heard.filter((e) => e.t === 'call')).toMatchObject([{ who: b.id, w: 2, to: a.id }]);
  run(Math.ceil(TURNS * 60));
  const at = bellyAt(w.pots!.pots[2], 2, w.time);
  put(a.id, at.x - 0.6 * 0.8, at.z - 0.8 * 0.8);
  run(3);
  h.receive(a.id, { t: 'cmd', cmd: { c: 'whack', yaw: Math.atan2(0.6, 0.8) } });
  run(30);
  for (const { m } of [a, b, c]) expect(m.pots!.pots.map((p) => whole(p, w.time))).toEqual([true, true, false, true, true]);
  w.dispose();
});

test('a moment that goes wrong does not end the town, and one that never moves again says so', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 1, false);
  let snaps = 0;
  h.join((m) => void (snaps += m.t === 'snap' ? 1 : 0), 'An', 1);
  const { game } = h;
  const tick = game.tick.bind(game);
  let bad = 1;
  game.tick = () => {
    if (bad-- > 0) throw new Error('oh');
    tick();
  };
  // Nobody has said what to do about it: tests hear of it.
  expect(() => h.step()).toThrow('oh');
  let told = 0;
  h.onFault = () => void told++;
  bad = 3;
  snaps = 0;
  expect(h.advance(0.05)).toBe(3);
  expect(told).toBe(3);
  expect(h.well).toBe(false);
  h.advance(0.05);
  expect(h.well).toBe(true);
  expect(snaps).toBeGreaterThan(1);
  bad = Infinity;
  for (let i = 0; i < 100; i++) h.advance(0.05);
  expect(h.stuck).toBe(true);
  expect(told).toBeLessThan(130);
  expect(h.advance(0.05)).toBe(0);
  game.world.dispose();
});

test('everybody sees whose lantern burns, flickers or is out', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  const m = new Mirror();
  const p = h.join((msg: ServerMsg) => void m.take(JSON.parse(JSON.stringify(msg)) as ServerMsg), 'An', 1);
  if (typeof p === 'string') throw new Error(p);
  const w = h.game.world;
  w.wish = { season: 2, kind: 'clear' };
  // Early in the first walk of an autumn evening.
  w.time = (48 + 17.95 - START_HOUR) * (DAY_SECONDS / 24);
  const seen = (fire?: number): number => {
    w.lamps.clear();
    if (fire !== undefined) w.lamps.set(p.id, { fire, near: 0, still: 0, lost: 0 });
    for (let i = 0; i < 3; i++) h.step();
    return m.players.get(p.id)!.lamp;
  };
  expect([seen(), seen(0), seen(0.3), seen(1)]).toEqual([0, 1, 2, 3]);
  expect(m.players.get(p.id)!.flies).toBe(false);
  w.dispose();
});

test('the first one to come to a town sees the lions, on a day without a feast too', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  const { m } = seat(h, 'Mai');
  for (let i = 0; i < 12; i++) h.step();
  expect(m.lions).toEqual({ out: [], luck: [] });
  h.game.world.dispose();
});

test('a friend sees the rod, the line, the bite and the fish, also one who comes later', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  const [a, b] = [seat(h, 'An'), seat(h, 'Bình')];
  const w = h.game.world;
  w.wish = { season: 1, kind: 'clear' };
  w.addStatic(v3(170, 0.3, 0), v3(3, 0.3, 2));
  const p = w.players.get(a.id)!;
  p.body.setTranslation(v3(170, 1.3, 1.4), true);
  const run = (n: number, each?: () => void): void => {
    for (let i = 0; i < n; i++) {
      each?.();
      h.step();
    }
  };
  run(40);
  h.receive(a.id, { t: 'cmd', cmd: { c: 'rod', on: true } });
  h.receive(a.id, { t: 'cmd', cmd: { c: 'cast', k: 0.4 } });
  run(12);
  expect(b.m.players.get(a.id)!.rod).toBe(true);
  expect(b.m.players.get(b.id)!.rod).toBe(false);
  const [c] = w.casts.values();
  expect(b.m.casts.get(c.id)).toMatchObject({ by: a.id, bob: c.bob, k: 'air' });
  expect(b.m.ropes.get(c.id)).toMatchObject({ line: 'rod' });
  run(180);
  expect(b.m.casts.get(c.id)!.k).toBe('wait');
  expect(b.m.items.get(c.bob)!.kind).toBe('bob');
  c.left = 0;
  const seen = new Set<string>();
  run(1500, () => {
    seen.add(b.m.casts.get(c.id)?.k ?? '');
    const f = w.fish.get(c.fish);
    if (f?.mood === 'holds' && w.time > f.since + 0.2) h.receive(a.id, { t: 'cmd', cmd: { c: 'strike', t: w.time } });
    if (f?.mood === 'hooked') Object.assign(f, { wind: 1, runs: true, until: w.time + 1 });
    if (!c.fish) c.left = 0;
  });
  for (const k of ['wait', 'bite', 'fight']) expect(seen).toContain(k);
  const fish = b.m.items.get(c.fish)!;
  expect(fish.fin).toMatchObject({ alive: true, runs: true, spent: false, fresh: 1 });
  expect(fish.r).toBeCloseTo(w.items.get(c.fish)!.r!, 3);
  const late = seat(h, 'Chi');
  expect(late.m.casts.get(c.id)?.fish).toBe(c.fish);
  h.receive(a.id, { t: 'cmd', cmd: { c: 'rod', on: false } });
  run(12);
  for (const { m } of [a, b, late]) expect([m.casts.size, m.ropes.size, m.players.get(a.id)!.rod]).toEqual([0, 0, false]);
  w.dispose();
});
