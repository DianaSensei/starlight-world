import { BUILDINGS, coldness, fireness, flowAt, resourceNodes, Terrain, ZONES } from '@starlight/sim';
import { expect, test } from 'vitest';
import { isFree, taken } from './land';
import { strew, strewing, touches } from './litter';

const t = new Terrain();
const lay = (share?: number) => strew(t, (x, z, m) => !taken(x, z, m), isFree(taken), share);
const bits = lay();

test('every island has its own things lying about', () => {
  const near = (x: number, z: number, r: number) => new Set(bits.filter((b) => Math.hypot(b.at.x - x, b.at.z - z) < r).map((b) => b.name.replace(/\d/, '')));
  expect([...near(126, 72, 45)]).toEqual(expect.arrayContaining(['d_wrack', 'd_wood', 'd_creep', 'd_frond', 'd_dune', 'd_pebble']));
  expect([...near(114, -58, 46)]).toEqual(expect.arrayContaining(['d_vent', 'd_slab', 'd_sprout', 'd_cinder']));
  expect([...near(-98, -88, 46)]).toEqual(expect.arrayContaining(['d_block', 'd_balls', 'd_ridge', 'd_tussock']));
  for (const b of bits) {
    if (/ridge|tussock|block|balls/.test(b.name)) expect(coldness(b.at.x, b.at.z)).toBeGreaterThan(0.5);
    if (/vent|slab|sprout|cinder/.test(b.name)) expect(fireness(b.at.x, b.at.z)).toBeGreaterThan(0.4);
  }
});

test('nothing lies in a building, on a court, in the ore or in the lava', () => {
  const nodes = resourceNodes(t);
  for (const b of bits) {
    const { x, z } = b.at;
    for (const h of BUILDINGS) if (h.half && Math.abs(h.y - b.at.y) < 4) expect(Math.hypot(h.x - x, h.z - z), `${b.name} in ${h.kind}`).toBeGreaterThan(Math.max(h.half[0], h.half[2]));
    for (const c of Object.values(ZONES)) expect(Math.hypot(c.x - x, c.z - z)).toBeGreaterThan(c.r);
    if (!b.name.startsWith('d_wrack')) for (const n of nodes) expect(Math.hypot(n.x - x, n.z - z)).toBeGreaterThan(1);
    if (fireness(x, z) > 0.4) expect(flowAt(x, z)?.off ?? 9).toBeGreaterThan(1.5);
    expect(Math.abs(t.at(x, z) - b.at.y)).toBeLessThan(0.05);
  }
});

test('it is the same every time, and less of it for slow machines', () => {
  expect(lay()).toEqual(bits);
  expect(lay(0.5).length).toBeLessThan(bits.length * 0.62);
});

test('it can be laid in small steps', () => {
  const work = strewing(t, (x, z, m) => !taken(x, z, m), isFree(taken));
  let steps = 0;
  while (!work.next().done) steps++;
  expect(steps).toBeGreaterThan(200);
});

test('a thing makes room for a floor that reaches any part of it', () => {
  const floor = (x: number, z: number): boolean => x > 1 && x < 1.5 && z > -0.25 && z < 0.25;
  expect(touches({ x: 0, y: 0, z: 0 }, 1.6, floor)).toBe(true);
  expect(touches({ x: 0, y: 0, z: 0 }, 0.6, floor)).toBe(false);
  expect(touches({ x: 1.2, y: 0, z: 0 }, 0.1, floor)).toBe(true);
});
