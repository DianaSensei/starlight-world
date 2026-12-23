import { expect, test } from 'vitest';
import { RACES } from './races';
import { BUILDINGS } from './town';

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
