import { girthOf, isFish, type FishKind } from './cargo';
import type { MatId } from './materials';
import { clamp, lerp, makeRng, smoothstep } from './math';
import { fireness, HARBOURS, hourAt, ISLANDS, MAP, REEFS, sunlight, type Reef, type Terrain } from './terrain';
import { climateAt, type Climate, type SkyWish } from './weather';

/*
 * What lives in the sea, where and when each kind is to be found, and what it likes to eat. Everybody works this out alike from the clock
 * and the weather, so that nothing about it has to be sent.
 */

/** What a place in the water is like at this moment. */
export interface Haunt {
  /** Water from the surface to the bed, m, and how warm it is, °C. */
  deep: number;
  warm: number;
  /** How far it is to the nearest beach, m. */
  off: number;
  reef?: Reef['id'];
  /** Quays, where things fall into the water, 0..1. */
  quay: number;
  /** Daylight, and at night the light of lamps on the water, 0..1. */
  sun: number;
  lamp: number;
  rain: number;
  gale: number;
  /** Spring, summer, autumn, winter. */
  season: Climate['season'];
}

export interface FishDef {
  /** Weight of a small one, of an ordinary one and of the largest there is, kg. */
  kg: readonly [number, number, number];
  /** What the scales pay for a kilogram, Xu. */
  xu: number;
  /** Thrust of its tail, N: of any, and more for every kilogram. How fast that drives it, m/s, and how long it can go on, s. */
  push: readonly [number, number];
  fast: number;
  wind: number;
  /** For how long it runs and then rests on the hook, s; how steeply it goes down, radians; how readily it leaps out of the water, 0..1. */
  spurt: readonly [number, number];
  dives: number;
  leaps: number;
  /** Tries the bait so many times, at least and at most, and then holds on to it for so long, s. */
  nibbles: readonly [number, number];
  holds: number;
  /** How much it cares for a bait, for a bare hook, and for one that is drawn through the water; 1 for any other bait. */
  likes: Partial<Record<MatId, number>>;
  bare: number;
  chases: number;
  /** How many there are at a place. */
  lives: (h: Haunt) => number;
  /** Where to look for it, for the book. */
  hint: string;
}

const night = (h: Haunt): number => 1 - smoothstep(0, 0.25, h.sun);
/** Low sun, when everything feeds. */
const dusk = (h: Haunt): number => smoothstep(0, 0.06, h.sun) * smoothstep(0.5, 0.22, h.sun);
const mild = (h: Haunt): number => smoothstep(9, 18, h.warm);
const on = (h: Haunt, ids: Partial<Record<Reef['id'], number>>, else_ = 0): number => (h.reef && ids[h.reef]) ?? else_;

export const FISH: Readonly<Record<FishKind, FishDef>> = {
  fish_nuc: {
    kg: [0.2, 0.4, 0.9], xu: 26, push: [9, 14], fast: 3, wind: 3, spurt: [0.8, 1], dives: 0.1, leaps: 0.1, nibbles: [1, 3], holds: 1.1,
    likes: { rice: 2.2, fish: 0.5, squid: 0.6 }, bare: 0.6, chases: 1,
    lives: (h) => 1.5 * mild(h) * smoothstep(1, 2.5, h.deep) * (1 - 0.45 * smoothstep(6, 30, h.off)) * (0.35 + 0.65 * Math.max(dusk(h), h.sun)),
    hint: 'Ban ngày, gần bờ nào cũng có. Mặt nước lăn tăn là cả đàn đang ở dưới.',
  },
  fish_hong: {
    kg: [0.8, 2.6, 7], xu: 17, push: [16, 11], fast: 3.4, wind: 9, spurt: [1.4, 1.2], dives: 0.65, leaps: 0, nibbles: [1, 3], holds: 1,
    likes: { squid: 2.6, fish: 1.8, egg: 1.3 }, bare: 0.35, chases: 0.7,
    lives: (h) => mild(h) * on(h, { coral: 1.7, kelp: 0.5, wreck: 0.5, vents: 0.3 }, 0.16 * smoothstep(4, 9, h.deep)) * (0.7 + 0.8 * dusk(h) + 0.3 * h.rain),
    hint: 'Quanh Rạn San Hô, nhất là lúc nắng xiên. Mồi mực là nó mê.',
  },
  fish_thu: {
    kg: [2, 5, 11], xu: 13, push: [30, 9.5], fast: 6.6, wind: 11, spurt: [1.8, 1.2], dives: 0.1, leaps: 0.35, nibbles: [0, 1], holds: 0.95,
    likes: { fish: 2.6, squid: 1.6, rice: 0.15 }, bare: 0.4, chases: 3,
    lives: (h) => mild(h) * smoothstep(8, 26, h.off) * smoothstep(6, 11, h.deep) * (0.25 + 0.75 * h.sun) * (0.5 + 0.7 * h.gale + 0.6 * h.season[2]),
    hint: 'Xa bờ, ban ngày, càng gió càng nhiều. Nó đuổi theo mồi đang chạy.',
  },
  fish_ngu: {
    kg: [14, 34, 72], xu: 9, push: [110, 2.4], fast: 5.2, wind: 38, spurt: [3.2, 3], dives: 0.12, leaps: 0.12, nibbles: [0, 0], holds: 1,
    likes: { fish: 4, squid: 2, rice: 0 }, bare: 0.1, chases: 3.5,
    lives: (h) => 0.34 * mild(h) * smoothstep(27, 42, h.off) * smoothstep(12, 13.5, h.deep) * (0.4 + dusk(h) + 0.3 * h.sun) * (0.7 + 0.8 * h.season[1]),
    hint: 'Ngoài khơi sâu, chỗ hải âu lượn vòng. Mồi cá con, và gọi thêm bạn.',
  },
  fish_mu: {
    kg: [2.5, 8, 22], xu: 14, push: [42, 7.5], fast: 2.3, wind: 13, spurt: [2.2, 1.5], dives: 1, leaps: 0, nibbles: [2, 4], holds: 1.3,
    likes: { fish: 3.4, squid: 2.6, rice: 0.05, egg: 0.3 }, bare: 0.08, chases: 0.4,
    lives: (h) => mild(h) * on(h, { wreck: 1.6, coral: 0.45, vents: 0.35 }) * (0.8 + 0.4 * night(h)),
    hint: 'Nơi có hốc đá, có xác thuyền. Chỉ mồi tươi mới dụ được nó ra.',
  },
  fish_noc: {
    kg: [0.4, 0.9, 1.9], xu: 0, push: [8, 6], fast: 1.5, wind: 3, spurt: [0.8, 1.2], dives: 0.2, leaps: 0, nibbles: [2, 5], holds: 1.2,
    likes: { squid: 1.5 }, bare: 0.5, chases: 0.3,
    lives: (h) => mild(h) * (0.1 + on(h, { kelp: 0.7, coral: 0.25 }) + 0.1 * h.quay) * (0.6 + 0.6 * h.season[1]),
    hint: 'Rừng Rong mùa nóng. Rỉa mồi rất dai.',
  },
  fish_muc: {
    kg: [0.35, 1, 2.6], xu: 24, push: [10, 10], fast: 3.6, wind: 6, spurt: [0.45, 0.6], dives: 0.15, leaps: 0, nibbles: [1, 2], holds: 1,
    likes: { fish: 2, spark: 2, rice: 0.3 }, bare: 0.7, chases: 2,
    lives: (h) => mild(h) * night(h) * smoothstep(2, 4, h.deep) * (0.1 + 3 * h.lamp),
    hint: 'Đêm tối, bật đèn thật sáng sát mặt nước rồi chờ.',
  },
  fish_duoi: {
    kg: [1.8, 4.5, 12], xu: 7, push: [30, 9], fast: 1.5, wind: 10, spurt: [2.4, 1.6], dives: 0.9, leaps: 0, nibbles: [1, 3], holds: 1.3,
    likes: { fish: 1.8, squid: 1.8 }, bare: 0.3, chases: 0.3,
    lives: (h) => mild(h) * (on(h, { vents: 1.3 }) + (h.reef ? 0 : 0.22 * smoothstep(1.5, 3, h.deep) * smoothstep(9, 6, h.deep))) * (0.6 + 0.5 * night(h)),
    hint: 'Nền cát nông, và Suối Bọt nơi nước ấm. Đừng chạm tay không.',
  },
  fish_den: {
    kg: [1, 2.4, 6], xu: 38, push: [18, 9], fast: 1.7, wind: 9, spurt: [1.8, 1.4], dives: 0.8, leaps: 0, nibbles: [1, 2], holds: 1.2,
    likes: { spark: 18, squid: 1.6, rice: 0 }, bare: 0, chases: 0.4,
    lives: (h) => night(h) * smoothstep(12, 14, h.deep) * smoothstep(18, 34, h.off) * 0.07,
    hint: 'Đáy sâu nhất, đêm tối nhất. Nó tưởng thứ gì phát sáng cũng là bạn.',
  },
  fish_tuyet: {
    kg: [1.5, 4.4, 14], xu: 15, push: [18, 8], fast: 2.6, wind: 9, spurt: [1.6, 1.3], dives: 0.6, leaps: 0, nibbles: [1, 3], holds: 1.1,
    likes: { squid: 2.4, fish: 2 }, bare: 0.5, chases: 0.8,
    lives: (h) => 1.6 * smoothstep(17, 8, h.warm) * smoothstep(3, 6, h.deep),
    hint: 'Nước quanh Đảo Băng, hay biển mùa đông.',
  },
  fish_chuon: {
    kg: [0.2, 0.35, 0.7], xu: 30, push: [10, 12], fast: 5, wind: 4, spurt: [0.9, 0.9], dives: -0.5, leaps: 1, nibbles: [0, 1], holds: 0.85,
    likes: { rice: 2, fish: 0.6 }, bare: 0.8, chases: 2.2,
    lives: (h) => (h.reef ? 0.4 : 1) * mild(h) * smoothstep(10, 28, h.off) * (0.1 + 0.4 * h.gale + 0.25 * h.season[1]) * (0.3 + 0.7 * h.sun),
    hint: 'Ngoài khơi, ngày hè hay ngày gió, nơi có thứ gì lấp lánh bay trên sóng.',
  },
  fish_dep: {
    kg: [0.18, 0.18, 0.18], xu: 0, push: [0, 0], fast: 1, wind: 0, spurt: [1, 1], dives: 0, leaps: 0, nibbles: [0, 0], holds: 2.2,
    likes: {}, bare: 1, chases: 0,
    lives: (h) => 0.045 + 0.06 * h.quay + 0.05 * h.rain,
    hint: 'Ở đâu cũng có, nhất là chỗ đông người qua lại.',
  },
};
export const FISH_KINDS = Object.keys(FISH) as FishKind[];
/** Kinds the book counts: a sandal is not one of them. */
export const SPECIES = FISH_KINDS.filter((k) => k !== 'fish_dep');
/** What goes on a hook, besides nothing. The last one shines. */
export const BAITS = ['rice', 'egg', 'fish', 'squid', 'chili', 'spark'] as const satisfies readonly MatId[];
export const isBait = (m: string): boolean => (BAITS as readonly string[]).includes(m);

const ICE = ISLANDS[4];
/** How warm the sea is, °C. */
export function seaTemp(x: number, z: number, c: Climate): number {
  const [, summer, fall, winter] = c.season;
  const vents = REEFS[2];
  // The ice chills the water a good way out.
  const t = lerp(26 + 3 * summer - 3 * fall - 13 * winter, 1, smoothstep(88, 48, Math.hypot(x - ICE.x, z - ICE.z)));
  return lerp(t, 31, Math.max(0.7 * fireness(x, z), smoothstep(vents.r * 1.3, 4, Math.hypot(x - vents.x, z - vents.z))));
}
/** Metres to the nearest beach. */
const offshore = (x: number, z: number): number => Math.max(0, Math.min(...ISLANDS.map((s) => Math.hypot(x - s.x, z - s.z) - s.r)));
/** `lamp`: light of lamps on the water there, 0..1. */
export function hauntAt(t: Terrain, x: number, z: number, time: number, c: Climate, lamp = 0): Haunt {
  const reef = REEFS.find((r) => Math.hypot(x - r.x, z - r.z) < r.r * 1.1);
  const quay = Math.max(0, ...HARBOURS.map((h) => smoothstep(26, 10, Math.hypot(x - h.x, z - h.z))));
  return { deep: Math.max(0, -t.at(x, z)), warm: seaTemp(x, z, c), off: offshore(x, z), reef: reef?.id, quay, sun: sunlight(hourAt(time)), lamp, rain: c.rain, gale: c.gale, season: c.season };
}

/** How much a kind cares for what is on the hook, which goes through the water at `drawn` m/s. */
export function tempted(k: FishKind, bait: MatId | undefined, drawn: number): number {
  const d = FISH[k];
  return (bait === undefined ? d.bare : (d.likes[bait] ?? 1)) * lerp(1, d.chases, smoothstep(0.35, 1.4, drawn));
}
/** Who would take that hook here, and how eagerly. A shoal goes for anything that falls among it. */
export function takers(h: Haunt, bait?: MatId, drawn = 0, shoal?: FishKind): [kind: FishKind, eager: number][] {
  return FISH_KINDS.flatMap((k): [FishKind, number][] => {
    const n = (k === shoal ? 4.5 * Math.max(0.35, tempted(k, bait, drawn)) : FISH[k].lives(h) * tempted(k, bait, drawn));
    return n > 0.004 ? [[k, n]] : [];
  });
}
/** Seconds until something comes to the hook, on average: a good place is worth the way. */
export const waits = (all: readonly [FishKind, number][]): number => clamp(11 / (0.5 + all.reduce((s, [, n]) => s + n, 0)) ** 0.8, 2.2, 15);
/** Draws one of them by lot, `r` from 0 to 1. */
export function lot(all: readonly [FishKind, number][], r: number): FishKind | undefined {
  let left = r * all.reduce((s, [, n]) => s + n, 0);
  return all.find(([, n]) => (left -= n) <= 0)?.[0] ?? all.at(-1)?.[0];
}
/** Weight of the next one, kg: most are of the ordinary size, the largest are rare. */
export function weighed(k: FishKind, r: number): number {
  const [small, usual, most] = FISH[k].kg;
  return r < 0.6 ? lerp(small, usual, r / 0.6) : lerp(usual, most, ((r - 0.6) / 0.4) ** 2.6);
}
export const thrustOf = (k: FishKind, kg: number): number => FISH[k].push[0] + FISH[k].push[1] * kg;

/** Fish that keep together: where they are now, how wide they swim, m, how many, and how many of those have come yet, 0..1. */
export interface Shoal {
  /** Its number, never the same twice. */
  id: number;
  kind: FishKind;
  x: number;
  z: number;
  /** Depth they swim at, m above the sea. */
  y: number;
  r: number;
  n: number;
  k: number;
}
/** So many shoals at once; each stays for so long, s, and is `STAGGER` behind the one before. */
const SHOALS = 7;
const STAYS = 420;
const COMES = 25;
/** The first ones come within a throw of the two home islands. */
const SHORES: readonly (readonly [number, number, number])[] = [[-72, 40, 40], [14, 36, 44]];
/** How far they rove from their home, m: it has to be deep everywhere there. */
const ROVES = 9;
const ROUND = [-1, -0.5, 0, 0.5, 1].map((k) => k * ROVES);
interface Ground {
  kind: FishKind;
  x: number;
  z: number;
  turn: number;
  n: number;
}
/** Where shoal number `i` of round `n` is at home. Looked up once. */
const grounds = new Map<number, Ground | undefined>();
function groundOf(t: Terrain, i: number, n: number, wish?: SkyWish): Ground | undefined {
  const mid = (n + (i + 0.5) / SHOALS) * STAYS;
  const c = climateAt(mid, wish);
  const key = (n * SHOALS + i) * 8 + (wish ? 4 + (wish.season ?? 0) : 0);
  if (grounds.has(key)) return grounds.get(key);
  if (grounds.size > 200) grounds.clear();
  const r = makeRng(n * 7907 + i * 131 + 5);
  let best: Ground | undefined;
  let most = 0;
  for (let tries = 0; tries < 60; tries++) {
    const home = SHORES[i];
    const a = r() * Math.PI * 2;
    const d = (home?.[2] ?? 0) + 6 + r() * 12;
    const x = home ? home[0] + Math.cos(a) * d : lerp(MAP.x0 + 20, MAP.x1 - 20, r());
    const z = home ? home[1] + Math.sin(a) * d : lerp(MAP.z0 + 20, MAP.z1 - 14, r());
    if (ROUND.some((u) => ROUND.some((v) => t.at(x + u, z + v) > -2.6))) continue;
    const h = hauntAt(t, x, z, mid, c, 0.1);
    for (const kind of ['fish_nuc', 'fish_thu', 'fish_ngu', 'fish_muc', 'fish_chuon', 'fish_tuyet'] as const) {
      // Out at sea the large ones have the say, by the shore the small ones.
      const much = FISH[kind].lives(h) * (kind === 'fish_ngu' ? 2.4 : kind === 'fish_nuc' ? (home ? 2 : 0.6) : 1) * (0.4 + r());
      if (much > most) [most, best] = [much, { kind, x, z, turn: r() * 6.28, n: Math.round(lerp(COUNT[kind][0], COUNT[kind][1], r())) }];
    }
  }
  grounds.set(key, best);
  return best;
}
/** So many swim together. */
const COUNT = { fish_nuc: [14, 26], fish_thu: [6, 11], fish_ngu: [3, 6], fish_muc: [5, 9], fish_chuon: [7, 13], fish_tuyet: [5, 9] } as const;
const DEEP = { fish_nuc: -0.9, fish_thu: -1.4, fish_ngu: -1.7, fish_muc: -1.2, fish_chuon: -0.6, fish_tuyet: -1.8 } as const;

let lastT = NaN;
let lastWish: SkyWish | undefined;
let last: Shoal[] = [];
/** All shoals of this moment. */
export function shoalsAt(t: Terrain, time: number, wish?: SkyWish): readonly Shoal[] {
  if (time === lastT && wish === lastWish) return last;
  [lastT, lastWish, last] = [time, wish, []];
  for (let i = 0; i < SHOALS; i++) {
    const u = time / STAYS - i / SHOALS;
    const n = Math.floor(u);
    const g = groundOf(t, i, n, wish);
    if (!g) continue;
    const s = (u - n) * STAYS;
    const a = s * 0.045 + g.turn;
    const kind = g.kind as keyof typeof COUNT;
    last.push({
      id: n * SHOALS + i, kind, n: g.n, y: DEEP[kind], k: Math.min(1, s / COMES, (STAYS - s) / COMES),
      x: g.x + ROVES * 0.95 * Math.sin(a), z: g.z + ROVES * 0.95 * Math.sin(a * 1.43 + 1), r: 1 + girthOf(kind, FISH[kind].kg[1]) * 5 * Math.sqrt(g.n) * 0.62,
    });
  }
  return last;
}
/** The shoal that a hook at this place hangs in or right beside. */
export const shoalAt = (t: Terrain, x: number, z: number, time: number, wish?: SkyWish): Shoal | undefined => shoalsAt(t, time, wish).find((s) => s.k > 0.5 && Math.hypot(s.x - x, s.z - z) < s.r + 3.5);

/** What a kilogram of it brings now: less when it has been lying about. */
export const worth = (kind: string, kg: number, fresh = 1): number => (isFish(kind) ? Math.round(FISH[kind].xu * kg * (0.35 + 0.65 * clamp(fresh, 0, 1))) : 0);
/** It keeps for so long in the summer air, s; ten degrees less and it keeps twice as long. */
const KEEPS = 900;
export const staler = (temp: number, dt: number): number => (dt / KEEPS) * 2 ** (clamp(temp - 28, -45, 60) / 10);
