import RAPIER from '@dimforge/rapier3d-compat';
import { Builder, DAY_SECONDS, MAT_IDS, MATS, PACK, ZONES } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partPose } from '../view/machines';
import { dealing, toCook, unshared } from './dealing';
import { town, words } from './follower';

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
      const buy = /mua thêm (.+) (?:để nấu|là đủ)/.exec(text);
      if (buy) {
        for (const one of buy[1].split(', ')) {
          const [n, ...name] = one.split(' ');
          expect(t.cmd(an, { c: 'buy', mat: MAT_IDS.find((k) => MATS[k].name.toLowerCase() === name.join(' '))!, n: Number(n) })).toEqual([]);
        }
      } else if (/Chưa có bếp/.test(text)) {
        const b = new Builder();
        b.put('stove', 0, 0, 0);
        expect(t.cmd(an, { c: 'stamp', plan: { name: '', parts: b.con.parts, wires: [] } as never, x: -134, y: 6, z: 66, yaw: 0 })).toEqual([]);
        t.wait(60);
      } else if (/^Đủ nguyên liệu/.test(text)) t.go(an, aid.sign!.p.x + 1.2, aid.sign!.p.z);
      else if (/vào bếp/.test(text)) {
        const [con, part] = [...an.m.cons.values()].flatMap((c) => c.parts.filter((p) => p.kind === 'stove').map((p) => [c, p] as const))[0];
        expect(partPose(con, part).p).toBeTruthy();
        expect(t.cmd(an, { c: 'mix', con: con.id, part: part.id, mix: { rice: 2, water: 1 }, heat: 'boil' })).toEqual([]);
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
  expect(said.filter((x) => !/Nấu [2-9] lần/.test(x) || /Nấu 5 lần/.test(x))).toEqual([
    'Cô Ba cần một thùng cơm nắm, tức 10 món. Bấm Tab mở Túi, mua thêm 10 gạo, 5 nước ngọt, 5 gỗ để nấu cơm nắm.',
    'Chưa có bếp để nấu. Bấm Tab mở Túi, mua thêm 2 đá, 1 sắt là đủ làm một cái.',
    'Chưa có bếp. Bấm Q, chọn Bếp nấu trong mục Tủ, bếp, chế biến rồi đặt xuống đất.',
    'Bấm E vào bếp, cho 2 gạo, 1 nước ngọt vào nồi, chọn Đun sôi rồi bấm Nấu 5 lần.',
    'Bấm E vào bếp, cho 2 gạo, 1 nước ngọt vào nồi, chọn Đun sôi rồi bấm Nấu.',
    'Bấm Tab mở Túi, chọn Cơm nắm rồi bấm Đóng thùng: 10 món thành một thùng cho Cô Ba.',
    'Bấm E để ôm thùng cơm nắm, đặt lên sàn xe, thuyền hay máy bay rồi chở tới Đồi Gió.',
    'Ôm tới vòng sáng của Cô Ba ở Đồi Gió rồi đặt xuống. Đường xa thì đặt lên sàn xe hoặc thuyền mà chở.',
  ]);
  // That is all for today, and the next morning it starts over with what is still in the bag.
  expect(an.next()).toBeNull();
  g.world.time += DAY_SECONDS;
  t.wait(120);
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
