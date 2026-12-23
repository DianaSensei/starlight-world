import { FLAMES, FREE_HATS, hatById, hatOf, HATS, RACES, snapsIn, type Hat, type HatFacts, type TownState } from '@starlight/sim';
import { el, fill, icon, num } from './dom';
import type { PanelHost } from './panels';

/** Same numbers as the rules use, read from the town state. */
export const factsOf = (t: TownState): HatFacts => ({ flames: t.flames.length, gold: RACES.filter((r) => t.best[r.id]?.medal === 3).length, stars: t.stats.stars ?? 0, snaps: snapsIn(t.found), done: t.done });
export const owns = (t: TownState, id: string): boolean => t.sandbox || FREE_HATS.includes(id) || t.hats.includes(id);

let pick = '';
/** The hat shelf of the bag. */
export function hatShelf(h: PanelHost, t: TownState, grid: HTMLElement, info: HTMLElement, again: () => void): void {
  const me = h.m.players.get(h.m.you);
  const worn = me ? me.hat || hatOf(me.color) : '';
  if (!hatById(pick)) pick = worn || HATS[0].id;
  const f = factsOf(t);
  const tag = (x: Hat): HTMLElement | null => (owns(t, x.id) ? (worn === x.id ? el('span.have', 'Đang đội') : null) : x.need ? (x.need.ok(f) ? el('span.have', 'Nhận') : el('span.have.far', 'Thử thách')) : el('span.have.num', `${num(x.xu)} Xu`));
  fill(grid, ...HATS.map((x) => el(`button.cell.good.hat${x.id === pick ? '.on' : ''}${owns(t, x.id) || !x.need || x.need.ok(f) ? '' : '.none'}`, { onclick: () => { pick = x.id; again(); } }, icon(`h_${x.id}`), x.name, tag(x))));
  const x = hatById(pick)!;
  const mine = owns(t, x.id);
  const ready = !x.need || x.need.ok(f);
  fill(info, icon(`h_${x.id}`), el('div.name', el('h3', x.name), !mine && !x.need && el('span.xu.num', `${num(x.xu)} Xu`)),
    x.need && !mine && el('p.soft', `${x.need.text}. Đang có ${num(f.flames)}/${FLAMES.length} đốm lửa, ${f.gold} huy chương vàng, ${f.stars} ngôi sao, ${f.snaps} cảnh đã chụp.`),
    mine && el('p.soft', 'Cả phố dùng chung tủ mũ này.'),
    el('button.go', { disabled: worn === x.id || (!mine && (!ready || t.xu < x.xu)), onclick: () => h.send({ c: 'hat', hat: x.id }) }, worn === x.id ? 'Đang đội' : mine ? 'Đội' : x.need ? 'Nhận và đội' : t.xu < x.xu ? `Thiếu ${num(x.xu - t.xu)} Xu` : 'Mua và đội'));
}
