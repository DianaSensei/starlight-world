import type { Bag, Blueprint, Coat, MatId, PartKind } from '@starlight/sim';

/** What the brush leaves behind. */
export type Smear = Coat | 'water' | 'paint';
export type Tool = { t: 'none' } | { t: 'part'; kind: PartKind } | { t: 'wire' } | { t: 'rope' } | { t: 'brush'; what: Smear } | { t: 'feed'; mat: MatId } | { t: 'stamp'; plan: Blueprint; name: string };
/** What the reticle says. */
export interface Tip {
  title: string;
  lines: string[];
  keys: [string, string][];
  bad?: string;
  /** Can be done, but will likely go wrong. */
  warn?: string;
  /** What is missing and could be bought right here. */
  short?: Bag;
  /** What is missing costs more than there is. */
  dear?: boolean;
  /** Hangs on a whole block instead of a point, so it keeps further away. */
  block?: boolean;
  /** Only its keys count, and a box of their own has them. */
  quiet?: boolean;
}
