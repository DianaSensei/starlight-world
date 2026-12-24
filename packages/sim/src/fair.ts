import { clamp, smoothstep } from './math';
import { climateAt, dayAt, wetHours, type SkyWish } from './weather';

/*
 * The town keeps a festival every afternoon and evening on the ground beside the market, another one in every season.
 * It follows from the clock and the weather alone, so nothing about it is sent or saved.
 */

/** Spring dances between bamboo poles, summer flies kites, autumn carries lanterns, winter pulls ropes on the ice. */
export type FairKind = 'sap' | 'kite' | 'lantern' | 'ice';
const KINDS: readonly FairKind[] = ['sap', 'kite', 'lantern', 'ice'];
/** Hours of the day. */
export const FAIR_FROM = 16;
export const FAIR_TO = 22;
/** From the morning on people put up what belongs to it; late in the evening it comes down again. */
const RISE = [10, 15.4] as const;
const FALL = [22.6, 24.4] as const;
/** On the very first evening they only make a start, as a promise for the next day. */
const START = [18, 21.5, 0.34] as const;

export interface Fair {
  kind: FairKind;
  /** People are there and it goes on. */
  on: boolean;
  /** How much of the dressing hangs, 0..1. */
  up: number;
  /** Rain, a storm or a blizzard has sent everybody under a roof at an hour at which it would go on. */
  off: boolean;
}

/** The festival at a moment of world time, or nothing when no trace of one is to be seen. */
export function fairOf(t: number, wish?: SkyWish): Fair | undefined {
  const { day, h } = dayAt(t);
  const first = day < 1 && wish?.season === undefined;
  const { season } = climateAt(t, wish);
  // The new season has only just begun in the first hours of a day, when nothing hangs any more.
  const kind = KINDS[season.indexOf(Math.max(...season))];
  if (first) {
    const up = START[2] * smoothstep(START[0], START[1], h);
    return up > 0 ? { kind, on: false, up, off: false } : undefined;
  }
  const left = day === 1 && wish?.season === undefined ? START[2] : 0;
  const up = Math.max(left, clamp((h - RISE[0]) / (RISE[1] - RISE[0]), 0, 1)) * (1 - clamp((h - FALL[0]) / (FALL[1] - FALL[0]), 0, 1));
  if (up <= 0) return undefined;
  const hour = h >= FAIR_FROM && h < FAIR_TO;
  const wet = hour && wetHours(day, wish).some((s) => h > s.from - 0.2 && h < s.to);
  return { kind, on: hour && !wet, up, off: wet };
}
