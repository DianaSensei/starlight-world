import RAPIER from '@dimforge/rapier3d-compat';
import { MAT_IDS, norm, presetPlan, sub, v3, type PresetId } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partPose } from '../view/machines';
import { town, words } from './follower';
import { Lifting } from './lifting';
import { pick } from './pick';
import { Reach } from './reach';

beforeAll(() => RAPIER.init());

test('great: whoever only follows the signs brings up all three cores, one after the other', () => {
  const t = town('great', (terrain) => new Lifting(terrain));
  const [an] = t.all;
  t.go(an, -70, 32);
  expect(t.cmd(an, { c: 'accept', id: 'great' })).toEqual([]);
  t.wait(60);
  const signs: string[] = [];
  const saw = (text: string): void => void (signs.at(-1) !== text && signs.push(text));
  for (let k = 0; k < 60 && !t.game.done.includes('great'); k++) {
    const aid = an.next()!;
    const text = aid.sign?.text ?? words(aid);
    saw(text);
    if (/^Ráp/.test(text)) {
      const { x, y, z } = aid.sign!.p;
      t.go(an, x - 5, z);
      expect(t.cmd(an, { c: 'stamp', plan: presetPlan('lifter'), x: Math.floor(x * 2), y: Math.round((y - 1.1) * 2), z: Math.floor(z * 2), yaw: 0 })).toEqual([]);
      t.wait(60);
    } else if (text === 'Lên lái') expect(t.sit(an, aid.sign!.p)).toEqual([]);
    else if (aid.sign) t.fly(an, aid, (a) => a.sign && saw(a.sign.text));
    else t.wait(60);
  }
  // One core at a time, and once the clamp has it nobody is sent down again. Coming down it may drift off a little, and is brought back.
  const plain = signs.filter((s) => !/^(Bay|Nhích) tới đây$|^Buông tay ra$/.test(s)).filter((s, i, l) => s !== l[i - 1]);
  const trip = (n: number): unknown[] => ['Bến Xưởng', 'Hạ xuống đây', 'Đảo Mây', 'Hạ xuống đây', expect.stringContaining(`Lõi ${n}/3. Đáp trong vòng sáng rồi`)];
  expect(plain).toEqual(['Ráp máy bay ở đây', 'Lên lái', ...trip(1), ...trip(2), ...trip(3)]);
  expect(t.game.done).toContain('great');
  // What a phone says names only buttons that are there.
  expect([...t.all[0].keys].filter((k) => !['E', 'B', 'Q', 'J', 'M'].includes(k))).toEqual([]);
  t.h.game.world.dispose();
}, 60000);

test('great: from any side the way to the seat is not barred by the clamp', () => {
  const t = town('great', (terrain) => new Lifting(terrain));
  const [an] = t.all;
  t.go(an, -70, 32);
  t.cmd(an, { c: 'accept', id: 'great' });
  t.wait(60);
  const { x, y, z } = an.next()!.sign!.p;
  t.cmd(an, { c: 'stamp', plan: presetPlan('lifter'), x: Math.floor(x * 2), y: Math.round((y - 1.1) * 2), z: Math.floor(z * 2), yaw: 0 });
  t.wait(60);
  const { m } = an;
  const aid = an.next()!;
  expect(aid.sign!.text).toBe('Lên lái');
  const con = [...m.cons.values()].find((c) => c.parts.some((p) => p.kind === 'clamp'))!;
  const at = (kind: string): ReturnType<typeof v3> => partPose(con, con.parts.find((p) => p.kind === kind)!).p;
  const [seat, claw] = [at('seat'), at('clamp')];
  /** What E is for with the reticle there, and what it is for after R. */
  const meant = (to: ReturnType<typeof v3>, a: number, asked: typeof aid.board | null = aid.board, next = false): string => {
    const reach = new Reach(m, t.w.terrain, () => []);
    reach.board = asked ?? null;
    const me = m.players.get(m.you)!;
    me.faceNow = a + Math.PI;
    const pos = v3(me.track.p.x + Math.sin(a) * 3.4, me.track.p.y + 1.4, me.track.p.z + Math.cos(a) * 3.4);
    const dir = norm(sub(to, pos));
    const find = (): ReturnType<Reach['find']> => reach.find(pick(m, t.w.terrain, [], pos, dir, { from: 3, max: 12, things: true }), 'use', { pos, dir, yaw: a + Math.PI });
    let hit = find();
    if (next) {
      reach.next(a + Math.PI);
      hit = find();
    }
    return hit?.t !== 'part' ? hit?.t ?? 'nothing' : hit.part.kind === 'clamp' ? 'clamp' : 'seat';
  };
  const missed: string[] = [];
  let [barred, held, turned] = [0, 0, 0];
  for (let k = 0; k < 24; k++) for (const far of [0.8, 1.2, 1.6, 2]) {
    const a = (k / 24) * 2 * Math.PI;
    t.go(an, seat.x + Math.sin(a) * far, seat.z + Math.cos(a) * far);
    for (const up of [-0.5, 0, 0.5, 1]) {
      const to = v3(seat.x, seat.y + up, seat.z);
      if (meant(to, a, null) === 'clamp') barred++;
      if (meant(to, a, aid.board, true) === 'clamp') turned++;
      const what = meant(to, a);
      if (what !== 'seat') missed.push(`${what}, side ${k}, ${far} m, ${up} up`);
    }
    if (meant(claw, a) === 'clamp') held++;
  }
  expect(missed).toEqual([]);
  // It bars a good many of them for whoever has not been sent to the seat. R still gets at it, and so does the reticle right on it.
  expect(barred).toBeGreaterThan(60);
  expect(turned).toBeGreaterThan(250);
  expect(held).toBeGreaterThan(0);
  t.h.game.world.dispose();
}, 60000);

test('great: in a storm the pilot is told to wait, as the wind is stronger than the machine', () => {
  const t = town('great', (terrain) => new Lifting(terrain));
  const [an] = t.all;
  t.go(an, -70, 32);
  t.cmd(an, { c: 'accept', id: 'great' });
  t.wait(60);
  const { x, y, z } = an.next()!.sign!.p;
  t.cmd(an, { c: 'stamp', plan: presetPlan('lifter'), x: Math.floor(x * 2), y: Math.round((y - 1.1) * 2), z: Math.floor(z * 2), yaw: 0 });
  t.wait(60);
  expect(words(an.next())).toMatch(/^Ba lõi đèn/);
  t.w.wish = { season: 1, kind: 'storm' };
  t.game.changed = true;
  t.wait(60 * 25);
  expect(words(an.next())).toMatch(/^Đang bão/);
  t.sit(an, an.next()!.sign!.p);
  expect(words(an.next())).toMatch(/^Lõi 1\/3\. Đang bão/);
  t.h.game.world.dispose();
}, 60000);

test('great: while one of them flies, the other gets the fireworks ready', () => {
  const t = town('great', (terrain) => new Lifting(terrain), ['An', 'Bình']);
  const [an, binh] = t.all;
  t.go(an, -70, 32);
  t.go(binh, -66, 30);
  t.cmd(an, { c: 'accept', id: 'great' });
  t.wait(60);
  const { x, y, z } = an.next()!.sign!.p;
  t.cmd(an, { c: 'stamp', plan: presetPlan('lifter'), x: Math.floor(x * 2), y: Math.round((y - 1.1) * 2), z: Math.floor(z * 2), yaw: 0 });
  t.wait(60);
  t.sit(an, an.next()!.sign!.p);
  t.wait(30);
  expect(words(binh.next())).toMatch(/^An đang chở lõi 1\/3\. .*Bấm Q, vào Vui chơi lấy Ống pháo hoa, dựng quanh phố\.$/);
  // Also when that machine is high up with nothing in its clamp: nobody is told to pay for a second one then.
  an.bean.input.drive = { fwd: 0, turn: 0, act: 1, down: 0 };
  t.wait(60 * 5);
  expect(an.bean.body.translation().y).toBeGreaterThan(14);
  expect(words(binh.next())).toMatch(/^An đang chở lõi 1\/3\. /);
  // Eight are a party.
  t.go(binh, -66, 30);
  const row = (kind: 'foundation' | 'firework', con: number, x: number, y: number, z: number, on?: number): void => expect(t.cmd(binh, { c: 'row', kind, con, x, y, z, dir: 2, yaw: 0, paint: 0, on, to: { x: x + 7, y, z } }), kind).toEqual([]);
  row('foundation', 0, -136, Math.floor(t.w.terrain.at(-66.25, 28) * 2 + 0.5), 56);
  t.wait(30);
  const floor = [...t.w.constructs.values()].at(-1)!;
  const first = floor.parts.reduce((l, r) => (r.x < l.x ? r : l));
  row('firework', floor.id, first.x, first.y + 1, first.z, first.id);
  t.wait(30);
  expect(words(binh.next())).toMatch(/đã sẵn 8 ống/);
  t.h.game.world.dispose();
}, 60000);

test('great: without the money for it the sign points at the old machine that pays for it, not at one that hardly helps', () => {
  const t = town('great', (terrain) => new Lifting(terrain), ['An', 'Bình']);
  const [who, friend] = t.all;
  const stamp = (plan: PresetId, x: number, z: number): void => {
    t.go(who, x + 5, z);
    expect(t.cmd(who, { c: 'stamp', plan: presetPlan(plan), x: Math.floor(x * 2), y: Math.round(t.w.terrain.ground(x, 9, z) * 2), z: Math.floor(z * 2), yaw: 0 })).toEqual([]);
  };
  // This one pays for it as well, but stands across the sea.
  stamp('drone', -92, -78);
  stamp('cart', -58, 48);
  stamp('drone', -50, 30);
  t.go(who, -72, 26);
  t.wait(60);
  expect(who.next()!.sign!.text).toBe('Ráp máy bay ở đây');
  for (const k of MAT_IDS) t.game.bag[k] = 0;
  [t.game.xu, t.game.changed] = [1037, true];
  t.wait(30);
  const aid = who.next(1)!;
  expect(aid.sign!.text).toBe('Tháo máy này');
  expect(aid.sign!.p.x).toBeCloseTo(-50, -1);
  expect(words(aid)).toMatch(/^Máy bay cẩu còn thiếu chừng \d+ Xu\. Tháo máy cũ ở nhãn vàng là đủ linh kiện: tới gần, nhìn vào nó, bấm B, chọn Của bạn, Tháo cả máy\.$/);
  // From far away the few parts of the cart are not worth the way.
  t.go(who, 60, 40);
  expect(who.next(1)!.sign!.p.x).toBeCloseTo(-50, -1);
  t.go(who, -72, 26);
  // Nobody is sent to a machine that somebody sits in.
  t.sit(friend, aid.sign!.p);
  t.wait(10);
  expect(who.next(1)!.sign!.p.x).toBeLessThan(-55);
  expect(who.next(1)!.sign!.p.z).toBeGreaterThan(20);
  t.go(who, 60, 40);
  expect(who.next(1)!.sign!.text).toBe('Ráp máy bay ở đây');
  t.go(who, -72, 26);
  t.cmd(friend, { c: 'stand' });
  const drone = [...who.m.cons.values()].filter((c) => c.parts.some((p) => p.kind === 'fan'))[1];
  t.cmd(who, { c: 'scrap', con: drone.id });
  t.wait(30);
  expect(who.next(1)!.sign!.text).toBe('Ráp máy bay ở đây');
  // With nothing left on this side, nobody is sent across the sea for the one over there.
  for (const c of [...who.m.cons.values()].filter((c) => c.parts.some((p) => p.kind === 'seat') && c.parts.every((p) => p.kind !== 'fan'))) t.cmd(who, { c: 'scrap', con: c.id });
  for (const k of MAT_IDS) t.game.bag[k] = 0;
  [t.game.xu, t.game.changed] = [1037, true];
  t.wait(30);
  expect([...who.m.cons.values()].filter((c) => c.parts.some((p) => p.kind === 'seat'))).toHaveLength(1);
  expect(who.next(1)!.sign!.text).toBe('Ráp máy bay ở đây');
  t.h.game.world.dispose();
}, 60000);
