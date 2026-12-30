import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror } from '@starlight/net';
import { Builder, dist, gridCentre, norm, presetPlan, STORY, sub, v3, type Command, type Vec } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partPose } from '../view/machines';
import type { WorldView } from '../view/world';
import type { Eye } from './camera';
import { Carting } from './carting';
import { Hands } from './hands';
import { pick } from './pick';
import { Reach } from './reach';
import { TRIPS } from './trips';

beforeAll(() => RAPIER.init());

/** The cold boat alongside the quay, and somebody beside it who can have a tub in the arms. */
function quay() {
  const h = new Host(RAPIER, 3, true);
  const m = new Mirror();
  const you = h.join((s) => m.take(s), 'Đậu', 1) as { id: number };
  const { game } = h;
  const { world } = game;
  game.done = STORY.slice(0, STORY.findIndex((s) => s.id === 'cream')).map((s) => s.id);
  game.sandbox = true;
  const bean = world.players.get(you.id)!;
  const wait = (n: number): void => {
    for (let i = 0; i < n; i++) {
      h.step();
      m.frame(1 / 60, 0.05);
    }
  };
  const cmd = (c: Command): void => {
    h.receive(you.id, { t: 'cmd', cmd: c });
    wait(20);
  };
  bean.body.setTranslation({ x: 48.5, y: 1.8, z: 49 }, true);
  cmd({ c: 'stamp', plan: presetPlan('coldboat'), x: 104, y: 0, z: 98, yaw: 3 });
  const boat = [...m.cons.values()].find((c) => c.parts.some((p) => p.kind === 'icebox'))!;
  const boxes = boat.parts.filter((p) => p.kind === 'icebox');
  const at = (p: (typeof boxes)[number]): Vec => partPose(m.cons.get(boat.id)!, p).p;
  return { h, m, you, world, bean, wait, cmd, boat, boxes, at };
}

test('a tub of ice cream goes into the box also from where only the floor beside it is near', () => {
  const { h, m, you, world, wait, boat, boxes, at } = quay();
  world.setLive(world.constructs.get(boat.id)!, true);
  const { id } = world.spawnItem('cream', { x: 20, y: 4, z: 44 });
  const melon = world.spawnItem('melon', { x: 20, y: 4, z: 46 }).id;
  wait(120);
  const own = m.players.get(you.id)!;
  const near = boxes.reduce((a, b) => (at(a).x < at(b).x ? a : b));
  /** What the hands find for somebody on the quay who looks at the boat that far beside the box. */
  const found = (z: number, off: Vec, carry = id): string => {
    const me = v3(49.7, 1.62, z);
    Object.assign(own.track.p, me);
    const b = at(near);
    const to = v3(b.x + off.x, b.y - 0.25 + off.y, b.z + off.z);
    const yaw = (own.faceNow = Math.atan2(to.x - me.x, to.z - me.z));
    const pos = v3(me.x - Math.sin(yaw) * 3.4, 4, me.z - Math.cos(yaw) * 3.4);
    const dir = norm(sub(to, pos));
    const hit = new Reach(m, world.terrain, () => []).find(pick(m, world.terrain, [], pos, dir, { max: 12, things: true, skipItem: carry }), 'stow', { pos, dir, yaw }, carry);
    return hit?.t === 'part' ? hit.part.kind : hit?.t ?? 'nothing';
  };
  const seen: string[] = [];
  let far = 0;
  for (let z = at(near).z - 2; z <= at(near).z + 2; z += 0.25) for (const x of [-0.5, 0, 0.5]) for (const dz of [-0.7, 0, 0.7]) {
    if (dist(at(near), v3(49.7, 1.62, z)) > 2.85) continue;
    if (dist(at(near), v3(49.7, 1.62, z)) > 2.4) far++;
    seen.push(found(z, v3(x, 0, dz)));
  }
  expect(far).toBeGreaterThan(20);
  expect(seen.filter((k) => k !== 'icebox')).toEqual([]);
  // A melon does not mind the floor it is put on.
  expect(found(at(near).z - 1, v3(-0.3, 0, 0.8), melon)).toMatch(/wood|float/);
  // With both boxes full there is only the floor.
  for (const b of boxes) world.fix(world.spawnItem('cream', { x: 20, y: 4, z: 40 }).id, boat.id, b.id, true);
  wait(30);
  expect([...m.items.values()].filter((i) => i.boxed)).toHaveLength(2);
  expect(found(at(near).z - 1, v3(-0.3, 0, 0.8))).toMatch(/wood|float/);
  h.game.world.dispose();
});

test('with the near box full the tub goes from the quay into the one on the far side', () => {
  const { h, m, you, world, wait, boat, boxes, at } = quay();
  world.setLive(world.constructs.get(boat.id)!, true);
  const { id } = world.spawnItem('cream', { x: 20, y: 4, z: 44 });
  wait(120);
  const [near, over] = [...boxes].sort((a, b) => at(a).x - at(b).x);
  world.fix(world.spawnItem('cream', { x: 20, y: 4, z: 40 }).id, boat.id, near.id, true);
  wait(30);
  const own = m.players.get(you.id)!;
  const got: (number | string)[] = [];
  let far = 0;
  // Whoever looks at the box, or at the floor in front of it.
  for (let z = at(over).z - 1.6; z <= at(over).z + 1.6; z += 0.2) for (const k of [0.7, 0.85, 1]) {
    const me = v3(49.7, 1.62, z);
    const b = at(over);
    if (dist(b, me) > 3.55) continue;
    if (dist(b, me) > 3) far++;
    Object.assign(own.track.p, me);
    const to = v3(me.x + (b.x - me.x) * k, b.y - 0.25, me.z + (b.z - me.z) * k);
    const yaw = (own.faceNow = Math.atan2(to.x - me.x, to.z - me.z));
    const pos = v3(me.x - Math.sin(yaw) * 3.4, 4, me.z - Math.cos(yaw) * 3.4);
    const dir = norm(sub(to, pos));
    const hit = new Reach(m, world.terrain, () => []).find(pick(m, world.terrain, [], pos, dir, { max: 12, things: true, skipItem: id }), 'stow', { pos, dir, yaw }, id);
    got.push(hit?.t === 'part' ? (hit.part.kind === 'icebox' ? 'icebox' : hit.part.kind) : 'nothing');
  }
  expect(far).toBeGreaterThan(10);
  expect(got.filter((k) => k !== 'icebox')).toEqual([]);
  h.game.world.dispose();
});

test('a box that was on offer stays so while the boat drifts off a little, and is not offered from there anew', () => {
  const { h, m, you, world, wait, boat, boxes, at } = quay();
  world.setLive(world.constructs.get(boat.id)!, true);
  const { id } = world.spawnItem('cream', { x: 20, y: 4, z: 44 });
  wait(120);
  const own = m.players.get(you.id)!;
  const b = at(boxes.reduce((p, q) => (at(p).x < at(q).x ? p : q)));
  const from = (reach: Reach, far: number, y = 1.62): string => {
    const me = v3(b.x - Math.sqrt(far * far - (y - b.y) ** 2), y, b.z);
    Object.assign(own.track.p, me);
    own.faceNow = Math.PI / 2;
    // The view goes over it, out to the sea.
    const hit = reach.find(null, 'stow', { pos: v3(me.x - 3.4, 4, me.z), dir: norm(v3(1, -0.2, 0)), yaw: Math.PI / 2 }, id);
    return hit?.t === 'part' ? hit.part.kind : 'nothing';
  };
  const reach = new Reach(m, world.terrain, () => []);
  expect([3, 3.4, 3.8, 4.1].map((far) => from(reach, far))).toEqual(['icebox', 'icebox', 'icebox', 'icebox']);
  expect(from(reach, 4.7)).toBe('nothing');
  expect(from(reach, 4.1)).toBe('nothing');
  // In the gap between quay and boat a bean goes under for a moment.
  const sunk = new Reach(m, world.terrain, () => []);
  expect([2, 2.3, 2.6].map((up) => from(sunk, 2.9, b.y - up))).toEqual(['icebox', 'icebox', 'icebox']);
  expect(from(new Reach(m, world.terrain, () => []), 2.9, b.y - 2.3)).toBe('nothing');
  h.game.world.dispose();
});

test('with a box for it near, a tub is not let go of into the water by a key that comes too early', () => {
  const { h, m, you, world, bean, wait, cmd, boat, boxes, at } = quay();
  world.setLive(world.constructs.get(boat.id)!, true);
  wait(120);
  const sent: Command[] = [];
  const eye = { pos: v3(), dir: v3(), yaw: 0, pitch: -0.2, near: 0 };
  const view = { nodes: [], ropes: { list: [] }, machines: { highlight: null }, kites: { aim: undefined } };
  const hands = new Hands(m, view as unknown as WorldView, world.terrain, eye as unknown as Eye, (c) => sent.push(c));
  /** What E would do for somebody at the edge of the quay with that in the arms, who looks out to the sea beside the boat. */
  const asks = (kind: 'cream' | 'melon', z: number, swims?: Vec): [Command | null, string] => {
    const { id } = world.spawnItem(kind, { x: 48.6, y: 2.4, z });
    bean.body.setTranslation({ x: 49.7, y: 1.62, z }, true);
    wait(4);
    cmd({ c: 'grab', item: id });
    expect(bean.carry).toBe(id);
    // The picture of a bean is behind for a moment when it is put somewhere else.
    if (swims) Object.assign(m.players.get(you.id)!.track.p, swims);
    const { x, y } = m.players.get(you.id)!.track.p;
    Object.assign(eye, { pos: v3(x - 3.4, y + 1.6, z), dir: norm(v3(1, -0.2, 0)), yaw: Math.PI / 2 });
    m.players.get(you.id)!.faceNow = Math.PI / 2;
    hands.update();
    const out: [Command | null, string] = [hands.action, hands.tip!.lines.join(' ')];
    cmd({ c: 'drop' });
    world.removeItem(id);
    wait(4);
    return out;
  };
  const beside = Math.max(...boxes.map((p) => at(p).z)) + 4.4;
  expect(asks('cream', beside)).toEqual([null, 'Lại gần thùng giữ nhiệt rồi bấm E để cất vào']);
  // Nor for somebody who ran over the boat and fell in behind it, whatever height they are at.
  const far = Math.max(...boxes.map((p) => at(p).x)) + 4.6;
  for (const y of [-1.2, -0.8, -0.3]) expect(asks('cream', at(boxes[0]).z, v3(far, y, at(boxes[0]).z))).toEqual([null, 'Lại gần thùng giữ nhiệt rồi bấm E để cất vào']);
  expect(asks('melon', at(boxes[0]).z, v3(far, -0.8, at(boxes[0]).z))[0]).toMatchObject({ c: 'drop' });
  // A melon swims, and without a box there is nothing better.
  expect(asks('melon', beside)[0]).toMatchObject({ c: 'drop' });
  for (const b of boxes) world.fix(world.spawnItem('cream', { x: 20, y: 4, z: 40 }).id, boat.id, b.id, true);
  wait(30);
  expect(asks('cream', beside)[0]).toMatchObject({ c: 'drop' });
  h.game.world.dispose();
});

test('whoever looks at the floor of another machine puts the tub there, and not into the box behind it', () => {
  const { h, m, you, world, wait, boat, boxes, at } = quay();
  world.setLive(world.constructs.get(boat.id)!, true);
  const { id } = world.spawnItem('cream', { x: 20, y: 4, z: 44 });
  const raft = new Builder();
  raft.box('wood', -1, 0, -1, 1, 0, 1);
  raft.con.id = world.id();
  raft.con.pos = gridCentre(99, 5, 92);
  world.rebuild(raft.con);
  wait(60);
  const own = m.players.get(you.id)!;
  const other = m.cons.get(raft.con.id)!;
  const box = boxes.map(at).reduce((a, b) => (a.x < b.x ? a : b));
  const got: number[] = [];
  let close = 0;
  for (const p of other.parts) for (let z = box.z - 2; z <= box.z + 2; z += 0.25) {
    const a = partPose(other, p).p;
    const me = v3(49.7, 1.62, z);
    Object.assign(own.track.p, me);
    const yaw = (own.faceNow = Math.atan2(a.x - me.x, a.z - me.z));
    const pos = v3(me.x - Math.sin(yaw) * 3.4, 4, me.z - Math.cos(yaw) * 3.4);
    const dir = norm(sub(a, pos));
    const direct = pick(m, world.terrain, [], pos, dir, { max: 12, things: true, skipItem: id });
    if (direct?.t !== 'part' || direct.con.id !== other.id) continue;
    if (dist(box, me) < 2.8) close++;
    const hit = new Reach(m, world.terrain, () => []).find(direct, 'stow', { pos, dir, yaw }, id);
    got.push(hit?.t === 'part' ? hit.con.id : 0);
  }
  expect(close).toBeGreaterThan(20);
  expect(got.filter((c) => c !== other.id)).toEqual([]);
  h.game.world.dispose();
});

test('a tub that lies on the floor beside a free box does not count as loaded', () => {
  const { h, m, you, world, bean, wait, cmd, boat, boxes, at } = quay();
  const trip = TRIPS.find((t) => t.order === 'cream')!;
  const guide = new Carting(world.terrain, trip);
  world.setLive(world.constructs.get(boat.id)!, true);
  wait(120);
  const tubs = [0, 1].map(() => world.spawnItem('cream', { x: 20, y: 4, z: 44 }).id);
  world.fix(tubs[0], boat.id, boxes[0].id, true);
  const deck = at(boxes[0]);
  const con = m.cons.get(boat.id)!;
  const floor = con.parts.filter((p) => p.kind === 'wood' && !con.cells.get(p.x, p.y + 1, p.z)).map((p) => partPose(con, p).p);
  const spot = floor.reduce((a, b) => (dist(a, deck) < dist(b, deck) ? a : b));
  world.itemBody(tubs[1])!.setTranslation({ x: spot.x, y: spot.y + 0.5, z: spot.z }, true);
  wait(60);
  let now = 0;
  const say = (ride?: typeof con): { sign?: string; line: string } => {
    const aid = guide.next(m, tubs, (now += 1), { me: m.players.get(you.id)!.track.p, key: () => 'Q', touch: false }, { tool: { t: 'none' }, pulls: false, ride })!;
    return { sign: aid.sign?.text, line: aid.line.flat().join('') };
  };
  expect(dist(m.items.get(tubs[1])!.track.p, deck)).toBeLessThan(1.2);
  expect(say().sign).toBe('Ôm thùng kem này');
  expect(say().line).toMatch(/^Thùng kem này nằm ngoài thùng giữ nhiệt.*cho lạnh \(1\/2\)\.$/);
  // Whoever sits at the wheel already is not told that all of it is loaded.
  expect(say(con)).toEqual({ sign: 'Thùng kem này nằm ngoài', line: 'Khoan chạy đã. Bấm E rời thuyền, ôm thùng kem này cất vào thùng giữ nhiệt cho khỏi hỏng.' });
  // And whoever means to go is told what they leave behind.
  now += 20;
  expect(say(con).line).toMatch(/^Mới cất 1\/2 thùng kem vào thùng giữ nhiệt, 1 thùng kem còn nằm ngoài\. Bấm E rời thuyền/);
  bean.body.setTranslation({ x: 49.6, y: 1.8, z: deck.z }, true);
  wait(10);
  cmd({ c: 'grab', item: tubs[1] });
  expect(bean.carry).toBe(tubs[1]);
  expect(say().sign).toBe('Cất vào thùng này');
  cmd({ c: 'use', con: boat.id, part: boxes[1].id });
  wait(60);
  expect(say()).toMatchObject({ sign: 'Lên lái', line: 'Đủ hàng rồi. Nhảy lên thuyền, tới ghế lái bấm E.' });
  expect(say(m.cons.get(boat.id)).line).toMatch(/^Chở 2\/2 thùng kem\./);
  h.game.world.dispose();
});
