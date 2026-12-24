import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, test } from 'vitest';
import { Game } from './game';
import { airPast, drift, flicker, letsGo, marchOf, READY, SETS, SHORE, WALKERS, WALK_SECS, walkerAt, wayAt } from './march';
import { v3 } from './math';
import type { Player } from './players';
import { DAY_SECONDS, fairAt, fairOn, resourceNodes, START_HOUR, Terrain, wind } from './terrain';
import { makeWorld } from './testkit';
import { CALM } from './weather';
import { Ways } from './ways';

const at = (hour: number, day = 2): number => (day * 24 + hour - START_HOUR) * (DAY_SECONDS / 24);
const AUTUMN = { season: 2, kind: 'clear' } as const;
const terrain = new Terrain();

async function town(hour: number): Promise<{ g: Game; add: (id: number, x: number, z: number) => Player }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.time = at(hour);
  g.sandbox = true;
  g.world.wish = AUTUMN;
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
/** Keeps a bean beside child `i`, on the left or right of the way. */
const follow = (g: Game, p: Player, i: number, side = 0.7): void => {
  const m = marchOf(g.world.time, AUTUMN)!;
  const k = walkerAt(m, i);
  const q = p.body.translation();
  const [dx, dz] = [k.x + Math.cos(k.yaw) * side - q.x, k.z - Math.sin(k.yaw) * side - q.z];
  const l = Math.hypot(dx, dz);
  Object.assign(p.input, l > 0.25 ? { mx: dx / l, mz: dz / l, slow: l < 1 } : { mx: 0, mz: 0 });
};

describe('the way of the lanterns', () => {
  test('leads round no corner that is walled, over no step, and to the sea', () => {
    const ways = new Ways(terrain, resourceNodes(terrain));
    for (let s = 0; s < 400; s += 0.25) {
      const p = wayAt(s);
      expect(ways.free(p.x, p.z), `${s} m: ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(true);
      const q = wayAt(s + 0.25);
      expect(Math.abs(terrain.at(p.x, p.z) - terrain.at(q.x, q.z)), `${s} m`).toBeLessThan(0.12);
    }
    const last = walkerAt(marchOf(at(17.9) + WALK_SECS + 1, AUTUMN)!, 0);
    expect(fairOn(last.x, last.z).b).toBeLessThan(-9);
  });
  test('is walked twice on a dry autumn evening, and at no other time', () => {
    const times = (wish: Parameters<typeof marchOf>[1]): number => {
      let n = 0;
      for (let t = at(12), was = false; t < at(28); t += 1) {
        const m = !!marchOf(t, wish);
        if (m && !was) n++;
        was = m;
      }
      return n;
    };
    expect(times(AUTUMN)).toBe(2);
    expect(times({ season: 2, kind: 'rain' })).toBe(0);
    for (const season of [0, 1, 3]) expect(times({ season, kind: 'clear' })).toBe(0);
  });
  test('nobody in the line jumps, and all of them keep their distance', () => {
    let last = Array.from({ length: WALKERS }, (_, i) => walkerAt(marchOf(at(17.9) - READY + 0.1, AUTUMN)!, i));
    for (let t = -READY + 0.2; t < WALK_SECS + SHORE + 5; t += 0.1) {
      const m = marchOf(at(17.9) + t, AUTUMN)!;
      const now = Array.from({ length: WALKERS }, (_, i) => walkerAt(m, i));
      now.forEach((p, i) => {
        expect(Math.hypot(p.x - last[i].x, p.z - last[i].z), `child ${i} at ${t.toFixed(1)}`).toBeLessThan(0.32);
        if (i) expect(Math.hypot(p.x - now[i - 1].x, p.z - now[i - 1].z)).toBeGreaterThan(0.8);
      });
      last = now;
    }
  });
});

describe('a candle', () => {
  test('feels the wind and its own way as one, and a back to windward shelters it', () => {
    const p = v3(6, 3.6, 36);
    const t = at(21);
    const w = wind(p.x, p.y, p.z, t, CALM);
    const still = airPast(p, v3(), t, CALM, false, []);
    expect(still).toBeCloseTo(w.speed);
    expect(airPast(p, v3(w.x, 0, w.z), t, CALM, false, [])).toBeLessThan(0.05);
    expect(airPast(p, v3(-w.x, 0, -w.z), t, CALM, false, [])).toBeCloseTo(2 * w.speed);
    const [ux, uz] = [w.x / w.speed, w.z / w.speed];
    expect(airPast(p, v3(), t, CALM, false, [{ x: p.x - ux, z: p.z - uz }]), 'a friend to windward').toBeLessThan(still * 0.5);
    expect(airPast(p, v3(), t, CALM, false, [{ x: p.x + ux, z: p.z + uz }]), 'a friend to leeward').toBeCloseTo(still);
    expect(airPast(p, v3(), t, CALM, true, [])).toBe(0);
  });
  test('lives through a walk to a friend, but not through a run, except with the wind behind', () => {
    /** Seconds until it is out, 12 at most, on the way from the ground in a direction, from the wind (0) or against it (PI). */
    const lasts = (speed: number, off: number, t: number): number => {
      const w = wind(-6, 3.6, 12, t, CALM);
      const a = Math.atan2(w.x, w.z) + off;
      const v = v3(Math.sin(a) * speed, 0, Math.cos(a) * speed);
      let fire = 1;
      let s = 0;
      for (; s < 12 && fire > 0; s += 0.1) fire = flicker(fire, airPast(v3(-6 + v.x * s, 3.6, 12 + v.z * s), v, t + s, CALM, false, []), 0.1);
      return s;
    };
    const mean = (speed: number, off: number): number => {
      const all = Array.from({ length: 30 }, (_, i) => lasts(speed, off, at(17.9) + i * 2.5));
      return all.reduce((x, y) => x + y, 0) / all.length;
    };
    for (const off of [0, Math.PI / 2, -Math.PI / 2]) expect(mean(4.4, off), `walking, ${off.toFixed(1)} off the wind`).toBeGreaterThan(9);
    expect(mean(4.4, Math.PI), 'walking against it').toBeGreaterThan(3.5);
    expect(mean(7.2, Math.PI), 'running against it').toBeLessThan(2);
    expect(mean(7.2, Math.PI / 2), 'running across it').toBeLessThan(4.5);
    expect(mean(7.2, 0), 'running before it').toBeGreaterThan(8);
  });
  test('is handed out in the line, dies when its bean runs, and comes back from a child', async () => {
    const { g, add } = await town(17.91);
    const k = walkerAt(marchOf(g.world.time, AUTUMN)!, 4);
    const p = add(1, k.x + 0.6, k.z + 0.6);
    go(g, 1);
    expect(g.world.lamps.get(1)?.fire).toBeGreaterThan(0.9);
    go(g, 12, () => follow(g, p, 4));
    expect(g.world.lamps.get(1)?.fire, 'walking along').toBeGreaterThan(0.6);
    const q = p.body.translation();
    const air = wind(q.x, q.y, q.z, g.world.time, g.world.sky);
    Object.assign(p.input, { mx: -air.x / air.speed, mz: -air.z / air.speed, run: true, slow: false });
    go(g, 2.5);
    expect(g.world.lamps.get(1)?.fire, 'running').toBe(0);
    p.input.run = false;
    go(g, 8, () => follow(g, p, 4));
    expect(g.world.lamps.get(1)?.fire, 'beside a child').toBeGreaterThan(0.5);
    expect(g.found).toContain('ember');
    expect(g.found).not.toContain('ember2');
  });
  test('comes back from a friend, too', async () => {
    const { g, add } = await town(17.91);
    const k = walkerAt(marchOf(g.world.time, AUTUMN)!, 4);
    add(1, k.x + 0.6, k.z + 0.6);
    add(2, k.x + 0.9, k.z - 0.8);
    go(g, 0.5);
    // Nine metres on, away from the children.
    for (const [id, dx] of [[1, 0], [2, 0.9]] as const) g.world.players.get(id)!.body.setTranslation(v3(-6 + dx, 3.7, 8), true);
    expect(g.world.lamps.size).toBe(2);
    g.world.lamps.get(2)!.fire = 0;
    go(g, 1.5);
    expect(g.world.lamps.get(2)!.fire).toBeGreaterThan(0.5);
    expect(g.found).toContain('ember2');
  });
  test('goes back to the children when its bean takes something else into its hands or stays far behind', async () => {
    const { g, add } = await town(17.91);
    const k = walkerAt(marchOf(g.world.time, AUTUMN)!, 4);
    const p = add(1, k.x + 0.6, k.z + 0.6);
    go(g, 0.5);
    p.body.setTranslation(v3(30, 3.7, 40), true);
    go(g, 5);
    expect(g.world.lamps.size).toBe(1);
    go(g, 3);
    expect(g.world.lamps.size).toBe(0);
  });
});

describe('by the sea', () => {
  test('the lights of the children go out over the open sea in both walks of an evening', () => {
    for (const h of [17.9, 20.45]) for (const day of [2, 3, 5, 6]) for (let i = 1; i < WALKERS; i++) {
      const from = at(h, day) + letsGo(i);
      const k = walkerAt(marchOf(from, AUTUMN)!, i);
      const f = { ...fairAt(fairOn(k.x, k.z).a, -SETS) };
      let secs = 0;
      while (fairOn(f.x, f.z).b > -32 && secs < 240) {
        drift(f, from + secs, CALM, 0.1);
        secs += 0.1;
        expect(terrain.at(f.x, f.z), `light ${i} of day ${day} after ${secs.toFixed(0)} s`).toBeLessThan(-0.1);
      }
      expect(secs, `light ${i} of day ${day}, ${h}`).toBeLessThan(90);
    }
  });
  test('whoever stands still at the edge sets a light down, and the town is paid when it is out', async () => {
    const { g, add } = await town(17.9);
    g.world.time += WALK_SECS + 1;
    const k = walkerAt(marchOf(g.world.time, AUTUMN)!, 5);
    add(1, k.x, k.z);
    go(g, 2);
    expect(g.world.floats, 'not before the children have turned to the sea').toEqual([]);
    go(g, 3);
    expect(g.found).toContain('march');
    expect(g.world.floats.filter((f) => f.by === 1).length).toBe(1);
    expect(g.world.lamps.size).toBe(0);
    const { xu } = g;
    let again = 0;
    go(g, 72, () => (again += g.world.lamps.size));
    expect(again, 'one lantern for each walk').toBe(0);
    expect(g.xu).toBe(xu + 15);
  });
  test('a candle that is out stays in the hand', async () => {
    const { g, add } = await town(17.9);
    g.world.time += WALK_SECS + SHORE - 4;
    const p = add(1, 0, 0);
    const spot = fairAt(-9, -9.4);
    p.body.setTranslation(v3(spot.x, 3.6, spot.z), true);
    g.world.lamps.set(1, { fire: 0, near: 0, still: 0, lost: 0 });
    go(g, 2);
    expect(g.world.floats.filter((f) => f.by === 1)).toEqual([]);
  });
});
