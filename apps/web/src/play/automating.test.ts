import RAPIER from '@dimforge/rapier3d-compat';
import { DAY_SECONDS, dist, presetPlan, v3, ZONES, type PresetId } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partPose } from '../view/machines';
import { Automating, channel, homing, SHOPS, STOVES, YARDS } from './automating';
import type { Aid } from './bridge';
import { flat, town as townOf, words, type Follower, type Town } from './follower';

beforeAll(() => RAPIER.init());

const RING = ZONES.village;
function town(names?: string[]): Town {
  const t = townOf('great', (terrain) => {
    const auto = new Automating(terrain);
    return { next: (m, _goods, time, asked, hold) => auto.next(m, time, asked, hold) };
  }, names);
  t.go(t.all[0], -66, 32);
  // Somebody who has been served by hand for a few days.
  t.game.regulars.village = { on: true, grade: 2, days: 0, got: 0, day: -1 };
  t.game.changed = true;
  t.wait(30);
  return t;
}
/** One step of somebody who only does what the sign says. */
function obey(t: Town, who: Follower, aid: Aid): void {
  const { go, wait } = t;
  const does = (c: Parameters<Town['cmd']>[1]): void => void (expect(t.cmd(who, c)).toEqual([]), wait(30));
  if (!aid.sign) return void wait(60);
  const { text, p } = aid.sign;
  const says = words(aid);
  const parts = [...who.m.cons.values()].flatMap((con) => con.parts.map((part) => ({ con, part, p: partPose(con, part).p }))).sort((a, b) => dist(a.p, p) - dist(b.p, p));
  const near = (...kinds: string[]) => parts.find((x) => kinds.includes(x.part.kind))!;
  const stamp = (plan: PresetId): void => {
    go(who, p.x - 5, p.z - 3);
    does({ c: 'stamp', plan: presetPlan(plan), x: Math.floor(p.x * 2), y: 6, z: Math.floor(p.z * 2), yaw: 0 });
  };
  if (text === 'Dựng trạm ở đây') stamp('works');
  else if (/^Ráp/.test(text)) stamp('ferry');
  else if (text === 'Cắm cờ hiệu ở đây') {
    if (flat(who.bean.body.translation(), RING) > 9) return go(who, RING.x + 4, RING.z);
    expect(aid.foot).toMatchObject({ part: 'beacon' });
    does({ c: 'place', kind: 'beacon', con: 0, x: Math.floor(aid.foot!.x * 2), y: Math.round(aid.foot!.y * 2), z: Math.floor(aid.foot!.z * 2), dir: 2, yaw: 0, paint: 0 });
  } else {
    go(who, p.x + 1.5, p.z + 1.5);
    if (text === 'Chọn món ở đây') does({ c: 'choose', con: near('packer').con.id, part: near('packer').part.id, mat: 'friedrice' });
    else if (text === 'Đổi kênh ở đây') does({ c: 'cfg', con: near('autopilot', 'beacon').con.id, part: near('autopilot', 'beacon').part.id, v: +/kênh (\d)\.$/.exec(says)![1] });
    else if (text === 'Cho trạm chạy' || text === 'Cho máy bay') does({ c: 'live', con: near('packer', 'autopilot').con.id, on: true });
    else throw new Error(`nobody knows what to do about "${text}": ${says}`);
  }
}
/** Does as it is told until there is nothing left to do by hand. Returns the signs. */
function until(t: Town, who: Follower, end: RegExp): string[] {
  const seen: string[] = [];
  for (let k = 0; k < 40; k++) {
    const aid = who.next();
    const text = aid?.sign?.text ?? words(aid);
    if (seen.at(-1) !== text) seen.push(text);
    if (!aid || end.test(text)) break;
    obey(t, who, aid);
  }
  return seen;
}

test('whoever asks is led from an empty yard to goods that arrive by themselves, past a flag that is on the same channel already', () => {
  const t = town();
  const [an] = t.all;
  const g = t.game;
  expect(an.next()).toBeNull();
  // The flag of an old order out on the ice: from home it is nearer than the village, and every flag starts on that channel.
  const ice = ZONES.frost;
  t.go(an, ice.x + 4, ice.z);
  expect(t.cmd(an, { c: 'place', kind: 'beacon', con: 0, x: ice.x * 2, y: ice.y * 2, z: ice.z * 2, dir: 2, yaw: 0, paint: 0 })).toEqual([]);
  t.go(an, -66, 32);
  expect(t.cmd(an, { c: 'auto', place: 'village', on: true })).toEqual([]);
  expect(until(t, an, /Máy đang chở/)).toEqual([
    'Dựng trạm ở đây', 'Chọn món ở đây', 'Ráp máy chở hàng ở đây', 'Đổi kênh ở đây', 'Cho máy bay', 'Cắm cờ hiệu ở đây', 'Đổi kênh ở đây', 'Máy đang chở',
  ]);
  expect(an.told).toEqual([]);
  // It flies there on its own, and the town finds out what it has built.
  const xu = g.xu;
  expect(t.wait(60 * 150, () => g.found.includes('auto'))).toBe(true);
  expect(g.xu).toBeGreaterThan(xu + 120);
  expect(g.regulars.village.auto).toBeUndefined();
  expect(g.regulars.village.got).toBe(1);
  t.wait(30);
  expect(an.next()).toBeNull();
  // The next day it comes again, and nobody is told anything.
  g.world.time += DAY_SECONDS;
  expect(t.wait(60 * 200, () => g.regulars.village.got === 1 && g.regulars.village.day > 0)).toBe(true);
  g.world.dispose();
}, 60000);

test('without goods it says what to cook, without money what is missing and then no more, and it can be called off', () => {
  const t = town(['An', 'Bình']);
  const [an, binh] = t.all;
  const g = t.game;
  t.cmd(an, { c: 'auto', place: 'village', on: true });
  const { xu, bag } = g;
  Object.assign(g, { xu: 100, bag: {} });
  g.changed = true;
  t.wait(30);
  expect(words(an.next())).toMatch(/^Trạm đóng thùng còn thiếu chừng \d+ Xu/);
  let n = 0;
  while (an.next() && n < 200) n++;
  expect(n * 0.3).toBeLessThan(21);
  Object.assign(g, { xu, bag: { ...bag, friedrice: 0 } });
  g.changed = true;
  t.wait(30);
  // A friend plants the flag while the other one builds.
  t.go(binh, RING.x + 4, RING.z);
  expect(binh.next()!.sign!.text).toBe('Cắm cờ hiệu ở đây');
  // The stove goes beside the station: on its floor it would stop the belt.
  expect(until(t, an, /Đặt bếp/).at(-1)).toBe('Đặt bếp ở đây');
  expect(words(an.next())).toMatch(/^Chưa có bếp/);
  an.hold.tool = { t: 'part', kind: 'stove' };
  const { foot, sign } = an.next()!;
  expect(foot).toMatchObject({ part: 'stove' });
  expect(flat(foot!, sign!.p)).toBe(0);
  t.go(an, foot!.x + 2, foot!.z);
  expect(t.cmd(an, { c: 'place', kind: 'stove', con: 0, x: Math.floor(foot!.x * 2), y: Math.round(foot!.y * 2), z: Math.floor(foot!.z * 2), dir: 2, yaw: 0, paint: 0 })).toEqual([]);
  an.hold.tool = { t: 'none' };
  t.wait(30);
  expect([...an.m.cons.values()].filter((c) => c.parts.some((p) => p.kind === 'stove')).map((c) => c.parts.length)).toEqual([1]);
  expect(an.next()!.sign!.text).toMatch(/^Nấu cơm chiên/);
  g.bag.friedrice = 10;
  g.changed = true;
  t.wait(30);
  until(t, an, /Bình đang ở/);
  expect(words(an.next())).toMatch(/^Bình đang ở Làng Chài/);
  obey(t, binh, binh.next()!);
  expect(an.next()!.sign!.text).toBe('Máy đang chở');
  t.cmd(an, { c: 'auto', place: 'village', on: false });
  expect(an.next()).toBeNull();
  expect(binh.next()).toBeNull();
  g.world.dispose();
}, 60000);

test('knows which of two autopilots brings it home, and finds a channel that no other flag has', () => {
  const plan = presetPlan('ferry');
  const parts = plan.parts.map((p, i) => ({ ...p, id: i + 1 })) as unknown as Parameters<typeof homing>[0]['parts'];
  const wires = plan.wires.map((w) => ({ ...w, a: w.a + 1, b: w.b + 1 }));
  expect(homing({ parts, wires }).map((p) => p.cfg)).toEqual([1, 2]);
  // Also when somebody has turned them round.
  for (const p of parts) if (p.kind === 'autopilot') p.cfg = 3 - p.cfg;
  expect(homing({ parts, wires }).map((p) => p.cfg)).toEqual([2, 1]);
  const flag = (cfg: number) => ({ at: v3(), cfg });
  const there = flag(1);
  expect(channel([there, flag(2)], there, 2, 1)).toBe(1);
  expect(channel([there, flag(2), flag(1)], there, 2, 1)).toBe(3);
  expect(channel([flag(2), flag(1)], undefined, 2, 1)).toBe(3);
  expect(channel([flag(2)], undefined, 2, 5)).toBe(5);
});

test('there is room for the drawings wherever they are asked for', () => {
  const t = town();
  const [an] = t.all;
  for (const [plan, spots] of [['works', SHOPS], ['ferry', YARDS]] as const) for (const { x, y, z } of spots) {
    t.go(an, x, z - 5);
    expect(t.cmd(an, { c: 'stamp', plan: presetPlan(plan), x: x * 2, y: y * 2, z: z * 2, yaw: 0 }), `${plan} at ${x}, ${z}`).toEqual([]);
    t.w.removeConstruct([...t.w.constructs.keys()].at(-1)!);
    Object.assign(t.game.bag, { chip: 300, copper: 300, iron: 300 });
  }
  for (const { x, y, z } of STOVES) {
    t.go(an, x + 2, z);
    expect(t.cmd(an, { c: 'place', kind: 'stove', con: 0, x: x * 2, y: y * 2, z: z * 2, dir: 2, yaw: 0, paint: 0 }), `stove at ${x}, ${z}`).toEqual([]);
    for (const q of SHOPS) if (flat({ x, y, z }, q) < 5) throw new Error(`the stove at ${x}, ${z} is in the way of a station`);
  }
  t.game.world.dispose();
}, 60000);
