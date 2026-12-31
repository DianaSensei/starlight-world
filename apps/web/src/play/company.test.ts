import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror, type Peer } from '@starlight/net';
import { hourAt, MAT_IDS, norm, presetPlan, STORY, sub, v3, type Command, type Vec } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partPose } from '../view/machines';
import type { WorldView } from '../view/world';
import { aboutMachine } from './about';
import { HIGH, type Aid } from './bridge';
import type { Eye } from './camera';
import { Carting, type Hold } from './carting';
import { Hands } from './hands';
import { hoisting } from './hoisting';
import { pick } from './pick';
import { Reach } from './reach';
import { TRIPS } from './trips';

beforeAll(() => RAPIER.init());

/** A shared town with An and Bình in it, where that order has just been taken. */
function pair(id: string) {
  const h = new Host(RAPIER, 3, true);
  const { game } = h;
  const w = game.world;
  const i = STORY.findIndex((s) => s.id === id);
  game.done = STORY.slice(0, i).map((s) => s.id);
  game.level = STORY[i].level;
  for (const k of MAT_IDS) game.bag[k] = 300;
  const seat = (name: string, color: number) => {
    const m = new Mirror();
    const peer = h.join((s) => m.take(s), name, color) as Peer;
    const hold: Hold = { tool: { t: 'none' }, pulls: false };
    return { m, hold, id: peer.id, bean: w.players.get(peer.id)!, guide: new Carting(w.terrain, TRIPS.find((t) => t.order === id)) };
  };
  const [an, binh] = [seat('An', 1), seat('Bình', 2)];
  type One = typeof an;
  let now = 0;
  const wait = (n = 20): void => {
    for (let k = 0; k < n; k++) {
      h.step();
      now += 1 / 60;
      for (const { m } of [an, binh]) m.frame(1 / 60, 1 / 60);
    }
  };
  const cmd = (who: One, c: Command): string[] => {
    game.notes = [];
    h.receive(who.id, { t: 'cmd', cmd: c });
    const bad = game.notes.filter((n) => n.kind === 'bad').map((n) => n.text);
    wait(4);
    return bad;
  };
  const go = (who: One, x: number, z: number, y = w.terrain.ground(x, 9, z) + 0.8): void => {
    who.bean.body.setTranslation({ x, y, z }, true);
    if (who.bean.carry) w.itemBody(who.bean.carry)!.setTranslation({ x, y: y + 1, z }, true);
    wait();
  };
  const asked = (who: One) => ({ me: who.m.players.get(who.id)!.track.p, key: () => 'Q', touch: false });
  const says = (who: One): Aid => who.guide.next(who.m, who.m.town!.orders.find((o) => o.id === id)?.items ?? [], now, asked(who), who.hold)!;
  go(an, -4, 38);
  go(binh, -6, 38);
  expect(cmd(an, { c: 'accept', id })).toEqual([]);
  wait(60);
  return { h, w, game, an, binh, wait, cmd, go, asked, says };
}
const words = (a: Aid): string => a.line.flat().join('');

test('pho for two: the driver waits for the last pot, and the friend is asked along', () => {
  const { h, an, binh, cmd, go, asked, says, wait, w } = pair('pho');
  const { yard, plan } = TRIPS.find((t) => t.order === 'pho')!;
  go(an, yard.x - 5, yard.z);
  expect(cmd(an, { c: 'stamp', plan: presetPlan(plan), x: Math.floor(yard.x * 2), y: 6, z: Math.floor(yard.z * 2), yaw: yard.yaw ?? 0 })).toEqual([]);
  wait(90);
  const van = [...an.m.cons.values()].find((c) => !c.anchored && c.parts.some((p) => p.kind === 'seat'))!;
  const boxes = van.parts.filter((p) => p.kind === 'icebox');
  const pots = an.m.town!.orders.find((o) => o.id === 'pho')!.items;
  const grab = (who: typeof an, item: number): void => {
    const { p } = who.m.items.get(item)!.track;
    go(who, p.x + 1, p.z);
    expect(cmd(who, { c: 'grab', item })).toEqual([]);
    wait(30);
  };
  const stow = (who: typeof an, box: number): void => {
    const { p } = partPose(van, boxes[box]);
    go(who, p.x - 1.2, p.z);
    expect(cmd(who, { c: 'use', con: van.id, part: boxes[box].id })).toEqual([]);
    wait(20);
  };
  for (let i = 0; i + 1 < pots.length; i++) {
    grab(an, pots[i]);
    const { p } = partPose(van, boxes[i]);
    go(an, p.x - 1.2, p.z);
    says(binh);
    expect(cmd(an, { c: 'use', con: van.id, part: boxes[i].id })).toEqual([]);
    // It is still on its way into the box: nobody is sent after it.
    const { sign } = says(binh);
    expect(sign!.text).toBe('Ôm nồi này');
    if (!i) {
      // While An has one in their arms there is another one for Bình, on the van or not.
      grab(an, pots[2]);
      go(an, yard.x - 5, yard.z);
      const more = says(binh).sign!;
      expect(more.text).toBe('Ôm nồi này');
      expect(Math.hypot(more.p.x - an.bean.body.translation().x, more.p.z - an.bean.body.translation().z)).toBeGreaterThan(3);
      expect(cmd(an, { c: 'drop' })).toEqual([]);
      wait(60);
    }
    expect(Math.hypot(sign!.p.x - yard.x, sign!.p.z - yard.z)).toBeGreaterThan(4);
    wait(40);
  }
  // Whoever takes the seat too soon hears of the pot that is still there.
  const early = { ...an.hold, ride: an.m.cons.get(van.id) };
  const soon = an.guide.next(an.m, pots, 999, asked(an), early)!;
  expect(soon.sign!.text).toBe('Nồi này nằm ngoài');
  expect(words(soon)).toContain('Khoan chạy đã. Bấm E rời xe, ôm nồi này');
  // Who has other plans with it is shown the way after a while.
  const later = an.guide.next(an.m, pots, 999 + 21, asked(an), early)!;
  expect(later.sign!.text).toBe('Đi tới đây');
  expect(words(later)).toContain('Mới xếp 2/3 nồi, còn 1 ở gần đây');
  grab(binh, pots.at(-1)!);
  go(binh, yard.x - 5, yard.z);
  // All the rest is on the van, but Bình is still coming with one.
  expect(says(an).sign).toBeUndefined();
  expect(words(says(an))).toContain('Bình đang mang nồi tới');
  expect(says(binh).sign!.text).toBe('Cất vào thùng này');
  // Whoever has other plans with the pot does not keep the van for ever.
  wait(60 * 21);
  expect(says(an).sign!.text).toBe('Lên lái');
  stow(binh, pots.length - 1);
  expect(says(an).sign!.text).toBe('Lên lái');
  expect(says(binh).sign!.text).toBe('Lên lái');
  const seat = van.parts.find((p) => p.kind === 'seat')!;
  const at = partPose(van, seat).p;
  go(an, at.x, at.z, at.y + 1);
  expect(cmd(an, { c: 'use', con: van.id, part: seat.id })).toEqual([]);
  an.hold.ride = an.m.cons.get(van.id);
  wait(20);
  expect(says(an).sign!.text).toBe('Đi tới đây');
  // The card of the seat does not offer a place that is taken, nor do the other parts of the van.
  const now = binh.m.cons.get(van.id)!;
  for (const [part, line] of [[seat, 'An đang ngồi'], [van.parts.find((p) => p.kind === 'wood')!, 'An đang lái']] as const) {
    const { tip, cmd: does } = aboutMachine(binh.m, now, part, 0);
    expect(tip.lines).toContain(line);
    expect(does).toBeNull();
  }
  expect(aboutMachine(an.m, an.m.cons.get(van.id)!, seat, 0).cmd).not.toBeNull();
  // Whoever ran for the seat as well, and was beaten to it, does not take a pot out of the box behind it instead.
  const box = van.parts.find((p) => p.kind === 'icebox')!;
  const about = () => aboutMachine(binh.m, binh.m.cons.get(van.id)!, box, 0);
  const shut = { cmd: null, tip: { lines: expect.arrayContaining(['Hàng cứ để yên trong thùng', 'An đang lái']) } };
  expect(about()).toMatchObject(shut);
  wait(90);
  expect(about().cmd).toMatchObject({ c: 'use', part: box.id });
  const along = says(binh);
  expect(along.sign!.text).toBe('Đi cùng An');
  go(binh, along.sign!.p.x, along.sign!.p.z, along.sign!.p.y + 0.6);
  wait(40);
  const on = says(binh);
  expect(on.sign).toBeUndefined();
  expect(words(on)).toContain('An lái, bạn đi cùng');
  // Nor does anybody on a van that rolls.
  for (let k = 0; k < 40; k++) {
    an.bean.input.drive.fwd = 1;
    wait(1);
  }
  expect(w.speedOf(van.id)).toBeGreaterThan(1);
  expect(about()).toMatchObject(shut);
  expect(w.players.size).toBe(2);
  h.game.world.dispose();
}, 60000);

test('bell for two: nobody is sent to a hook in the hands of a friend, or to a seat that is taken', () => {
  const { h, w, game, an, binh, cmd, go, asked, wait } = pair('bell');
  const says = (who: typeof an): Aid => hoisting(who.m, w.terrain, asked(who), who.hold)!;
  const { foot } = says(an);
  go(an, -53, 33);
  expect(cmd(an, { c: 'stamp', plan: presetPlan('mast'), x: Math.floor(foot!.x * 2), y: 5, z: Math.floor(foot!.z * 2), yaw: 0 })).toEqual([]);
  wait(60);
  const hook = says(an).sign!;
  expect(hook.text).toBe('Cầm móc này');
  const [rope] = an.m.ropes.values();
  go(an, hook.p.x, hook.p.z + 1);
  expect(cmd(an, { c: 'rope', id: rope.id, s: rope.len })).toEqual([]);
  expect(says(an).sign!.text).toBe('Móc vào chuông');
  expect(says(binh).sign).toBeUndefined();
  expect(words(says(binh))).toContain('An đang cầm móc');
  expect(cmd(an, { c: 'tie', to: { k: 'item', id: game.active.find((o) => o.def.id === 'bell')!.items[0], at: v3(0, 0.23, 0) } })).toEqual([]);
  wait(10);
  const up = says(binh).sign!;
  expect(up.text).toBe('Lên ghế này');
  const mast = [...binh.m.cons.values()].find((c) => c.parts.some((x) => x.kind === 'winch'))!;
  go(binh, up.p.x, up.p.z, up.p.y);
  expect(cmd(binh, { c: 'use', con: mast.id, part: mast.parts.find((x) => x.kind === 'seat')!.id })).toEqual([]);
  binh.hold.ride = binh.m.cons.get(mast.id);
  wait(20);
  expect(words(says(binh))).toContain('Giữ Space để cuốn');
  expect(says(an).sign).toBeUndefined();
  expect(words(says(an))).toContain('Bình đang cuốn dây');
  h.game.world.dispose();
}, 30000);

test('two friends on the bench who both ask for the night do not sleep through the day after it', () => {
  const { h, w, an, binh, cmd } = pair('lamps');
  expect(cmd(an, { c: 'sleep', to: 'night' })).toEqual([]);
  const { time } = w;
  expect(cmd(binh, { c: 'sleep', to: 'night' })).toEqual(['Đêm vừa xuống xong.']);
  expect(w.time - time).toBeLessThan(5);
  expect(hourAt(w.time)).toBeCloseTo(19.5, 0);
  expect(cmd(binh, { c: 'sleep', to: 'day' })).toEqual([]);
  expect(hourAt(w.time)).toBeCloseTo(7, 0);
  h.game.world.dispose();
}, 30000);

test('a drawing goes away once a friend has built what it was for, but not one that is meant for something else', () => {
  const { h, w, an, binh } = pair('pho');
  const foot = { ...v3(21, 3, 36), plan: 'hillvan' as const };
  const hands = (m: Mirror): Hands => new Hands(m, { nodes: [] } as unknown as WorldView, w.terrain, {} as Eye, () => {});
  const none = { lead: null, foot: null, board: null };
  const [van, boat] = [presetPlan('hillvan'), presetPlan('boat')];
  const mine = hands(an.m);
  mine.setTool({ t: 'stamp', plan: van, name: van.name });
  expect(mine.asks({ ...none, foot }, 5)).toBe(false);
  expect(mine.asks({ ...none, foot }, 5)).toBe(false);
  expect(mine.startled(5)).toBe(false);
  expect(mine.asks(none, 6)).toBe(true);
  expect(mine.tool.t).toBe('none');
  expect(mine.asks(none, 6.1)).toBe(false);
  // The click for the drawing that comes a moment later does nothing.
  expect([6.1, 6.4, 6.6].map((t) => mine.startled(t))).toEqual([true, true, false]);
  // Nor does M, which was to buy what the drawing lacked, open the map.
  mine.tip = null;
  expect([6.1, 6.4, 6.6].map((t) => mine.buys(t))).toEqual(['late', 'late', null]);
  mine.tip = { title: van.name, lines: [], keys: [], short: { wood: 3 } };
  expect(mine.buys(9)).toEqual({ wood: 3 });
  mine.setTool({ t: 'part', kind: 'wood' });
  expect(mine.startled(6.2)).toBe(false);
  const other = hands(binh.m);
  other.setTool({ t: 'stamp', plan: boat, name: boat.name });
  other.asks({ ...none, foot }, 5);
  expect(other.asks(none, 6)).toBe(false);
  expect(other.tool.t).toBe('stamp');
  h.game.world.dispose();
}, 30000);

/** A narrow bridge, and the pier that it needs for two with a crate, where they are told to put it. */
function narrow({ an, binh, wait, cmd, go, says }: ReturnType<typeof pair>): void {
  go(an, -34, 40);
  for (const [kind, x0, x1] of [['foundation', -67, -67], ['foundation', -54, -54], ['wood', -66, -55]] as const) expect(cmd(an, { c: 'row', kind, con: 0, x: x0, y: 5, z: 79, dir: 2, yaw: 0, paint: 0, to: { x: x1, y: 5, z: 80 } })).toEqual([]);
  // Looking for the weakest place takes a few pictures.
  for (let k = 0; k < 200 && ![an, binh].every((who) => says(who).sign!.text === 'Chống móng ở đây'); k++) wait(1);
  const { text, p: weak } = says(an).sign!;
  expect(text).toBe('Chống móng ở đây');
  expect(words(says(binh))).toContain('Hai đậu với một thùng sắt nặng lắm');
  const con = [...an.m.cons.values()].find((c) => c.anchored && c.parts.some((q) => Math.hypot(partPose(c, q).p.x - weak.x, partPose(c, q).p.z - weak.z) < 0.3))!;
  const deck = con.parts.find((q) => Math.hypot(partPose(con, q).p.x - weak.x, partPose(con, q).p.z - weak.z) < 0.3)!;
  expect(cmd(an, { c: 'place', kind: 'foundation', con: con.id, x: deck.x, y: deck.y - 1, z: deck.z, dir: 2, yaw: 0, paint: 0, on: deck.id })).toEqual([]);
}

test('heavy for two: each has a place at the crate, both go the same way, and nobody needs a truck', () => {
  const h = pair('heavy');
  const { w, game, an, binh, wait, cmd, go, says } = h;
  const two = [an, binh];
  narrow(h);
  go(an, -70, 33);
  go(binh, -71, 35);
  const seen: string[][] = [[], []];
  let slips = 0;
  let held = 0;
  for (let k = 0; k < 60 * 100 && !game.done.includes('heavy'); k++) {
    const aids = two.map(says);
    two.forEach((who, i) => {
      const { sign, line } = aids[i];
      const { input, body, haul } = who.bean;
      const p = body.translation();
      const text = sign?.text ?? line.flat().join('');
      if (seen[i].at(-1) !== text) seen[i].push(text);
      const far = sign ? Math.hypot(sign.p.x - p.x, sign.p.z - p.z) : 0;
      const goes = !!sign && !/^(Chỗ|Đặt)/.test(text) && far > (haul ? 0.1 : /^(Quay|Đi tới)/.test(text) ? 1.6 : 0.35);
      Object.assign(input, { mx: goes ? (sign.p.x - p.x) / far : 0, mz: goes ? (sign.p.z - p.z) / far : 0 });
    });
    if (k % 20 === 10) {
      const i = (k / 20) & 1;
      const who = two[i];
      const item = who.m.town!.orders[0]?.items.map((id) => ({ id, d: Math.hypot(who.m.items.get(id)!.track.p.x - who.bean.body.translation().x, who.m.items.get(id)!.track.p.z - who.bean.body.translation().z) })).sort((a, b) => a.d - b.d)[0];
      const text = aids[i].sign?.text ?? '';
      const at = aids[i].sign?.p;
      if (/^(Đứng|Nắm)/.test(text) && item && at && Math.hypot(at.x - who.bean.body.translation().x, at.z - who.bean.body.translation().z) < 0.5) expect(cmd(who, { c: 'haul', item: item.id })).toEqual([]);
      else if (/^Đặt/.test(text)) expect(cmd(who, { c: 'drop' })).toEqual([]);
    } else wait(1);
    const now = two.filter((t) => t.bean.haul).length;
    if (now < held && !aids.some((a) => a.sign?.text.startsWith('Đặt'))) slips++;
    held = now;
  }
  expect(game.done, seen.map((s) => s.join(' | ')).join(' / ')).toContain('heavy');
  expect(slips).toBe(0);
  for (const s of seen) expect(s).toContain('Cùng đi tới đây');
  expect([...w.constructs.values()].filter((c) => c.live && c.parts.some((q) => q.kind === 'clamp'))).toEqual([]);
}, 60000);

test('heavy for two: whoever has taken a crate each is brought together at one of them', () => {
  const h = pair('heavy');
  const { an, binh, wait, cmd, go, says, game } = h;
  const two = [an, binh];
  narrow(h);
  const crates = an.m.town!.orders[0].items;
  // A place by one crate is never so near to the other one that somebody would take that.
  for (let a = 0; a < 16; a++) for (const who of two) {
    const c = an.m.items.get(crates[a % 2])!.track.p;
    go(who, c.x + Math.sin((a / 16) * 2 * Math.PI) * 2.5, c.z + Math.cos((a / 16) * 2 * Math.PI) * 2.5);
    const { sign } = says(who);
    if (sign?.text !== 'Đứng đây khiêng') continue;
    const [near, far] = crates.map((id) => an.m.items.get(id)!.track.p).map((p) => Math.hypot(p.x - sign.p.x, p.z - sign.p.z)).sort((x, y) => x - y);
    expect(near, `from ${a}`).toBeCloseTo(0.95, 2);
    expect(far - near, `from ${a}`).toBeGreaterThan(0.15);
  }
  crates.forEach((item, i) => {
    const { x, z } = an.m.items.get(item)!.track.p;
    go(two[i], x + (i ? 0.7 : -0.7) * Math.sign(x - an.m.items.get(crates[1 - i])!.track.p.x || 1), z + 0.7);
    expect(cmd(two[i], { c: 'haul', item })).toEqual([]);
  });
  wait(10);
  expect(two.every((who) => who.bean.haul)).toBe(true);
  const signs = two.map((who) => says(who).sign!.text);
  expect(signs.filter((t) => t.startsWith('Chỗ của '))).toHaveLength(1);
  const goer = two[signs.indexOf('Nắm vào đây')];
  const stays = two.find((who) => who !== goer)!;
  expect(words(says(goer))).toMatch(/^Mỗi người một thùng thì không ai nhấc nổi\. Bấm E buông ra/);
  expect(cmd(goer, { c: 'drop' })).toEqual([]);
  const { sign } = says(goer);
  expect(sign!.text).toBe('Nắm vào đây');
  go(goer, sign!.p.x, sign!.p.z);
  expect(cmd(goer, { c: 'haul', item: stays.bean.haul!.id })).toEqual([]);
  wait(10);
  for (const who of two) expect(says(who).sign!.text).toBe('Cùng đi tới đây');
  game.world.dispose();
}, 30000);

test('cart for two: a friend before the seat is not lifted by whoever has been sent to it', () => {
  const { game, w, an, binh, cmd, go, wait } = pair('cart');
  go(an, -60, 44);
  expect(cmd(an, { c: 'stamp', plan: presetPlan('cart'), x: -130, y: 6, z: 88, yaw: 0 })).toEqual([]);
  wait(90);
  const { m } = an;
  const con = [...m.cons.values()].find((c) => !c.anchored && c.parts.some((p) => p.kind === 'seat'))!;
  const { p: seat } = partPose(con, con.parts.find((p) => p.kind === 'seat')!);
  /** What E is for with the reticle on that place. */
  const meant = (to: Vec, asked: boolean): string => {
    const reach = new Reach(m, w.terrain, () => []);
    reach.board = asked ? { con: con.id, load: new Set() } : null;
    const me = m.players.get(m.you)!;
    const a = Math.atan2(me.track.p.x - to.x, me.track.p.z - to.z);
    me.faceNow = a + Math.PI;
    const pos = v3(me.track.p.x + Math.sin(a) * 3.4, me.track.p.y + 1.4, me.track.p.z + Math.cos(a) * 3.4);
    const dir = norm(sub(to, pos));
    const hit = reach.find(pick(m, w.terrain, [], pos, dir, { from: 3, max: 12, things: true, beans: true }), 'use', { pos, dir, yaw: a + Math.PI });
    return hit?.t === 'part' && hit.con === con ? 'the machine' : hit?.t ?? 'nothing';
  };
  const tally = { barred: 0, asked: 0, turned: 0 };
  for (let k = 0; k < 16; k++) {
    const [x, z] = [Math.sin((k / 16) * 2 * Math.PI), Math.cos((k / 16) * 2 * Math.PI)];
    go(binh, seat.x + x * 1.1, seat.z + z * 1.1, seat.y + 0.6);
    go(an, seat.x + x * 1.9, seat.z + z * 1.9, seat.y + 0.6);
    const friend = m.players.get(binh.id)!.track.p;
    if (meant(friend, false) !== 'bean') continue;
    tally.barred++;
    if (meant(friend, true) === 'the machine') tally.asked++;
    // With the seat behind one's back it is the friend who is meant.
    go(an, seat.x + x * 0.4, seat.z + z * 0.4, seat.y + 1);
    if (meant(m.players.get(binh.id)!.track.p, true) === 'bean') tally.turned++;
  }
  expect(tally.barred).toBeGreaterThan(8);
  expect(tally.asked).toBe(tally.barred);
  expect(tally.turned).toBeGreaterThan(5);
  game.world.dispose();
}, 30000);

test('stove for two: whoever is sent to it with a friend in the way opens it, and lifts nobody', () => {
  const { game, w, an, binh, cmd, go } = pair('cart');
  go(an, -60, 44);
  expect(cmd(an, { c: 'place', kind: 'stove', con: 0, x: -130, y: 6, z: 88, dir: 2, yaw: 0, paint: 0 })).toEqual([]);
  const { m } = an;
  const con = [...m.cons.values()].find((c) => c.parts.some((p) => p.kind === 'stove'))!;
  const { p: stove } = partPose(con, con.parts[0]);
  /** What E is for with the reticle on that place, and the sign there or nowhere. */
  const meant = (to: Vec, sign: Vec | null, other = false): string => {
    const reach = new Reach(m, w.terrain, () => []);
    reach.sign = sign;
    const me = m.players.get(m.you)!;
    const a = Math.atan2(me.track.p.x - to.x, me.track.p.z - to.z);
    me.faceNow = a + Math.PI;
    const pos = v3(me.track.p.x + Math.sin(a) * 3.4, me.track.p.y + 1.4, me.track.p.z + Math.cos(a) * 3.4);
    const dir = norm(sub(to, pos));
    const find = () => reach.find(pick(m, w.terrain, [], pos, dir, { from: 3, max: 7.4, things: true, beans: true, items: true }), 'use', { pos, dir, yaw: a + Math.PI });
    const first = find();
    if (other) reach.next(a + Math.PI);
    const hit = other ? find() : first;
    return hit?.t === 'part' ? hit.part.kind : hit?.t ?? 'nothing';
  };
  const over = v3(stove.x, stove.y + HIGH, stove.z);
  const tally = { barred: 0, asked: 0, other: 0, elsewhere: 0 };
  for (let k = 0; k < 16; k++) {
    for (const far of [1.9, 2.4, 2.9]) {
      const [x, z] = [Math.sin((k / 16) * 2 * Math.PI), Math.cos((k / 16) * 2 * Math.PI)];
      go(binh, stove.x + x * (far - 1.1), stove.z + z * (far - 1.1));
      go(an, stove.x + x * far, stove.z + z * far);
      const friend = m.players.get(binh.id)!.track.p;
      if (meant(friend, null) !== 'bean') continue;
      tally.barred++;
      if (meant(friend, over) === 'stove') tally.asked++;
      // R still picks them up.
      if (meant(friend, over, true) === 'bean') tally.other++;
      // A sign over something else, or over the friend, leaves them theirs.
      if (meant(friend, v3(friend.x, friend.y + 2, friend.z)) === 'bean') tally.elsewhere++;
    }
  }
  expect(tally.barred).toBeGreaterThan(30);
  expect(tally).toEqual({ barred: tally.barred, asked: tally.barred, other: tally.barred, elsewhere: tally.barred });
  game.world.dispose();
}, 30000);
