import type { ConView } from '@starlight/net';
import { add, rotate, v3, type Dir, type Part, type Quat, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Fire } from '../gfx/fire';
import type { Smoke } from '../gfx/smoke';

/** Where fire shows on a part, in its frame: the foot of each flame, half its width and its height, metres. */
type Flame = readonly [x: number, y: number, z: number, wide: number, tall: number];
const MOUTH: readonly Flame[] = [[-0.034, -0.19, 0.25, 0.03, 0.085], [0.036, -0.19, 0.252, 0.028, 0.075], [0.004, -0.19, 0.247, 0.038, 0.125]];
const NECK: readonly Flame[] = [[0, 0.215, 0, 0.06, 0.13]];
/** Two in the hole where the wood goes in, and three that lick at the pot between its horns. */
const HOLE: readonly Flame[] = [[0.012, -0.23, 0.236, 0.032, 0.09], [-0.026, -0.23, 0.233, 0.026, 0.07]];
const RING: readonly Flame[] = [1.55, 3.64, 5.74].map((a) => [Math.cos(a) * 0.168, -0.045, Math.sin(a) * 0.168, 0.034, 0.085] as const);
const FLAMES: Partial<Record<Part['kind'], readonly Flame[]>> = { furnace: [...MOUTH, ...NECK], stove: [...HOLE, ...RING] };
/** The light they throw: how strong, how far, metres, and where it comes from. */
const GLOW: Partial<Record<Part['kind'], { k: number; r: number; at: Vec }>> = {
  furnace: { k: 0.85, r: 5.5, at: v3(0, -0.05, 0.42) },
  stove: { k: 0.6, r: 4.5, at: v3(0, -0.05, 0.36) },
  heater: { k: 0.75, r: 4, at: v3(0, 0.2, 0) },
};
/** Beyond this nobody sees flames as long as a hand, metres. */
const FLAMES_TO = 45;
const STEAM_TO = 24;

/** Does a fan next to a furnace blow into its fire? The same as in the rules, see `mix` in sim/lab.ts: high flames mean 400 °C more. */
export function fanned(c: ConView, p: Part): boolean {
  for (let d = 0; d < 6; d++) {
    const n = c.cells.next(p, d as Dir);
    if (n?.kind === 'fan' && (c.effort.get(n.id) ?? 0) * c.served > 0.4) return true;
  }
  return false;
}

/** What burns in a furnace, under a pot or in a heater: its light on the things around, its flames, and the steam of the pot. `lit` flickers with the embers of the model. */
export function drawEmbers(stage: { fire: Fire; smoke: Smoke }, c: ConView, p: Part, at: Vec, q: Quat, lit: number, eye: Vec, time: number, spots: LampSpot[]): void {
  const g = GLOW[p.kind];
  if (!g || lit < 0.3 || at.y < 0) return;
  const far = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z);
  const blown = p.kind === 'furnace' && fanned(c, p) ? 1.6 : 1;
  const from = add(at, rotate(q, g.at));
  spots.push({ ...from, k: g.k * lit * blown, c: [1, 0.4, 0.12], r: g.r, halo: 0.34 * lit * blown });
  if (far > FLAMES_TO) return;
  (FLAMES[p.kind] ?? []).forEach(([x, y, z, wide, tall], i) => {
    const s = blown * (0.86 + 0.2 * Math.sin(time * (5.3 + i) + p.id * 1.7 + i * 2.1));
    const lean = { x: 0.012 * Math.sin(time * 3.1 + i * 2 + p.id), z: 0.012 * Math.cos(time * 2.6 + i + p.id) };
    stage.fire.add(add(at, rotate(q, v3(x, y, z))), wide * (0.6 + 0.4 * blown), tall * s, lean, p.id * 5 + i);
  });
  if (p.kind !== 'stove' || far > STEAM_TO) return;
  for (let i = 0; i < 4; i++) {
    const u = (time * 0.3 + i / 4 + p.id * 0.31) % 1;
    const w = i * 2.4 + u * 2.6;
    const o = rotate(q, v3(Math.sin(w) * 0.05 + u * 0.05, 0.17, Math.cos(w) * 0.05));
    stage.smoke.add(v3(at.x + o.x, at.y + o.y + u * 0.55, at.z + o.z), 0.07 + u * 0.13, [0.92, 0.94, 0.97], 0.3 * Math.sin(Math.min(1, u * 1.2) * Math.PI), p.id * 7 + i);
  }
}
