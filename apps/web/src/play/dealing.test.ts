import RAPIER from '@dimforge/rapier3d-compat';
import type { Mirror } from '@starlight/net';
import { bagText, Builder, DAY_SECONDS, lack, norm, PACK, REGULARS, sub, v3, ZONES, type Bag, type MatId, type PartKind } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partPose } from '../view/machines';
import type { WorldView } from '../view/world';
import type { Eye } from './camera';
import { dealing, dishes, POT, rested, shopping, toCook, unshared } from './dealing';
import { town, words } from './follower';
import { Hands } from './hands';

beforeAll(() => RAPIER.init());

test('what is to be cooked next: a dish that needs another one starts with that', () => {
  expect(toCook('riceball', PACK, { riceball: PACK })).toBeNull();
  expect(toCook('riceball', PACK, {})).toMatchObject({ r: { id: 'riceball' }, times: 5, heat: 'Đun sôi', lack: { rice: 10, water: 5, wood: 5 } });
  expect(toCook('riceball', PACK, { riceball: 4, rice: 6, water: 3, wood: 3 })).toMatchObject({ times: 3, lack: {} });
  expect(toCook('icetea', PACK, { ice: 50 })).toMatchObject({ r: { id: 'hottea' }, times: 5, lack: { tea: 5, water: 5, wood: 5 } });
  expect(toCook('icetea', PACK, { ice: 4, hottea: 10 })).toMatchObject({ r: { id: 'icetea' }, times: 10, heat: 'Không nung', lack: { ice: 6 } });
  // What no stove makes is bought or made elsewhere.
  expect(toCook('charcoal', PACK, {})).toBeNull();
});

test('whoever only follows the words gets the first customer what is wanted, two days running', () => {
  const t = town('heavy', () => ({ next: (m, _goods, _time, asked, hold) => dealing(m, asked, hold) }));
  const [an] = t.all;
  const g = t.game;
  t.go(an, -70, 32);
  g.bag = {};
  g.xu = 400;
  // Nobody asks for anything before the player has said yes.
  expect(an.next()).toBeNull();
  expect(t.cmd(an, { c: 'deal', place: 'hill', on: true })).toEqual([]);
  const z = ZONES.hill;
  const said: string[] = [];
  const day = (): void => {
    for (let k = 0; k < 24; k++) {
      const aid = an.next();
      if (!aid) return;
      const text = words(aid);
      if (said.at(-1) !== text) said.push(text);
      const buy = /bấm Mua đủ: (.+)\.$/.exec(text);
      if (buy) {
        const short = lack(g.bag, shopping(an.m, 'riceball'));
        expect(buy[1]).toBe(bagText(short));
        expect(t.cmd(an, { c: 'shop', goods: short })).toEqual([]);
      } else if (/Chưa có bếp/.test(text)) {
        const b = new Builder();
        b.put('stove', 0, 0, 0);
        expect(t.cmd(an, { c: 'stamp', plan: { name: '', parts: b.con.parts, wires: [] } as never, x: -134, y: 6, z: 66, yaw: 0 })).toEqual([]);
        t.wait(60);
      } else if (/^Đủ nguyên liệu/.test(text)) t.go(an, aid.sign!.p.x + 1.2, aid.sign!.p.z);
      else if (/vào bếp/.test(text)) {
        const [con, part] = [...an.m.cons.values()].flatMap((c) => c.parts.filter((p) => p.kind === 'stove').map((p) => [c, p] as const))[0];
        expect(partPose(con, part).p).toBeTruthy();
        // The panel names them and has all of it ready to go in at once.
        const [dish, ...more] = dishes(an.m);
        expect(more).toEqual([]);
        expect(dish).toMatchObject({ who: 'Cô Ba', mat: 'riceball', next: { heat: 'Đun sôi' } });
        expect(t.cmd(an, { c: 'mix', con: con.id, part: part.id, mix: dish.pot, heat: 'boil' })).toEqual([]);
        expect(dishes(an.m)).toEqual([{ who: 'Cô Ba', mat: 'riceball', next: null, pot: {} }]);
      } else if (/bấm Đóng thùng/.test(text)) expect(t.cmd(an, { c: 'crate', mat: 'riceball' })).toEqual([]);
      else if (/ôm thùng/.test(text)) expect(t.cmd(an, { c: 'grab', item: [...an.m.items.values()].find((i) => i.load)!.id })).toEqual([]);
      else if (/^Ôm tới/.test(text)) {
        expect(aid.sign!.text).toBe('Đồi Gió');
        t.go(an, z.x, z.z, 30);
        expect(t.cmd(an, { c: 'drop' })).toEqual([]);
        t.wait(120);
      } else t.wait(60);
    }
  };
  day();
  expect(g.regulars.hill).toMatchObject({ days: 1, got: 1, grade: 0 });
  expect(said).toEqual([
    'Cô Ba cần một thùng cơm nắm, tức 10 món. Bấm J, chọn Khách quen rồi bấm Mua đủ: 10 gạo, 5 nước ngọt, 5 gỗ, 2 đá, 1 sắt.',
    'Chưa có bếp. Bấm Q, chọn Bếp nấu trong mục Tủ, bếp, chế biến rồi đặt xuống đất.',
    'Bấm E vào bếp, bấm Cho vào nồi rồi bấm Nấu.',
    'Đủ 10 cơm nắm rồi. Bấm J, chọn Khách quen rồi bấm Đóng thùng.',
    'Bấm E để ôm thùng cơm nắm, đặt lên sàn xe, thuyền hay máy bay rồi chở tới Đồi Gió.',
    'Ôm tới vòng sáng của Cô Ba ở Đồi Gió rồi đặt xuống. Đường xa thì đặt lên sàn xe hoặc thuyền mà chở.',
  ]);
  // That is all for today, and the next morning it starts over with what is still in the bag.
  expect(an.next()).toBeNull();
  expect(rested(an.m)!.line[0]).toMatch(/^Cô Ba nhận đủ hàng hôm nay rồi, đã được 1\/2 ngày/);
  g.world.time += DAY_SECONDS;
  t.wait(120);
  expect(rested(an.m)).toBeNull();
  t.go(an, -70, 32);
  day();
  expect(g.regulars.hill).toMatchObject({ grade: 1 });
  g.world.time += DAY_SECONDS;
  t.wait(120);
  // From then on people know how it goes.
  expect(an.next()).toBeNull();
  g.world.dispose();
});

test('two of them, one half each: both only follow their own words', () => {
  const t = town('heavy', () => ({ next: (m, _goods, _time, asked, hold) => dealing(m, asked, hold) }), ['An', 'Bình']);
  const [an, binh] = t.all;
  const g = t.game;
  const z = ZONES.hill;
  t.go(an, -70, 32);
  t.go(binh, -76, 30);
  t.cmd(an, { c: 'deal', place: 'hill', on: true });
  expect(unshared(an.m)).toBe(true);
  expect(t.cmd(an, { c: 'job', place: 'hill', job: 'make', on: true })).toEqual([]);
  expect(unshared(an.m)).toBe(false);
  // What a friend here sees to is not to be had, and the other half is.
  g.notes = [];
  t.h.receive(binh.peer.id, { t: 'cmd', cmd: { c: 'job', place: 'hill', job: 'make', on: true } });
  expect(g.regulars.hill.jobs).toEqual({ make: an.bean.folk });
  expect(t.cmd(binh, { c: 'job', place: 'hill', job: 'bring', on: true })).toEqual([]);
  g.bag = { riceball: PACK };
  t.wait(30);
  expect(words(binh.next())).toMatch(/^An đang làm cơm nắm/);
  expect(binh.next()!.sign!.text).toBe('An làm hàng');
  expect(words(an.next())).toMatch(/bấm Đóng thùng/);
  t.cmd(an, { c: 'crate', mat: 'riceball' });
  expect(words(an.next())).toMatch(/^Đủ hàng cho Cô Ba hôm nay rồi. Bình chở đi/);
  expect(words(binh.next())).toMatch(/để ôm thùng cơm nắm/);
  t.go(binh, an.bean.body.translation().x + 1, an.bean.body.translation().z);
  expect(t.cmd(binh, { c: 'grab', item: [...binh.m.items.values()].find((i) => i.load)!.id })).toEqual([]);
  expect(binh.next()!.sign!.text).toBe('Đồi Gió');
  t.go(binh, z.x, z.z, 30);
  t.cmd(binh, { c: 'drop' });
  t.wait(120);
  expect(g.regulars.hill).toMatchObject({ days: 1, by: { [an.bean.folk]: { make: 1, bring: 0 }, [binh.bean.folk]: { make: 0, bring: 1 } } });
  // When the cook has gone home, the one who is left hears about both halves again.
  t.h.leave(an.peer.id);
  g.world.time += DAY_SECONDS;
  t.wait(120);
  t.go(binh, -70, 32);
  expect(words(binh.next())).toMatch(/^Cô Ba cần một thùng cơm nắm/);
  g.world.dispose();
});

test('whoever has put down a stove has the hands free to use it, and goes on building with wood', () => {
  const t = town('heavy', () => ({ next: () => null }));
  const [an] = t.all;
  t.go(an, -70, 40);
  const eye = { pos: v3(), dir: v3(), yaw: 0, pitch: -0.4, near: 0 };
  const view = { nodes: [], ropes: { list: [] }, machines: { highlight: null }, kites: { aim: undefined } };
  const hands = new Hands(an.m, view as unknown as WorldView, t.w.terrain, eye as unknown as Eye, (c) => void t.cmd(an, c));
  /** Puts one down on the ground there and tells what is in the hands then. */
  const puts = (kind: PartKind, x: number): string => {
    hands.setTool({ t: 'part', kind });
    const me = an.m.players.get(an.m.you)!.track.p;
    Object.assign(eye, { pos: v3(me.x, me.y + 1.5, me.z - 3) });
    eye.dir = norm(sub(v3(me.x + x, me.y - 0.8, me.z + 2.5), eye.pos));
    const had = t.w.constructs.size;
    hands.update();
    hands.click(false, 5);
    hands.letGo(5);
    t.wait(10);
    expect(t.w.constructs.size, kind).toBe(had + 1);
    return hands.tool.t;
  };
  expect(puts('wood', -2)).toBe('part');
  expect(hands.startled(5.1)).toBe(false);
  expect(puts('stove', 0)).toBe('none');
  // Nor does a second click right after it do something else.
  expect(hands.startled(5.1)).toBe(true);
  expect(puts('packer', 3)).toBe('none');
  t.game.world.dispose();
});

test('the pot: what the customers of today wait for, the nearest first, with all that goes in at once', () => {
  const mirror = (bag: Bag, regulars: object, more: object = {}): Mirror => ({ shown: 0, you: 1, players: new Map([[1, { track: { p: v3(ZONES.hill.x, ZONES.hill.y, ZONES.hill.z) } }]]), items: new Map(), town: { bag, regulars, ...more } }) as unknown as Mirror;
  const on = (grade = 0, more: object = {}) => ({ on: true, grade, days: 0, got: 0, day: 0, ...more });
  expect(dishes(mirror({}, {}))).toEqual([]);
  expect(dishes(mirror({}, { hill: { ...on(), on: false } }))).toEqual([]);
  // A dish that two of them want is there once, for the nearer one.
  expect(dishes(mirror({}, { village: on(), hill: on() })).map((d) => [d.who, d.mat, d.pot])).toEqual([['Cô Ba', 'riceball', { rice: 10, water: 5 }]]);
  expect(dishes(mirror({ riceball: 6 }, { hill: on() }))[0].pot).toEqual({ rice: 4, water: 2 });
  // Enough for a crate: it only has to be packed.
  expect(dishes(mirror({ riceball: PACK }, { hill: on() }))).toEqual([{ who: 'Cô Ba', mat: 'riceball', next: null, pot: {} }]);
  // One crate is there: enough for one of them, and not for two.
  const crate = { items: new Map([[7, { load: { mat: 'riceball', n: PACK } }]]) };
  expect(dishes({ ...mirror({}, { hill: on() }), ...crate } as unknown as Mirror)).toEqual([]);
  expect(dishes({ ...mirror({}, { hill: on(), village: on() }), ...crate } as unknown as Mirror)).toHaveLength(1);
  // Enough for today, unless machines are to start with a crate.
  expect(dishes(mirror({}, { hill: on(0, { got: 1 }) }))).toEqual([]);
  expect(dishes(mirror({}, { hill: on(0, { got: 1, auto: true }) }))).toHaveLength(1);
  expect(dishes(mirror({}, { hill: on() }, { sandbox: true }))).toEqual([]);
  // Whatever anybody wants fits into the pot, and is what the stove takes.
  for (const [place, def] of Object.entries(REGULARS)) def.steps.forEach((s, grade) => {
    for (const { next, pot } of dishes(mirror({}, { [place]: on(grade) }))) {
      const times = (Object.keys(pot) as MatId[]).map((k) => pot[k]! / next!.r.in[k]!);
      expect(new Set(times).size, s.mat).toBe(1);
      expect(times[0], s.mat).toBeGreaterThanOrEqual(1);
      expect(Math.max(...Object.values(pot)), s.mat).toBeLessThanOrEqual(POT);
    }
  });
});
