import { clamp, lerp } from './math';
import type { Player } from './players';

/** The thin line of a kite or a rod: the pull that tears it, N, and the one for every m/s at which it runs out through hands that let it. Fresh from the toss they let it by themselves until there is so much of it, m. */
export interface Line {
  tear: number;
  eases: number;
  until?: number;
  /** Over a rod it runs from a reel, which gives by itself at this share of what tears it, and up to so many m/s. */
  drag?: number;
  runs?: number;
  /** How long it bears more than it can, s, and whether it gives even while it is wound in: so it does right after a bite. */
  lasts?: number;
  gives?: boolean;
}

/** It is longer than any rope and far softer, and arms or whatever it is tied to give as much as so many metres of it. It tears when it is pulled too hard for this long, s, sooner the harder that is. */
export const LINE_MAX = 90;
const STIFF = 5000;
const GIVES = 15;
export const LINE_LASTS = 0.8;
/** It comes in faster than a rope, m/s, but hands feel how tight it is: slower the harder it pulls, and not at all from this share of what tears it on. */
const IN = 4;
const MOST = 0.85;
/** It never runs out faster than that, m/s: held back a little the kite climbs meanwhile. */
export const LINE_OUT = 5;
/** Hands that let it run still hold this share of what tears it, or the kite would fall into the slack. If they do it by themselves they hold more, and over the last metres more and more. */
const LIGHTLY = 0.07;
const LOOSELY: readonly [number, number] = [0.22, 0.8];
const LASTLY = 5;

/** N for each metre that a piece of such a length is stretched. */
export const lineSpring = (long: number): number => STIFF / (long + GIVES);
/** How fast arms wind it in against such a pull, m/s. */
export const windsIn = ({ tear }: Line, pull: number): number => IN * Math.max(0, 1 - (pull / (tear * MOST)) ** 2);
/** What hands, or a reel that nobody touches, hold of the pull while they let it run, N. They may as well hold it fast. */
export function letting({ tear, until = 0, drag, gives }: Line, long: number, inp?: Player['input']): number | undefined {
  if ((inp?.roll && !gives) || long >= LINE_MAX) return undefined;
  if (inp?.slow) return tear * LIGHTLY;
  if (drag) return tear * drag;
  return long < until ? tear * lerp(...LOOSELY, clamp((long - until) / LASTLY + 1, 0, 1)) : undefined;
}
