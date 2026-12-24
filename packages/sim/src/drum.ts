import type { Game } from './game';
import { clamp, v3, type Vec } from './math';
import type { Player } from './players';
import { RESIDENTS } from './residents';
import { BUILDINGS } from './town';

/** The festival drum of the market: "tùng" on the middle of the skin, "dinh" softly beside it, "cắc" on the rim. */
export type Stroke = 'tung' | 'dinh' | 'cac';
export interface Hit {
  /** World time, s. */
  t: number;
  kind: Stroke;
  /** 0 left, 1 right. */
  hand: 0 | 1;
  /** 0..1 */
  loud: number;
}
/** Seconds from one step to the next. */
const STEP = 0.19;
const KINDS: Record<string, Stroke> = { T: 'tung', d: 'dinh', k: 'cac' };
/** "Tùng dinh dinh, cắc tùng dinh", as children sing it on the way with their lanterns; then a roll that grows, and a rest. */
const SONG = ['T.ddk.Td', 'T.ddk.Td', 'T.ddk.Td', 'T.T.ddkk', 'T.ddk.Td', 'T.ddk.Td', 'TdkdTdkd', 'T.T.ddkk', 'rrrrrrrr', 'rrrrrrrr', 'T...T...', 'T.......'].join('');
const LONG = SONG.length * STEP;
const HITS: readonly Hit[] = (() => {
  const roll = SONG.indexOf('r');
  const rolls = SONG.lastIndexOf('r') - roll;
  let n = 0;
  return [...SONG].flatMap((c, i): Hit[] => (c === '.' ? [] : [{ t: i * STEP, kind: KINDS[c] ?? 'dinh', hand: (n++ % 2) as 0 | 1, loud: c === 'r' ? 0.25 + (0.6 * (i - roll)) / rolls : c === 'T' ? 1 : 0.6 }]));
})();

/** All strokes after `from`, up to and with `to`. The song follows the world's clock, so everybody hears the same one. */
export function strokes(from: number, to: number): Hit[] {
  const out: Hit[] = [];
  for (let k = Math.floor(from / LONG); k * LONG <= to; k++) for (const h of HITS) if (h.t + k * LONG > from && h.t + k * LONG <= to) out.push({ ...h, t: h.t + k * LONG });
  return out;
}
/** How far a hand has its stick off the skin at this moment, 0..1: it jumps back after a stroke, and is lifted high for the next. */
export function stick(t: number, hand: 0 | 1): number {
  const near = strokes(t - 3, t + 3).filter((h) => h.hand === hand);
  const last = near.filter((h) => h.t <= t).at(-1);
  const next = near.find((h) => h.t > t);
  const since = last ? t - last.t : 3;
  const until = next ? next.t - t : 3;
  return Math.min(1, since / 0.09) * Math.min(1, until / 0.07) * (0.4 + 0.6 * Math.max(0, 1 - until / 0.4));
}

// ------------------------------------------------------------- drumming along

const DRUM = BUILDINGS.find((b) => b.kind === 'drum')!;
/** The middle of the drum. */
export const DRUM_AT: Vec = v3(DRUM.x, DRUM.y + 1.12, DRUM.z);
const LEADER = RESIDENTS.findIndex((r) => r.name === 'Thằng Tí');
/** Hands reach it from here, m: as far as the page offers it, up to 4 m from the bean to the skin. */
const NEAR = 4.6;
/** The news of a stroke may be so late, s: what counts is when the player heard it. */
const TRAVELS = 0.7;
/** Strokes faster than this are one, and slower than this a new start, s. */
const QUICK = 0.055;
const REST = 2.6;
/** In time with the leader: this much before or after one of his strokes, s. Nobody hears and strikes at once, so late is easier than early. */
const EARLY = 0.08;
const LATE = 0.12;
/** In time with a friend, s, and with oneself: share by which a pause may differ from the pace so far, or from its half or double. */
const BOTH = 0.1;
const EVEN = 0.24;
/** Strokes in time until the town calls it music: alone, and each of two at once. */
export const MUSIC = 16;
const DUET = 8;

interface Drummer {
  t: number;
  /** Pause between two strokes that it keeps to, s; 0 before the second one. */
  pace: number;
  /** Strokes in time without a break, and how many it were before this one. */
  n: number;
  before: number;
}
const bands = new WeakMap<Game, Map<number, Drummer>>();

/**
 * A player strikes the drum, on the skin or on the rim, and heard it at `heard`. `ear`: the friend whose stroke it heard
 * at that very moment; over a slow line that is later than the friend made it. Out of time costs nothing but the chain.
 */
export function beat(g: Game, p: Player, rim: boolean, heard: number, ear?: number): void {
  const { time, wish, players } = g.world;
  const at = p.body.translation();
  if (p.carry || p.haul || p.lift || p.rope || p.seat || p.by) return;
  if (Math.hypot(at.x - DRUM_AT.x, at.z - DRUM_AT.z) > NEAR || Math.abs(at.y - DRUM_AT.y) > 2.5) return;
  const t = clamp(heard, time - TRAVELS, time);
  let band = bands.get(g);
  if (!band) bands.set(g, (band = new Map()));
  const was = band.get(p.id);
  const gap = was ? t - was.t : 99;
  if (gap < QUICK) return;
  const friends = [...band].filter(([id, o]) => id !== p.id && players.has(id) && Math.abs(t - o.t) < REST);
  const close = friends.filter(([id, o]) => Math.abs(o.t - t) < BOTH || (id === ear && Math.abs(o.t - t) < TRAVELS));
  // Whoever of them struck first could not know yet that a friend was with it.
  for (const [, o] of close) o.n = Math.max(o.n, o.before + 1);
  let n = 1;
  let pace = 0;
  if (was && gap < REST) {
    // No hand is a clock: what counts is the pace over several strokes, which follows the hand a little.
    const k = was.pace ? [1, 0.5, 2].find((x) => Math.abs(gap / (was.pace * x) - 1) < EVEN) : 1;
    pace = k ? (was.pace ? was.pace + (gap / k - was.pace) * 0.3 : gap) : gap;
    const led = g.folk.at(LEADER, t, wish).doing === 'drum' && strokes(t - LATE, t + EARLY).length > 0;
    if (k || led || close.length) n = was.n + 1;
  }
  band.set(p.id, { t, pace, n, before: gap < REST ? was!.n : 0 });
  g.world.emit({ t: 'beat', at: DRUM_AT, who: p.id, rim, band: [[p.id, n], ...friends.map(([id, o]): [number, number] => [id, o.n])] });
  if (n >= MUSIC) g.discover('drum');
  if (n >= DUET && friends.some(([, o]) => o.n >= DUET)) g.discover('drums');
}
