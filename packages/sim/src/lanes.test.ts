import { expect, test } from 'vitest';
import { CRAGS, cragR } from './crags';
import { BUOYS, LANES, laneOf, seaway } from './lanes';
import { COVES, HARBOURS, inCove, rawHeight } from './terrain';
import { ZONES } from './town';

/** How far the nearest shallows or the nearest rock is. A boat lies a metre deep at most. */
const rocks = CRAGS.filter((c) => c.y + cragR(c) > -1.2);
function room(x: number, z: number): number {
  let m = Math.min(12, ...rocks.map((c) => Math.hypot(c.x - x, c.z - z) - cragR(c)));
  for (let r = 0.5; r < m; r += 0.5) for (let a = 0; a < 24; a++) if (rawHeight(x + Math.cos((a / 24) * 2 * Math.PI) * r, z + Math.sin((a / 24) * 2 * Math.PI) * r) > -1.2) m = r;
  return m;
}
const legs = (id: string): { x: number; z: number; left: number }[] => {
  const { road } = LANES.find((l) => l.id === id)!;
  const out: { x: number; z: number; left: number }[] = [];
  let left = 0;
  for (let i = road.length - 1; i > 0; i--) {
    const [a, b] = [road[i], road[i - 1]];
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    for (let d = 0; d < long; d += 1) out.push({ x: a.x + ((b.x - a.x) * d) / long, z: a.z + ((b.z - a.z) * d) / long, left: left + d });
    left += long;
  }
  return out;
};

test('a boat has room on both sides all along a lane, up to where it lands', () => {
  for (const { id } of LANES) for (const { x, z, left } of legs(id)) if (left > 14) expect(room(x, z), `${id} at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBeGreaterThan(6);
});

test('lanes start off the quay of the market and end at the ring, or in a cove', () => {
  const [quay] = HARBOURS;
  for (const { id, road } of LANES) {
    expect(Math.hypot(road[0].x - quay.x, road[0].z - quay.z), id).toBeLessThan(18);
    const end = road.at(-1)!;
    const cove = COVES.find((c) => Math.abs(inCove(c, end.x, end.z)[1]) < 2 && Math.abs(inCove(c, end.x, end.z)[0]) < 6);
    if (!cove) expect(Math.hypot(end.x - ZONES[id].x, end.z - ZONES[id].z), id).toBeLessThan(5);
  }
  expect(legs('frost').at(-1)!.left).toBeLessThan(420);
});

test('from each buoy the next one is near, none of them stands in the way, and all of them float', () => {
  for (const { id } of LANES) {
    const row = BUOYS.filter((b) => b.to.includes(id));
    expect(row.length, id).toBeGreaterThan(1);
    const line = legs(id);
    for (const b of row) expect(Math.min(...line.map((p) => Math.hypot(p.x - b.x, p.z - b.z))), `${id} ${b.x.toFixed(0)}, ${b.z.toFixed(0)}`).toBeGreaterThan(3);
    // Along the lane, from the quay out.
    const at = row.map((b) => line.reduce((n, p) => (Math.hypot(p.x - b.x, p.z - b.z) < Math.hypot(n.x - b.x, n.z - b.z) ? p : n)).left).sort((p, q) => q - p);
    for (let i = 0; i + 1 < at.length; i++) expect(at[i] - at[i + 1], `${id} ${i}`).toBeLessThan(32);
    expect(at.at(-1)!, id).toBeLessThan(32);
  }
  for (const b of BUOYS) expect(room(b.x, b.z), `${b.x.toFixed(0)}, ${b.z.toFixed(0)}`).toBeGreaterThan(2);
  expect(BUOYS.length).toBeLessThan(30);
});

test('the way to an island is counted along the lanterns, not through the hills', () => {
  const whole = (id: 'village' | 'forge' | 'frost'): number => legs(id).at(-1)!.left;
  const [quay] = LANES[0].road;
  for (const id of ['village', 'forge', 'frost'] as const) {
    expect(Math.abs(seaway(quay, id) - whole(id)), id).toBeLessThan(6);
    expect(seaway(laneOf(id).road.at(-1)!, id)).toBeLessThan(1);
    // It gets less all the way out, and grows again on the way home.
    let last = Infinity;
    for (const p of [...legs(id)].reverse()) {
      const left = seaway(p, id);
      expect(left, `${id} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBeLessThan(last + 2);
      last = left;
    }
    expect(Math.abs(seaway(laneOf(id).road.at(-1)!, 'quay') - whole(id)), id).toBeLessThan(4);
  }
  // From the volcano to the ice it is not twice round by the market.
  const across = seaway(laneOf('forge').road.at(-1)!, 'frost');
  expect(across).toBeGreaterThan(200);
  expect(across).toBeLessThan(whole('frost'));
});
