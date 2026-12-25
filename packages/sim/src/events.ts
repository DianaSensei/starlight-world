import type { CargoKind, CritterKind, FishKind } from './cargo';
import type { MachineEvent } from './machine';
import type { MatId } from './materials';
import type { Vec } from './math';
import type { PotKind } from './pots';

/** Things that just happened, for pictures and sounds. They live for one step. */
export type WorldEvent =
  | MachineEvent
  | { t: 'jump' | 'land' | 'flame'; at: Vec; who: number }
  /** Somebody goes under, runs out of air there, or finds a pearl. */
  | { t: 'dive' | 'gasp' | 'pearl'; at: Vec; who: number }
  /** `k` of a bounce: off a jellyfish, and how many steps of the stair in a row (0 for one that drifts); a half more when the jump was in time. */
  | { t: 'bounce' | 'hit' | 'smash' | 'splash' | 'steam'; at: Vec; k?: number }
  /** A flying bean touched sky lantern number `k`. */
  | { t: 'chime'; at: Vec; k: number }
  | { t: 'puff'; at: Vec; hot: boolean }
  /** Snow is pressed (small `k`) or flies apart (1). */
  | { t: 'snow'; at: Vec; k: number }
  | { t: 'cry'; at: Vec; kind: CritterKind; mad: boolean }
  | { t: 'star'; at: Vec; landed: boolean }
  | { t: 'bell' | 'chest'; at: Vec }
  /** Somebody took a picture. */
  | { t: 'photo'; at: Vec; who: number }
  /** Somebody strikes the drum. `band`: everybody at it, first whoever struck, and how many strokes each has been in time. */
  | { t: 'beat'; at: Vec; who: number; rim: boolean; band: [who: number, n: number][] }
  | { t: 'ring'; at: Vec; who: number; k: number }
  /** Tug of war: somebody calls HÒ, a side heaves at the DÔ (`k`: how many of them together, 0..1), or a side has won. */
  | { t: 'tug'; at: Vec; side: 0 | 1; what: 'ho' | 'do' | 'won'; k: number; by: number }
  /** Somebody with a cloth over the eyes swings the stick along `yaw`: on pot number `pot`, or past `near`, or neither (-1). It comes down a moment later. */
  | { t: 'whack'; at: Vec; who: number; yaw: number; pot: number; near: number }
  /** Pot number `i` is in pieces. */
  | { t: 'pot'; at: Vec; i: number; k: PotKind; who: number }
  /** A lion has eaten what hung at stall number `s`, `all`: that was the last of the evening. */
  | { t: 'luck'; at: Vec; s: number; who: number; all: boolean }
  /** Somebody calls word number `w` to `to`: a bean, or one of the two children (-1 and -2). */
  | { t: 'call'; at: Vec; who: number; w: number; to: number }
  /** Somebody danced through pair number `n` in a row, or was caught between the poles (0). */
  | { t: 'sap'; at: Vec; who: number; n: number }
  /** The candle in somebody's lantern begins to burn (1) or goes out (0); a light is set on the water. */
  | { t: 'lamp'; at: Vec; who: number; k: number }
  | { t: 'float'; at: Vec; to: Vec; who: number }
  /** The carp got dish number `n` of the day; somebody caught the pearl of the dragon. */
  | { t: 'carp'; at: Vec; n: number }
  | { t: 'gem'; at: Vec }
  | { t: 'eat'; at: Vec; drink: boolean }
  | { t: 'burst' | 'crow' | 'egg' | 'dig' | 'jar'; at: Vec }
  | { t: 'toss' | 'open' | 'roll' | 'warp'; at: Vec }
  /** A rope is tied, or tears. */
  | { t: 'tie'; at: Vec }
  | { t: 'snap'; at: Vec; rope: number }
  /** Fishing: somebody throws the hook out with `k` of a full swing; it falls into the water; something nibbles at it; the float goes under; somebody pulls; a fish hangs on it, or is off with the bait; something else is caught. */
  | { t: 'cast' | 'nib'; at: Vec; who: number; k: number }
  | { t: 'plop' | 'bite' | 'strike' | 'hook' | 'missed' | 'snag'; at: Vec; who: number }
  /** Somebody has a fish in the arms; it slaps the ground; a puffer fills with air; a squid squirts; a ray gives a shock. */
  | { t: 'catch'; at: Vec; who: number; kind: FishKind; kg: number; best: boolean }
  | { t: 'flop'; at: Vec; k: number }
  | { t: 'puffs' | 'ink' | 'zap'; at: Vec }
  /** One is weighed and paid, or cut up. */
  | { t: 'weigh'; at: Vec; who: number; kind: FishKind; kg: number; r: number; xu: number }
  | { t: 'gut'; at: Vec; mat: MatId; n: number }
  /** Somebody points at a spot. */
  | { t: 'ping'; at: Vec; who: number; what: string }
  | { t: 'sale'; at: Vec; con: number; part: number; mat: MatId; left: number; earned: number; xu: number }
  | { t: 'smear'; at: Vec; mat: MatId }
  | { t: 'break'; at: Vec; n: number; c: number }
  /** Goods an order asked for were taken in; `xu` is what the last piece pays out. */
  | { t: 'deliver'; at: Vec; kind: CargoKind; to: string; n: number; of: number; xu: number }
  | { t: 'boom'; at: Vec; r: number }
  /** Lightning came down here. */
  | { t: 'bolt'; at: Vec }
  | { t: 'spoil'; at: Vec; kind: CargoKind }
  | { t: 'mine'; at: Vec; mat: string; n: number }
  /** `n` counts the parts laid or taken away in one go. */
  | { t: 'place' | 'remove'; at: Vec; n?: number }
  | { t: 'grab' | 'drop' | 'wire' | 'click' | 'start' | 'stop'; at: Vec };
