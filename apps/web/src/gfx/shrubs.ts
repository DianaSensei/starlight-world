import { noise2, PADS, type Vec } from '@starlight/sim';

export type Shrub = 'bush' | 'hibis' | 'taro' | 'ti';
/** Paints of hibiscus flowers: red most often, then pink, yellow and white. */
const PETALS = [1, 1, 1, 8, 8, 3, 9] as const;
/** How large each grows beside a plain bush. */
const TALL: Readonly<Record<Shrub, number>> = { bush: 1, hibis: 0.92, taro: 0.84, ti: 0.95 };

/** The same number between 0 and 1 for the same spot, every time. */
const dice = (p: Vec, k: number): number => {
  const v = Math.sin(p.x * 127.1 + p.z * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

/** What grows on this spot: taro down by the water, hibiscus and ti plants around the houses, plain bushes out in the meadow. Every kind keeps to its own groups. */
export function shrubAt(p: Vec): { kind: Shrub; size: number; paint: number } {
  const damp = Math.max(0, Math.min(1, (3 - p.y) / 1.2));
  const home = Math.max(0, Math.min(1, 1.4 - Math.min(...PADS.map((a) => Math.hypot(p.x - a.x, p.z - a.z) - a.r)) / 14));
  const group = (seed: number): number => Math.max(0, 0.5 + 1.3 * noise2(p.x * 0.11, p.z * 0.11, seed));
  const share: [Shrub, number][] = [['bush', 0.8], ['hibis', (0.22 + 1.1 * home) * group(31)], ['taro', (0.16 + 1.3 * damp) * group(32)], ['ti', (0.12 + 0.8 * home) * group(33)]];
  let at = dice(p, 1) * share.reduce((n, [, w]) => n + w, 0);
  const kind = share.find(([, w]) => (at -= w) < 0)?.[0] ?? 'bush';
  return { kind, size: TALL[kind], paint: kind === 'hibis' ? PETALS[Math.floor(dice(p, 2) * PETALS.length)] : 0 };
}
