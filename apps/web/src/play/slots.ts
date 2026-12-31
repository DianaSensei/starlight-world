import { PARTS, type PartKind } from '@starlight/sim';
import { loadBar, saveBar } from './store';

const START: readonly (PartKind | null)[] = ['foundation', 'wood', 'bamboo', 'wedge', 'motor', 'seat', 'battery', 'lamp', null];
const part = (k: unknown): PartKind | null => (typeof k === 'string' && Object.hasOwn(PARTS, k) ? (k as PartKind) : null);

/** What the keys 1 to 9 take into the hand. This browser remembers it. */
export class Slots {
  list: (PartKind | null)[];

  constructor() {
    const saved = loadBar();
    this.list = Array.isArray(saved) && saved.length === 9 ? saved.map(part) : [...START];
  }
  /** Gives a part a place of its own: the one asked for, the one it has, a free one, that of the part in the hand, or the last. */
  put(k: PartKind, slot?: number, held?: PartKind): void {
    const { list } = this;
    const old = list.indexOf(k);
    let i = slot ?? old;
    if (i < 0) i = list.indexOf(null);
    if (i < 0) i = held ? Math.max(0, list.indexOf(held)) : 8;
    if (old >= 0 && old !== i) list[old] = null;
    list[i] = k;
    saveBar(list);
  }
  /** Parts for a job go to the first places; what was there moves on, as far as there is room. */
  lineUp(kinds: readonly PartKind[]): void {
    this.list = [...kinds, ...this.list.filter((k) => k && !kinds.includes(k)), ...Array<null>(9).fill(null)].slice(0, 9);
    saveBar(this.list);
  }
}
