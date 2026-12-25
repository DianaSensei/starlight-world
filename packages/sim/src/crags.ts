import { CLAMS, SPRINGS } from './dive';
import { FLAMES } from './flames';
import { v3, type Vec } from './math';
import { RACES } from './races';
import { offPond } from './ice';
import { CANAL, coldness, fireness, HARBOURS, MAP, MAP_D, MAP_W, NODES, onCove, PADS, rawHeight, REEFS, roadX } from './terrain';
import { BUILDINGS } from './town';
import { CHESTS } from './wreck';

/** A block of broken rock on a steep slope or a shore. Solid, like the houses. */
export interface Crag {
  x: number;
  y: number;
  z: number;
  /** Size; the rock is about two of these across. */
  s: number;
  /** Way down the slope, seen from above. */
  yaw: number;
  /** Lean along the slope, radians. */
  tilt: number;
  /** Bare, with moss on top, black from the volcano, under snow, or on the bed of the sea. */
  kind: 'bare' | 'moss' | 'dark' | 'snow' | 'reef';
}
const ROOM = 1.05;

/**
 * One chain of chance places them all, so whatever moves one rock moves every rock after it.
 * They are laid as if the pond and what stands round it were not there; those in its way are left out at the end.
 */
function place(): Crag[] {
  const high = (x: number, z: number): number => rawHeight(x, z, false);
  const round = BUILDINGS.filter((b) => b.pad === 'frost' && offPond(b.x, b.z) < 6);
  const old = BUILDINGS.filter((b) => !round.includes(b));
  const out: Crag[] = [];
  let seed = 29;
  const r = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  /** Free of whatever people use: floors, roads, quays, the canal, ore, houses, lights and race rings. */
  const free = (x: number, y: number, z: number, s: number): boolean => {
    const m = s * ROOM + 1;
    if (PADS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + m + (p.id === 'hill' ? 1.5 : 3))) return false;
    if (Math.abs(x - roadX(z)) < 5.5 + m && z > -64 && z < 16) return false;
    if (x > CANAL.x0 - 9 - m && x < CANAL.x1 + 9 + m && z > 14 && z < 66) return false;
    if (HARBOURS.some((h) => Math.abs(z - h.z) < 15 + m && (x - h.x) * h.dir > -14 - m && (x - h.x) * h.dir < 30)) return false;
    if (onCove(x, z, 0.6 + m)) return false;
    if (NODES.some((n) => Math.hypot(x - n.x, z - n.z) < n.spread + m)) return false;
    if (old.some((b) => Math.hypot(x - b.x, z - b.z) < 3 + m)) return false;
    const far = (p: Vec, d: number): boolean => Math.hypot(x - p.x, y - p.y, z - p.z) > d + m;
    return FLAMES.every((f) => far(f, 1.6)) && RACES.every((q) => q.rings.every((p, i) => far(p, q.r + 0.6) && clear(q.rings[i + 1], p, x, z, m)));
  };
  /** Low legs of a race are rolled along the ground, so nothing may stand on the line. */
  const clear = (b: Vec | undefined, a: Vec, x: number, z: number, m: number): boolean => {
    if (!b || a.y > high(a.x, a.z) + 3) return true;
    const l2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1;
    const u = Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / l2));
    return Math.hypot(x - a.x - (b.x - a.x) * u, z - a.z - (b.z - a.z) * u) > 2.4 + m;
  };
  for (let i = 0; i < 9000 && out.length < 230; i++) {
    const x = MAP.x0 + 8 + r() * (MAP_W - 16);
    const z = MAP.z0 + 8 + r() * (MAP_D - 16);
    const y = high(x, z);
    const k = r();
    if (y < -1.4) continue;
    const gx = (high(x + 1, z) - high(x - 1, z)) / 2;
    const gz = (high(x, z + 1) - high(x, z - 1)) / 2;
    const steep = Math.hypot(gx, gz);
    const shore = y < 1.6;
    if (steep < (shore ? 0.45 : 0.68)) continue;
    const s = (shore ? 0.6 : 0.9) + k * k * (shore ? 1.1 : 1.9) * Math.min(1.3, steep);
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < (o.s + s) * 1.25) || !free(x, y, z, s)) continue;
    out.push({ x, y: y + 0.1 * s, z, s, yaw: Math.atan2(-gx, -gz) + (r() - 0.5) * 0.9, tilt: Math.atan(steep) * 0.55, kind: fireness(x, z) > 0.45 ? 'dark' : coldness(x, z) > 0.5 ? 'snow' : r() < 0.6 && !shore ? 'moss' : 'bare' });
  }
  // Rocks that corals grow on, with room to swim between them.
  for (const f of REEFS) for (let i = 0, n = 0; i < 400 && n < 17; i++) {
    const [a, d, k] = [r() * 6.283, Math.sqrt(r()) * f.r * 1.02, r()];
    const [x, z] = [f.x + Math.cos(a) * d, f.z + Math.sin(a) * d];
    const y = high(x, z);
    const s = Math.min(0.7 + k * k * 1.7, (-y - 1.2) / 1.3);
    if (s < 0.6 || out.some((o) => Math.hypot(o.x - x, o.z - z) < (o.s + s) * 1.5) || !free(x, y, z, s)) continue;
    if (f.id === 'wreck' && Math.hypot(x - f.x, z - f.z) < s + 7.6) continue;
    if ([...CLAMS, ...SPRINGS, ...CHESTS].some((c) => Math.hypot(c.x - x, c.z - z) < s + 2)) continue;
    out.push({ x, y: y + 0.15 * s, z, s, yaw: r() * 6.283, tilt: 0, kind: 'reef' });
    n++;
  }
  return out.filter((c) => offPond(c.x, c.z) > c.s + 1 && round.every((b) => Math.hypot(c.x - b.x, c.z - b.z) > 1.4 + c.s)).map((c) => ({ ...c, y: c.y + rawHeight(c.x, c.z) - high(c.x, c.z) }));
}
export const CRAGS: readonly Crag[] = place();
export const cragAt = (c: Crag): Vec => v3(c.x, c.y, c.z);
/** Radius of the ball that stands in for the rock. */
export const cragR = (c: Crag): number => c.s * 0.92;
