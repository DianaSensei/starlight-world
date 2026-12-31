import { readFileSync } from 'node:fs';
import path from 'node:path';
import { BUILDINGS, DEPOTS, SKY, Terrain, v3, ZONES, type Vec } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import type { Model } from '../gfx/kit';
import { taken } from '../gfx/land';
import { readKit } from '../gfx/pack';
import { TRIPS } from '../play/trips';
import { AIRYARD, GARDEN, HEARTS, keyOf, taleOf, type Tale } from './garden';

const t = new Terrain();
let models: Map<string, Model>;
beforeAll(async () => {
  const f = readFileSync(path.resolve(__dirname, '../../public/dress.bin'));
  models = await readKit(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer);
});
const town = (done: string[], great?: number): Parameters<typeof taleOf>[0] => ({ town: { done, orders: great === undefined ? [] : [{ id: 'great', done: great }] } }) as unknown as Parameters<typeof taleOf>[0];
const at = (name: string): Vec => GARDEN.find((g) => g.name === name)!.at;
function corners(name: string): Vec[] {
  const { pos } = models.get(name)!;
  const o = at(name);
  return Array.from({ length: pos.length / 3 }, (_, i) => v3(pos[i * 3] + o.x, pos[i * 3 + 1] + o.y, pos[i * 3 + 2] + o.z));
}

test('the garden in the clouds tells how far the town is', () => {
  const shown = (x: Tale): string[] => GARDEN.filter((g) => g.when?.(x) !== false).map((g) => g.name);
  expect(taleOf(town([]))).toEqual({ eggs: false, hearts: 0, great: false });
  expect(taleOf(town(['eggs'], 2))).toEqual({ eggs: true, hearts: 2, great: false });
  expect(taleOf(town(['eggs', 'great']))).toEqual({ eggs: true, hearts: 3, great: true });
  expect(taleOf({ town: undefined })).toEqual({ eggs: false, hearts: 0, great: false });
  // Whoever mends the lantern has cleared their things away by the time it burns.
  expect(shown(taleOf(town(['eggs'], 2)))).toContain('d_lampwork');
  expect(shown(taleOf(town(['great'])))).not.toContain('d_lampwork');
  expect(shown(taleOf(town(['great'])))).toContain('d_lampfeast');
  // Only what changes something is laid anew.
  expect(keyOf(taleOf(town([], 1)))).toBe(keyOf(taleOf(town([], 2))));
  expect(keyOf(taleOf(town(['eggs'], 1)))).not.toBe(keyOf(taleOf(town([], 1))));
});

test('all of it has a model, and nothing big stands where nobody can touch it', () => {
  const lamp = BUILDINGS.find((b) => b.kind === 'greatlamp')!;
  for (const { name } of GARDEN) {
    for (const p of corners(name)) {
      const ground = p.y > SKY.h - 3 ? SKY.h : t.at(p.x, p.z);
      const off = Math.hypot(p.x - lamp.x, p.z - lamp.z);
      // On the stones of the lantern, or over the head of a bean between its pillars.
      if (p.y - ground > 0.45 && !(name.startsWith('d_lamp') && (off < 2.05 || p.y - ground > 1.9))) expect.fail(`${name}: ${(p.y - ground).toFixed(2)} m high at ${p.x.toFixed(1)} ${p.z.toFixed(1)}`);
      expect(p.y - ground, name).toBeGreaterThan(-0.2);
    }
  }
});

test('the hearts stand in their flowers, and the way there is free of grass', () => {
  const stand = corners('d_lampstand');
  for (const h of HEARTS) {
    // The foot of a heart is 0.24 m below its middle, and the bronze right under that.
    const under = stand.filter((p) => Math.hypot(p.x - h.x, p.z - h.z) < 0.07).map((p) => p.y);
    expect(Math.abs(Math.max(...under) - (h.y - 0.24))).toBeLessThan(0.02);
  }
  for (const p of corners('d_skyway')) if (Math.abs(p.x - SKY.x) < 1) expect(taken(p.x, p.z), `${p.x} ${p.z}`).toBe(true);
});

test('aircraft are put together where the paint says so, clear of the ring and the store', () => {
  const { yard } = TRIPS.find((x) => x.order === 'eggs')!;
  expect([yard.x, yard.z]).toEqual([AIRYARD.x, AIRYARD.z]);
  const wide = 1.75;
  expect(yard.x - wide - ZONES.hill.x).toBeGreaterThan(ZONES.hill.r);
  for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) expect(Math.hypot(yard.x + x * wide * 0.7 - DEPOTS.hill.x, yard.z + z * wide * 0.7 - DEPOTS.hill.z)).toBeGreaterThan(1.4);
});
