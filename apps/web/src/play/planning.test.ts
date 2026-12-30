import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror, type Peer } from '@starlight/net';
import { buildPreset, presetPlan, resourceNodes, toBlueprint, v3, type Vec } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import type { Hit } from './pick';
import { astray, Planning } from './planning';

beforeAll(() => RAPIER.init());
const cart = toBlueprint(buildPreset('cart'), 'Xe thồ');

/** A town with one bean in it at that place, as its page sees it. */
function town(x: number, z: number): { h: Host; m: Mirror; me: Peer; wait: (n?: number) => void; plans: Planning } {
  const h = new Host(RAPIER, 3, true);
  h.game.sandbox = true;
  const m = new Mirror();
  const me = h.join((s) => m.take(s), 'Đậu', 1) as Peer;
  const { terrain, players } = h.game.world;
  players.get(me.id)!.body.setTranslation({ x, y: terrain.ground(x, 99, z) + 0.8, z }, true);
  const wait = (n = 40): void => {
    for (let i = 0; i < n; i++) {
      h.step();
      m.frame(1 / 60, 0.05);
    }
  };
  wait();
  return { h, m, me, wait, plans: new Planning(m, () => resourceNodes(terrain), terrain) };
}
const onGround = (at: Vec, water = false): Hit => ({ t: 'ground', d: 5, at, water });

test('a drawing goes up beside whatever is in its way, and the rules accept that place', () => {
  const { h, m, me, wait, plans } = town(-60, 46);
  const { world } = h.game;
  const at = (x: number, z: number): Vec => v3(x, world.terrain.ground(x, 99, z), z);
  /** Aims at a place for a moment, builds there, and tells how far beside it the thing stands. */
  const build = (hit: Hit): number => {
    let got = plans.aim(cart, 0, hit, 0);
    for (let i = 0; i < 20 && !got.cmd; i++) got = plans.aim(cart, 0, hit, 0);
    expect(got.tip.bad).toBeUndefined();
    const before = world.constructs.size;
    h.receive(me.id, { t: 'cmd', cmd: got.cmd! });
    expect(world.constructs.size).toBe(before + 1);
    wait(6);
    const { x, z } = got.cmd as Extract<typeof got.cmd, { c: 'stamp' }>;
    const by = Math.hypot((x + 0.5) / 2 - hit.at.x, (z + 0.5) / 2 - hit.at.z);
    expect(got.tip.lines.some((l) => l.includes('chỗ trống gần nhất'))).toBe(by > 0.5);
    return by;
  };
  // Where nothing stands it stays where it is pointed at.
  expect(build(onGround(at(-60, 53)))).toBeLessThan(0.5);
  // The bean itself, goods and what is there already.
  expect(build(onGround(at(-60, 45.8)))).toBeGreaterThan(1);
  const free = onGround(at(-70, 46));
  world.spawnItem('crate', plans.aim(cart, 0, free, 0).ghosts[0].p);
  wait();
  expect(m.items.size).toBeGreaterThan(0);
  expect(build(free)).toBeGreaterThan(0.5);
  expect(build(onGround(at(-60, 53)))).toBeGreaterThan(1);
});

test('it does not step down into the canal or hang out over it', () => {
  const { h, plans } = town(-36, 45);
  const { terrain } = h.game.world;
  // Three cells from the edge, with the bean in the way.
  const hit = onGround(v3(-36, terrain.ground(-36, 99, 45), 45));
  let got = plans.aim(cart, 0, hit, 0);
  for (let i = 0; i < 100 && !got.cmd; i++) got = plans.aim(cart, 0, hit, 0);
  expect(got.cmd).not.toBeNull();
  for (const g of got.ghosts) expect(terrain.ground(g.p.x, 99, g.p.z)).toBeGreaterThan(1.5);
});

test('with no room anywhere near it says why', () => {
  const { h, plans } = town(-60, 46);
  const { terrain } = h.game.world;
  // Deep below the ground: nothing fits, however far it looks.
  const hit = onGround(v3(-60, terrain.ground(-60, 99, 53), 53));
  let got = plans.aim(cart, 0, hit, -3);
  for (let i = 0; i < 400; i++) got = plans.aim(cart, 0, hit, -3);
  expect(got.cmd).toBeNull();
  expect(got.tip.bad).toMatch(/chìm vào đất/);
});

test('where only the very place will do it waits until that is free, and says who is in the way', () => {
  const { h, m, me, wait, plans } = town(-60, 53);
  const { world } = h.game;
  const spot = onGround(v3(-60, world.terrain.ground(-60, 99, 53), 53));
  const aim = (): ReturnType<Planning['aim']> => {
    let got = plans.aim(cart, 0, spot, 0, true);
    for (let i = 0; i < 100 && !got.cmd; i++) got = plans.aim(cart, 0, spot, 0, true);
    return got;
  };
  expect(aim().cmd).toBeNull();
  expect(aim().tip.bad).toBe('Bạn đang đứng ở đây');
  const bean = world.players.get(me.id)!.body;
  bean.setTranslation({ ...bean.translation(), x: -66 }, true);
  const pig = world.spawnItem('pig', aim().ghosts[0].p);
  wait(4);
  expect(m.items.size).toBeGreaterThan(0);
  expect(aim().cmd).toBeNull();
  expect(aim().tip.bad).toBe('Có con vật đang đứng ở đây');
  world.removeItem(pig.id);
  wait(4);
  const { cmd, tip } = aim();
  expect(cmd).toMatchObject({ c: 'stamp', x: -120, z: 106, yaw: 0 });
  expect(tip.lines).toEqual([]);
});

test('the drawing of a boat that is asked for goes up on the water only, and says so before anything is bought', () => {
  const { h, plans } = town(48, 49);
  const boat = presetPlan('boat');
  const yard = { ...v3(52.2, 0, 49.2), plan: 'boat', wet: true } as const;
  const me = v3(48, 3.6, 49);
  const quay = onGround(v3(40, h.game.world.terrain.ground(40, 99, 49), 49));
  const says = (hit: Hit, by = me): string | undefined => plans.aim(boat, 3, hit, 0, false, astray(yard, boat.name, hit, by, 9)).tip.bad;
  expect(plans.aim(boat, 3, quay, 0, false, astray(yard, boat.name, quay, me, 9))).toMatchObject({ cmd: null, tip: { bad: 'Phải dựng dưới nước, chỗ có nhãn vàng' } });
  expect(says(quay, v3(4, 3.6, 49))).toBe('Còn xa nhãn vàng, lại gần rồi dựng');
  expect(says(onGround(v3(52.2, 0, 49.2), true))).toBeUndefined();
  // Another drawing goes where it likes, and so does a mast far from the bell.
  expect(astray(yard, 'Xe thồ', quay, me, 9)).toBeUndefined();
  const spot = { ...v3(-48.25, 3, 30.75), plan: 'mast', exact: true } as const;
  const mast = presetPlan('mast').name;
  expect(astray(spot, mast, onGround(v3(-52, 3, 30)), v3(-59, 3.6, 27), 9)).toBe('Còn xa nhãn vàng, lại gần rồi dựng');
  expect(astray(spot, mast, onGround(v3(-51, 3, 30)), v3(-54, 3.6, 29), 9)).toBe('Phải dựng đúng chỗ có nhãn vàng');
  expect(astray(spot, mast, onGround(v3(-10, 3, 40)), v3(-12, 3.6, 40), 9)).toBeUndefined();
});
