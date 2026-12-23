import { FLAMES } from './flames';
import type { Game } from './game';
import type { Player } from './players';
import { RACES } from './races';

/** Hats only change how a bean looks. The town owns them together, like everything else in its store. */
export interface Hat {
  id: string;
  name: string;
  xu: number;
  /** What has to be done before it can be had, and how to tell. */
  need?: { text: string; ok(g: HatFacts): boolean };
}
/** The part of a town that hats look at; both the rules and the picture have it. */
export interface HatFacts {
  flames: number;
  gold: number;
  stars: number;
  /** Things the town has a picture of. */
  snaps: number;
  done: readonly string[];
}
export const HATS: readonly Hat[] = [
  { id: 'cone', name: 'Nón lá', xu: 0 },
  { id: 'cap', name: 'Mũ kính', xu: 0 },
  { id: 'band', name: 'Khăn buộc', xu: 0 },
  { id: 'chef', name: 'Mũ bếp', xu: 0 },
  { id: 'wool', name: 'Mũ len', xu: 0 },
  { id: 'leaf', name: 'Lá sen', xu: 60 },
  { id: 'party', name: 'Nón tiệc', xu: 90 },
  { id: 'flower', name: 'Vòng hoa', xu: 120 },
  { id: 'cat', name: 'Tai mèo', xu: 150 },
  { id: 'propel', name: 'Chong chóng', xu: 180 },
  { id: 'frog', name: 'Mũ ếch', xu: 220 },
  { id: 'bowl', name: 'Tô phở úp', xu: 260 },
  { id: 'viking', name: 'Sừng bò', xu: 320 },
  { id: 'octo', name: 'Bạch tuộc', xu: 420 },
  { id: 'lantern', name: 'Đèn đội đầu', xu: 0, need: { text: 'Gom 20 đốm lửa', ok: (f) => f.flames >= 20 } },
  { id: 'ace', name: 'Mũ phi công', xu: 0, need: { text: 'Hai huy chương vàng', ok: (f) => f.gold >= 2 } },
  { id: 'comet', name: 'Sao băng', xu: 0, need: { text: 'Mang ba ngôi sao về', ok: (f) => f.stars >= 3 } },
  { id: 'beret', name: 'Mũ nồi', xu: 0, need: { text: 'Đủ 12 tấm trên tường ảnh', ok: (f) => f.snaps >= 12 } },
  { id: 'crown', name: 'Vương miện', xu: 0, need: { text: `Đủ ${FLAMES.length} đốm lửa`, ok: (f) => f.flames >= FLAMES.length } },
];
export const hatById = (id: string): Hat | undefined => HATS.find((h) => h.id === id);
/** Free from the start. */
export const FREE_HATS: readonly string[] = HATS.filter((h) => !h.xu && !h.need).map((h) => h.id);
/** Hat of a bean who has none yet. */
export const hatOf = (color: number): string => ['cone', 'cap', 'band', 'chef', 'wool'][color % 5];

/** Gives a new arrival one of the free hats, one that nobody in town is wearing if there is any: beans are told apart from behind. */
export function dress(g: Game, p: Player): void {
  const worn = new Set([...g.world.players.values()].filter((o) => o !== p).map((o) => o.hat || hatOf(o.color)));
  const from = FREE_HATS.indexOf(hatOf(p.color));
  p.hat = FREE_HATS.map((_, i) => FREE_HATS[(from + i) % FREE_HATS.length]).find((h) => !worn.has(h)) ?? hatOf(p.color);
}

export const snapsIn = (found: readonly string[]): number => found.filter((f) => f.startsWith('snap_')).length;
export const facts = (g: Game): HatFacts => ({ flames: g.flames.size, gold: RACES.filter((r) => g.best[r.id]?.medal === 3).length, stars: g.stats.stars ?? 0, snaps: snapsIn(g.found), done: g.done });

/** Puts a hat on; one the town does not have yet is bought, or earned, first. */
export function wear(g: Game, p: Player, id: string): string | void {
  const h = hatById(id);
  if (!h) return;
  if (!FREE_HATS.includes(id) && !g.hats.includes(id) && !g.sandbox) {
    if (h.need && !h.need.ok(facts(g))) return `${h.name}: ${h.need.text.toLowerCase()} thì có.`;
    if (g.xu < h.xu) return `${h.name} giá ${h.xu} Xu, phố còn ${g.xu} Xu.`;
    g.xu -= h.xu;
    g.hats.push(id);
    g.note(0, 'good', `${p.name} có mũ mới: ${h.name}.`);
  }
  p.hat = id;
  g.changed = true;
  g.world.emit({ t: 'grab', at: p.body.translation() });
}
