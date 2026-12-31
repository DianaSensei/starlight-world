import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror, type Peer } from '@starlight/net';
import { bedSlot, hourAt, MAT_IDS, norm, presetPlan, rotate, STORY, sub, turbineWatts, v3, windOutlook, ZONES, type Command, type Part, type Vec } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partPose } from '../view/machines';
import { signAt, type Aid } from './bridge';
import { Carting, type Hold } from './carting';
import { hoisting } from './hoisting';
import { lighting } from './lighting';
import { powering } from './powering';
import { Reach } from './reach';
import { homeward, onward, TRIPS } from './trips';

beforeAll(() => RAPIER.init());

/** A town where all is done that comes before that order, and the order has just been taken. */
function town(id: string) {
  const h = new Host(RAPIER, 3, true);
  const { game } = h;
  const w = game.world;
  const i = STORY.findIndex((s) => s.id === id);
  game.done = STORY.slice(0, i).map((s) => s.id);
  game.level = STORY[i].level;
  for (const k of MAT_IDS) game.bag[k] = 300;
  const m = new Mirror();
  const me = h.join((s) => m.take(s), 'Đậu', 1) as Peer;
  const bean = w.players.get(me.id)!;
  const wait = (n = 20, each?: () => boolean): boolean => {
    for (let k = 0; k < n; k++) {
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
  const go = (x: number, z: number, up = 9): void => {
    const y = w.terrain.ground(x, up, z) + 0.8;
    bean.body.setTranslation({ x, y, z }, true);
    if (bean.carry) w.itemBody(bean.carry)!.setTranslation({ x, y: y + 1, z }, true);
    wait();
  };
  go(-4, 38);
  cmd({ c: 'accept', id });
  wait(60);
  return { h, w, m, me, bean, game, wait, cmd, go };
}

/** A bridge so many rows wide, on a foot at either end. */
function bridge(cmd: (c: Command) => void, go: (x: number, z: number) => void, rows: number): void {
  go(-34, 40);
  const row = (kind: 'foundation' | 'wood', x0: number, x1: number): void => cmd({ c: 'row', kind, con: 0, x: x0, y: 5, z: 77, dir: 2, yaw: 0, paint: 0, to: { x: x1, y: 5, z: 76 + rows } });
  row('foundation', -67, -67);
  row('foundation', -54, -54);
  row('foundation', -60, -60);
  row('wood', -66, -61);
  row('wood', -59, -55);
}

/** Somebody who only does what the signs say, from an order just taken until it is done. `parked`: the cart of an order before still stands there. Returns the signs in turn. */
function follow(id: string, idle = 0, parked = false): { signs: string[]; temps: number[]; whole: boolean } {
  const trip = TRIPS.find((t) => t.order === id)!;
  const { m, w, me, bean, game, wait, cmd, go } = town(id);
  if (trip.rows) bridge(cmd, go, trip.rows);
  wait(idle * 60);
  if (parked) cmd({ c: 'stamp', plan: presetPlan('cart'), x: -8, y: 6, z: 80, yaw: 0 });
  if (id === 'eggs') {
    // What the order for wind has left up there.
    go(27, -61, 40);
    cmd({ c: 'stamp', plan: presetPlan('windmill'), x: 48, y: 47, z: -128, yaw: 0 });
  }
  const old = [...m.cons.values()].find((c) => parked && c.parts.some((x) => x.kind === 'seat'))?.id;
  wait(30);
  const near = <T,>(l: readonly T[], at: (x: T) => Vec, p: Vec): T => l.reduce((a, b) => (Math.hypot(at(a).x - p.x, at(a).z - p.z) <= Math.hypot(at(b).x - p.x, at(b).z - p.z) ? a : b));
  const guide = new Carting(w.terrain, trip);
  const hold: Hold = { tool: { t: 'none' }, pulls: false };
  let now = 0;
  const next = (dt = 0.3): Aid | null => guide.next(m, m.town!.orders.find((o) => o.id === id)?.items ?? [], (now += dt), { me: m.players.get(m.you)!.track.p, key: () => 'Q', touch: false }, hold);
  const signs: string[] = [];
  const said = (a: Aid | null): void => void (a?.sign && signs.at(-1) !== a.sign.text && signs.push(a.sign.text));
  let temps: number[] = [];
  for (let step = 0; step < 40 && !game.done.includes(id); step++) {
    const aid = next()!;
    said(aid);
    expect(aid.sign, aid.line.flat().join('')).toBeDefined();
    const { text, p } = aid.sign!;
    const machine = [...m.cons.values()].find((c) => !c.anchored && c.id !== old && c.parts.some((x) => x.kind === 'seat'));
    if (/^Ráp/.test(text)) {
      go(...((trip.afloat ? [47, 48] : [p.x + (trip.rows ? 4 : -5), p.z]) as [number, number]));
      cmd({ c: 'stamp', plan: presetPlan(trip.plan), x: Math.floor(trip.yard.x * 2), y: Math.round(trip.yard.y * 2), z: Math.floor(trip.yard.z * 2), yaw: trip.yard.yaw ?? 0 });
      wait(90);
    } else if (/^Ôm/.test(text)) {
      go(p.x + 1, p.z);
      cmd({ c: 'grab', item: near([...m.items.values()], (x) => x.track.p, p).id });
      wait(30);
      expect(bean.carry).toBeGreaterThan(0);
    } else if (text === 'Cất vào thùng này') {
      const box = near(machine!.parts.filter((x) => x.kind === 'icebox'), (x) => partPose(machine!, x).p, p);
      go(p.x - 1.2, p.z);
      cmd({ c: 'use', con: machine!.id, part: box.id });
      wait(20);
      expect(bean.carry).toBe(0);
    } else if (/^Đặt lên/.test(text)) {
      const { g } = machine!.parts.find((x) => x.kind === 'wood')!;
      const at = p.y - 0.4;
      bean.body.setTranslation({ x: p.x, y: at + 0.6, z: p.z + 1 }, true);
      w.itemBody(bean.carry)!.setTranslation({ x: p.x, y: at + 1.6, z: p.z + 1 }, true);
      wait(20);
      const goods = [...m.items.values()].filter((x) => x.id !== bean.carry).map((x) => ({ p: x.track.p, r: 0.21 }));
      const slot = bedSlot(machine!.parts, g, machine!.bodies.get(g)!, goods, p, m.players.get(me.id)!.track.p, 0.21)!;
      cmd({ c: 'drop', at: slot.at, yaw: slot.yaw });
      // Over the rim of a boat it takes a moment longer.
      wait(150, () => !bean.carry);
      wait(20);
      expect(bean.carry).toBe(0);
    } else if (text === 'Lên lái') {
      if (trip.afloat) {
        // Whoever just walks there from the edge of the quay ends in the gap.
        go(49, 48);
        expect(next()!.line.flat().join('')).toContain('Nhảy lên thuyền, tới ghế lái bấm E');
      }
      const seat = machine!.parts.find((x) => x.kind === 'seat')!;
      const at = partPose(machine!, seat).p;
      if (trip.holds === 'box' && !trip.afloat) {
        // The boxes stand right beside the seat. Whoever is sent there does not take the goods out again.
        const reach = new Reach(m, w.terrain, () => []);
        const meant = new Set<string>();
        for (const board of [null, aid.board!]) {
          reach.board = board;
          meant.clear();
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * 2 * Math.PI;
            go(at.x + Math.sin(a) * 1.6, at.z + Math.cos(a) * 1.6, at.y + 4);
            const me = m.players.get(m.you)!.track.p;
            const eye = v3(me.x + Math.sin(a) * 2, me.y + 1.5, me.z + Math.cos(a) * 2);
            const box = near(machine!.parts.filter((x) => x.kind === 'icebox'), (x) => partPose(machine!, x).p, me);
            const hit = reach.find({ t: 'part', d: 2, at: partPose(machine!, box).p, con: machine!, part: box, face: 2 }, 'use', { pos: eye, dir: norm(sub(at, eye)), yaw: a + Math.PI });
            meant.add(hit?.t === 'part' ? hit.part.kind : hit?.t ?? '');
          }
          expect(meant.has(board ? 'seat' : 'icebox')).toBe(true);
        }
        expect([...meant]).toEqual(['seat']);
      }
      bean.body.setTranslation({ x: at.x, y: at.y + 1, z: at.z }, true);
      wait(10);
      cmd({ c: 'use', con: machine!.id, part: seat.id });
      hold.ride = m.cons.get(bean.seat!.c);
      let to = aid.sign;
      let told = '';
      const done = wait(60 * 90, () => {
        const c = (hold.ride = m.cons.get(hold.ride!.id)!);
        const { p: s, q } = partPose(c, c.parts.find((x) => x.kind === 'seat')!);
        if (w.tick % 10 === 0) {
          const a = next(1 / 6);
          said(a);
          // Over the canal the ring itself is the sign.
          told = a?.line.flat().join('') ?? '';
          to = a?.sign ?? (trip.rows ? signAt('Đỗ ở đây', ZONES.market.x - 1, 4, ZONES.market.z) : undefined);
          temps = [...w.items.values()].filter((x) => x.order).map((x) => x.temp);
        }
        bean.input.drive = { fwd: 0, turn: 0, act: 0, down: 0 };
        if (!to || to.text === 'Lên lái') return game.done.includes(id);
        if (to.text === 'Đảo Mây' || to.text === 'Hạ xuống đây') {
          expect(told).toContain(to.text === 'Đảo Mây' ? 'Giữ Space để bay lên' : 'Giữ C để hạ');
          bean.input.drive[to.text === 'Đảo Mây' ? 'act' : 'down'] = 1;
          return false;
        }
        if (to.text === 'Buông tay ra') return false;
        const nose = rotate(q, v3(0, 0, 1));
        const ahead = Math.atan2(nose.x, nose.z);
        const off = Math.atan2(Math.sin(Math.atan2(to.p.x - s.x, to.p.z - s.z) - ahead), Math.cos(Math.atan2(to.p.x - s.x, to.p.z - s.z) - ahead));
        const far = Math.hypot(to.p.x - s.x, to.p.z - s.z);
        const stop = (to.text === 'Đỗ ở đây' && far < 1.6) || (!!trip.aloft && Math.abs(off) > 0.5);
        const top = /^(Chạm|Kẹp)/.test(to.text) || to.text === 'Nhích tới đây' ? 1.5 : trip.rows && to.text !== 'Đỗ ở đây' ? 4 : to.text === 'Đỗ ở đây' ? Math.min(7, Math.max(trip.afloat ? 1 : 1.6, far * (trip.afloat ? 0.25 : 0.8))) : 7;
        bean.input.drive = { fwd: stop ? 0 : w.speedOf(c.id) > top ? (trip.aloft ? 0 : -0.3) : Math.abs(off) > 0.9 ? (trip.afloat ? 0 : 0.35) : 1, turn: stop && !trip.aloft ? 0 : Math.max(-1, Math.min(1, -off * 2.4)), act: 0, down: 0 };
        return game.done.includes(id);
      });
      const at2 = partPose(m.cons.get(machine!.id)!, seat).p;
      expect(done, `left at ${at2.x.toFixed(0)}, ${at2.y.toFixed(0)}, ${at2.z.toFixed(0)} by ${signs.at(-1)}`).toBe(true);
    } else throw new Error(`no idea what to do at ${text}`);
  }
  return { signs, temps, whole: game.done.includes(id) };
}

test('pho: whoever only follows the signs brings it up the hill hot, also after building for minutes', () => {
  // The cart of the order before has no box that keeps them hot.
  const { signs, temps, whole } = follow('pho', 150, true);
  expect(whole).toBe(true);
  expect(signs.filter((t, i) => signs.indexOf(t) === i)).toEqual(['Ráp xe ở đây', 'Ôm nồi này', 'Cất vào thùng này', 'Lên lái', 'Đi tới đây', 'Đỗ ở đây']);
  for (const t of temps) expect(t).toBeGreaterThan(70);
}, 60000);

test('boat: whoever only follows the signs lands crates and melons at the fishing village', () => {
  const { signs, whole } = follow('boat');
  expect(whole).toBe(true);
  expect(signs.filter((t, i) => signs.indexOf(t) === i)).toEqual(['Ráp thuyền ở đây', 'Ôm món này', 'Đặt lên thuyền', 'Lên lái', 'Đi tới đây', 'Đỗ ở đây']);
}, 60000);

test('cream: whoever only follows the signs lands it frozen at the quay of the fire island', () => {
  const { signs, temps, whole } = follow('cream', 60);
  expect(whole).toBe(true);
  expect(signs.filter((t, i) => signs.indexOf(t) === i)).toEqual(['Ráp thuyền ở đây', 'Ôm thùng kem này', 'Cất vào thùng này', 'Lên lái', 'Đi tới đây', 'Đỗ ở đây']);
  for (const t of temps) expect(t).toBeLessThan(-12);
}, 60000);

test('eggs: whoever only follows the signs flies them up to the island in the sky, and none breaks', () => {
  const { signs, whole } = follow('eggs');
  expect(whole).toBe(true);
  // Let go in time it may stop right over the ring, and nobody has to creep there.
  expect(signs.filter((t, i) => signs.indexOf(t) === i && t !== 'Nhích tới đây')).toEqual(['Ráp máy bay ở đây', 'Ôm giỏ trứng này', 'Cất vào thùng này', 'Lên lái', 'Đảo Mây', 'Bay tới đây', 'Buông tay ra', 'Hạ xuống đây']);
}, 60000);

test('heavy: whoever only follows the signs takes both irons in the clamps and over the bridge in one go', () => {
  const { signs, whole } = follow('heavy');
  expect(whole).toBe(true);
  expect(signs.filter((t, i) => signs.indexOf(t) === i)).toEqual(['Ráp xe ở đây', 'Lên lái', 'Chạm vào đây', 'Đi tới đây', 'Vào cầu ở đây', 'Đi thẳng tới đây']);
}, 60000);

test('heavy: with one of them held it points at the other one and at the clamp that is free, and lets go of it further on', () => {
  const { h, m, w, bean, cmd, go, wait } = town('heavy');
  bridge(cmd, go, 6);
  go(-73, 24);
  cmd({ c: 'stamp', plan: presetPlan('tug'), x: -155, y: 6, z: 44, yaw: 3 });
  const truck = [...m.cons.values()].find((c) => c.parts.some((p) => p.kind === 'clamp'))!;
  const guide = new Carting(w.terrain, TRIPS.find((t) => t.order === 'heavy')!);
  const [one, other] = m.town!.orders[0].items;
  const seat = truck.parts.find((p) => p.kind === 'seat')!;
  const s = partPose(truck, seat).p;
  bean.body.setTranslation({ x: s.x, y: s.y + 1, z: s.z }, true);
  wait(5);
  cmd({ c: 'use', con: truck.id, part: seat.id });
  // It looks along z, so what lies at the greater x is on its left.
  w.itemBody(one)!.setTranslation({ x: s.x + 0.5, y: 3.4, z: s.z + 2 }, true);
  w.itemBody(other)!.setTranslation({ x: s.x - 1, y: 3.3, z: s.z + 5 }, true);
  wait(40);
  expect(w.items.get(one)!.fixed).toBeTruthy();
  const say = (t: number): Aid => guide.next(m, [one, other], t, { me: s, key: () => 'Q', touch: false }, { tool: { t: 'none' }, pulls: false, ride: m.cons.get(truck.id) })!;
  expect(say(1).sign!.text).toBe('Kẹp nốt thùng này');
  expect(say(2).line.flat().join('')).toMatch(/^Giữ được 1\/2 thùng.*tay kẹp bên phải chạm/);
  w.itemBody(other)!.setTranslation({ x: s.x - 1, y: 3.3, z: s.z + 14 }, true);
  wait(30);
  expect(say(3).sign!.text).toBe('Đi tới đây');
  h.game.world.dispose();
}, 30000);

test('wind: the signs lead to a mast on the hill, and say how much is missing when it stands too low', () => {
  const { h, game, m, cmd, go, wait } = town('wind');
  const hold: Hold = { tool: { t: 'none' }, pulls: false };
  const say = (): Aid | null => powering(m, { me: m.players.get(m.you)!.track.p, key: () => 'Q', touch: false }, hold);
  const words = (): string => say()!.line.flat().join('');
  expect(say()!.sign!.text).toBe('Dựng tua-bin ở đây');
  // One on the square is of no use, and somebody has to say so.
  go(4, 44);
  cmd({ c: 'stamp', plan: presetPlan('windmill'), x: 16, y: 5, z: 88, yaw: 0 });
  wait(60);
  expect(words()).toMatch(/^Tua-bin phải ở trên đỉnh đồi/);
  go(27, -61, 40);
  cmd({ c: 'place', kind: 'foundation', con: 0, x: 60, y: 47, z: -124, dir: 2, yaw: 0, paint: 0 });
  const base = [...m.cons.values()].find((c) => c.anchored && c.parts.length === 1)!;
  cmd({ c: 'place', kind: 'turbine', con: base.id, on: base.parts[0].id, x: base.parts[0].x, y: base.parts[0].y + 1, z: base.parts[0].z, dir: 2, yaw: 0, paint: 0 });
  wait(60);
  const little = m.town!.orders[0].now!;
  expect(little).toBeLessThan(600);
  expect(words()).toMatch(`Mới được ${little} W, còn thiếu ${600 - little} W. Lên cao hơn`);
  const { sign } = say()!;
  expect(sign!.text).toBe(`${little}/600 W`);
  hold.tool = { t: 'stamp', name: 'Cột tua-bin', plan: presetPlan('windmill') } as Hold['tool'];
  expect(say()!.foot).toMatchObject({ plan: 'windmill' });
  hold.tool = { t: 'none' };
  cmd({ c: 'stamp', plan: presetPlan('windmill'), x: 48, y: 47, z: -128, yaw: 0 });
  wait(60);
  expect(words()).toMatch(/^Đủ \d+ W rồi/);
  wait(600, () => game.done.includes('wind'));
  expect(game.done).toContain('wind');
  expect(say()).toBeNull();
  h.game.world.dispose();
}, 30000);

test('wind: a lull asks for patience, not for another mast', () => {
  const { h, m, w, game, cmd, go, wait } = town('wind');
  const say = (): string => powering(m, { me: v3(), key: () => 'Q', touch: false }, { tool: { t: 'none' }, pulls: false })!.line.flat().join('');
  // A moment when four turbines at the top of the mast give too little.
  const top = [-1.5, -0.5, 0.5, 1.5].map((d) => v3(24.25, 28.25, -63.75 + d));
  const calm = { gale: 0 };
  const now = (t: number): number => top.reduce((s, p) => s + turbineWatts(p, t, calm), 0);
  let t = w.time;
  while (now(t) > 480 || now(t + 1) > 480) t += 0.5;
  expect(windOutlook(top, t, calm)).toBeGreaterThan(700);
  expect(windOutlook(top.slice(0, 1), t, calm)).toBeLessThan(600);
  w.wish = { season: 0, kind: 'clear' };
  go(27, -61, 40);
  cmd({ c: 'stamp', plan: presetPlan('windmill'), x: 48, y: 47, z: -128, yaw: 0 });
  w.time = t;
  wait(30);
  expect(hourAt(m.time)).toBeCloseTo(hourAt(t), 0);
  expect(m.town!.orders[0].now!).toBeLessThan(600);
  expect(say()).toMatch(/^Gió đang lặng nên mới được \d+ W\. Đợi một lát/);
  wait(60 * 45, () => game.done.includes('wind'));
  expect(game.done).toContain('wind');
  h.game.world.dispose();
}, 30000);

test('wind: solar panels that stand on their edge are not counted on', () => {
  const { h, m, w, cmd, go, wait } = town('wind');
  const say = (): string => powering(m, { me: v3(), key: () => 'Q', touch: false }, { tool: { t: 'none' }, pulls: false })!.line.flat().join('');
  w.wish = { season: 1, kind: 'clear' };
  go(27, -61, 40);
  cmd({ c: 'place', kind: 'foundation', con: 0, x: 60, y: 47, z: -124, dir: 2, yaw: 0, paint: 0 });
  const base = [...m.cons.values()].find((c) => c.anchored && c.parts.length === 1)!;
  const [on] = base.parts;
  cmd({ c: 'place', kind: 'foundation', con: base.id, on: on.id, x: on.x, y: on.y + 1, z: on.z, dir: 2, yaw: 0, paint: 0 });
  const upper = m.cons.get(base.id)!.parts.at(-1)!;
  cmd({ c: 'place', kind: 'turbine', con: base.id, on: upper.id, x: on.x, y: on.y + 2, z: on.z, dir: 2, yaw: 0, paint: 0 });
  for (const p of [on, upper]) for (const [dir, x, z] of [[0, 1, 0], [1, -1, 0], [4, 0, 1], [5, 0, -1]] as const) cmd({ c: 'place', kind: 'solar', con: base.id, on: p.id, x: p.x + x, y: p.y, z: p.z + z, dir, yaw: 0, paint: 0 });
  // At noon, when flat ones would give the most.
  while (Math.abs(hourAt(w.time) - 12) > 0.1) w.time += 1;
  wait(30);
  expect(m.cons.get(base.id)!.parts.filter((p) => p.kind === 'solar')).toHaveLength(8);
  expect(m.town!.orders[0].now!).toBeLessThan(600);
  expect(say()).toMatch(/^Mới được \d+ W, còn thiếu/);
  h.game.world.dispose();
}, 30000);

test('boat: one that was built on the square is to be taken apart, and one on the water counts before it', () => {
  const { h, w, m, cmd, go, wait } = town('boat');
  const trip = TRIPS.find((t) => t.order === 'boat')!;
  const carting = new Carting(w.terrain, trip);
  const hold: Hold = { tool: { t: 'none' }, pulls: false };
  let now = 0;
  const say = (): Aid => carting.next(m, m.town!.orders.find((o) => o.id === 'boat')!.items, (now += 1), { me: m.players.get(m.you)!.track.p, key: () => 'Q', touch: false }, hold)!;
  go(-4, 49);
  cmd({ c: 'stamp', plan: presetPlan('boat'), x: 0, y: 6, z: 98, yaw: 0 });
  wait(60);
  const [dry] = [...m.cons.values()].filter((c) => c.parts.some((p) => p.kind === 'float'));
  expect(say().sign!.text).toBe('Thuyền ở đây');
  expect(say().line.flat().join('')).toMatch(/^Thuyền nằm trên cạn.*Tháo cả máy.*dưới nước/);
  hold.ride = dry;
  expect(say().line.flat().join('')).toContain('Bấm E rời thuyền');
  hold.ride = undefined;
  go(48.6, 49);
  cmd({ c: 'stamp', plan: presetPlan('boat'), x: Math.floor(trip.yard.x * 2), y: 0, z: Math.floor(trip.yard.z * 2), yaw: 3 });
  wait(120);
  expect(m.cons.size).toBeGreaterThan(1);
  expect(say().sign!.text).toBe('Ôm món này');
  h.game.world.dispose();
}, 30000);

test('cream: another boat in the yard moves the sign along the quay, and an empty purse is told where parts come from', () => {
  const { h, w, m, game, cmd, go, wait } = town('cream');
  const guide = new Carting(w.terrain, TRIPS.find((t) => t.order === 'cream')!);
  let now = 0;
  const say = (): Aid => guide.next(m, m.town!.orders[0].items, (now += 1), { me: m.players.get(m.you)!.track.p, key: () => 'Q', touch: false }, { tool: { t: 'none' }, pulls: false })!;
  const first = say();
  expect(first.sign!.text).toBe('Ráp thuyền ở đây');
  expect(first.line.flat().join('')).toMatch(/^Kem để ngoài trời chừng một phút là chảy.*chọn Thuyền lạnh/);
  go(48.6, 49);
  cmd({ c: 'stamp', plan: presetPlan('boat'), x: 104, y: 0, z: 98, yaw: 3 });
  wait(60);
  expect(say().sign!.text).toBe('Ráp thuyền ở đây');
  expect(say().sign!.p.z - first.sign!.p.z).toBeGreaterThan(4);
  // There is room for the drawing at the second place, too.
  go(48.6, 54);
  const { x, z } = say().sign!.p;
  cmd({ c: 'stamp', plan: presetPlan('coldboat'), x: Math.floor(x * 2), y: 0, z: Math.floor(z * 2), yaw: 3 });
  wait(60);
  expect(say().sign!.text).toBe('Ôm thùng kem này');
  h.game.world.dispose();
  const poor = town('cream');
  for (const k of MAT_IDS) poor.game.bag[k] = 0;
  [poor.game.xu, poor.game.changed] = [500, true];
  poor.wait(30);
  const line = guide.next(poor.m, poor.m.town!.orders[0].items, 99, { me: v3(), key: () => 'Q', touch: false }, { tool: { t: 'none' }, pulls: false })!.line.flat().join('');
  expect(line).toMatch(/^Thuyền lạnh còn thiếu chừng 219 Xu\. Gắn .* lên thuyền cũ cũng được\. Tháo máy cũ.*Của bạn, Tháo cả máy/);
  expect(game.done).not.toContain('cream');
  poor.h.game.world.dispose();
}, 30000);

test('cream: with a crate still outside, on the boat or in the water beside it, the driver is not sent off', () => {
  const trip = TRIPS.find((t) => t.order === 'cream')!;
  const { h, m, w, bean, wait, cmd, go } = town('cream');
  const pal = h.join(() => {}, 'Bình', 2) as Peer;
  const other = w.players.get(pal.id)!;
  other.body.setTranslation({ x: 20, y: w.terrain.ground(20, 9, 60) + 1, z: 60 }, true);
  go(47, 48);
  cmd({ c: 'stamp', plan: presetPlan(trip.plan), x: Math.floor(trip.yard.x * 2), y: Math.round(trip.yard.y * 2), z: Math.floor(trip.yard.z * 2), yaw: trip.yard.yaw ?? 0 });
  wait(90);
  const boat = [...m.cons.values()].find((c) => !c.anchored && c.parts.some((x) => x.kind === 'seat'))!;
  const [first, second] = m.town!.orders.find((o) => o.id === 'cream')!.items;
  const boxes = boat.parts.filter((x) => x.kind === 'icebox');
  const at = (part: Part): Vec => partPose(m.cons.get(boat.id)!, part).p;
  bean.body.setTranslation({ x: 24, y: 4, z: 42 }, true);
  wait(10);
  cmd({ c: 'grab', item: first });
  wait(30);
  go(at(boxes[0]).x - 1.2, at(boxes[0]).z);
  cmd({ c: 'use', con: boat.id, part: boxes[0].id });
  wait(20);
  const seat = boat.parts.find((x) => x.kind === 'seat')!;
  const s = at(seat);
  bean.body.setTranslation({ x: s.x, y: s.y + 1, z: s.z }, true);
  wait(10);
  cmd({ c: 'use', con: boat.id, part: seat.id });
  const guide = new Carting(w.terrain, trip);
  let now = 0;
  const next = (secs = 0.3, sits = true): Aid => guide.next(m, m.town!.orders.find((o) => o.id === 'cream')!.items, (now += secs), { me: m.players.get(m.you)!.track.p, key: () => 'Q', touch: false }, { tool: { t: 'none' }, pulls: false, ride: sits ? m.cons.get(boat.id) : undefined })!;
  const put = (p: Vec): void => {
    w.itemBody(second)!.setTranslation(p, true);
    w.itemBody(second)!.setLinvel({ x: 0, y: 0, z: 0 }, true);
    wait(40);
  };
  // In the store it keeps, and may stay for another trip.
  expect(next().sign!.text).toBe('Đi tới đây');
  for (const p of [v3(s.x - 0.3, s.y + 0.4, s.z - 1), v3(s.x - 3.2, 0.2, s.z - 1)]) {
    put(p);
    const aid = next();
    expect(aid.sign!.text).toBe('Thùng kem này nằm ngoài');
    expect(Math.hypot(aid.sign!.p.x - m.items.get(second)!.track.p.x, aid.sign!.p.z - m.items.get(second)!.track.p.z)).toBeLessThan(0.1);
    expect(aid.line.flat().join('')).toContain('Bấm E rời thuyền');
    // A friend who is there puts it away.
    const q = m.items.get(second)!.track.p;
    other.body.setTranslation({ x: q.x + 1, y: q.y + 1.5, z: q.z }, true);
    wait(4);
    expect(next()).toEqual({ line: [expect.stringMatching(/Bình đang ở gần đó. Đợi cất/)] });
    other.body.setTranslation({ x: 20, y: w.terrain.ground(20, 9, 60) + 1, z: 60 }, true);
    wait(4);
    // Whoever means to go all the same is shown the way in the end.
    expect(next(21).sign!.text).toBe('Đi tới đây');
    // And who gets up and sits down again without it is told once more.
    next(0.3, false);
    expect(next().sign!.text).toBe('Thùng kem này nằm ngoài');
    put(v3(24, 4.4, 42));
    expect(next().sign!.text).toBe('Đi tới đây');
  }
});

test('the next place to drive at lies ahead, never behind', () => {
  const pho = TRIPS.find((t) => t.order === 'pho')!;
  expect(onward(pho, v3(21, 3, 36))).toBe(pho.road[0]);
  expect(onward(pho, v3(22, 3, 25))).toBe(pho.road[1]);
  expect(onward(pho, v3(21, 3, 0))).toBe(pho.road[2]);
  expect(onward(pho, v3(20, 24, -57))).toBe(pho.road.at(-1));
  expect(onward({ road: [], past: 0 }, v3())).toBeNull();
});

test('with goods left in store the way back goes along the road, not down the slope beside it', () => {
  const [pho, boat] = ['pho', 'boat'].map((id) => TRIPS.find((t) => t.order === id)!);
  const top = homeward(pho, v3(20.4, 24, -57));
  expect(top).toEqual({ to: pho.road.at(-2), end: false });
  expect(homeward(pho, v3(20, 16, -30))).toEqual({ to: pho.road[3], end: false });
  expect(homeward(pho, v3(20.8, 3, 0))).toEqual({ to: pho.road[1], end: false });
  const home = homeward(pho, v3(21, 3, 20));
  expect(home.end).toBe(true);
  expect(Math.hypot(home.to.x - pho.stock.x, home.to.z - pho.stock.z)).toBeLessThan(8);
  // A boat turns late, and stays on the water.
  expect(homeward(boat, v3(104, 0, 71))).toEqual({ to: boat.road.at(-3), end: false });
  expect(homeward(boat, v3(60, 0, 50))).toEqual({ to: boat.yard, end: true });
});

test('lamps: the signs lead from an empty square to five lamps that follow the day', () => {
  const { h, game, m, cmd, go, wait } = town('lamps');
  const say = (): Aid | null => lighting(m, { me: m.players.get(m.you)!.track.p, key: () => 'Q', touch: false }, { tool: { t: 'none' }, pulls: false });
  // The cart of the order before, with lamps of its own, still stands on the square.
  go(-10, 40);
  cmd({ c: 'stamp', plan: presetPlan('cart'), x: -10, y: 6, z: 80, yaw: 0 });
  wait(30);
  const first = say()!;
  expect(first.sign!.text).toBe('Dựng đèn ở đây');
  go(first.sign!.p.x, first.sign!.p.z + 4);
  cmd({ c: 'stamp', plan: presetPlan('lights'), x: 8, y: 5, z: 86, yaw: 0 });
  wait(60);
  expect(say()!.sign!.text).toMatch(/^Ghế chờ trời/);
  for (let i = 0; i < 3 && !game.done.includes('lamps'); i++) {
    const { text } = say()!.sign!;
    cmd({ c: 'sleep', to: text.endsWith('tối') ? 'night' : 'day' });
    wait(150);
  }
  expect(game.done).toContain('lamps');
  expect(say()).toBeNull();
  h.game.world.dispose();
}, 30000);

test('bell: the signs lead to a mast on the right spot, its hook, its seat, and the bell hangs again', () => {
  const { w, game, m, me, bean, cmd, go, wait } = town('bell');
  const hold: Hold = { tool: { t: 'none' }, pulls: false };
  const say = (): Aid => hoisting(m, w.terrain, { me: m.players.get(m.you)!.track.p, key: () => 'Q', touch: false }, hold)!;
  const { sign, foot } = say();
  expect(sign!.text).toBe('Dựng cột tời ở đây');
  go(-53, 33);
  cmd({ c: 'stamp', plan: presetPlan('mast'), x: Math.floor(foot!.x * 2), y: 5, z: Math.floor(foot!.z * 2), yaw: 0 });
  wait(60);
  const hook = say();
  expect(hook.sign!.text).toBe('Cầm móc này');
  const rope = [...m.ropes.values()][0];
  bean.body.setTranslation({ x: hook.sign!.p.x, y: w.terrain.ground(hook.sign!.p.x, 4, hook.sign!.p.z) + 0.8, z: hook.sign!.p.z + 1 }, true);
  wait(10);
  cmd({ c: 'rope', id: rope.id, s: rope.len });
  const tie = say();
  expect(tie.sign!.text).toBe('Móc vào chuông');
  const bell = m.town!.orders.find((o) => o.id === 'bell')!.items[0];
  cmd({ c: 'tie', to: { k: 'item', id: bell, at: v3(0, 0.23, 0) } });
  wait(10);
  const up = say();
  expect(up.sign!.text).toBe('Lên ghế này');
  bean.body.setTranslation({ x: up.sign!.p.x, y: up.sign!.p.y, z: up.sign!.p.z }, true);
  wait(5);
  const mast = [...m.cons.values()].find((c) => c.parts.some((x) => x.kind === 'winch'))!;
  cmd({ c: 'use', con: mast.id, part: mast.parts.find((x) => x.kind === 'seat')!.id });
  hold.ride = m.cons.get(bean.seat!.c);
  expect(say().line.flat().join('')).toContain('Giữ Space để cuốn');
  expect(wait(900, () => {
    bean.input.drive = { fwd: 0, turn: 0, act: 1, down: 0 };
    return game.done.includes('bell');
  })).toBe(true);
  expect(me.id).toBe(m.you);
}, 30000);

test('bell: under the arm of a mast that stands askew it ends outside the roof, and the sign says what to do about it', () => {
  const { w, m, bean, cmd, go, wait, game } = town('bell');
  const hold: Hold = { tool: { t: 'none' }, pulls: false };
  const say = (): Aid => hoisting(m, w.terrain, { me: m.players.get(m.you)!.track.p, key: () => 'Q', touch: false }, hold)!;
  const { foot } = say();
  expect(foot!.exact).toBe(true);
  go(-53, 33);
  cmd({ c: 'stamp', plan: presetPlan('mast'), x: Math.floor(foot!.x * 2) - 2, y: 5, z: Math.floor(foot!.z * 2), yaw: 0 });
  wait(60);
  const hook = say().sign!.p;
  bean.body.setTranslation({ x: hook.x, y: w.terrain.ground(hook.x, 4, hook.z) + 0.8, z: hook.z + 1 }, true);
  wait(10);
  const [rope] = m.ropes.values();
  cmd({ c: 'rope', id: rope.id, s: rope.len });
  cmd({ c: 'tie', to: { k: 'item', id: m.town!.orders.find((o) => o.id === 'bell')!.items[0], at: v3(0, 0.23, 0) } });
  const mast = [...m.cons.values()].find((c) => c.parts.some((x) => x.kind === 'winch'))!;
  const seat = mast.parts.find((x) => x.kind === 'seat')!;
  const { x, y, z } = partPose(mast, seat).p;
  bean.body.setTranslation({ x, y, z }, true);
  wait(5);
  cmd({ c: 'use', con: mast.id, part: seat.id });
  hold.ride = m.cons.get(mast.id);
  expect(say().line.flat().join('')).toContain('Giữ Space để cuốn');
  wait(900, () => {
    bean.input.drive = { fwd: 0, turn: 0, act: 1, down: 0 };
    return false;
  });
  expect(game.done).not.toContain('bell');
  expect(say().line.flat().join('')).toMatch(/đứng lệch.*Tháo cả máy/);
  cmd({ c: 'scrap', con: mast.id });
  hold.ride = undefined;
  wait(30);
  expect(say().sign!.text).toBe('Dựng cột tời ở đây');
}, 30000);
