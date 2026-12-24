import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, test } from 'vitest';
import { CRATER } from './air';
import { Game } from './game';
import { flowAt, half, lavaHeat, POOL, reach, shoreOf, STREAMS, streamAt } from './lava';
import { v3 } from './math';
import type { Player } from './players';
import { resourceNodes, Terrain } from './terrain';
import { makeWorld } from './testkit';
import { BUILDINGS, PEOPLE, ZONES } from './town';

const terrain = new Terrain();
/** A place beside stream `i`, `r` m from the crater and `off` m from the middle of it, and the way across. */
function beside(i: number, r: number, off: number): { x: number; z: number; ux: number; uz: number } {
  const m = streamAt(i, r);
  const l = Math.hypot(m.x - CRATER.x, m.z - CRATER.z);
  const [ux, uz] = [-(m.z - CRATER.z) / l, (m.x - CRATER.x) / l];
  return { x: m.x + ux * off, z: m.z + uz * off, ux, uz };
}
async function town(): Promise<{ g: Game; add: (id: number, x: number, z: number) => Player }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.sandbox = true;
  g.world.wish = { season: 1, kind: 'clear' };
  return { g, add: (id, x, z) => {
    const p = g.world.addPlayer(id, `Đậu ${id}`, id);
    p.body.setTranslation(v3(x, terrain.at(x, z) + 0.7, z), true);
    return p;
  } };
}
const go = (g: Game, secs: number, each?: () => void): void => {
  for (let i = 0; i < secs * 60; i++) {
    each?.();
    g.tick();
  }
};

describe('the streams of the volcano', () => {
  test('are found where they are drawn; three cool down on land, two run into the sea', () => {
    expect(Array.from({ length: STREAMS }, (_, i) => shoreOf(i, terrain)).filter(Boolean)).toHaveLength(2);
    for (let i = 0; i < STREAMS; i++)
      for (let r = POOL + 0.5; r < Math.min(reach(i), shoreOf(i, terrain) ?? 99) - 9; r += 0.5) {
        const m = streamAt(i, r);
        expect(flowAt(m.x, m.z)!.off, `${i} at ${r}`).toBeLessThan(0.05);
        // Around the volcano, `d` metres on.
        const round = (d: number): { x: number; z: number } => {
          const w = Math.atan2(m.z - CRATER.z, m.x - CRATER.x) + d / r;
          return { x: CRATER.x + Math.cos(w) * r, z: CRATER.z + Math.sin(w) * r };
        };
        const [a, b, c] = [round(half(i) + 0.3), round(-half(i) - 0.3), round(0.3)];
        expect(flowAt(a.x, a.z)!.off).toBeGreaterThan(1);
        expect(flowAt(b.x, b.z)!.side).toBe(-flowAt(a.x, a.z)!.side);
        // The bank is that way.
        const f = flowAt(c.x, c.z)!;
        expect(flowAt(c.x + f.out.x * 0.4, c.z + f.out.z * 0.4)!.off).toBeGreaterThan(f.off - 0.12);
      }
  });
  test('run past everything that stands or is dug for on the island', () => {
    const spots = [...BUILDINGS, ...resourceNodes(terrain), ...Object.values(PEOPLE), ...Object.values(ZONES)].map((s) => ({ x: s.x, z: s.z }));
    for (const s of spots) expect(flowAt(s.x, s.z)?.off ?? 9, `${s.x.toFixed(1)}, ${s.z.toFixed(1)}`).toBeGreaterThan(1.3);
  });
  test('heat the air right above them and no further', () => {
    const m = streamAt(1, 34);
    const y = terrain.at(m.x, m.z);
    expect(lavaHeat(45, v3(m.x, y + 0.2, m.z), terrain)).toBeGreaterThan(600);
    expect(lavaHeat(45, v3(m.x, y + 2.4, m.z), terrain)).toBe(45);
    let near = 9;
    for (let a = 0; a < 6.28; a += 0.1) for (let d = 0.5; d < 9; d += 0.5) {
      const [x, z] = [m.x + Math.cos(a) * d, m.z + Math.sin(a) * d];
      if (lavaHeat(45, v3(x, terrain.at(x, z) + 0.2, z), terrain) === 45) near = Math.min(near, d);
    }
    expect(near, 'cool air close by').toBeLessThan(4);
  });
});

describe('a bean on lava', () => {
  /** Walks across stream 1 where the ground is flat, from 4 m beside it. */
  const cross = async (wet: boolean, pal: boolean, run = true, secs = 2.2, side = 1): Promise<{ g: Game; top: number; far: number }> => {
    const { g, add } = await town();
    const s = beside(1, 32.5, -4 * side);
    s.ux *= side;
    s.uz *= side;
    const p = add(1, s.x, s.z);
    if (pal) {
      add(2, s.x + 0.6, s.z);
      p.lift = 2;
    }
    go(g, 0.4);
    if (wet) p.wet = g.world.time;
    let top = 0;
    let far = -9;
    go(g, secs, () => {
      Object.assign(p.input, { mx: s.ux, mz: s.uz, run });
      const q = p.body.translation();
      top = Math.max(top, q.y - terrain.at(q.x, q.z));
      far = Math.max(far, (q.x - s.x) * s.ux + (q.z - s.z) * s.uz - 4);
    });
    return { g, top, far };
  };
  test('flies up from it, warm, and unhurt', async () => {
    const { g, top } = await cross(false, false);
    expect(top).toBeGreaterThan(2);
    expect(g.world.players.get(1)!.feel).toBeGreaterThan(0.1);
    expect(g.found).not.toContain('leiden');
  });
  test('does not get across dry, however long it goes on, from neither bank', async () => {
    for (const side of [1, -1]) for (const run of [false, true]) {
      const { g, far } = await cross(false, false, run, 9, side);
      expect(far, `${run ? 'runs' : 'walks'} from side ${side}`).toBeLessThan(0.6);
      expect(g.found).not.toContain('leiden');
    }
  });
  test('runs across on the steam of its wet feet', async () => {
    const { g, top, far } = await cross(true, false);
    expect(top).toBeLessThan(1.2);
    expect(far).toBeGreaterThan(half(1));
    expect(g.found).toContain('leiden');
    expect(g.found).not.toContain('leiden2');
  });
  test('gets a friend across on its head as well, when it does not dawdle', async () => {
    const { g, top } = await cross(true, true);
    expect(g.world.players.get(1)!.lift).toBe(2);
    expect(top).toBeLessThan(1.2);
    expect(g.found).toContain('leiden2');
  });
  test('stays only as long as the steam does', async () => {
    const { g, add } = await town();
    const s = beside(1, 32.5, 0);
    const p = add(1, s.x, s.z);
    p.wet = g.world.time;
    let top = 0;
    const look = (): void => void (top = Math.max(top, p.body.translation().y - terrain.at(p.body.translation().x, p.body.translation().z)));
    go(g, 2.4, look);
    expect(top).toBeLessThan(1);
    go(g, 1.8, look);
    expect(top).toBeGreaterThan(2);
  });
});

describe('goods on lava', () => {
  test('a cold pot is hot again and boils at a hundred degrees, snow is gone, a hen hops', async () => {
    const { g } = await town();
    const s = beside(1, 32.5, 0);
    const y = terrain.at(s.x, s.z) + 0.4;
    const pot = g.world.spawnItem('pho', v3(s.x, y, s.z));
    pot.temp = 30;
    const ball = g.world.spawnItem('snow', v3(s.x + 0.5, y, s.z));
    const hen = g.world.spawnItem('hen', v3(s.x - 0.5, y, s.z));
    let high = 0;
    go(g, 4, () => void (high = Math.max(high, g.world.itemPos(hen.id).y - y)));
    expect(g.world.items.has(ball.id)).toBe(false);
    expect(high).toBeGreaterThan(1.5);
    expect(pot.temp).toBeGreaterThan(36);
    go(g, 36);
    expect(pot.temp).toBeGreaterThan(95);
    expect(pot.temp).toBeLessThanOrEqual(100);
    expect(g.found).toContain('stove');
  });
});
