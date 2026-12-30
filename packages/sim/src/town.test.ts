import { expect, test } from 'vitest';
import { cragR, CRAGS } from './crags';
import { RACES } from './races';
import { Terrain } from './terrain';
import { BUILDINGS, HOOK_H, HULLS, MOORED, SCALES } from './town';

/** The ways vehicles take between the yards, as the story orders need them, and the races on the ground. */
const LANES: readonly (readonly [string, readonly (readonly [number, number])[]])[] = [
  ['yard to market', [[-58, 40], [-6, 40]]],
  ['market to hill', [[21, 36], [22, 22], [22, 12], [20.8, -6], [20, -20], [20.6, -35], [22, -47]]],
  ...RACES.filter((r) => r.id === 'slope' || r.id === 'snow').map((r) => [r.name, r.rings.map((o) => [o.x, o.z] as const)] as const),
];
/** Half a wide van, and room to steer. */
const ROOM = 1.9;

function toLane(x: number, z: number, lane: readonly (readonly [number, number])[]): number {
  let best = Infinity;
  for (let i = 1; i < lane.length; i++) {
    const [ax, az] = lane[i - 1];
    const [bx, bz] = lane[i];
    const l = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return best;
}

test.each(LANES)('nothing stands in the way: %s', (_name, lane) => {
  const blocking = BUILDINGS.filter((b) => b.half && toLane(b.x, b.z, lane) < ROOM + Math.min(b.half[0], b.half[2]));
  expect(blocking.map((b) => `${b.kind} at ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`)).toEqual([]);
});

test('everything in the town stands on the ground: nothing hovers, nothing has sunk in', () => {
  const t = new Terrain();
  // The lighthouse carries its lamp room, stairs and gallery.
  const carried = ['lamphouse', 'tread', 'gallery', 'rail'];
  const off = BUILDINGS.filter((b) => !carried.includes(b.kind)).filter((b) => Math.abs(b.y - t.ground(b.x, b.y + 1, b.z)) > 0.25).map((b) => `${b.kind} ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`);
  expect(off).toEqual([]);
});

test('boats at their moorings have water under them from bow to stern', () => {
  const t = new Terrain();
  const aground = MOORED.filter((m) => {
    const [w, l] = HULLS[m.kind];
    return [[0, l], [0, -l], [w, 0], [-w, 0], [0, 0]].some(([a, b]) => t.at(m.x + Math.cos(m.yaw) * a + Math.sin(m.yaw) * b, m.z - Math.sin(m.yaw) * a + Math.cos(m.yaw) * b) > -0.8);
  });
  expect(aground.map((m) => `${m.kind} ${m.x}, ${m.z}`)).toEqual([]);
});

test('moored boats swing without knocking together', () => {
  // The line from stern to bow, with the lamp that hangs out over it.
  const spine = (m: (typeof MOORED)[number]): [number, number][] => {
    const l = m.kind === 'thung' ? 0 : HULLS[m.kind][1] + 0.4;
    return Array.from({ length: 13 }, (_, i) => [m.x + Math.sin(m.yaw) * l * (i / 6 - 1), m.z + Math.cos(m.yaw) * l * (i / 6 - 1)]);
  };
  const close = MOORED.flatMap((a, i) =>
    MOORED.slice(i + 1).flatMap((b) => {
      const gap = Math.min(...spine(a).flatMap(([x, z]) => spine(b).map(([u, w]) => Math.hypot(x - u, z - w)))) - (a.kind === 'thung' ? 1 : 0.3) - (b.kind === 'thung' ? 1 : 0.3);
      return gap < 0.1 ? [`${a.kind} ${a.x}, ${a.z} and ${b.kind} ${b.x}, ${b.z}: ${gap.toFixed(2)}`] : [];
    }),
  );
  expect(close).toEqual([]);
});

test('a fish that comes ashore has a scale close by, with room for it to hang', () => {
  const t = new Terrain();
  expect(SCALES).toHaveLength(3);
  for (const s of SCALES) {
    // The largest tuna is as long as the hook is high; it may touch the ground, but not lie on it.
    expect(Math.abs(t.at(s.x, s.z) - s.y), `ground under ${s.x}, ${s.z}`).toBeLessThan(0.35);
    const around = Array.from({ length: 48 }, (_, i) => (i / 48) * Math.PI * 2);
    const wet = [1, 2, 3, 4, 5, 6].find((r) => around.some((a) => t.at(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r) < -0.8));
    expect(wet, `water near ${s.x}, ${s.z}`).toBeDefined();
    const near = BUILDINGS.filter((b) => b.half && b.kind !== 'scale' && Math.hypot(b.x - s.x, b.z - s.z) < Math.max(b.half[0], b.half[2]) + 1);
    expect(near.map((b) => b.kind)).toEqual([]);
    expect(CRAGS.filter((c) => Math.hypot(c.x - s.x, c.z - s.z) < cragR(c) + 1)).toEqual([]);
  }
  expect(HOOK_H).toBeGreaterThan(1.7);
});
