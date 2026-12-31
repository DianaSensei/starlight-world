import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror } from '@starlight/net';
import { blocked, buildPreset, BUILDINGS, CRAGS, gridCentre, GROWTH, REGULARS, resourceNodes, toBlueprint, v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import { below, pick, taken } from './pick';

/** What the preview calls free is built with one click: it has to see exactly what the rules see. */
test('the preview and the rules agree on what stands in the way', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  h.game.sandbox = true;
  const m = new Mirror();
  const me = h.join((s) => m.take(s), 'Đậu', 1) as { id: number };
  const { world } = h.game;
  const { terrain } = world;
  const cell = (v: number): number => Math.floor(v / 0.5 + 1e-6);
  world.players.get(me.id)!.body.setTranslation({ x: -72, y: 4, z: 47 }, true);
  h.receive(me.id, { t: 'cmd', cmd: { c: 'stamp', plan: toBlueprint(buildPreset('cart'), 'Xe'), x: cell(-68), y: 6, z: cell(52), yaw: 0 } });
  for (const [i, x] of [-72, -70, -68].entries()) world.spawnItem((['crate', 'pho', 'pig'] as const)[i], { x, y: 3.6, z: 43.3 });
  for (let i = 0; i < 90; i++) {
    h.step();
    m.frame(1 / 60, 0.05);
  }
  const nodes = resourceNodes(terrain);
  const odd: string[] = [];
  let hits = 0;
  const look = (x: number, z: number, r: number): void => {
    for (let i = cell(x - r); i <= cell(x + r); i++) for (let k = cell(z - r); k <= cell(z + r); k++) {
      const ground = cell(terrain.at((i + 0.5) / 2, (k + 0.5) / 2) + 0.4);
      for (const j of [ground - 1, ground, ground + 2]) {
        const at = gridCentre(i, j, k);
        const no = blocked(h.game, at, { x: 0, y: 0, z: 0, w: 1 }, -1);
        if (no) hits++;
        if (!!no !== !!taken(m, nodes, at)) odd.push(`${i} ${j} ${k}: ${no ?? 'free'}`);
      }
    }
  };
  const home = (p: { x: number; z: number }): boolean => Math.hypot(p.x + 64, p.z - 40) < 60;
  for (const b of BUILDINGS) if (b.half && home(b)) look(b.x, b.z, Math.hypot(b.half[0], b.half[2]) + 0.6);
  for (const c of [...CRAGS, ...nodes]) if (home(c)) look(c.x, c.z, 1);
  look(-68, 52, 4);
  look(-70, 44, 4);
  expect(hits).toBeGreaterThan(1000);
  expect(odd).toEqual([]);
}, 20000);

test('and on what has come up on the islands since', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  h.game.sandbox = true;
  const m = new Mirror();
  h.join((s) => m.take(s), 'Đậu', 1);
  for (const pad of Object.keys(REGULARS)) h.game.regulars[pad] = { on: true, grade: 3, days: 0, got: 0, day: -1 };
  // Hens walk on while the news of them is under way.
  for (const id of [...h.game.world.items.keys()]) h.game.world.removeItem(id);
  for (let i = 0; i < 180; i++) {
    h.step();
    m.frame(1 / 60, 0.05);
  }
  expect(h.game.grown).toHaveLength(GROWTH.length);
  const nodes = resourceNodes(h.game.world.terrain);
  const cell = (v: number): number => Math.floor(v / 0.5 + 1e-6);
  const odd: string[] = [];
  let hits = 0;
  for (const b of GROWTH) {
    if (!b.half) continue;
    const r = Math.hypot(b.half[0], b.half[2]) + 0.6;
    for (let i = cell(b.x - r); i <= cell(b.x + r); i++) for (let k = cell(b.z - r); k <= cell(b.z + r); k++) for (const j of [cell(b.y + 0.4), cell(b.y + 1.4)]) {
      const at = gridCentre(i, j, k);
      const no = blocked(h.game, at, { x: 0, y: 0, z: 0, w: 1 }, -1);
      if (no) hits++;
      if (!!no !== !!taken(m, nodes, at)) odd.push(`${b.kind} ${b.pad} ${i} ${j} ${k}: ${no ?? 'free'}`);
    }
    // And a look at its middle ends at it.
    const eye = v3(b.x + Math.sin(b.yaw) * (r + 1), b.y + b.half[1], b.z + Math.cos(b.yaw) * (r + 1));
    const hit = pick(m, h.game.world.terrain, [], eye, v3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)), { max: r + 1, things: true });
    if (hit?.t !== 'building') odd.push(`${b.kind} ${b.pad} is looked through: ${hit?.t}`);
  }
  expect(hits).toBeGreaterThan(300);
  expect(odd).toEqual([]);
}, 20000);

test('what is held stays as far away as the hands go, however far off the look ends', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  const m = new Mirror();
  h.join((s) => m.take(s), 'Đậu', 1);
  const { terrain } = h.game.world;
  // On the open square, from the eyes of whoever stands there up to a view from far above the shoulder.
  for (const high of [1.4, 2.4, 3.6]) {
    const eye = v3(-74.02, terrain.ground(-74.02, 9, 44.03) + high, 44.03);
    const at = (pitch: number): number => {
      const cast = (down: number): ReturnType<typeof pick> => pick(m, terrain, [], eye, v3(Math.sin(1.2) * Math.cos(pitch - down), Math.sin(pitch - down), Math.cos(1.2) * Math.cos(pitch - down)), { max: 9.6 });
      const hit = cast(0) ?? below(cast);
      return hit ? Math.hypot(hit.at.x - eye.x, hit.at.z - eye.z) : 0;
    };
    let was = at(0.3);
    let least = Infinity;
    for (let pitch = 0.3; pitch > -0.12; pitch -= 0.01) {
      const now = at(pitch);
      least = Math.min(least, now);
      // A little nod moves it by less than a block.
      expect(Math.abs(now - was), `${high} m up, ${pitch.toFixed(2)}`).toBeLessThan(0.5);
      was = now;
    }
    expect(least).toBeGreaterThan(8);
  }
}, 20000);
