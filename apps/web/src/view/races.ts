import { clamp, dist, norm, qAxis, qMul, qYaw, RACES, rotate, sub, addScaled, v3, type Quat, type Run, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Batches } from './batches';

const X = v3(1, 0, 0);
const FRONT = v3(0, 0, 1);
/** Starting rings can be seen from this far, the rings behind them only from close by, m. */
const SEE = 260;
const NEAR = 45;

/** Turns +Z along a direction. */
const look = (d: Vec): Quat => qMul(qYaw(Math.atan2(d.x, d.z)), qAxis(X, -Math.asin(clamp(d.y, -1, 1))));
/** Every ring faces along the way from the one before it to the one after. */
const TURN: readonly (readonly Quat[])[] = RACES.map(({ rings }) => rings.map((_, i) => look(norm(sub(rings[Math.min(i + 1, rings.length - 1)], rings[Math.max(0, i - 1)])))));

/** Race rings: bamboo hoops with paper lights. The next one to pass is the brightest thing around. */
export function drawRaces(b: Batches, run: Run | null, eye: Vec, time: number, night: number, spots: LampSpot[]): void {
  const hoop = b.get('fx_ring');
  const glow = b.get('fx_hoop');
  const arrow = b.get('fx_arrow');
  RACES.forEach((race, n) => {
    const mine = run?.race === n;
    // Whoever is racing sees nothing but that race.
    if (run && !mine) return;
    const near = dist(eye, race.rings[0]);
    if (!mine && near > SEE) return;
    race.rings.forEach((p, i) => {
      if (mine ? i < run.next : i > 0 && near > NEAR) return;
      const ahead = mine ? i - run.next : i + (i ? 1 : 0);
      const lead = ahead === 0;
      const q = TURN[n][i];
      const beat = Math.sin(time * 6);
      const s = race.r * (lead && mine ? 1 + 0.025 * beat : 1);
      hoop.add(p, q, s, s, s, i % 2 ? 6 : 3, lead ? 1.5 + night * 0.5 : ahead === 1 ? 0.9 : 0.4);
      if (lead) glow.add(p, q, s, s, s, mine ? 3 : 4, mine ? 2.6 + 0.8 * beat : 1.1);
      if (lead && dist(eye, p) < 45) spots.push({ x: p.x, y: p.y, z: p.z, k: 0.7 + 1.5 * night, r: race.r * 2.6 });
      if (ahead > 1 || i + 1 >= race.rings.length || (!mine && near > 70)) return;
      // Chevrons run from this ring towards the next one.
      const to = race.rings[i + 1];
      const way = sub(to, p);
      const far = Math.hypot(way.x, way.y, way.z);
      const d = norm(way);
      const turn = look(d);
      for (let k = 0; k < 3; k++) {
        const u = (time * 0.55 + k / 3) % 1;
        const a = Math.sin(u * Math.PI) * 0.75 * Math.min(1.5, race.r / 3);
        arrow.add(addScaled(p, d, 1 + u * Math.min(far * 0.6, 9)), turn, a, a, a, 3, 1.6);
      }
    });
  });
}
/** Points spread over the rim of the ring at `at`, for sparks when a bean flies through it. */
export function rimOf(at: Vec, n: number): Vec[] {
  for (const [k, race] of RACES.entries()) {
    const i = race.rings.findIndex((r) => dist(r, at) < 0.1);
    if (i < 0) continue;
    return Array.from({ length: n }, (_, j) => {
      const a = (j / n) * Math.PI * 2;
      const o = rotate(TURN[k][i], v3(Math.cos(a) * race.r, Math.sin(a) * race.r, 0));
      return v3(at.x + o.x, at.y + o.y, at.z + o.z);
    });
  }
  return [at];
}
export const alongRing = (at: Vec): Vec => {
  for (const [k, race] of RACES.entries()) {
    const i = race.rings.findIndex((r) => dist(r, at) < 0.1);
    if (i >= 0) return rotate(TURN[k][i], FRONT);
  }
  return v3(0, 1, 0);
};
