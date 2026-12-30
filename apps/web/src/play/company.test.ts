import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror, type Peer } from '@starlight/net';
import { hourAt, MAT_IDS, presetPlan, STORY, v3, type Command } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partPose } from '../view/machines';
import type { WorldView } from '../view/world';
import { aboutMachine } from './about';
import type { Aid } from './bridge';
import type { Eye } from './camera';
import { Carting, type Hold } from './carting';
import { Hands } from './hands';
import { hoisting } from './hoisting';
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
  expect(words(soon)).toContain('Mới xếp 2/3 nồi, còn 1 ở gần đây');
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
  const along = says(binh);
  expect(along.sign!.text).toBe('Đi cùng An');
  go(binh, along.sign!.p.x, along.sign!.p.z, along.sign!.p.y + 0.6);
  wait(40);
  const on = says(binh);
  expect(on.sign).toBeUndefined();
  expect(words(on)).toContain('An lái, bạn đi cùng');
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
  mine.setTool({ t: 'part', kind: 'wood' });
  expect(mine.startled(6.2)).toBe(false);
  const other = hands(binh.m);
  other.setTool({ t: 'stamp', plan: boat, name: boat.name });
  other.asks({ ...none, foot }, 5);
  expect(other.asks(none, 6)).toBe(false);
  expect(other.tool.t).toBe('stamp');
  h.game.world.dispose();
}, 30000);
