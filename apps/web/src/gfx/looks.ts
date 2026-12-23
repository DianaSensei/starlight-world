import type { Weather } from './weather';

export type RGB = [number, number, number];
export interface Look {
  h: number;
  top: RGB;
  mid: RGB;
  low: RGB;
  sun: RGB;
  power: number;
  sky: number;
  glow: number;
  /** Haze per metre at sea level. */
  fog: number;
  /** How far the horizon splits into a warm side and a cool side. */
  split: number;
}
const NIGHT: Omit<Look, 'h'> = { top: [0.007, 0.016, 0.055], mid: [0.02, 0.045, 0.125], low: [0.055, 0.095, 0.19], sun: [0.52, 0.68, 1], power: 0.95, sky: 0.7, glow: 1.35, fog: 0.0017, split: 0.15 };
/** Colours of the day, linear light. */
const DAY: readonly Look[] = [
  { h: 0, ...NIGHT },
  { h: 4.5, ...NIGHT, low: [0.1, 0.11, 0.2], split: 0.6 },
  { h: 5.9, top: [0.06, 0.15, 0.4], mid: [0.3, 0.36, 0.56], low: [1.0, 0.6, 0.38], sun: [1, 0.6, 0.36], power: 1.8, sky: 0.8, glow: 0.8, fog: 0.0019, split: 1 },
  { h: 8, top: [0.06, 0.24, 0.66], mid: [0.24, 0.52, 0.86], low: [0.74, 0.8, 0.8], sun: [1, 0.89, 0.72], power: 3.35, sky: 0.7, glow: 0.4, fog: 0.001, split: 0.35 },
  { h: 12.5, top: [0.045, 0.21, 0.64], mid: [0.19, 0.49, 0.9], low: [0.58, 0.8, 0.94], sun: [1, 0.955, 0.87], power: 3.7, sky: 0.7, glow: 0.3, fog: 0.0008, split: 0.1 },
  { h: 15.4, top: [0.045, 0.2, 0.62], mid: [0.21, 0.49, 0.88], low: [0.66, 0.8, 0.86], sun: [1, 0.92, 0.78], power: 3.6, sky: 0.7, glow: 0.35, fog: 0.0009, split: 0.25 },
  // Golden light only sets in for the last two hours, or half the day would look like evening.
  { h: 16.7, top: [0.052, 0.18, 0.54], mid: [0.26, 0.46, 0.78], low: [0.95, 0.78, 0.55], sun: [1, 0.86, 0.61], power: 3.25, sky: 0.8, glow: 0.5, fog: 0.0012, split: 0.75 },
  { h: 17.7, top: [0.045, 0.125, 0.38], mid: [0.24, 0.37, 0.56], low: [1.2, 0.62, 0.26], sun: [1, 0.6, 0.32], power: 2.7, sky: 1.02, glow: 0.95, fog: 0.0017, split: 1 },
  { h: 18.7, top: [0.016, 0.04, 0.14], mid: [0.06, 0.125, 0.26], low: [0.5, 0.3, 0.2], sun: [0.52, 0.66, 1], power: 0.85, sky: 0.95, glow: 1.25, fog: 0.0018, split: 1 },
  { h: 20.3, ...NIGHT },
  { h: 24, ...NIGHT },
];
type Tint = Pick<Look, 'top' | 'mid' | 'low' | 'sun'>;
/** Coral, violet and crimson evenings: while the sun goes down, and in the glow after it. Gold is the plain day above. */
const EVENINGS: readonly [set: Tint, after: Pick<Look, 'top' | 'mid' | 'low'>][] = [
  [{ top: [0.05, 0.095, 0.36], mid: [0.36, 0.24, 0.42], low: [1.3, 0.47, 0.25], sun: [1, 0.55, 0.33] }, { top: [0.024, 0.035, 0.15], mid: [0.15, 0.115, 0.26], low: [0.7, 0.27, 0.22] }],
  [{ top: [0.045, 0.045, 0.3], mid: [0.29, 0.16, 0.5], low: [1.1, 0.4, 0.46], sun: [1, 0.57, 0.45] }, { top: [0.028, 0.024, 0.17], mid: [0.14, 0.085, 0.31], low: [0.56, 0.23, 0.36] }],
  [{ top: [0.06, 0.04, 0.2], mid: [0.5, 0.13, 0.16], low: [1.55, 0.36, 0.1], sun: [1, 0.44, 0.2] }, { top: [0.035, 0.018, 0.12], mid: [0.2, 0.065, 0.16], low: [0.86, 0.19, 0.1] }],
];
/** The same day for each kind of evening; the morning takes half of its colour. */
const LOOKS: readonly (readonly Look[])[] = [
  DAY,
  ...EVENINGS.map(([set, after]) => DAY.map((l): Look => (l.h === 17.7 ? { ...l, ...set } : l.h === 18.7 ? { ...l, ...after } : l.h === 5.9 ? { ...l, top: mix(l.top, set.top, 0.5), mid: mix(l.mid, set.mid, 0.5), low: mix(l.low, set.low, 0.5), sun: mix(l.sun, set.sun, 0.4) } : l))),
];

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
const COLOURS = ['top', 'mid', 'low', 'sun'] as const;
const step = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const NUMBERS = ['power', 'sky', 'glow', 'fog', 'split'] as const;
function plain(looks: readonly Look[], h: number): Look {
  let i = 0;
  while (i < looks.length - 2 && looks[i + 1].h <= h) i++;
  const [a, b] = [looks[i], looks[i + 1]];
  const t = (h - a.h) / (b.h - a.h);
  const out = { ...a, h };
  for (const k of COLOURS) out[k] = mix(a[k], b[k], t);
  for (const k of NUMBERS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

/** Tints of the seasons on top, mid, low sky and sun, and strength of the sun. */
const SEASONS: readonly [top: RGB, mid: RGB, low: RGB, sun: RGB, power: number][] = [
  [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], 1],
  [[0.86, 0.94, 1.1], [0.9, 0.98, 1.08], [0.98, 1, 1.02], [1.02, 1, 0.95], 1.08],
  [[1.02, 0.96, 0.92], [1.08, 0.98, 0.9], [1.12, 0.98, 0.84], [1.04, 0.95, 0.8], 0.95],
  [[1.25, 1.12, 0.98], [1.45, 1.16, 1], [1.08, 1.04, 1.02], [1, 0.96, 0.93], 0.92],
];
/** Closed sky over a day: rain, thunderstorm, snow. */
const RAIN: readonly RGB[] = [[0.2, 0.26, 0.34], [0.34, 0.4, 0.47], [0.5, 0.56, 0.62]];
const STORM: readonly RGB[] = [[0.07, 0.1, 0.14], [0.13, 0.18, 0.22], [0.27, 0.34, 0.36]];
const SNOW: readonly RGB[] = [[0.38, 0.45, 0.55], [0.55, 0.62, 0.71], [0.7, 0.76, 0.83]];

/** The sky of a moment: hour, colour of the evening, season and weather, put together in one place. */
export function lookAt(h: number, w: Weather): Look {
  const out = plain(DAY, h);
  // Shares are eased, so while one evening gives way to another they blend.
  const parts = LOOKS.map((l, i) => (w.dusk[i] > 0.004 ? { k: w.dusk[i], l: plain(l, h) } : null));
  for (const c of COLOURS) out[c] = [0, 1, 2].map((i) => parts.reduce((s, p) => s + (p ? p.k * p.l[c][i] : 0), 0)) as RGB;
  // A year of tints; nights keep their own blue.
  const day = step(5, 7, h) * (1 - step(18, 19.6, h));
  let power = 0;
  const tint: RGB[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  SEASONS.forEach((s, i) => {
    power += s[4] * w.season[i];
    for (let c = 0; c < 4; c++) for (let k = 0; k < 3; k++) tint[c][k] += (s[c] as RGB)[k] * w.season[i];
  });
  COLOURS.forEach((c, i) => (out[c] = out[c].map((v, k) => v * (1 + (tint[i][k] - 1) * day)) as RGB));
  out.power *= 1 + (power - 1) * day;
  const g = w.gloom;
  if (g > 0.002) {
    const lit = 0.07 + 0.93 * day * (0.35 + 0.65 * step(5.4, 8.5, h) * (1 - step(15.8, 18.6, h)));
    const white = Math.min(1, w.snow * 1.6);
    const deck = [0, 1, 2].map((i) => mix(mix(RAIN[i], STORM[i], w.thunder), SNOW[i], white).map((v, k) => v * lit + [0.006, 0.011, 0.023][k]) as RGB);
    const k = g * 0.93;
    [out.top, out.mid, out.low] = [mix(out.top, deck[0], k), mix(out.mid, deck[1], k), mix(out.low, deck[2], k)];
    // The moon behind the clouds still gives the night its shapes.
    out.power *= 1 - (0.56 + 0.3 * day) * g;
    out.sun = mix(out.sun, [0.8, 0.88, 1], g * 0.7);
    out.sky += (1.05 - out.sky) * g * 0.8;
    out.glow = Math.max(out.glow, out.glow + g * (0.35 + 0.35 * w.thunder) * (1.2 - out.glow));
    out.split *= 1 - g;
  }
  out.fog += 0.015 * w.fog * w.fog * (1 - w.snow) + 0.004 * w.rain + w.snow * (0.003 + 0.023 * w.gale);
  return out;
}
