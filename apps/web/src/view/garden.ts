import type { Mirror } from '@starlight/net';
import { qYaw, SKY, v3, ZONES, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Batches } from './batches';

/** How far the town is with what changes the garden in the clouds. */
export interface Tale {
  eggs: boolean;
  /** Hearts of the great lantern that have come up, 0..3. */
  hearts: number;
  great: boolean;
}
export function taleOf({ town }: Pick<Mirror, 'town'>): Tale {
  const great = !!town?.done.includes('great');
  return { eggs: !!town?.done.includes('eggs'), hearts: great ? 3 : (town?.orders.find((o) => o.id === 'great')?.done ?? 0), great };
}

const LAMP = v3(SKY.x, SKY.h, SKY.z - 6);
/** Where aircraft are put together on the hill, the middle of a cell. */
export const AIRYARD = v3(26.75, ZONES.hill.y, -60.75);
/** What lies in the garden in the clouds and on the field on the hill, and when. The models are made in tools/art/garden.py. */
export const GARDEN: readonly { name: string; at: Vec; yaw: number; when?: (t: Tale) => boolean }[] = [
  { name: 'd_skyway', at: v3(SKY.x, SKY.h, SKY.z), yaw: 0 },
  { name: 'd_lampstand', at: LAMP, yaw: 0 },
  { name: 'd_lampwork', at: LAMP, yaw: 0, when: (t) => !t.great },
  { name: 'd_lampfeast', at: LAMP, yaw: 0, when: (t) => t.great },
  { name: 'd_skyeggs', at: v3(SKY.x - 2.35, SKY.h, SKY.z + 2.6), yaw: 0, when: (t) => t.eggs },
  { name: 'd_airyard', at: AIRYARD, yaw: 0 },
  { name: 'd_hillnest', at: v3(31.6, ZONES.hill.y, -55.9), yaw: 0.5 },
];
export const keyOf = (t: Tale): string => GARDEN.map((g) => (g.when?.(t) === false ? '-' : '+')).join('');

/** The bronze flowers that the hearts stand in, on the stones round the foot of the lantern; as in `d_lampstand`. */
export const HEARTS: readonly Vec[] = [-0.72, 0, 0.72].map((a) => v3(LAMP.x + Math.sin(a) * 1.6, LAMP.y + 0.855, LAMP.z + Math.cos(a) * 1.6));
/** Seen from so far away, m. */
const SEEN = 90;

/** Each heart that has come up burns in its flower. */
export function drawHearts(b: Batches, { hearts }: Tale, eye: Vec, time: number, spots: LampSpot[]): void {
  if (!hearts || Math.hypot(LAMP.x - eye.x, LAMP.y - eye.y, LAMP.z - eye.z) > SEEN) return;
  HEARTS.slice(0, hearts).forEach((p, i) => {
    const beat = Math.sin(time * 1.7 + i * 2.1);
    b.lay('c_core', p, qYaw(i * 1.3), 1, 1, 1, 0, 0.95 + 0.2 * beat);
    spots.push({ x: p.x, y: p.y + 0.1, z: p.z, k: 0.55 + 0.08 * beat, c: [1, 0.7, 0.32], r: 5, halo: 0.5 });
  });
}
