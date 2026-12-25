import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import type { Mirror } from '@starlight/net';
import { expect, test } from 'vitest';
import { BUILDINGS, Terrain } from '@starlight/sim';
import { SHAPE, type Print, type Prints } from '../gfx/prints';
import type { Weather } from '../gfx/weather';
import type { Batches } from './batches';
import { oldTracks, PrintView, softness } from './prints';

const t = new Terrain();
const FROST = [-90, -72] as const;

test('snow and sand take prints, grass, stone and the sea do not', () => {
  expect(softness(t, ...FROST, 0)).toBe(1);
  expect(softness(t, 128, 60, 0)).toBeGreaterThan(0.8);
  expect(softness(t, -45, 20, 0)).toBe(0);
  expect(softness(t, -45, 20, 0.9)).toBeGreaterThan(0.8);
  // The market is swept in winter.
  expect(softness(t, 14, 50, 0.9)).toBe(0);
  expect(softness(t, -20, 120, 0)).toBe(0);
});

test('old tracks are the same every time, lie on soft ground and lead round what stands there', () => {
  const all = [...oldTracks(t)];
  expect(all.length).toBeGreaterThan(900);
  expect(all).toEqual([...oldTracks(t)]);
  expect(all.filter((p) => softness(t, p.x, p.z, 0) > 0.5).length / all.length).toBeGreaterThan(0.95);
  const solid = BUILDINGS.filter((b) => b.half && ['igloo', 'snowbean', 'icecrystal', 'board'].includes(b.kind));
  expect(solid.length).toBeGreaterThan(5);
  for (const b of solid) {
    const r = Math.min(b.half![0], b.half![2]) * 0.8;
    expect(all.filter((p) => Math.hypot(p.x - b.x, p.z - b.z) < r).length, `${b.kind} ${b.x} ${b.z}`).toBeLessThan(3);
  }
});

test('a shoe presses once where it comes down, and not while it is lifted or stands', () => {
  const made: Print[] = [];
  const map = { add: (p: Print, still = false) => void (still || made.push(p)), run: () => undefined } as unknown as Prints;
  const v = new PrintView(t, map);
  let foot = { x: 0, y: 0, z: 0, k: 1, yaw: 0, up: { x: 0, y: 1, z: 0 } };
  const b = { get: (n: string) => ({ spots: () => (n === 'b_foot' ? [foot] : []) }) } as unknown as Batches;
  const eye = { position: { x: FROST[0], y: 6, z: FROST[1] }, getDirection: () => ({ x: 0, y: 0, z: 1 }) } as unknown as FreeCamera;
  const draw = (time: number): void => v.draw(b, { players: new Map(), items: new Map() } as unknown as Mirror, { cover: 0, snow: 0, rain: 0, gale: 0 } as Weather, eye, 0.016, time, new Map(), []);
  const at = (dz: number, up: number, lean: number): void => {
    const z = FROST[1] + dz;
    foot = { x: FROST[0], y: t.at(FROST[0], z) + 0.1 + up, z, k: 1, yaw: 0, up: { x: 0, y: Math.cos(lean), z: Math.sin(lean) } };
  };
  at(0, 0.1, 0.4);
  draw(0);
  at(0, 0, 0);
  draw(0.1);
  expect(made).toHaveLength(0);
  at(0.1, 0, 0.4);
  draw(0.2);
  at(0.15, 0, 0.3);
  draw(0.3);
  expect(made).toHaveLength(1);
  expect(made[0].shape).toBe(SHAPE.shoe);
  at(0.9, 0, 0.4);
  draw(0.6);
  expect(made).toHaveLength(2);
});
