import { clamp, lerp, smoothstep } from './math';
import { coldness, DAY_SECONDS, fireness, START_HOUR, sunlight } from './terrain';

export const SEASONS = ['Mùa xuân', 'Mùa hạ', 'Mùa thu', 'Mùa đông'] as const;
export const WEATHERS = { clear: 'Trời trong', cloudy: 'Nhiều mây', mist: 'Sương mù', wind: 'Gió lớn', rain: 'Mưa', storm: 'Mưa giông', snow: 'Tuyết rơi', blizzard: 'Bão tuyết' } as const;
export type WeatherKind = keyof typeof WEATHERS;
export const WEATHER_KINDS = Object.keys(WEATHERS) as WeatherKind[];

/** What fills the air, each 0..1. */
interface Mood {
  cloud: number;
  rain: number;
  snow: number;
  /** Extra wind. */
  gale: number;
  fog: number;
  thunder: number;
}
const FAIR = 0.2;
const MOODS: Record<WeatherKind, Mood> = {
  clear: { cloud: FAIR, rain: 0, snow: 0, gale: 0, fog: 0, thunder: 0 },
  cloudy: { cloud: 0.72, rain: 0, snow: 0, gale: 0.1, fog: 0.08, thunder: 0 },
  mist: { cloud: 0.5, rain: 0, snow: 0, gale: 0, fog: 0.8, thunder: 0 },
  wind: { cloud: 0.42, rain: 0, snow: 0, gale: 0.55, fog: 0, thunder: 0 },
  rain: { cloud: 0.9, rain: 0.6, snow: 0, gale: 0.2, fog: 0.22, thunder: 0 },
  storm: { cloud: 1, rain: 1, snow: 0, gale: 0.85, fog: 0.3, thunder: 1 },
  snow: { cloud: 0.8, rain: 0, snow: 0.5, gale: 0.05, fog: 0.25, thunder: 0 },
  blizzard: { cloud: 1, rain: 0, snow: 1, gale: 1, fog: 0.75, thunder: 0 },
};

/** From and to in hours of the day that began at five in the morning, so 25 is one at night. */
type Spell = readonly [from: number, to: number, kind: WeatherKind];
const DAWN = 5;
/** Three days for each season; a year brings one of each and the next year another. In between the sky is clear. */
const DAYS: readonly (readonly (readonly Spell[])[])[] = [
  [
    [[5, 7.6, 'mist'], [14.2, 16.4, 'rain'], [22.5, 25, 'cloudy']],
    [[7.5, 10, 'rain'], [13, 16.5, 'wind'], [20.5, 23, 'rain']],
    [[5, 8, 'mist'], [11, 14, 'cloudy'], [15.4, 17, 'rain']],
  ],
  [
    [[13.4, 16.4, 'storm']],
    [[10, 12.5, 'cloudy'], [20.6, 24, 'storm']],
    [[8, 9.6, 'rain'], [15.2, 17.2, 'storm'], [23, 25, 'cloudy']],
  ],
  [
    [[5, 8.6, 'mist'], [11, 16, 'wind'], [20.4, 23.5, 'rain']],
    [[6.8, 10, 'rain'], [13, 17, 'wind'], [25, 29, 'mist']],
    [[5, 8, 'mist'], [11.5, 14.6, 'rain'], [21, 24, 'wind']],
  ],
  [
    [[6.4, 10.4, 'snow'], [19.4, 23.4, 'blizzard']],
    [[8.4, 12.8, 'blizzard'], [20.5, 24, 'snow']],
    [[5, 9, 'snow'], [13.4, 16.2, 'blizzard'], [23, 25, 'cloudy']],
  ],
];
/** Colours of dusk and dawn: gold, coral, violet, crimson. */
export type Dusk = 0 | 1 | 2 | 3;
const DUSKS: readonly (readonly Dusk[])[] = [[2, 1, 3], [3, 0, 3], [0, 1, 0], [2, 1, 2]];

/** What a town in sandbox mode wishes for; anything left out follows the calendar. */
export interface SkyWish {
  season?: number;
  kind?: WeatherKind;
}
export interface Climate extends Mood {
  /** Weights of spring, summer, autumn and winter; they add up to one. */
  season: readonly [number, number, number, number];
  kind: WeatherKind;
  /** Wetness of open ground, 0..1: comes with rain and dries slowly. */
  wet: number;
  /** Lying snow, 0..1. */
  cover: number;
  /** A shower that is just passing leaves a rainbow opposite the sun. */
  bow: number;
  dusk: Dusk;
}
/** A clear day in spring: nothing is changed by it. */
export const CALM: Climate = { ...MOODS.clear, season: [1, 0, 0, 0], kind: 'clear', wet: 0, cover: 0, bow: 0, dusk: 0 };

/** Hours since midnight before the first evening. */
const lineOf = (t: number): number => START_HOUR + (t / DAY_SECONDS) * 24;
/** The first day, of which only the evening is seen, and the one after it are spring; then every day brings the next season. */
const seasonOf = (day: number, wish?: SkyWish): number => wish?.season ?? (day < 1 ? 0 : (day - 1) % 4);
const yearOf = (day: number): number => Math.floor(Math.max(0, day - 1) / 4) % 3;
function spellsOf(day: number, wish?: SkyWish): readonly Spell[] {
  return day < 1 && wish?.season === undefined ? [] : DAYS[seasonOf(day, wish)][yearOf(day)];
}
/** Hours of a day, 5 to 29, when people would rather be under a roof; `hard` ones send everybody home. */
export function wetHours(day: number, wish?: SkyWish): { from: number; to: number; hard: boolean }[] {
  const spells: readonly Spell[] = wish?.kind ? [[DAWN, DAWN + 24, wish.kind]] : spellsOf(day, wish);
  return spells.filter(([, , k]) => MOODS[k].rain > 0 || k === 'blizzard').map(([from, to, k]) => ({ from, to, hard: k === 'storm' || k === 'blizzard' }));
}
/** The day an instant belongs to and its hour, 5 to 29: a day begins at five in the morning. */
export function dayAt(t: number): { day: number; h: number } {
  const line = lineOf(t);
  const day = Math.floor((line - DAWN) / 24);
  return { day, h: line - day * 24 };
}
/** How much of a spell there is at an hour: it comes up within the half hour before and is gone soon after. */
const share = ([from, to]: Spell, h: number): number => smoothstep(from - 0.45, from + 0.35, h) * (1 - smoothstep(to - 0.35, to + 0.45, h));

/** Snow that fell on a winter day up to an hour of it. */
function fallen(day: number, h: number, wish?: SkyWish): number {
  let sum = 0.25 * smoothstep(DAWN, DAWN + 1.5, h);
  for (const [from, to, kind] of spellsOf(day, wish)) sum += MOODS[kind].snow * 1.3 * clamp((h - from) / (to - from), 0, 1);
  return Math.min(1, sum);
}
function lying(day: number, h: number, wish?: SkyWish): number {
  const before = day > 0 && seasonOf(day - 1, wish) === 3 ? fallen(day - 1, 29, wish) : 0;
  if (seasonOf(day, wish) === 3) return Math.max(before, fallen(day, h, wish));
  return before * (1 - smoothstep(DAWN + 1, DAWN + 5.5, h));
}

let lastT = NaN;
let lastWish: SkyWish | undefined;
let last: Climate = CALM;

/** The weather at a moment of world time: the same for everybody, so nothing about it has to be sent or kept. */
export function climateAt(t: number, wish?: SkyWish): Climate {
  if (t === lastT && wish === lastWish) return last;
  lastT = t;
  lastWish = wish;
  return (last = look(t, wish));
}
function look(t: number, wish?: SkyWish): Climate {
  const line = lineOf(t);
  const day = Math.floor((line - DAWN) / 24);
  const h = line - day * 24;
  const season: [number, number, number, number] = [0, 0, 0, 0];
  // One season gives way to the next while the sun comes up.
  const turn = smoothstep(DAWN - 0.2, DAWN + 1.6, h);
  season[seasonOf(day, wish)] += turn;
  season[seasonOf(Math.max(0, day - 1), wish)] += 1 - turn;
  const out: Climate = { ...MOODS.clear, season, kind: 'clear', wet: 0, cover: lying(day, h, wish), bow: 0, dusk: day < 1 && wish?.season === undefined ? 1 : DUSKS[seasonOf(day, wish)][yearOf(day)] };
  if (wish?.kind) {
    const m = MOODS[wish.kind];
    return Object.assign(out, m, { kind: wish.kind, wet: m.rain ? 1 : 0, cover: m.snow ? Math.max(0.75, out.cover) : m.rain ? out.cover * 0.4 : out.cover, bow: 0 });
  }
  let most = 0.5;
  for (const d of [day - 1, day, day + 1]) {
    if (d < 0) continue;
    for (const s of spellsOf(d, wish)) {
      const at = h + (day - d) * 24;
      const k = share(s, at);
      const m = MOODS[s[2]];
      for (const f of ['cloud', 'rain', 'snow', 'gale', 'fog', 'thunder'] as const) out[f] = Math.max(out[f], m[f] * k);
      if (k > most) [most, out.kind] = [k, s[2]];
      if (!m.rain) continue;
      const soak = Math.min(1, m.rain * 1.7);
      out.wet = Math.max(out.wet, at < s[1] ? soak * smoothstep(s[0] - 0.2, s[0] + 0.7, at) : soak * Math.exp((s[1] - at) / 1.5));
      out.bow = Math.max(out.bow, smoothstep(s[1] - 0.35, s[1] + 0.3, at) * (1 - smoothstep(s[1] + 1, s[1] + 2.2, at)));
    }
  }
  if (out.wet < 0.02) out.wet = 0;
  return out;
}

/** What comes next: another kind of weather or another season, and in how many seconds. Looks five hours ahead. */
export function ahead(t: number, wish?: SkyWish): { kind?: WeatherKind; season?: number; in: number } | undefined {
  if (wish?.kind) return undefined;
  const now = look(t, wish);
  const line = lineOf(t);
  const day = Math.floor((line - DAWN) / 24);
  const h = line - day * 24;
  const hour = DAY_SECONDS / 24;
  let best: { kind?: WeatherKind; season?: number; in: number } | undefined;
  for (const d of [day, day + 1])
    for (const [from, , kind] of spellsOf(d, wish)) {
      const wait = (from + (d - day) * 24 - h) * hour;
      if (kind !== now.kind && wait > 0 && wait < 5 * hour && wait < (best?.in ?? Infinity)) best = { kind, in: wait };
    }
  const dawn = (29 - h) * hour;
  if (!best && dawn < 5 * hour && seasonOf(day + 1, wish) !== seasonOf(day, wish)) best = { season: seasonOf(day + 1, wish), in: dawn };
  return best;
}
/** World seconds until the morning of the next season. */
export function untilSeason(t: number): number {
  const line = lineOf(t);
  let day = Math.floor((line - DAWN) / 24);
  const now = seasonOf(day);
  while (seasonOf(day) === now) day++;
  return ((day * 24 + 7.4 - line) / 24) * DAY_SECONDS;
}

/** Rain and snow at a place: it always snows a little on the frozen island, and most of the rain dries up over the volcano. */
export function fallAt(c: Climate, x: number, z: number): { rain: number; snow: number } {
  const cold = coldness(x, z);
  const hot = fireness(x, z);
  return { rain: c.rain * (1 - cold) * (1 - 0.7 * hot), snow: Math.max(c.snow, Math.max(0.28, c.rain) * cold) * (1 - hot) };
}
/** Sunshine that gets through the clouds, as a fraction of noon. */
export const daylight = (hour: number, c: Climate): number => sunlight(hour) * (1 - 0.8 * clamp((c.cloud - 0.3) / 0.7, 0, 1));

/** How much colder a blizzard makes it out in the open, °C. */
export const CHILL = 7;
/** Air temperature, °C. */
export function airTemp(x: number, y: number, z: number, hour: number, c: Climate): number {
  const [, summer, fall, winter] = c.season;
  const day = 27 + 5 * summer - 7 * fall - 24 * winter + 4 * Math.cos(((hour - 14) / 24) * Math.PI * 2) - 5 * c.rain - CHILL * c.snow * c.gale;
  let t = day - 0.0065 * Math.max(0, y) * 4;
  t = lerp(t, -15 + 3 * summer - 5 * winter - CHILL * c.snow * c.gale, coldness(x, z));
  t = lerp(t, 46 - 3 * c.rain, fireness(x, z));
  const lava = Math.hypot(x - 146, z + 86);
  if (lava < 12) t = lerp(t, 420, smoothstep(12, 4, lava));
  return t;
}
