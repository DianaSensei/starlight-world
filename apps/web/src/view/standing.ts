import { BUILDINGS, type Building } from '@starlight/sim';

/** What stands in the town right now: what was always there, and what regular customers have put up since. `no` counts the changes. */
export const standing: { list: readonly Building[]; no: number } = { list: BUILDINGS, no: 0 };
export function stands(more: readonly Building[]): void {
  standing.list = more.length ? [...BUILDINGS, ...more] : BUILDINGS;
  standing.no++;
}
/** Something that follows from that list: worked out once, and again when the list has changed. */
export function derived<T>(from: (list: readonly Building[]) => T): () => T {
  let no = -1;
  let was: T;
  return () => {
    if (no !== standing.no) [was, no] = [from(standing.list), standing.no];
    return was;
  };
}
