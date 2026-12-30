import { BUILDINGS, qAxis, qMul, qYaw, rotate, smoothstep, v3, ZONES, type Terrain, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Batches } from './batches';
import { room } from './beans';
import { lampColor } from './town';

/** What lights the streets: the order of the lamps that know the time. */
const BY = 'lamps';
/** Lamps beside the paths, and which way their arm reaches: over the path. */
export const STREET: readonly { x: number; z: number; yaw: number }[] = [
  // Round the court of the yard.
  ...[45, 135, 225, 315].map((d) => ((a) => ({ x: -72 + Math.sin(a) * 9.7, z: 40 + Math.cos(a) * 9.7, yaw: a + Math.PI }))((d * Math.PI) / 180)),
  // Along its four paths, on one side and then on the other.
  ...([[-60, 1], [-54, -1], [-48, 1], [-82.6, -1], [-88.4, 1]] as const).map(([x, s]) => ({ x, z: 40 + s * 2.75, yaw: s > 0 ? Math.PI : 0 })),
  ...([[51.4, 1], [57, -1], [28.6, -1]] as const).map(([z, s]) => ({ x: -72 + s * 2.75, z, yaw: s > 0 ? -Math.PI / 2 : Math.PI / 2 })),
  // From the canal to the market.
  ...([[-23.6, 1], [-14.6, -1], [-10.6, 1]] as const).map(([x, s]) => ({ x, z: 40 + s * 2.75, yaw: s > 0 ? Math.PI : 0 })),
  // Outside the ring of stalls.
  ...[14, 45, 74, 105, 134, 194, 222, 250, 290, 317, 344].map((d) => ((a) => ({ x: 14 + Math.sin(a) * 25.2, z: 38 + Math.cos(a) * 25.2, yaw: a + Math.PI }))((d * Math.PI) / 180)),
];
/** The stone lanterns by the bridge and at the shrine have a flame as well. */
const STONES = BUILDINGS.filter((b) => b.kind === 'toro');
/** The hook on the crook of the pole, and how far below it the middle of the lantern hangs, m. */
const HOOK = v3(0.004, 2.71, 0.545);
const HANGS = 0.3;
const SIZE = 0.86;
const WARM = lampColor(3);
const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);

interface Lamp {
  foot: Vec;
  yaw: number;
  /** The darkness it waits for: those by the market come first. */
  dusk: number;
  /** How far it has grown out of the ground, and how far it burns, 0..1. */
  up: number;
  k: number;
}
/** Street lamps that come on by themselves at dusk, one after the other, once somebody has shown the town how. */
export class Street {
  private readonly lamps: Lamp[];
  private fresh = true;

  constructor(land: Terrain, private readonly covered: (x: number, z: number) => boolean) {
    this.lamps = STREET.map(({ x, z, yaw }) => ({ foot: v3(x, land.at(x, z), z), yaw, dusk: 0.12 + 0.0042 * Math.hypot(x - ZONES.market.x, z - ZONES.market.z), up: 0, k: 0 }));
  }

  /** Another town: nothing of the last one goes on. */
  forget(): void {
    this.fresh = true;
  }
  draw(b: Batches, done: readonly string[], dt: number, time: number, night: number, eye: Vec, me: Vec | undefined, spots: LampSpot[]): void {
    const has = done.includes(BY);
    this.lamps.forEach((l, i) => {
      // Whoever builds here needs the room.
      const stands = has && !this.covered(l.foot.x, l.foot.z);
      const wants = stands && night > l.dusk;
      // A town that is opened again looks the way it was left.
      l.up = this.fresh ? Number(stands) : stands ? Math.min(1, l.up + dt * 1.4) : Math.max(0, l.up - dt * 3);
      l.k = this.fresh ? Number(wants) : wants && l.up > 0.9 ? Math.min(1, l.k + dt * 1.5) : Math.max(0, l.k - dt * 1.5);
      if (l.up <= 0) return;
      const q = qYaw(l.yaw);
      // It springs up out of the ground a little too far, and back.
      const s = l.up * (1 + 0.12 * Math.sin(l.up * Math.PI));
      b.lay('t_streetlamp', l.foot, q, s, s, s, 0, 1);
      const flare = l.k > 0 && l.k < 1 ? Math.sin(l.k * Math.PI) : 0;
      // It swings from the hook, along the path and across it.
      const w = qMul(q, qMul(qAxis(X, Math.sin(time * 1.2 + i * 2.1) * 0.05), qAxis(Z, Math.cos(time * 0.9 + i) * 0.045)));
      const h = rotate(q, HOOK);
      const d = rotate(w, v3(0, -HANGS * s, 0));
      const at = v3(l.foot.x + h.x * s + d.x, l.foot.y + h.y * s + d.y, l.foot.z + h.z * s + d.z);
      const size = SIZE * s * room(at, eye, me);
      if (size > 0.02) b.lay('t_lantern', at, w, size, size, size, 3, 0.34 + l.k * (0.64 + 0.04 * Math.sin(time * 8 + i * 5)) + flare * 0.8);
      if (l.k > 0.02) spots.push({ x: at.x, y: at.y - 0.2, z: at.z, k: 1.45 * l.k + flare, c: WARM, r: 12, halo: 0.7 * l.k, up: 0.2 });
    });
    const k = has ? smoothstep(0.15, 0.4, night) : 0;
    if (k > 0.02) for (const t of STONES) spots.push({ x: t.x, y: t.y + 0.94, z: t.z, k: 1.1 * k, c: WARM, r: 9, halo: 0.45 * k });
    this.fresh = false;
  }
}
