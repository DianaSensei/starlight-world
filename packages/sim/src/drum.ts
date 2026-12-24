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
