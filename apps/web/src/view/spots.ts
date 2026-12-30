import type { Mirror } from '@starlight/net';
import { add, clamp, DEPOTS, qAxis, qMul, qYaw, rotate, v3, wind, ZONES, type Vec } from '@starlight/sim';
import type { Batches } from './batches';

/** What lies at the three places that the great orders lead to: the yard where goods wait, the quay of the island of fire, the court on the windy hill. The models are made in tools/art/spots.py. */
export const SPOTS: readonly { name: string; at: Vec; yaw: number }[] = [
  { name: 'd_storeyard', at: v3(DEPOTS.home.x, DEPOTS.home.y, DEPOTS.home.z), yaw: 0 },
  { name: 'd_quayforge', at: v3(97.5, 1, -53), yaw: 0 },
  { name: 'd_hillwind', at: v3(ZONES.hill.x, ZONES.hill.y, ZONES.hill.z), yaw: 0 },
];

/** Pinwheels in threes on three sides of the court on the hill; the fourth is where the tools lie. */
const WHIRLS = [0.25, 0.75, -0.75].flatMap((side, i) =>
  [[-0.1, 5.5, 0.8], [0, 5.75, 1.05], [0.09, 5.45, 0.64]].map(([off, r, size], k) => {
    const a = side * Math.PI + off;
    return { at: v3(ZONES.hill.x + Math.sin(a) * r, ZONES.hill.y, ZONES.hill.z + Math.cos(a) * r), size, paint: [1, 3, 2, 8, 6, 7, 4, 1, 5][i * 3 + k] };
  }),
);
/** They grow out of the ground between these, seen from so far away, m: small as they are, nobody sees them come. */
const SEEN = 70;
const WHOLE = 55;
/** How fast they turn, rad/s for every m/s of wind, and at most: any faster and they seem to stand still. */
const TURNS = 1.1;
const FASTEST = 13;

/** They face the wind and tell how strong it is. */
export class Whirls {
  private readonly turned = WHIRLS.map((_, i) => i);

  draw(b: Batches, m: Pick<Mirror, 'shown' | 'sky'>, dt: number, eye: Vec, covered: (x: number, z: number) => boolean): void {
    const grown = clamp((SEEN - Math.hypot(ZONES.hill.x - eye.x, ZONES.hill.z - eye.z)) / (SEEN - WHOLE), 0, 1);
    if (!grown) return;
    WHIRLS.forEach(({ at, size: whole, paint }, i) => {
      const size = whole * grown;
      if (covered(at.x, at.z)) return;
      const w = wind(at.x, at.y + size, at.z, m.shown, m.sky);
      this.turned[i] = (this.turned[i] + Math.min(FASTEST, w.speed * TURNS) * dt) % (Math.PI * 2);
      const face = qYaw(Math.atan2(-w.x, -w.z));
      b.lay('t_whirlpole', at, face, size, size, size);
      b.lay('t_whirl', add(at, rotate(face, v3(0, size, 0.05 * size))), qMul(face, qAxis(v3(0, 0, 1), -this.turned[i])), size, size, size, paint);
    });
  }
}
