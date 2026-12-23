import { REACTIONS, type Reaction } from './chem';
import { FOODS } from './food';
import type { Game } from './game';
import type { Bag, MatId } from './materials';
import { MATS } from './materials';
import type { Player } from './players';
import { FOLKS, TASTES } from './residents';
import { dayAt } from './weather';

/** How well the town knows somebody. */
export interface Bond {
  pts: number;
  /** Game day of the last present. */
  day: number;
}
/** Points for one, two and three hearts. */
export const HEARTS = [2, 6, 12] as const;
export const heartsOf = (b: Bond | undefined): number => HEARTS.filter((n) => (b?.pts ?? 0) >= n).length;
export type Liking = 'love' | 'like' | 'ok' | 'no';
const PTS: Record<Liking, number> = { love: 3, like: 2, ok: 1, no: 0 };
export function likingOf(name: string, mat: MatId): Liking {
  const t = TASTES[name];
  return t?.love.includes(mat) ? 'love' : t?.like.includes(mat) ? 'like' : t?.no.includes(mat) ? 'no' : 'ok';
}
/** Food is welcome anywhere; other things only with those who have a use for them. */
export const welcome = (name: string, mat: MatId): boolean => !!FOODS[mat] || ['love', 'like'].includes(likingOf(name, mat));

/** Sent home with the town at two hearts. */
const PRESENTS: Record<string, Bag> = {
  'Bác Mộc': { wood: 40, iron: 10 }, 'Cô Sen': { riceball: 3, hottea: 3 }, 'Chú Tám': { copper: 14, chip: 4 }, 'Ông Năm': { rubber: 10, bamboo: 40 }, 'Chị Than': { iron: 20, charcoal: 8 }, 'Sư thầy Mây': { tea: 8, hottea: 4 }, 'Bà Tuyết': { coldpack: 4, ice: 10 },
  'Bé Na': { candy: 3, egg: 3 }, 'Anh Lực': { iron: 24 }, 'Dì Út': { coconut: 8, sugar: 8 }, 'Cụ Đồ': { charcoal: 10, tea: 6 }, 'Chị Mận': { soap: 8, glue: 6 }, 'Thằng Tí': { spark: 10, pop: 3 }, 'Cô Ba': { friedrice: 3, oil: 4 },
};
const FRIEND_XU = 150;

/** A recipe this friend can tell about: one the town has not found yet, another one with each friend. */
export function secretOf(no: number, found: readonly string[]): Reaction | undefined {
  const open = REACTIONS.filter((r) => !found.includes(r.id));
  // Food first: it is the easier thing to try.
  open.sort((a, b) => Number(!!b.food) - Number(!!a.food));
  return open[no % open.length];
}

const near = (g: Game, p: Player, no: number): string | undefined => {
  const f = FOLKS[no];
  if (!f) return 'Không thấy ai ở đây.';
  const at = g.folk.find(no, g.world.time, g.world.wish);
  // Whoever is spoken to stands still for that player while their day goes on, so this is a wide circle.
  if (!at || !g.near(p, at, 40)) return `${f.name} đi mất rồi.`;
};

/** The first words with somebody. */
export function greet(g: Game, p: Player, no: number): string | void {
  const f = FOLKS[no];
  if (!f || g.bonds[f.name]) return;
  const far = near(g, p, no);
  if (far) return;
  g.bonds[f.name] = { pts: 1, day: -1 };
  g.changed = true;
  if (FOLKS.every((x) => g.bonds[x.name])) g.discover('folks', 'Quen cả phố', `Phố đã chào đủ ${FOLKS.length} người.`, 100);
}

/** Something to eat, or something they have a use for. Once a day each. */
export function present(g: Game, p: Player, no: number, mat: MatId): string | void {
  const f = FOLKS[no];
  const far = near(g, p, no);
  if (far || !f) return far;
  const thing = MATS[mat].name.toLowerCase();
  if (!welcome(f.name, mat)) return `${f.name} không biết dùng ${thing} làm gì.`;
  const { day } = dayAt(g.world.time);
  const b = g.bonds[f.name] ?? { pts: 1, day: -1 };
  if (b.day === day) return `Hôm nay ${f.name} nhận quà rồi. Mai mời tiếp nhé.`;
  if (!g.take({ [mat]: 1 })) return `Hết ${thing} rồi.`;
  const was = heartsOf(b);
  g.bonds[f.name] = { pts: b.pts + PTS[likingOf(f.name, mat)], day };
  g.changed = true;
  const at = g.folk.find(no, g.world.time, g.world.wish)!;
  if (FOODS[mat]) g.world.emit({ t: 'eat', at, drink: FOODS[mat]!.drink });
  const now = heartsOf(g.bonds[f.name]);
  if (now <= was) return;
  if (now === 1) g.note(0, 'good', `${f.name} mến phố hơn rồi.`, 'Giờ hay mách công thức');
  if (now === 2) {
    const gift = PRESENTS[f.name];
    g.give(gift);
    g.note(0, 'good', `${f.name} gửi quà cho phố.`, (Object.keys(gift) as MatId[]).map((k) => `+${gift[k]} ${MATS[k].name.toLowerCase()}`).join(', '));
  }
  if (now === 3) g.discover(`pal${no}`, `Bạn thân của ${f.name}`, 'Từ nay trước chỗ người ấy có thêm đèn lồng.', FRIEND_XU);
}
