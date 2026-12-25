import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import type { Mirror } from '@starlight/net';
import { BUILDINGS, Terrain, v3, type Building, type Vec } from '@starlight/sim';
import { describe, expect, test } from 'vitest';
import { Eye } from './camera';
import { duck, WALLS } from './lane';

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
/** How deep a place lies inside a building, m; below zero outside. */
const inside = (b: Building, p: Vec): number => {
  const [cs, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const [dx, dz] = [p.x - b.x, p.z - b.z];
  const [hx, hy, hz] = b.half!;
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

test('the lens goes round the beams of a gate, evenly, and stays as it is when it passes below them', () => {
  const gates = BUILDINGS.filter((b) => b.kind === 'gate');
  // The beams with the sign, and the roof.
  const parts = gates.flatMap((b) => [{ ...b, y: b.y + 3.1, half: [2.7, 0.38, 0.17] as const }, { ...b, y: b.y + 3.86, half: [2.85, 0.36, 0.68] as const }]);
  const within = (b: Building, p: Vec): number => Math.min(inside(b, p), p.y - b.y);
  let most = 0;
  for (const b of gates) for (const to of [1, -1]) for (const pitch of [-0.16, -0.25, -0.35, -0.45, -0.55, -0.7]) for (const speed of [2, 5]) {
    const e = lens();
    const way = v3(Math.sin(b.yaw) * to, 0, Math.cos(b.yaw) * to);
    [e.yaw, e.pitch] = [b.yaw + (to > 0 ? 0 : Math.PI), pitch];
    let was = 0;
    const seen: number[] = [];
    for (let i = 0; i < 60 + (15 / speed) * 60; i++) {
      const s = -4 + (Math.max(0, i - 60) / 60) * speed;
      const at = v3(b.x + way.x * s, b.y + 0.55, b.z + way.z * s);
      e.update(nobody, terrain, [], at, STEP, 0, 0, speed, pitch < -0.2);
      const y = e.pos.y - at.y;
      if (i > 60) most = Math.max(most, Math.abs(y - was) / STEP);
      if (i > 60) seen.push(y);
      was = y;
      for (const g of parts) expect(within(g, e.pos), `${b.x} ${to} ${pitch} at ${s.toFixed(1)}, ${speed} m/s`).toBeLessThan(0);
    }
    if (pitch === -0.16) expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(0.05);
  }
  expect(most).toBeLessThan(3);
  expect(duck(v3(gates[0].x, gates[0].y + 2, gates[0].z))).toBe(0);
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
