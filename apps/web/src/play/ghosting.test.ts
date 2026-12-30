import RAPIER from '@dimforge/rapier3d-compat';
import { presetPlan, v3, ZONES } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partFor, type Aid } from './bridge';
import { flat, town as townOf, words, type Follower, type Town } from './follower';
import { Ghosting } from './ghosting';

beforeAll(() => RAPIER.init());

const RING = ZONES.frost;
function town(names?: string[]): Town {
  const t = townOf('ghost', (terrain) => new Ghosting(terrain), names);
  t.go(t.all[0], -70, 32);
  expect(t.cmd(t.all[0], { c: 'accept', id: 'ghost' })).toEqual([]);
  t.wait(60);
  return t;
}

/** One step of somebody who only does what the sign says. */
function obey(t: Town, who: Follower, aid: Aid): void {
  const { wait, cmd, go, sit, fly } = t;
  const { m, bean } = who;
  const says = words(aid);
  if (/xuống máy/.test(says) && bean.seat) return void cmd(who, { c: 'stand' });
  if (/uống một ly Trà nóng/.test(says)) return void expect(cmd(who, { c: 'eat', mat: 'hottea' })).toEqual([]);
  if (!aid.sign) return void wait(30);
  const { text, p } = aid.sign;
  if (/^Ráp/.test(text)) {
    const foot = v3(p.x, p.y - 1.1, p.z);
    go(who, p.x - 5, p.z);
    expect(cmd(who, { c: 'stamp', plan: presetPlan(/tự lái/.test(text) ? 'ghost' : 'drone'), x: Math.floor(foot.x * 2), y: Math.round(foot.y * 2), z: Math.floor(foot.z * 2), yaw: 0 })).toEqual([]);
    wait(60);
  } else if (text === 'Cắm cờ hiệu ở đây') {
    if (flat(m.players.get(m.you)!.track.p, RING) > 9) return go(who, RING.x + 4, RING.z);
    expect(says).toContain('cầm cờ hiệu');
    const { foot } = aid;
    expect(foot).toMatchObject({ part: 'beacon' });
    expect(cmd(who, { c: 'place', kind: 'beacon', con: 0, x: Math.floor(foot!.x * 2), y: Math.round(foot!.y * 2), z: Math.floor(foot!.z * 2), dir: 2, yaw: 0, paint: 0 })).toEqual([]);
  } else if (text === 'Ôm thùng này') {
    go(who, p.x + 1, p.z);
    expect(cmd(who, { c: 'grab', item: [...m.items.values()].sort((a, b) => flat(a.track.p, p) - flat(b.track.p, p))[0].id })).toEqual([]);
    wait(20);
  } else if (text === 'Đưa vào tay kẹp') {
    const con = [...m.cons.values()].find((c) => c.parts.some((x) => x.kind === 'autopilot'))!;
    go(who, p.x - 2.2, p.z);
    expect(cmd(who, { c: 'use', con: con.id, part: con.parts.find((x) => x.kind === 'clamp')!.id })).toEqual([]);
    wait(30);
  } else if (text === 'Đổi kênh ở đây') {
    const con = [...m.cons.values()].find((c) => c.parts.some((x) => x.kind === 'autopilot'))!;
    const part = con.parts.find((x) => x.kind === 'autopilot')!;
    cmd(who, { c: 'cfg', con: con.id, part: part.id, v: +/kênh (\d)\.$/.exec(says)![1] });
  } else if (text === 'Cho máy bay') {
    expect(says).toContain('bấm F');
    const con = [...m.cons.values()].find((c) => c.parts.some((x) => x.kind === 'autopilot'))!;
    cmd(who, { c: 'live', con: con.id, on: true });
  } else if (text === 'Lên lái') expect(sit(who, p)).toEqual([]);
  else fly(who, aid);
}

/** Does what it is told until the sign or the words are those, or the order is done. Returns what it saw. */
function until(t: Town, who: Follower, end?: RegExp): string[] {
  const seen: string[] = [];
  for (let k = 0; k < 60 && !t.game.done.includes('ghost'); k++) {
    const aid = who.next()!;
    const text = aid.sign?.text ?? words(aid);
    if (seen.at(-1) !== text) seen.push(text);
    if (end?.test(text)) break;
    obey(t, who, aid);
    if (/tự tìm đường/.test(text)) t.wait(60 * 90, () => t.game.done.includes('ghost'));
  }
  return seen;
}
/** A flag that somebody has put up. */
function flag(t: Town, who: Follower, x: number, z: number, cfg = 1): number {
  t.go(who, x - 3, z);
  const y = Math.round(t.w.terrain.ground(x, 9, z) * 2);
  expect(t.cmd(who, { c: 'place', kind: 'beacon', con: 0, x: Math.floor(x * 2), y, z: Math.floor(z * 2), dir: 2, yaw: 0, paint: 0 })).toEqual([]);
  const con = [...who.m.cons.values()].at(-1)!;
  if (cfg > 1) t.cmd(who, { c: 'cfg', con: con.id, part: con.parts[0].id, v: cfg });
  return con.id;
}

test('ghost: whoever only follows the signs plants the flag, flies home, and sends the machine off alone', () => {
  const t = town();
  const seen = until(t, t.all[0]);
  expect(seen.filter((s) => !/^(Bay|Nhích) tới đây$|^Buông tay ra$|^Hạ xuống đây$/.test(s))).toEqual([
    'Ráp máy bay ở đây', 'Lên lái', 'Đảo Băng', expect.stringMatching(/^Hạ xong rồi/), 'Cắm cờ hiệu ở đây', 'Lên lái', 'Bến Xưởng', expect.stringMatching(/^Về tới Bến Xưởng rồi/),
    'Ráp máy tự lái ở đây', 'Ôm thùng này', 'Đưa vào tay kẹp', 'Cho máy bay', expect.stringMatching(/^Máy tự tìm đường/),
  ]);
  expect(t.game.done).toContain('ghost');
  t.h.game.world.dispose();
}, 60000);

test('ghost: while one plants the flag the other gets the machine ready, and nobody is taken for a ghost', () => {
  const t = town(['An', 'Bình']);
  const [an, binh] = t.all;
  t.go(an, RING.x + 6, RING.z);
  t.go(binh, -70, 36);
  // Nobody has to go there twice.
  expect(until(t, binh, /^Máy có hàng rồi/)).toEqual(['Ráp máy tự lái ở đây', 'Ôm thùng này', 'Đưa vào tay kẹp', 'Máy có hàng rồi. Đợi bạn trong phố cắm xong cờ hiệu ở Đảo Băng.']);
  expect(an.next()!.sign!.text).toBe('Cắm cờ hiệu ở đây');
  // Whoever looks for the flag finds the shelf of parts open at it.
  expect(partFor(an.next()!)).toBe('beacon');
  obey(t, an, an.next()!);
  expect(binh.next()!.sign!.text).toBe('Cho máy bay');
  obey(t, binh, binh.next()!);
  expect(words(binh.next())).toContain('An đang đứng gần vòng sáng');
  // The goods arrive with somebody beside the ring: they come in as soon as that one has gone, without anybody touching them.
  binh.told.length = 0;
  t.wait(60 * 60, () => binh.told.length > 0);
  expect(binh.told).toEqual([expect.stringContaining('Ra xa 25 m')]);
  t.wait(300);
  expect(binh.told).toHaveLength(1);
  expect(t.game.done).not.toContain('ghost');
  // Whoever stands there is led away from it.
  const { sign } = an.next()!;
  expect(sign!.text).toBe('Ra xa tới đây');
  t.go(an, sign!.p.x, sign!.p.z);
  t.wait(240, () => t.game.done.includes('ghost'));
  expect(t.game.done).toContain('ghost');
  t.h.game.world.dispose();
}, 60000);

test('ghost: a flag beside the ring, on another channel, or nearer than the right one is found out before the machine is off', () => {
  const t = town();
  const [an] = t.all;
  t.go(an, RING.x + 6, RING.z);
  flag(t, an, RING.x + 3, RING.z);
  t.go(an, RING.x + 6, RING.z + 2);
  expect(words(an.next())).toMatch(/^Cờ hiệu cắm lệch rồi/);
  flag(t, an, RING.x, RING.z, 3);
  t.go(an, -70, 36);
  expect(until(t, an, /^Đổi kênh/).at(-1)).toBe('Đổi kênh ở đây');
  expect(words(an.next())).toMatch(/Cờ hiệu ở kênh 3, máy đang nghe kênh 1/);
  obey(t, an, an.next()!);
  expect(an.next()!.sign!.text).toBe('Cho máy bay');
  flag(t, an, -60, 44, 3);
  t.go(an, -70, 36);
  expect(an.next()!.sign!.text).toBe('Cờ này gần hơn');
  t.h.game.world.dispose();
}, 60000);
