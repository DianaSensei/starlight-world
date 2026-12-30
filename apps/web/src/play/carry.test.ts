import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror } from '@starlight/net';
import { buildPreset, dist, toBlueprint, v3, type Vec } from '@starlight/sim';
import { expect, test } from 'vitest';
import { landing, lostAt, type Landing } from './carry';
import { Reach } from './reach';

test('goods for a boat never land on the posts of its propellers for somebody who looks past it', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  const m = new Mirror();
  const you = h.join((s) => m.take(s), 'Đậu', 1) as { id: number };
  h.game.sandbox = true;
  const { world } = h.game;
  // Alongside the quay of the market, where the guide has it put together.
  world.players.get(you.id)!.body.setTranslation({ x: 48.5, y: 1.8, z: 49 }, true);
  h.receive(you.id, { t: 'cmd', cmd: { c: 'stamp', plan: toBlueprint(buildPreset('boat'), 'Thuyền'), x: 104, y: 0, z: 98, yaw: 3 } });
  const c = [...world.constructs.values()].at(-1)!;
  world.setLive(c, true);
  const { id } = world.spawnItem('melon', { x: 20, y: 4, z: 44 });
  for (let i = 0; i < 120; i++) {
    h.step();
    m.frame(1 / 60, 0.05);
  }
  const at = (p: { id: number }): Vec => world.machines.get(c.id)!.posOf(c.parts.find((x) => x.id === p.id)!);
  const under = c.parts.filter((p) => p.kind === 'prop');
  const posts = c.parts.filter((p) => p.kind === 'wood' && under.some((q) => q.x === p.x && q.z === p.z)).map(at);
  expect(posts).toHaveLength(2);
  const seat = at(c.parts.find((p) => p.kind === 'seat')!);
  const middle = v3((posts[0].x + posts[1].x + seat.x) / 3, 0, (posts[0].z + posts[1].z + seat.z) / 3);
  const melon = m.items.get(id)!;
  let on = 0;
  for (let x = 48.6; x < 50.4; x += 0.2) for (let z = 46.5; z < 52; z += 0.25) for (const off of [-0.5, -0.25, 0, 0.25, 0.5]) {
    const me = v3(x, 1.62, z);
    const yaw = Math.atan2(middle.x - x, middle.z - z) + off;
    // The hands look for a vehicle ahead first; what they find has not been pointed at either.
    const own = m.players.get(you.id)!;
    own.faceNow = yaw;
    Object.assign(own.track.p, me);
    const found = new Reach(m, world.terrain, () => []).find(null, 'stow', { pos: v3(x - Math.sin(yaw) * 4, 4, z - Math.cos(yaw) * 4), dir: v3(Math.sin(yaw), 0, Math.cos(yaw)), yaw }, id);
    for (const hit of [null, found]) {
      const s = landing(m, world.terrain, [], me, yaw, hit, melon);
      if (!s) continue;
      if (s.yaw !== undefined) on++;
      for (const p of posts) expect(dist(v3(s.foot.x, 0, s.foot.z), v3(p.x, 0, p.z)), `from ${x.toFixed(1)} ${z.toFixed(1)}, ${off} beside the middle${hit ? ', found' : ''}`).toBeGreaterThan(0.3);
    }
  }
  // Nor do they for whoever looks into the water behind one, from the very edge of the quay.
  for (const p of posts) for (let z = p.z - 1.2; z <= p.z + 1.2; z += 0.1) for (const past of [0.3, 0.6, 1]) {
    const me = v3(50.2, 1.62, z);
    const yaw = Math.atan2(p.x - me.x, p.z - me.z);
    const s = landing(m, world.terrain, [], me, yaw, { t: 'ground', water: true, d: 5, at: v3(p.x + Math.sin(yaw) * past, 0, p.z + Math.cos(yaw) * past) }, melon);
    if (s) expect(dist(v3(s.foot.x, 0, s.foot.z), v3(p.x, 0, p.z)), `from ${z.toFixed(1)}, ${past} past it`).toBeGreaterThan(0.3);
  }
  // From most of these places it does go on board.
  expect(on).toBeGreaterThan(500);
}, 20000);

test('what spoils is not left on the water, but on dry ground, on a bed and in the ring from any height', () => {
  const me = v3(0, 5, 0);
  const there = (foot: number, more: Partial<Landing> = {}): Landing => ({ at: v3(1, foot + 0.3, 0), foot: v3(1, foot, 0), q: { x: 0, y: 0, z: 0, w: 1 }, r: 0.3, home: false, ...more });
  const lost = (ground: number, l: Landing | null, y = 5): boolean => lostAt({ at: () => ground }, { ...me, y }, l);
  // Standing on the deck of a van, high above the ground of the hill.
  for (const below of [0.6, 1.22, 1.37, 1.9]) expect(lost(5 - below, there(5 - below))).toBe(false);
  // From the quay down to the float of a boat, with the sea under it.
  expect(lost(-3.2, there(0.25), 1.62)).toBe(true);
  expect(lost(-3.2, there(0.25, { yaw: 0 }), 1.62)).toBe(false);
  expect(lost(-3.2, there(0.25, { home: true }), 1.62)).toBe(false);
  // A quay stands in the sea, too.
  expect(lost(-3.2, there(1.02), 1.62)).toBe(false);
  // Swimming; where it is shallow it can stand.
  expect(lost(-3.2, there(-0.08), -0.8)).toBe(true);
  expect(lost(-0.3, there(-0.08), -0.1)).toBe(false);
  expect(lost(-3.2, null, 1.62)).toBe(true);
});
