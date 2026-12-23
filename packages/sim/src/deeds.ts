import type { Game } from './game';
import type { Player } from './players';

/** Whose things are whose in a town shared by several beans. */
export interface Deeds {
  /** Everyone who has lived here, by number from 1. `pals`: who else may change this one's things. */
  folk: { name: string; pals: number[] }[];
  /** True: a thing may be changed by its maker, their pals and the keeper. False: by everybody. */
  own: boolean;
}
/** The first bean of a town keeps its keys. Number 0 is nobody in particular. */
export const KEEPER = 1;
/** Later arrivals are guests: what they build belongs to everybody. */
const MOST = 200;
/** Commands that change a thing, or carry it off. Driving it, loading it and pressing its buttons stay free for all. */
const CHANGES: ReadonlySet<string> = new Set(['place', 'row', 'remove', 'scrap', 'wire', 'live', 'cfg', 'paint', 'smear', 'haul']);

export const mayChange = (d: Deeds, who: number, maker: number): boolean => !d.own || !maker || maker === who || who === KEEPER || !!d.folk[maker - 1]?.pals.includes(who);
export const makerName = (d: Deeds, maker: number): string => d.folk[maker - 1]?.name ?? 'cả phố';
export const notYours = (d: Deeds, maker: number): string => `Đồ của ${makerName(d, maker)}. Nhờ bạn ấy cho sửa chung.`;

/** Why this player may not do that, if so. */
export function guarded(g: Game, pl: Player, c: string, maker: number): string | undefined {
  return CHANGES.has(c) && !mayChange(g.deeds, pl.folk, maker) ? notYours(g.deeds, maker) : undefined;
}

/** Two buildings grow into one only when the makers are fine with it. */
export const mayJoin = (d: Deeds, a: number, b: number): boolean => !d.own || !b || a === b || !!d.folk[b - 1]?.pals.includes(a);

/** Finds the number of a bean by its secret mark, or gives it the next one. */
export function enrol(g: Game, pl: Player, mark: string): void {
  if (!mark) return;
  let i = g.marks.indexOf(mark);
  if (i < 0) {
    if (g.marks.length >= MOST) return;
    i = g.marks.push(mark) - 1;
    g.deeds.folk.push({ name: pl.name, pals: [] });
  }
  pl.folk = i + 1;
  g.deeds.folk[i].name = pl.name;
  g.changed = true;
}

export function setLaw(g: Game, pl: Player, own: boolean): string | void {
  if (pl.folk !== KEEPER) return 'Chỉ chủ phố đổi được luật này.';
  if (g.deeds.own === own) return;
  g.deeds.own = own;
  g.changed = true;
  g.note(0, 'info', own ? 'Từ giờ đồ ai nấy sửa. Lái và dùng thì vẫn chung.' : 'Từ giờ ai cũng sửa được mọi thứ trong phố.');
}

export function setPal(g: Game, pl: Player, who: number, on: boolean): void {
  const mine = g.deeds.folk[pl.folk - 1];
  if (!mine || !g.deeds.folk[who - 1] || who === pl.folk) return;
  mine.pals = mine.pals.filter((x) => x !== who);
  if (on) mine.pals.push(who);
  g.changed = true;
  for (const p of g.world.players.values()) if (p.folk === who) g.note(p.id, on ? 'good' : 'info', on ? `${pl.name} cho bạn sửa đồ của mình.` : `${pl.name} thôi cho sửa chung.`);
}
