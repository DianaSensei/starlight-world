import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror, type Peer } from '@starlight/net';
import { bedSlot, DIRS, dist, MAT_IDS, norm, presetPlan, STORY, sub, v3, type Command, type Part, type Vec } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partPose } from '../view/machines';
import { Widening, type Aid } from './bridge';
import { Carting, type Hold } from './carting';
import { handy, Reach } from './reach';

beforeAll(() => RAPIER.init());

/** A town where the third order has just been taken, with a floor of three rows over the canal on two feet, or as many as from `z0` to `z1`, and its page. */
function town(z0 = 78, z1 = 80) {
  const h = new Host(RAPIER, 3, true);
  const { game } = h;
  const w = game.world;
  game.done = STORY.slice(0, 2).map((s) => s.id);
  for (const k of MAT_IDS) game.bag[k] = 300;
  const m = new Mirror();
  const me = h.join((s) => m.take(s), 'Đậu', 1) as Peer;
  const bean = w.players.get(me.id)!;
  const wait = (n = 20, each?: () => boolean): boolean => {
    for (let i = 0; i < n; i++) {
      h.step();
      m.frame(1 / 60, 1 / 60);
      if (each?.()) return true;
    }
    return false;
  };
  const cmd = (c: Command): void => {
    game.notes = [];
    h.receive(me.id, { t: 'cmd', cmd: c });
    expect(game.notes.filter((n) => n.kind === 'bad').map((n) => `${c.c}: ${n.text}`)).toEqual([]);
    wait(4);
  };
  const go = (x: number, z: number): void => {
    const y = w.terrain.ground(x, 9, z) + 0.8;
    bean.body.setTranslation({ x, y, z }, true);
    // What it holds comes along.
    if (bean.carry) w.itemBody(bean.carry)!.setTranslation({ x, y: y + 1, z }, true);
    wait();
  };
  /** Blocks in the grid of the world, joined to what stands there. */
  const row = (kind: 'foundation' | 'wood', x0: number, x1: number, z0: number, z1: number): void => cmd({ c: 'row', kind, con: 0, x: x0, y: 5, z: z0, dir: 2, yaw: 0, paint: 0, to: { x: x1, y: 5, z: z1 } });
  go(-34, 40);
  row('foundation', -67, -67, z0, z1);
  row('foundation', -54, -54, z0, z1);
  row('wood', -66, -55, z0, z1);
  return { h, w, m, me, bean, wait, cmd, go, row };
}

test('a floor is widened from the bank of the player, away from the lanterns, until eight rows lie there', () => {
  const { m, cmd, go } = town();
  const wide = new Widening();
  const at = (): Vec => m.players.get(m.you)!.track.p;
  const here = wide.find(m, 8, at());
  expect(here).toMatchObject({ rows: 3, missing: 60 });
  expect(here.lead!.from.x).toBe(-32.75);
  expect(here.lead!.to.x).toBe(-27.25);
  go(-24, 40);
  const there = wide.find(m, 8, at());
  expect(there.lead!.from.x).toBe(-27.25);
  expect(there.lead!.to.x).toBe(-32.75);
  // All of it on one side, and not on into the stone lanterns.
  expect(Math.abs(there.lead!.from.z - there.lead!.to.z)).toBe(2);
  expect(Math.abs(there.z - 40)).toBeLessThan(1.6);
  const { con, on, face, from, to } = there.lead!;
  const p = m.cons.get(con)!.byId.get(on)!;
  const v = DIRS[face];
  const cell = { x: p.x + v.x, y: p.y, z: p.z + v.z };
  cmd({ c: 'row', kind: 'wood', con, ...cell, dir: 2, yaw: 0, paint: 0, on, to: { x: cell.x + (to.x - from.x) * 2, y: cell.y, z: cell.z + (to.z - from.z) * 2 } });
  expect(wide.find(m, 8, at())).toMatchObject({ rows: 8, missing: 0, z: there.z });
});

test('with room on both sides of a narrow floor the label does not change sides with every step', () => {
  const { m } = town(80, 80);
  const wide = new Widening();
  const at = (z: number): number => wide.find(m, 8, v3(-24, 3, z)).lead!.from.z;
  expect(at(39.6)).toBe(39.75);
  expect([40.4, 40.8, 40.2, 40.9].map(at)).toEqual([39.75, 39.75, 39.75, 39.75]);
});

test('whoever only does what the signs say has the third order delivered', () => {
  const { h, w, m, me, bean, wait, cmd, go } = town();
  const { game } = h;
  go(-4, 38);
  cmd({ c: 'accept', id: 'cart' });
  wait(60);
  const carting = new Carting(w.terrain);
  const hold: Hold = { tool: { t: 'none' }, pulls: false };
  let now = 0;
  const next = (): Aid | null => {
    let aid: Aid | null = null;
    // Some answers take a few pictures.
    for (let i = 0; i < 40; i++) aid = carting.next(m, m.town!.orders.find((o) => o.id === 'cart')?.items ?? [], (now += 0.05), { me: m.players.get(m.you)!.track.p, key: () => 'Q', touch: false }, hold);
    return aid;
  };
  const did: string[] = [];
  let floor = 0;
  let entry = 0;
  for (let step = 0; step < 60 && !game.done.includes('cart'); step++) {
    const aid = next()!;
    const { sign, lead } = aid;
    expect(sign, aid.line.flat().join('')).toBeDefined();
    const { text, p } = sign!;
    if (did.at(-1) !== text) did.push(text);
    const cart = [...m.cons.values()].find((c) => !c.anchored && c.parts.some((x) => x.kind === 'motor'));
    if (lead) {
      floor = lead.con;
      go(lead.from.x + (lead.from.x > -30 ? 3 : -3), lead.from.z);
      const on = m.cons.get(lead.con)!.byId.get(lead.on)!;
      const v = DIRS[lead.face];
      const cell = { x: on.x + v.x, y: on.y, z: on.z + v.z };
      cmd({ c: 'row', kind: 'wood', con: lead.con, ...cell, dir: 2, yaw: 0, paint: 0, on: lead.on, to: { x: cell.x + (lead.to.x - lead.from.x) * 2, y: cell.y, z: cell.z + (lead.to.z - lead.from.z) * 2 } });
    } else if (text === 'Chống móng ở đây') {
      const con = m.cons.get(floor)!;
      const deck = con.parts.reduce((a, b) => (gap(con, a, p) < gap(con, b, p) ? a : b));
      go(-25.5, p.z);
      cmd({ c: 'place', kind: 'foundation', con: con.id, x: deck.x, y: deck.y - 1, z: deck.z, dir: 2, yaw: 0, paint: 0, on: deck.id });
    } else if (text === 'Ráp xe ở đây') {
      go(p.x + 5, p.z);
      cmd({ c: 'stamp', plan: presetPlan('cart'), x: Math.floor(p.x * 2), y: 6, z: Math.floor(p.z * 2), yaw: 0 });
      wait(30);
    } else if (text === 'Ôm thùng này') {
      go(p.x + 1, p.z);
      cmd({ c: 'grab', item: [...m.items.values()].reduce((a, b) => (Math.hypot(a.track.p.x - p.x, a.track.p.z - p.z) < Math.hypot(b.track.p.x - p.x, b.track.p.z - p.z) ? a : b)).id });
      wait(30);
      expect(bean.carry).toBeGreaterThan(0);
    } else if (text === 'Đặt lên xe') {
      // From behind, where there is room between the wheels.
      go(p.x - 2.4, p.z);
      const { g } = cart!.parts.find((x) => x.kind === 'wood')!;
      const body = cart!.bodies.get(g)!;
      const goods = [...m.items.values()].filter((i) => i.id !== bean.carry).map((i) => ({ p: i.track.p, r: 0.21 }));
      const slot = bedSlot(cart!.parts, g, body, goods, p, m.players.get(me.id)!.track.p, 0.21)!;
      cmd({ c: 'drop', at: slot.at, yaw: slot.yaw });
      wait(30);
      // Once more, by somebody who is in a hurry: that must not start it all over again.
      cmd({ c: 'drop', at: v3(slot.at.x + 0.4, slot.at.y, slot.at.z), yaw: slot.yaw });
      wait(50);
      expect(bean.carry).toBe(0);
    } else if (text === 'Lên lái') {
      expect(cart!.parts.length).toBeGreaterThan(40);
      // The goods lie between the eyes and the seat. From wherever that can be reached, E means the seat.
      const { board } = next()!;
      expect(board!.load.size).toBe(8);
      const seat = v3(p.x, p.y - 1.3, p.z);
      const meant = (asked: typeof board | null): string[] => {
        const reach = new Reach(m, w.terrain, () => []);
        reach.board = asked ?? null;
        const out: string[] = [];
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * 2 * Math.PI;
          go(p.x + Math.sin(a) * 1.7, p.z + Math.cos(a) * 1.7);
          const at = m.players.get(me.id)!.track.p;
          const pos = v3(at.x + Math.sin(a) * 2, at.y + 1.5, at.z + Math.cos(a) * 2);
          const eye = { pos, dir: norm(sub(seat, pos)), yaw: a + Math.PI };
          const id = [...board!.load].sort((x, y) => dist(m.items.get(x)!.track.p, seat) - dist(m.items.get(y)!.track.p, seat))[0];
          const hit = reach.find({ t: 'item', d: 2, at: m.items.get(id)!.track.p, id }, 'use', eye);
          out.push(hit?.t === 'part' ? hit.part.kind : hit?.t ?? '');
        }
        return out;
      };
      expect(new Set(meant(null))).toEqual(new Set(['item']));
      expect(new Set(meant(board))).toEqual(new Set(['seat']));
      // The far end of the cart is too long a way from the seat for the arms. There its nearest side does it.
      const own = cart!.parts.filter((x) => x.kind !== 'seat').map((x) => partPose(cart!, x).p);
      const [x0, x1, z0, z1] = [Math.min(...own.map((q) => q.x)), Math.max(...own.map((q) => q.x)), Math.min(...own.map((q) => q.z)), Math.max(...own.map((q) => q.z))];
      // Clear of the wheels, or the cart is pushed off its way.
      const ROOM = 1.1;
      const round = (asked: typeof board | null): string[] => {
        const reach = new Reach(m, w.terrain, () => []);
        reach.board = asked ?? null;
        const out: string[] = [];
        for (let i = 0; i < 28; i++) {
          const k = (i % 7) / 6;
          const [x, z] = [[x0 + (x1 - x0) * k, z0 - ROOM], [x0 + (x1 - x0) * k, z1 + ROOM], [x0 - ROOM, z0 + (z1 - z0) * k], [x1 + ROOM, z0 + (z1 - z0) * k]][Math.floor(i / 7)];
          go(x, z);
          const at = m.players.get(me.id)!.track.p;
          const flat = Math.hypot(seat.x - at.x, seat.z - at.z);
          const pos = v3(at.x - ((seat.x - at.x) / flat) * 2.5, at.y + 1.5, at.z - ((seat.z - at.z) / flat) * 2.5);
          const eye = { pos, dir: norm(sub(seat, pos)), yaw: Math.atan2(seat.x - at.x, seat.z - at.z) };
          const id = [...board!.load].sort((a, b) => dist(m.items.get(a)!.track.p, at) - dist(m.items.get(b)!.track.p, at))[0];
          const hit = reach.find({ t: 'item', d: 2, at: m.items.get(id)!.track.p, id }, 'use', eye);
          out.push(hit?.t === 'part' && hit.con.id === cart!.id && (hit.part.kind === 'seat' || !handy(hit.part)) ? 'seat' : `${hit?.t} at ${x.toFixed(1)} ${z.toFixed(1)}`);
        }
        return out;
      };
      expect(round(null).filter((k) => k.startsWith('item')).length).toBeGreaterThan(20);
      expect(new Set(round(board))).toEqual(new Set(['seat']));
      go(p.x + 1.6, p.z);
      cmd({ c: 'use', con: cart!.id, part: cart!.parts.find((x) => x.kind === 'seat')!.id });
      hold.ride = m.cons.get(bean.seat!.c);
      let to: Aid['sign'] | undefined = sign;
      let near = false;
      expect(wait(3600, () => {
        const c = m.cons.get(hold.ride!.id)!;
        const seat = partPose(c, c.parts.find((x) => x.kind === 'seat')!);
        if (w.tick % 10 === 0) {
          const a = next();
          if (a?.sign && did.at(-1) !== a.sign.text) did.push(a.sign.text);
          if (a?.sign?.text === 'Vào cầu ở đây') entry = a.sign.p.z;
          to = a?.sign;
        }
        const goal = to?.p ?? v3(-2, 3, 40);
        const q = c.bodies.get(c.parts[0].g)!.q;
        const ahead = Math.atan2(1 - 2 * (q.y * q.y + q.z * q.z), 2 * (q.x * q.z - q.w * q.y));
        const off = Math.atan2(goal.x - seat.p.x, goal.z - seat.p.z) - ahead;
        // Once there it is held still, also when it rolls on a little.
        near ||= !to && Math.hypot(goal.x - seat.p.x, goal.z - seat.p.z) < 1.5;
        bean.input.drive = { fwd: near || w.speedOf(c.id) > (seat.p.x < -48 ? 7 : 3.5) ? 0 : 1, turn: near ? 0 : Math.max(-1, Math.min(1, -Math.atan2(Math.sin(off), Math.cos(off)) * 2)), act: 0, down: 0 };
        expect(seat.p.y).toBeGreaterThan(2.5);
        return game.done.includes('cart');
      })).toBe(true);
    } else throw new Error(`no idea what to do at ${text}`);
  }
  expect(did.filter((t, i) => did.indexOf(t) === i)).toEqual(['Nới cầu từ đây', 'Chống móng ở đây', 'Ráp xe ở đây', 'Ôm thùng này', 'Đặt lên xe', 'Lên lái', 'Vào cầu ở đây', 'Đi thẳng tới đây']);
  // The way across is still whole, and that is where the cart was sent.
  const way = new Widening().find(m, 8, v3(-24, 3, 40));
  expect(way.missing).toBe(0);
  expect(entry).toBeCloseTo(way.z);
}, 60000);

test('nobody is told to press the key that puts away what they hold', () => {
  const { w, m } = town();
  const say = (held?: 'wood'): string => new Carting(w.terrain).next(m, [], 1, { me: v3(-24, 3, 40), key: () => '2', held, touch: false }, { tool: { t: 'none' }, pulls: false })!.line.flat().join('');
  expect(say()).toContain('Bấm 2 cầm khối gỗ. Ngắm nhãn vàng');
  expect(say('wood')).toContain('. Ngắm nhãn vàng');
  expect(say('wood')).not.toContain('Bấm');
});

test('a cart that fell into the canal is found again, also by whoever still sits in it', () => {
  const { w, m, bean, wait, cmd, go } = town();
  go(-66, 34);
  cmd({ c: 'stamp', plan: presetPlan('cart'), x: -140, y: 6, z: 78, yaw: 0 });
  wait(30);
  const cart = [...m.cons.values()].find((c) => !c.anchored && c.parts.some((x) => x.kind === 'motor'))!;
  const seat = cart.parts.find((x) => x.kind === 'seat')!;
  const p = partPose(cart, seat).p;
  go(p.x + 1.6, p.z);
  cmd({ c: 'use', con: cart.id, part: seat.id });
  expect(bean.seat).toBeTruthy();
  const from = v3(p.x, 0, p.z);
  for (const body of w.machines.get(cart.id)!.bodies.values()) {
    const at = body.translation();
    body.setTranslation(v3(at.x - from.x - 30, at.y - 2.6, at.z - from.z + 55), true);
  }
  wait(60);
  const say = (ride?: Hold['ride']): string => {
    const aid = new Carting(w.terrain).next(m, [], 1, { me: v3(-24, 3, 40), key: () => 'Q', touch: false }, { tool: { t: 'none' }, pulls: false, ride })!;
    return `${aid.sign?.text}: ${aid.line.flat().join('')}`;
  };
  expect(say(m.cons.get(cart.id))).toMatch(/^Xe ở dưới này: .*Bấm E xuống xe, nhìn vào xe rồi bấm B/);
});

const gap = (c: Parameters<typeof partPose>[0], q: Part, p: Vec): number => {
  const at = partPose(c, q).p;
  return Math.hypot(at.x - p.x, at.z - p.z) + (q.kind === 'foundation' ? 99 : 0);
};
