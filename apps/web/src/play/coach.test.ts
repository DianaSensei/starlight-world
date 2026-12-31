import type { ConView, Mirror } from '@starlight/net';
import { Ashore, CellMap, Terrain, v3, type Part, type PartKind } from '@starlight/sim';
import { expect, test } from 'vitest';
import type { Hold } from './carting';
import { Coach } from './coach';

const terrain = new Terrain();
const way = new Ashore(terrain);
/** A town with one bean in it, as much of it as the coach looks at. */
function town(): { m: Mirror; me: { swim: boolean; dive: boolean; seated: boolean; track: { p: ReturnType<typeof v3> } } } {
  const me = { swim: false, dive: false, seated: false, track: { p: v3(-40, 3.7, 40) } };
  const t = { sandbox: false, orders: [], offers: [], done: ['first', 'bridge', 'cart'], level: 4, found: [], bag: {}, stats: { briefs: 1 }, regulars: {} };
  return { m: { town: t, players: new Map([[1, me]]), you: 1, cons: new Map(), items: new Map() } as unknown as Mirror, me };
}

test('whoever falls into the canal is shown the ramp, and only until it knows the way', () => {
  const { m, me } = town();
  const c = new Coach({ touch: false }, way, terrain);
  let now = 100;
  /** Lets some seconds go by and tells which signs there are. */
  const pass = (s: number): string[] => {
    for (const end = now + s; now < end; now += 0.1) c.say(m, [], now);
    return c.signs.map((x) => x.text);
  };
  const seen: number[] = [];
  expect(pass(3)).toEqual([]);
  for (let round = 0; round < 6; round++) {
    [me.swim, me.track.p] = [true, v3(-28, 0, 40)];
    expect(pass(1)).toEqual([]);
    seen.push(pass(2).length);
    if (round === 0) {
      expect(c.signs[0].text).toMatch(/^Lên bờ \d+ m$/);
      expect(c.signs[0].p.z).toBeLessThan(38);
      expect(c.say(m, [], now)?.[0]).toMatch(/Lên bờ/);
      // Out of the way while it dives.
      [me.swim, me.dive] = [false, true];
      expect(pass(3)).toEqual([]);
      [me.swim, me.dive] = [true, false];
      expect(pass(0.5)).toHaveLength(1);
    }
    [me.swim, me.track.p] = [false, v3(-36, 3.7, 30)];
    expect(pass(2)).toEqual([]);
  }
  expect(seen).toEqual([1, 1, 1, 1, 0, 0]);
});

test('far out at sea it says nothing: there one swims back to the boat', () => {
  const { m, me } = town();
  const c = new Coach({ touch: false }, way, terrain);
  [me.swim, me.track.p] = [true, v3(185, 0, 120)];
  for (let now = 10; now < 14; now += 0.1) c.say(m, [], now);
  expect(c.signs).toEqual([]);
});

test('whoever climbs out of the water into the seat of a boat is not sent ashore any more', () => {
  const { m, me } = town();
  const c = new Coach({ touch: false }, way, terrain);
  let now = 10;
  const pass = (s: number): number => {
    for (const end = now + s; now < end; now += 0.1) c.say(m, [], now);
    return c.signs.length;
  };
  [me.swim, me.track.p] = [true, v3(-28, 0, 40)];
  expect(pass(3)).toBe(1);
  me.seated = true;
  expect(pass(0.2)).toBe(0);
  expect(pass(5)).toBe(0);
});

/** A building on the bank of the canal, or a loose piece of one. The first cell sits in the edge of the near bank. */
function made(id: number, rev: number, cells: [PartKind, number, number][], fixed = true): ConView {
  const parts = cells.map(([kind, x, y], i) => ({ id: id * 100 + i, kind, x, y, z: 0, dir: 2, yaw: 0, g: 0, paint: 0, cfg: 0 }) as Part);
  return { id, rev, parts, cells: new CellMap(parts), live: true, anchored: fixed, bodies: new Map([[0, { p: v3(-33.25, fixed ? 2.75 : 0, 39.75), q: { x: 0, y: 0, z: 0, w: 1 } }]]) } as unknown as ConView;
}

test('a bridge gets its pier before anything is carried over it, and one that broke gives its wood back', () => {
  const { m, me } = town();
  me.track.p = v3(-35, 3.7, 40);
  const order = { id: 'bridge', done: 0 };
  Object.assign(m.town!, { orders: [order], done: ['first'], bag: { wood: 38 } });
  const c = new Coach({ touch: false }, way, terrain);
  c.moved = 99;
  let now = 100;
  /** What it says and points at a moment after this was built. */
  const sees = (...cons: ConView[]): { line: string; sign: string; x?: number; later: string } => {
    m.cons.clear();
    for (const x of cons) m.cons.set(x.id, x);
    let line: string | undefined;
    for (const end = now + 1; now < end; now += 0.1) line = c.say(m, ['foundation', 'wood'], now)?.flat().join('');
    return { line: line ?? '', sign: c.signs[0]?.text ?? '', x: c.signs[0]?.p.x, later: c.later };
  };
  const feet: [PartKind, number, number][] = [['foundation', 0, 0], ['foundation', 13, 0]];
  const deck = Array.from({ length: 12 }, (_, i): [PartKind, number, number] => ['wood', i + 1, 0]);
  expect(sees()).toMatchObject({ sign: 'Đặt móng ở đây', later: 'bridge' });
  expect(c.foot).toMatchObject({ x: expect.closeTo(-33.3), z: 40 });
  // From too far back a click would put the stone wherever the arm ends.
  me.track.p = v3(-36, 3.7, 40);
  expect(sees(made(1, 1, [feet[0]]))).toMatchObject({ sign: 'Đứng sát mép kênh' });
  expect(c.foot).toBeNull();
  me.track.p = v3(-33.8, 3.7, 40);
  expect(sees(made(1, 1, [feet[0]]))).toMatchObject({ sign: 'Móng bờ bên kia' });
  expect(c.foot).toMatchObject({ x: expect.closeTo(-26.7), z: 39.75 });
  me.track.p = v3(-35, 3.7, 40);
  expect(sees(made(1, 1, [feet[0]]), made(2, 1, [['foundation', 13, 0]]))).toMatchObject({ sign: 'Kéo gỗ từ đây', later: 'bridge' });
  expect(c.foot).toBeNull();
  const weak = sees(made(1, 2, [...feet, ...deck]));
  expect(weak).toMatchObject({ sign: 'Chống móng ở đây', later: 'bridge' });
  expect(weak.line).toMatch(/Bấm 1 cầm móng đá/);
  expect(Math.abs(weak.x! + 30)).toBeLessThan(0.6);
  const firm = made(1, 3, [...feet, ...deck, ['foundation', Math.round((weak.x! + 33.25) * 2), -1]]);
  expect(sees(firm)).toMatchObject({ sign: '', later: '' });
  expect(sees(firm).line).toMatch(/Cầu vững rồi/);
  // It comes down: eight blocks lie in the water.
  const other = made(2, 2, [feet[1]]);
  const wreck = [made(1, 4, [feet[0], ...deck.slice(0, 4)]), other, made(5, 1, deck.slice(4), false)];
  expect(sees(...wreck)).toMatchObject({ sign: 'Kéo lại từ đây', later: 'bridge' });
  expect(sees(...wreck).line).toMatch(/Bấm Z/);
  // With wood enough for another row it stops after a while, without any it goes on.
  now += 30;
  expect(sees(...wreck).line).not.toMatch(/Bấm Z/);
  m.town!.bag.wood = 3;
  expect(sees(...wreck).line).toMatch(/Bấm Z/);
  expect(sees(made(1, 5, [feet[0]]), other)).toMatchObject({ sign: 'Kéo gỗ từ đây', later: 'bridge' });
  // Somebody who had gone over it stands on the other bank now, and starts from there.
  c.bridged = true;
  me.track.p = v3(-25, 3.7, 40);
  const back = sees(made(1, 5, [feet[0]]), other);
  expect(back).toMatchObject({ sign: 'Kéo gỗ từ đây', later: 'bridge' });
  expect(back.x!).toBeGreaterThan(-28);
  // Taken over once, it is good enough whatever the numbers say.
  order.done = 1;
  expect(sees(made(1, 6, [...feet, ...deck]))).toMatchObject({ sign: '', later: '' });
});

test('whoever has just taken on a customer hears about that before anything else', () => {
  const { m } = town();
  const t = m.town!;
  const c = new Coach({ touch: false }, way, terrain);
  Object.assign(t, { done: [...t.done, 'boat'], stats: {}, bag: { riceball: 6 } });
  const text = (now: number): string => c.say(m, [], now)?.flat().join('') ?? '';
  expect(text(10)).not.toMatch(/Cô Ba/);
  t.regulars = { hill: { on: true, grade: 0, days: 0, got: 0, day: -1 } };
  expect(text(10.1)).toMatch(/^Cô Ba cần một thùng cơm nắm/);
  expect(c.later).toBe('regulars');
});

test('on a phone a part in the hand is put away before the yellow button can do what is asked for', () => {
  const { m } = town();
  m.town!.regulars.hill = { on: true, grade: 0, days: 0, got: 0, day: -1 } as never;
  Object.assign(m.town!, { bag: { rice: 90, water: 90, wood: 90, iron: 9, stone: 9 }, day: 1 });
  m.cons.set(7, { id: 7, parts: [{ id: 1, kind: 'stove', g: 0, x: 0, y: 0, z: 0, dir: 4, yaw: 0 }], bodies: new Map([[0, { p: v3(-39, 3.4, 41), q: { x: 0, y: 0, z: 0, w: 1 } }]]), wires: [] } as unknown as ConView);
  const says = (touch: boolean, tool: Hold['tool']): string => (new Coach({ touch }, way, terrain).say(m, [], 100, { tool, pulls: false }) ?? []).flat().join('');
  const wood = { t: 'part', kind: 'wood' } as const;
  expect(says(true, { t: 'none' })).toMatch(/^Nhìn vào bếp, chạm Nấu ăn, chạm Cho vào nồi rồi chạm Nấu\.$/);
  expect(says(true, wood)).toBe('Tay còn cầm linh kiện. Chạm ô đang sáng ở thanh dưới để cất đi đã.');
  // With keys E does both at once, and what is said about building stays.
  expect(says(false, wood)).toMatch(/^Bấm E vào bếp/);
  m.cons.clear();
  expect(says(true, wood)).toMatch(/^Chưa có bếp/);
});
