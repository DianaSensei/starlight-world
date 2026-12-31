import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror, type Peer } from '@starlight/net';
import { BUILDINGS, Builder, buildPreset, gridCentre, idleInput, PLAYER_RADIUS, resourceNodes, Terrain, v3, type Building, type Vec } from '@starlight/sim';
import { beforeAll, describe, expect, test } from 'vitest';
import { Eye } from './camera';
import { WALLS } from './lane';

const terrain = new Terrain();
const nobody = { cons: new Map(), items: new Map(), players: new Map(), you: 0, taken: () => false } as unknown as Mirror;
const lens = (): Eye => new Eye({ position: { set: () => {} }, setTarget: () => {}, fov: 1 } as unknown as FreeCamera);
const STEP = 1 / 60;
/** Lets the lens settle, then turns it round once in three seconds; tells every distance from the bean and how fast it changed. */
function turn(e: Eye, at: Vec, each?: (d: number) => void): { far: number[]; pace: number } {
  const go = (): number => {
    e.update(nobody, terrain, [], at, STEP, 0, 0, 0, false);
    return Math.hypot(e.pos.x - at.x, e.pos.y - at.y - 0.42, e.pos.z - at.z);
  };
  let was = 0;
  for (let i = 0; i < 120; i++) was = go();
  const far: number[] = [];
  let pace = 0;
  for (let i = 0; i < 180; i++) {
    e.yaw += (2 * Math.PI) / 180;
    const d = go();
    each?.(d);
    pace = Math.max(pace, Math.abs(d - was) / STEP);
    far.push(d);
    was = d;
  }
  return { far, pace };
}
const beside = (b: Building, x: number, z: number): Vec => {
  const [cs, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const at = v3(b.x + x * cs + z * sn, 0, b.z - x * sn + z * cs);
  return v3(at.x, terrain.ground(at.x, 6, at.z) + 0.55, at.z);
};
/** A wall is seen through for a moment, so the lens may be so deep in it, m, for so long, s, rather than leap. */
const BRIEF = 0.3;
const MOMENT = 0.07;
/** How deep a place lies inside a building, m; below zero outside. */
const inside = (b: Building, p: Vec): number => {
  const [cs, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const [dx, dz] = [p.x - b.x, p.z - b.z];
  const [hx, hy, hz] = b.half!;
  if (b.round) return Math.min(hx - Math.hypot(dx, dz), hy * 2 - (p.y - b.y));
  return Math.min(hx - Math.abs(dx * cs - dz * sn), hy * 2 - (p.y - b.y), hz - Math.abs(dx * sn + dz * cs));
};

const TREES = BUILDINGS.filter((b) => b.kind === 'banyan' || b.kind === 'blossom');
test('posts, fences and barrels never move the lens', () => {
  for (const kind of ['post', 'fence', 'barrel', 'toro']) {
    const b = BUILDINGS.find((x) => x.kind === kind && [...WALLS, ...TREES].every((w) => Math.hypot(w.x - x.x, w.z - x.z) > 6 + Math.hypot(w.half?.[0] ?? 0, w.half?.[2] ?? 0)))!;
    const { far, pace } = turn(lens(), beside(b, 0.3, 1.1));
    expect(Math.max(...far) - Math.min(...far), kind).toBeLessThan(1.2);
    expect(pace, kind).toBeLessThan(6);
  }
});

test('the lens stays out of a house and glides in before its wall', () => {
  const house = BUILDINGS.find((b) => b.kind === 'house')!;
  for (const gap of [0.6, 1.2, 2]) {
    const e = lens();
    let deep = -9;
    const { far, pace } = turn(e, beside(house, 0, house.half![2] + gap), () => (deep = Math.max(deep, inside(house, e.pos))));
    expect(deep, `${gap}`).toBeLessThan(0.05);
    expect(pace, `${gap}`).toBeLessThan(45);
    // On the free side it goes out all the way again.
    expect(Math.max(...far)).toBeGreaterThan(4);
  }
});

test('walking along a house and past its corner the lens never jumps', () => {
  const house = BUILDINGS.find((b) => b.kind === 'house')!;
  const [hx, , hz] = house.half!;
  // With some room, and pressed against the wall.
  for (const [gap, most] of [[0.55, 0.4], [0.21, 0.7]] as const) for (const to of [1, -1])
    for (const turns of [0, 0.4, -0.4]) {
      const e = lens();
      const at = beside(house, -to * (hx + 4), hz + gap);
      const end = beside(house, to * (hx + 4), hz + gap);
      const long = Math.hypot(end.x - at.x, end.z - at.z);
      const way = v3((end.x - at.x) / long, 0, (end.z - at.z) / long);
      e.yaw = Math.atan2(way.x, way.z);
      let was = 0;
      for (let i = 0; i < 60 + long * 15; i++) {
        if (i > 60) {
          at.x += way.x / 15;
          at.z += way.z / 15;
          at.y = terrain.ground(at.x, 6, at.z) + 0.55;
          e.yaw += turns * STEP;
        }
        e.update(nobody, terrain, [], at, STEP, 0, 0, 4, false);
        const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z);
        if (i > 60) expect(Math.abs(d - was), `${gap} ${to} ${turns} ${i}`).toBeLessThan(most);
        expect(inside(house, e.pos)).toBeLessThan(0.01);
        was = d;
      }
    }
});

test('the lens stays where it is behind a bean that runs up to a house', () => {
  let runs = 0;
  for (const b of WALLS) for (const side of [1, -1]) {
    const [stops, from] = [b.half![2] + 0.3, b.half![2] + 5];
    const e = lens();
    e.yaw = b.yaw + (side > 0 ? Math.PI : 0);
    /** Runs, and stands at the wall from then on. */
    const at = (t: number): Vec => ({ ...beside(b, 0, side * Math.max(stops, from - Math.max(0, t) * 7)), y: beside(b, 0, side * from).y });
    // Only where nothing else is in the way of the bean or behind it.
    if ([...WALLS, ...TREES].some((o) => o !== b && [0, 0.3, 0.6].some((t) => Math.hypot(at(t).x - o.x, at(t).z - o.z) < Math.hypot(o.half?.[0] ?? 0, o.half?.[2] ?? 0) + 8))) continue;
    if (beside(b, 0, side * stops).y > at(0).y + 0.5) continue;
    let [near, pace, was] = [9, 0, 0];
    for (let i = -120; i < 120; i++) {
      const me = at(i * STEP);
      e.update(nobody, terrain, [], me, STEP, 0, 0, 0, false);
      const d = Math.hypot(e.pos.x - me.x, e.pos.y - me.y, e.pos.z - me.z);
      if (i > 0) [near, pace] = [Math.min(near, d), Math.max(pace, Math.abs(d - was) / STEP)];
      was = d;
    }
    runs++;
    expect(near, `${b.kind} ${side}`).toBeGreaterThan(4);
    expect(pace, `${b.kind} ${side}`).toBeLessThan(3);
  }
  expect(runs).toBeGreaterThan(8);
});

test('leaves that come behind the bean never pull the lens in all at once', () => {
  const nodes = resourceNodes(terrain);
  /** Away from a tree or turning beside it, with its leaves or without them: the largest change of the way to the lens, m/s, and the shortest way. */
  const go = (n: Vec, yaw: number, turns: number, trees: typeof nodes, off = 1.2): [number, number] => {
    const e = lens();
    e.yaw = yaw;
    const at = v3(n.x + Math.sin(yaw) * off, 0, n.z + Math.cos(yaw) * off);
    let [was, near, most] = [0, 9, 0];
    for (let i = 0; i < 120; i++) {
      if (i > 60) {
        if (!turns) [at.x, at.z] = [at.x + Math.sin(yaw) * 6 * STEP, at.z + Math.cos(yaw) * 6 * STEP];
        e.yaw += turns * STEP;
      }
      at.y = terrain.ground(at.x, n.y + 3, at.z) + 0.55;
      e.update(nobody, terrain, trees, at, STEP, 0, 0, 0, false);
      const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z);
      if (i > 60) [most, near] = [Math.max(most, Math.abs(d - was) / STEP), Math.min(near, d)];
      was = d;
    }
    return [most, near];
  };
  let held = 0;
  for (const n of nodes.filter((x) => x.mat === 'wood').slice(0, 24)) for (let k = 0; k < 8; k++) for (const turns of [0, 2]) {
    const yaw = (k * Math.PI) / 4;
    const [bare] = go(n, yaw, turns, []);
    // A house on the way is another matter.
    if (bare > 8) continue;
    const [most, near] = go(n, yaw, turns, nodes);
    expect(most, `${n.x.toFixed(0)} ${n.z.toFixed(0)} way ${k}, turning ${turns}`).toBeLessThan(12);
    if (near < 4) held++;
  }
  // Still, it does make room for them.
  expect(held).toBeGreaterThan(10);
  // Cherry trees of the market and the village.
  for (const [x, z, yaw] of [[-4, 23, Math.PI / 2], [22, 65, Math.PI / 4]]) expect(go(v3(x, 3, z), yaw, 0, [], 0)[0], `${x} ${z}`).toBeLessThan(6);
});

test('the lens goes through a gate as if there were none', () => {
  for (const b of BUILDINGS) if (b.kind === 'gate') for (const to of [0, Math.PI]) for (const pitch of [-0.16, -0.35, -0.55, -0.7]) for (const speed of [2, 5]) {
    const e = lens();
    [e.yaw, e.pitch] = [b.yaw + to, pitch];
    const high: number[] = [];
    for (let i = 0; i < 60 + (15 / speed) * 60; i++) {
      const s = -4 + (Math.max(0, i - 60) / 60) * speed;
      const at = v3(b.x + Math.sin(e.yaw) * s, b.y + 0.55, b.z + Math.cos(e.yaw) * s);
      e.update(nobody, terrain, [], at, STEP, 0, 0, speed, pitch < -0.2);
      if (i > 60) high.push(e.pos.y - at.y);
    }
    expect(Math.max(...high) - Math.min(...high), `${b.x} ${to} ${pitch} ${speed} m/s`).toBeLessThan(0.05);
  }
});

test('before a gate, too, the lens stands still as soon as the hand does', () => {
  // Where everybody stands who makes the bridge of the cart order wider, looking down at its edge.
  for (let k = 0; k < 26; k++) {
    const at = v3(-24.4 + 0.2 * (k % 3), 3.55, 39.3 + 0.35 * (k % 5));
    const e = lens();
    [e.yaw, e.pitch] = [-Math.PI / 2, -0.08 - 0.0275 * k];
    const to = [-0.42, -0.47, -0.61, -0.68][k % 4];
    for (let i = 0; i < 90; i++) e.update(nobody, terrain, [], at, STEP, 0, 0, 0, true);
    const step = (to - e.pitch) / 15;
    for (let i = 0; i < 15; i++) {
      e.pitch += step;
      e.update(nobody, terrain, [], at, STEP, 0, 0, 0, true);
    }
    const was = { ...e.pos };
    for (let i = 0; i < 30; i++) e.update(nobody, terrain, [], at, STEP, 0, 0, 0, true);
    expect(Math.hypot(e.pos.x - was.x, e.pos.y - was.y, e.pos.z - was.z), `${k}: from there to ${to}`).toBeLessThan(0.03);
  }
});

test('looking up the lens keeps above the ground and the head of the bean in the picture', () => {
  const at = v3(-72, terrain.ground(-72, 6, 47) + 0.55, 47);
  for (const pitch of [0.2, 0.5, 0.8, 1.1, 1.4]) {
    const e = lens();
    e.pitch = pitch;
    for (let i = 0; i < 120; i++) e.update(nobody, terrain, [], at, STEP, 0, 0, 0, false);
    expect(e.pos.y - terrain.ground(e.pos.x, e.pos.y + 1, e.pos.z)).toBeGreaterThan(0.25);
    const top = v3(at.x - e.pos.x, at.y + 0.6 - e.pos.y, at.z - e.pos.z);
    const ahead = top.x * e.dir.x + top.y * e.dir.y + top.z * e.dir.z;
    const back = Math.hypot(top.x, top.z);
    if (back < 0.8) continue;
    expect(Math.atan2(top.y, back), `${pitch}`).toBeGreaterThan(pitch - 0.54);
    expect(ahead).toBeGreaterThan(0);
  }
});

describe('the wheel', () => {
  const open = v3(-72, 3.55, 47);
  /** Lets time pass; tells how far the lens is from the bean after each picture. */
  const rest = (e: Eye, s: number, at = open): number[] => {
    const far: number[] = [];
    for (let t = 0; t < s; t += STEP) {
      e.update(nobody, terrain, [], at, STEP, 0, 0, 0, false);
      far.push(Math.hypot(e.pos.x - at.x, e.pos.y - at.y - 0.42, e.pos.z - at.z));
    }
    return far;
  };
  const turn = (e: Eye, n: number, d: number): void => {
    for (let i = 0; i < n; i++) e.wheel(d);
  };

  test('goes in small steps near the bean, and into its eyes only when asked once more', () => {
    const e = lens();
    const from = e.zoom;
    e.wheel(1);
    expect(e.zoom - from).toBeLessThan(1);
    turn(e, 40, -1);
    expect(e.zoom).toBeGreaterThan(1.5);
    rest(e, 0.5);
    e.wheel(-1);
    expect(e.zoom).toBe(0);
    turn(e, 5, 1);
    expect(e.zoom).toBe(0);
    rest(e, 0.5);
    turn(e, 60, 0.5);
    expect(e.zoom).toBe(16);
    // Four steps halve the distance, as fingers do that come together by half.
    rest(e, 1);
    turn(e, 4, -1);
    expect(e.zoom).toBeGreaterThan(7);
    expect(e.zoom).toBeLessThan(9);
  });
  test('moves the lens as fast in as out, at once and never in one leap', () => {
    for (const [from, d] of [[4.6, -1], [4.6, 1], [9, -5], [4.6, 5], [1.8, -1], [0, 1]] as const) {
      const e = lens();
      e.zoom = from;
      const was = rest(e, 2).at(-1)!;
      turn(e, Math.abs(d), Math.sign(d));
      const far = rest(e, 1.5);
      const way = Math.abs(far.at(-1)! - was);
      const gone = far.map((f) => Math.abs(f - was) / way);
      const name = `${from} by ${d}`;
      // It answers in the next picture, and is there after a fifth of a second.
      expect(gone[1], name).toBeGreaterThan(0.15);
      expect(gone.findIndex((g) => g > 0.9), name).toBeLessThan(13);
      for (let i = 1; i < gone.length; i++) expect(gone[i] - gone[i - 1], name).toBeLessThan(0.35);
    }
  });
  test('does not mind a trembling finger at the nearest place, but one that goes on and on', () => {
    const e = lens();
    turn(e, 12, -1);
    expect(e.zoom).toBe(1.8);
    rest(e, 0.5);
    turn(e, 3, -0.1);
    expect(e.zoom).toBe(1.8);
    rest(e, 0.5);
    turn(e, 10, 0.5);
    rest(e, 0.5);
    // A pinch that never stops: first it comes to the nearest place, and a while later through the eyes.
    let at = 0;
    let through = 0;
    for (let t = 0; t < 3 && !through; t += STEP) {
      e.wheel(-0.2);
      rest(e, STEP / 2);
      if (!at && e.zoom <= 1.8) at = t;
      if (at && e.zoom === 0) through = t;
    }
    // Whoever holds a key down until it stops has time to let go.
    expect(through - at).toBeGreaterThan(0.5);
    expect(through).toBeGreaterThan(0);
  });
  test('goes as far as the player has set, and never past the nearest place without being asked', () => {
    for (const pace of [0.2, 1, 5]) {
      const e = lens();
      e.pace = pace;
      e.wheel(1);
      expect(e.zoom / 4.6).toBeCloseTo(1.17 ** pace);
      // However far a step goes: a wheel spun hard ends behind the bean, and one more turn goes on.
      turn(e, 80, -1);
      expect(e.zoom, `${pace}`).toBe(1.8);
      const far = rest(e, 0.5);
      for (let i = 1; i < far.length; i++) expect(far[i - 1] - far[i], `${pace}`).toBeLessThan(0.8);
      expect(e.inside).toBe(false);
      e.wheel(-1);
      expect(e.zoom, `${pace}`).toBe(0);
      rest(e, 0.5);
      e.wheel(1);
      expect(e.zoom, `${pace}`).toBe(1.8);
    }
  });
  test('counts from what the player sees when a wall holds the lens', () => {
    const house = BUILDINGS.find((b) => b.kind === 'house')!;
    const at = beside(house, 0, house.half![2] + 3);
    const e = lens();
    e.yaw = house.yaw;
    const held = rest(e, 2, at).at(-1)!;
    expect(held).toBeLessThan(3.4);
    e.wheel(-1);
    expect(rest(e, 0.6, at).at(-1)!).toBeLessThan(held - 0.25);
    // Steps out that nobody sees are not saved up for the end of the wall.
    for (let i = 0; i < 12; i++) {
      e.wheel(1);
      rest(e, 0.05, at);
    }
    expect(e.zoom).toBeLessThan(5);
  });
});

test('the view follows the hand at once, or softly for those who like it: as far, and no further', () => {
  const at = v3(-72, 3.55, 47);
  const e = lens();
  const yaw = e.yaw;
  e.look(200, 0);
  expect(yaw - e.yaw).toBeCloseTo(0.46);
  e.yaw = yaw;
  e.soft = 1;
  e.look(200, 0);
  expect(e.yaw).toBe(yaw);
  const gone: number[] = [];
  for (let i = 0; i < 90; i++) {
    e.update(nobody, terrain, [], at, STEP, 0, 0, 0, false);
    gone.push(yaw - e.yaw);
  }
  // It answers in the next picture all the same.
  expect(gone[0]).toBeGreaterThan(0.02);
  expect(gone[0]).toBeLessThan(0.1);
  for (let i = 1; i < gone.length; i++) expect(gone[i]).toBeGreaterThanOrEqual(gone[i - 1]);
  expect(gone.at(-1)).toBeCloseTo(0.46, 3);
  // Set back to at once, nothing is left over.
  e.look(200, 0);
  e.soft = 0;
  e.update(nobody, terrain, [], at, STEP, 0, 0, 0, false);
  expect(yaw - e.yaw).toBeCloseTo(0.92, 3);
});

/** Follows a bean along a path; the most that the lens gets faster or slower from one picture to the next, m/s, and where it ends. */
function follow(path: (t: number) => Vec, secs: number, yaw: number, carrier = 0): { jolt: number; e: Eye } {
  const e = lens();
  e.yaw = yaw;
  let [was, v] = [v3(), v3()];
  let jolt = 0;
  for (let i = -90; i < secs / STEP; i++) {
    e.update(nobody, terrain, [], path(Math.max(0, i * STEP)), STEP, 0, carrier, 0, false);
    const go = v3((e.pos.x - was.x) / STEP, (e.pos.y - was.y) / STEP, (e.pos.z - was.z) / STEP);
    if (i > -30) jolt = Math.max(jolt, Math.hypot(go.x - v.x, go.y - v.y, go.z - v.z));
    [was, v] = [{ ...e.pos }, go];
  }
  return { jolt, e };
}
describe('nothing that happens to the bean takes the lens along with a leap', () => {
  test('a seat that it slides into in no time', () => {
    for (const takes of [0.001, 0.05]) {
      const { jolt, e } = follow((t) => {
        const k = Math.min(1, Math.max(0, t - 0.5) / takes);
        return v3(-85 + 0.3 * k, 3.6 + 0.5 * k, 32 - 1.8 * k);
      }, 2.5, Math.PI);
      expect(jolt, `${takes}`).toBeLessThan(9);
      expect(e.pos.z - 30.2).toBeGreaterThan(4);
      expect(e.pos.z - 30.2).toBeLessThan(4.7);
    }
  });
  test('a machine that sets off keeps the lens where it was', () => {
    let z = 0;
    const { e } = follow((t) => v3(-90, 3.6, (z = 6 * t * t - 20)), 1.5, 0);
    expect(z - e.pos.z).toBeGreaterThan(4);
    expect(z - e.pos.z).toBeLessThan(4.7);
  });
  test('a cart that runs into something: the lens glides on for a moment, and comes back', () => {
    for (const pace of [3, 7]) {
      const { jolt, e } = follow((t) => v3(-90, 3.6, 20 + pace * Math.min(t, 1.5)), 3.5, 0, 1);
      // Of a stop from this pace in one picture.
      expect(jolt, `${pace}`).toBeLessThan(1.5);
      expect(20 + pace * 1.5 - e.pos.z).toBeCloseTo(4.6 * Math.cos(e.pitch), 1);
    }
  });
  test('water that it jumps into from the quay', () => {
    // Off the edge, under the surface and up again.
    const path = (t: number): Vec => v3(-26 - 3 * t, t < 0.2 ? 3.6 : t < 0.86 ? Math.max(-1.9, 3.6 - 13 * (t - 0.2) ** 2) : -1.9 + 1.6 * Math.min(1, (t - 0.86) / 0.6), 24);
    const { jolt, e } = follow(path, 3, -Math.PI / 2);
    expect(jolt).toBeLessThan(14);
    expect(e.pos.y).toBeGreaterThan(0.3);
  });
  test('and from higher up, for a moment deep below', () => {
    const deep = (t: number): number => -0.9 - 2 * (1 - Math.exp(-7.5 * (t - 0.79)));
    const path = (t: number): Vec => v3(-26 - 3 * t, t < 0.2 ? 3.6 : t < 0.79 ? 3.6 - 13 * (t - 0.2) ** 2 : t < 1.3 ? deep(t) : deep(1.3) + (-0.3 - deep(1.3)) * Math.min(1, (t - 1.3) / 0.6), 24);
    const { jolt, e } = follow(path, 3, -Math.PI / 2);
    expect(jolt).toBeLessThan(14);
    expect(e.pos.y).toBeGreaterThan(0.3);
  });
});
describe('down with a bean that falls or dives', () => {
  type State = 'stands' | 'falls' | 'floats' | 'dives';
  /** The most that the lens gets faster or slower from one picture to the next, m/s, and how high it is once in every picture. */
  const run = (path: (t: number) => { at: Vec; is: State }, secs: number, yaw: number, pitch: number): { jolt: number; high: (t: number) => number } => {
    const me = { grounded: true, feet: 0, swim: false, dive: undefined as object | undefined };
    const m = { ...nobody, players: new Map([[1, me]]), you: 1, time: 0, shown: 0 } as unknown as Mirror & { time: number; shown: number };
    const e = lens();
    [e.yaw, e.pitch] = [yaw, pitch];
    let [was, v, jolt] = [v3(), v3(), 0];
    const highs: number[] = [];
    for (let i = -90; i < secs / STEP; i++) {
      const { at, is } = path(Math.max(0, i * STEP));
      Object.assign(me, { grounded: is === 'stands', swim: is === 'floats', dive: is === 'dives' ? {} : undefined });
      e.diving = is === 'dives';
      m.time = m.shown = 2 + i * STEP;
      e.update(m, terrain, [], at, STEP, 0, 0, 0, false);
      const go = v3((e.pos.x - was.x) / STEP, (e.pos.y - was.y) / STEP, (e.pos.z - was.z) / STEP);
      if (i > -30) jolt = Math.max(jolt, Math.hypot(go.x - v.x, go.y - v.y, go.z - v.z));
      if (i >= 0) highs.push(e.pos.y);
      [was, v] = [{ ...e.pos }, go];
    }
    return { jolt, high: (t) => highs[Math.round(t / STEP)] };
  };
  test('past the edge of a quay the ground neither stops the lens with a jerk nor lets it go with one', () => {
    for (const up of [0.6, 4, 11]) {
      const hits = Math.sqrt((3.3 + up) / 13);
      const { jolt, high } = run((t) => {
        const s = Math.max(0, t - 0.3);
        const d = s - hits;
        const y = d < 0 ? 3 + up - 13 * s * s : d < 0.5 ? -0.3 - 2.4 * (1 - Math.exp(-7 * d)) : -2.6 + 2.2 * Math.min(1, (d - 0.5) / 0.9);
        return { at: v3(-27 - 3 * s, y, 24), is: s <= 0 ? 'stands' : d < 0 ? 'falls' : 'floats' };
      }, 4, -Math.PI / 2, -0.16);
      expect(jolt, `${up}`).toBeLessThan(8);
      expect(high(3.9), `${up}`).toBeGreaterThan(0.3);
    }
  });
  test('it goes under water and comes up again without a leap, wherever it looks', () => {
    for (const pitch of [-0.6, -0.16, 0.25]) {
      const { jolt, high } = run((t) => {
        const y = t < 0.5 ? -0.3 : t < 2.2 ? -0.3 - 1.9 * (t - 0.5) : Math.min(-0.3, -3.53 + 2.4 * Math.max(0, t - 2.6));
        return { at: v3(6 + 3 * t, y, 96), is: y < -0.45 ? 'dives' : 'floats' };
      }, 5, 0.3, pitch);
      // The surface is passed in one picture: from 7 cm above to 7 cm below.
      expect(jolt, `${pitch}`).toBeLessThan(10);
      expect(high(0.4), `${pitch}`).toBeGreaterThan(0.1);
      expect(high(1.6), `${pitch}`).toBeLessThan(-0.05);
      expect(high(4.9), `${pitch}`).toBeGreaterThan(0.1);
    }
  });
});
describe('behind a bean in the air', () => {
  /** Runs along x over ground of its own making; `path` tells where the bean is and whether it is in the air. How near the lens came to it, m, and how fast, m/s. */
  const run = (ground: (x: number) => number, path: (t: number) => { at: Vec; air: boolean }, secs: number, pitch: number): { least: number; rate: number; goal: number } => {
    const me = { grounded: true, feet: 0 };
    const m = { ...nobody, players: new Map([[1, me]]), you: 1, time: 0, shown: 0 } as unknown as Mirror & { time: number; shown: number };
    const land = { ground: (x: number) => ground(x), at: (x: number) => ground(x) } as unknown as Terrain;
    const e = lens();
    [e.yaw, e.pitch] = [Math.PI / 2, pitch];
    let [was, least, rate] = [0, 99, 0];
    for (let i = -90; i < secs / STEP; i++) {
      const { at, air } = path(Math.max(0, i * STEP));
      me.grounded = !air;
      m.time = m.shown = 2 + i * STEP;
      e.update(m, land, [], at, STEP, 0, 0, 0, false);
      const far = Math.hypot(e.pos.x - at.x, e.pos.y - at.y, e.pos.z - at.z);
      if (i > 0) {
        least = Math.min(least, Math.hypot(e.pos.x - at.x, e.pos.z - at.z));
        rate = Math.max(rate, (was - far) / STEP);
      }
      was = far;
    }
    return { least, rate, goal: 4.6 * Math.cos(e.pitch) };
  };
  test('that hops from stone to stone over deep gaps the lens stays where it is', () => {
    const { least, goal } = run((x) => (((x % 4.5) + 4.5) % 4.5 < 1.5 ? 4 : 0), (t) => {
      const s = t % 0.625;
      return { at: v3(1.2 + 7.2 * t, 4.55 + (s < 0.5 ? 6.5 * s - 13 * s * s : 0), 0), air: s < 0.5 };
    }, 3, -0.2);
    expect(least).toBeGreaterThan(goal - 0.4);
  });
  test('that walks off a high edge the lens comes nearer in good time, and not all at once', () => {
    const { rate } = run((x) => (x < 0 ? 3 : 0), (t) => {
      const s = Math.max(0, t - 0.4);
      const y = 3.55 - 13 * s * s;
      return { at: v3(4.4 * (t - 0.4), Math.max(0.55, y), 0), air: s > 0 && y > 0.55 };
    }, 2, -0.05);
    expect(rate).toBeLessThan(10);
  });
});
test('turned by hand beside a wall the lens comes in before it, and is never pushed', () => {
  const seen = new Set<string>();
  for (const b of WALLS.filter((w) => !seen.has(w.kind) && seen.add(w.kind))) for (const off of [0.5, 1, 3]) for (const rate of [1.5, 4, 8]) {
    const at = beside(b, 0, b.half![2] + off);
    if (Math.abs(at.y - b.y) > 2) continue;
    const e = lens();
    [e.yaw, e.pitch] = [b.yaw, -0.1];
    let [was, v] = [0, 0];
    let [jolt, stays] = [0, 0];
    for (let i = 0; i < 120 + ((2 * Math.PI) / rate) * 120; i++) {
      if (i > 120) e.yaw += (rate * Math.min(1, (i - 120) / 12)) / 120;
      e.update(nobody, terrain, [], at, 1 / 120, 0, 0, 0, false);
      const d = Math.hypot(e.pos.x - at.x, e.pos.y - at.y - 0.42, e.pos.z - at.z);
      const go = (d - was) * 120;
      if (i > 120) jolt = Math.max(jolt, Math.abs(go - v));
      [was, v] = [d, go];
      if (i <= 120) continue;
      const deep = inside(b, e.pos);
      stays = deep > 0.01 ? stays + 1 / 120 : 0;
      expect(deep, `${b.kind} ${off} ${rate}`).toBeLessThan(BRIEF);
      expect(stays, `${b.kind} ${off} ${rate}`).toBeLessThan(MOMENT);
    }
    expect(jolt, `${b.kind} ${off} ${rate}`).toBeLessThan(16);
  }
});

test('past a wall that the lens has behind it, it comes in and goes out again, and is never pushed', () => {
  const seen = new Set<string>();
  for (const b of WALLS.filter((w) => !seen.has(w.kind) && seen.add(w.kind))) for (const off of [0.5, 1.5]) for (const look of [0, Math.PI / 4, -Math.PI / 4]) for (const pace of [4.4, 7.2]) {
    const long = b.half![0] + 4;
    const ends = [-long, long].map((x) => beside(b, x, b.half![2] + off));
    if (ends.some((p) => Math.abs(p.y - b.y - 0.55) > 0.3)) continue;
    const e = lens();
    [e.yaw, e.pitch] = [b.yaw + look, -0.2];
    let [was, v] = [v3(), v3()];
    let [jolt, stays] = [0, 0];
    const n = ((2 * long) / pace) * 120;
    for (let i = -120; i < n; i++) {
      const at = beside(b, -long + (2 * long * Math.max(0, i)) / n, b.half![2] + off);
      e.update(nobody, terrain, [], at, 1 / 120, 0, 0, 0, false);
      const go = v3((e.pos.x - was.x) * 120, (e.pos.y - was.y) * 120, (e.pos.z - was.z) * 120);
      if (i > 12) jolt = Math.max(jolt, Math.hypot(go.x - v.x, go.y - v.y, go.z - v.z));
      [was, v] = [{ ...e.pos }, go];
      if (i <= 12) continue;
      const deep = inside(b, e.pos);
      stays = deep > 0.01 ? stays + 1 / 120 : 0;
      expect(deep, `${b.kind} ${off} ${look.toFixed(1)} ${pace}`).toBeLessThan(BRIEF);
      expect(stays, `${b.kind} ${off} ${look.toFixed(1)} ${pace}`).toBeLessThan(MOMENT);
    }
    expect(jolt, `${b.kind} ${off} ${look.toFixed(1)} ${pace}`).toBeLessThan(16);
  }
});

test('round a trunk or an igloo the lens has as much room on every side, as they are no boxes', () => {
  let n = 0;
  for (const b of WALLS.filter((w) => w.round)) for (const look of [1, -1]) {
    const far: number[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 2 * Math.PI;
      const r = b.half![0] + PLAYER_RADIUS + 0.02;
      const at = v3(b.x + Math.sin(a) * r, b.y + 0.61, b.z + Math.cos(a) * r);
      if (Math.abs(terrain.ground(at.x, at.y + 1, at.z) - b.y) > 0.2 || WALLS.some((w) => w !== b && Math.hypot(w.x - at.x, w.z - at.z) < 6 + Math.hypot(w.half![0], w.half![2]))) continue;
      // It looks past it.
      const e = lens();
      [e.yaw, e.pitch] = [a + (look * Math.PI) / 2, -0.2];
      for (let k = 0; k < 90; k++) e.update(nobody, terrain, [], at, 1 / 60, 0, 0, 0, false);
      far.push(Math.hypot(e.pos.x - at.x, e.pos.z - at.z));
    }
    if (far.length < 8) continue;
    n++;
    expect(Math.max(...far) - Math.min(...far), `${b.kind} ${look}`).toBeLessThan(0.3);
  }
  expect(n).toBeGreaterThan(1);
});

test('when the keys push a bean round the corner of a wall, the lens has come in before the wall is in between', () => {
  const seen = new Set<string>();
  let n = 0;
  for (const b of WALLS.filter((w) => !w.round && !seen.has(w.kind) && seen.add(w.kind))) for (const side of [1, -1]) for (const look of [0.8, -0.8]) {
    // It has run into the narrow end, stands there for a moment, slides to the edge and off along the side, faster and faster.
    const [w, , d] = b.half!;
    const out = PLAYER_RADIUS + 0.02;
    const [cs, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
    const place = (u: number, v: number): Vec => v3(b.x + u * cs + v * sn, b.y + 0.61, b.z - u * sn + v * cs);
    const path = (s: number): Vec => (s < 0.1 ? place(w - 0.1 + s, side * (d + out)) : s < 0.1 + out * 1.57 ? place(w + Math.sin((s - 0.1) / out) * out, side * (d + Math.cos((s - 0.1) / out) * out)) : place(w + out, side * (d - (s - 0.1 - out * 1.57))));
    if ([0, 1, 2].some((s) => Math.abs(terrain.ground(path(s).x, b.y + 1.6, path(s).z) - b.y) > 0.2 || WALLS.some((o) => o !== b && Math.hypot(o.x - path(s).x, o.z - path(s).z) < 6 + Math.hypot(o.half![0], o.half![2])))) continue;
    const e = lens();
    const to = b.yaw + (side > 0 ? Math.PI : 0);
    [e.yaw, e.pitch] = [to + look, -0.2];
    let [was, v, jolt, least] = [v3(), v3(), 0, 9];
    for (let i = -120; i < 40; i++) {
      const t = Math.max(0, i) / 60;
      const s = Math.min(9 * t * t, 7.2 * t);
      e.update(nobody, terrain, [], path(s), 1 / 60, 0, 0, 0, false);
      const go = v3((e.pos.x - was.x) * 60, (e.pos.y - was.y) * 60, (e.pos.z - was.z) * 60);
      if (i > -100) jolt = Math.max(jolt, Math.hypot(go.x - v.x, go.y - v.y, go.z - v.z));
      if (i > 0) least = Math.min(least, Math.hypot(e.pos.x - path(s).x, e.pos.z - path(s).z));
      [was, v] = [{ ...e.pos }, go];
    }
    // The wall does come in between.
    if (least < 1.5) n++;
    expect(jolt, `${b.kind} ${side} ${look}`).toBeLessThan(16);
  }
  expect(n).toBeGreaterThan(4);
});

describe('with walls that somebody has built', () => {
  beforeAll(() => RAPIER.init());
  test('a cart, a boat, a crane and a door that come between do not pull the lens in with a leap', () => {
    for (const kind of ['cart', 'hawker', 'boat', 'crane', 'door'] as const) for (const [yaw, off] of [[0, 0.4], [0.7, -0.6], [2.4, 0.9]]) {
      const m = new Mirror();
      const host = new Host(RAPIER, 1, false);
      host.join((x) => m.take(JSON.parse(JSON.stringify(x))), 'a', 1);
      const w = host.game.world;
      const con = buildPreset(kind);
      con.id = w.id();
      con.pos = gridCentre(-160, 7, 80);
      w.rebuild(con);
      w.setLive(con, true);
      for (let i = 0; i < 40; i++) {
        host.advance(STEP);
        m.frame(STEP, STEP * (1 - host.rest), 1e9);
      }
      const e = lens();
      [e.yaw, e.pitch] = [yaw, -0.2];
      let [was, v, jolt, least] = [v3(), v3(), 0, 9];
      for (let i = -90; i < 110; i++) {
        // Right through it, as somebody comes who hops over it or slips round its end.
        const far = -5 + Math.max(0, i * STEP) * 7;
        const at = v3(-80 + Math.sin(yaw) * far + Math.cos(yaw) * off, terrain.at(-80, 40) + 0.62, 40 + Math.cos(yaw) * far - Math.sin(yaw) * off);
        e.update(m, terrain, [], at, STEP, 0, 0, 0, false);
        const go = v3((e.pos.x - was.x) / STEP, (e.pos.y - was.y) / STEP, (e.pos.z - was.z) / STEP);
        if (i > 0) jolt = Math.max(jolt, Math.hypot(go.x - v.x, go.y - v.y, go.z - v.z));
        if (i > 0) least = Math.min(least, Math.hypot(e.pos.x - at.x, e.pos.z - at.z));
        [was, v] = [{ ...e.pos }, go];
      }
      expect(jolt, `${kind} ${yaw}`).toBeLessThan(10);
      if (kind !== 'crane' && kind !== 'door') expect(least, `${kind} ${yaw}`).toBeGreaterThan(4);
    }
  });
  test('the lens follows a bean calmly that squeezes between two of them', () => {
    const m = new Mirror();
    const host = new Host(RAPIER, 1, false);
    host.join((x) => m.take(JSON.parse(JSON.stringify(x))), 'a', 1);
    const w = host.game.world;
    for (const x of [0, 7]) {
      const b = new Builder();
      b.box('wood', 0, 0, 0, 5, 2, 1);
      b.con.id = w.id();
      b.con.pos = gridCentre(-126 + x, 6, 76);
      w.rebuild(b.con);
      w.setLive(b.con, false);
    }
    for (let i = 0; i < 20; i++) {
      host.advance(STEP);
      m.frame(STEP, STEP * (1 - host.rest), 1e9);
    }
    expect(m.cons.size).toBeGreaterThan(1);
    const e = lens();
    [e.yaw, e.pitch] = [Math.PI, -0.25];
    let [was, v] = [v3(), v3()];
    let jolt = 0;
    for (let i = -60; i < 210; i++) {
      e.update(m, terrain, [], v3(-59.75, 3.62, 41 - Math.max(0, i * STEP) * 2), STEP, 0, 0, 0, false);
      const go = v3((e.pos.x - was.x) / STEP, (e.pos.y - was.y) / STEP, (e.pos.z - was.z) / STEP);
      if (i > 0) jolt = Math.max(jolt, Math.hypot(go.x - v.x, go.y - v.y, go.z - v.z));
      [was, v] = [{ ...e.pos }, go];
    }
    expect(jolt).toBeLessThan(10);
  });
  test('the lens has come in before a bean that jumps off one is behind it', () => {
    for (const steps of [5, 9]) for (const pitch of [-0.05, -0.25]) {
      const m = new Mirror();
      const host = new Host(RAPIER, 1, false);
      const { id } = host.join((x) => m.take(JSON.parse(JSON.stringify(x))), 'a', 1) as Peer;
      const w = host.game.world;
      for (let k = 0; k < steps; k++) {
        const b = new Builder();
        b.box('wood', 0, 0, -3, 1, k, 3);
        b.con.id = w.id();
        b.con.pos = gridCentre((k - 3) * 2, 6, 80);
        w.rebuild(b.con);
        w.setLive(b.con, false);
      }
      w.players.get(id)!.body.setTranslation({ x: -8, y: 3.8, z: 40 }, true);
      const e = lens();
      [e.yaw, e.pitch] = [Math.PI / 2, pitch];
      let [was, v] = [v3(), v3()];
      let [jolt, near] = [0, 9];
      for (let i = 0; i < 330; i++) {
        host.receive(id, { t: 'input', input: { ...idleInput(), mx: i > 60 ? 1 : 0, yaw: Math.PI / 2 } });
        host.advance(STEP);
        m.frame(STEP, STEP * (1 - host.rest), 1e9);
        const me = m.players.get(m.you)?.track.p;
        if (!me) continue;
        e.update(m, terrain, [], me, STEP, 0, 0, 0, false);
        const go = v3((e.pos.x - was.x) / STEP, (e.pos.y - was.y) / STEP, (e.pos.z - was.z) / STEP);
        if (i > 60) jolt = Math.max(jolt, Math.hypot(go.x - v.x, go.y - v.y, go.z - v.z));
        if (i > 60) near = Math.min(near, Math.hypot(e.pos.x - me.x, e.pos.z - me.z));
        [was, v] = [{ ...e.pos }, go];
      }
      expect(m.players.get(m.you)!.track.p.x, 'over it').toBeGreaterThan(steps - 1);
      expect(jolt, `${steps} ${pitch}`).toBeLessThan(16);
      expect(near).toBeLessThan(3);
    }
  });
});
