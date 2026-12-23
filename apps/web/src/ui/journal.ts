import { CLAMS, FINDS, FLAMES, FOLKS, FREE_HATS, HATS, HEARTS, heartsOf, PAGES, PAINTS, RACES, REACTIONS, type TownState } from '@starlight/sim';
import { beanFace, el, icon } from './dom';

export const findsDone = (t: TownState): number => FINDS.filter((f) => t.found.includes(f.id)).length;

/** What the town has found out, hints for the rest, what it collects and whom it knows. */
export function journalBox(t: TownState): HTMLElement[] {
  const tally = (pic: string, name: string, have: number, all: number): HTMLElement =>
    el(`div.tally${have >= all ? '.full' : ''}`, icon(pic), el('div', el('div.line', el('span', name), el('b.num', `${have}/${all}`)), el('div.filled', el('i', { style: { width: `${(100 * Math.min(have, all)) / all}%` } }))));
  const card = (f: (typeof FINDS)[number]): HTMLElement => {
    const got = t.found.includes(f.id);
    return el(`div.card.know${got ? '' : '.dim'}`, icon(f.icon), el('div', el('h3', got ? f.name : 'Chưa ai biết', !got && f.two && el('span.rule', 'Cần hai đậu')), el('p', got ? f.text : f.hint), got && t.taken[f.id] && el('p.soft', `${t.taken[f.id]} chụp tấm đầu tiên`)));
  };
  const pages = (Object.keys(PAGES) as (keyof typeof PAGES)[]).map((k) => {
    // What is known comes first: a book fills up from the front.
    const all = FINDS.filter((f) => f.of === k).sort((a, b) => Number(t.found.includes(b.id)) - Number(t.found.includes(a.id)));
    return el('div.list', { 'data-page': k }, el('h3', `${PAGES[k]} ${all.filter((f) => t.found.includes(f.id)).length}/${all.length}`), el('div.knows', ...all.map(card)));
  });
  const met = FOLKS.filter((f) => t.bonds[f.name]).length;
  return [
    el('div.tallies',
      tally('lamp', 'Đốm lửa', t.flames.length, FLAMES.length),
      tally('j_pearls', 'Ngọc trai', t.pearls.length, CLAMS.length),
      tally('h_ace', 'Huy chương vàng', RACES.filter((r) => t.best[r.id]?.medal === 3).length, RACES.length),
      tally('m_noodles', 'Công thức', REACTIONS.filter((r) => t.found.includes(r.id)).length, REACTIONS.length),
      tally('h_party', 'Mũ', HATS.filter((h) => FREE_HATS.includes(h.id) || t.hats.includes(h.id)).length, HATS.length),
      tally('j_folks', 'Bạn thân', FOLKS.filter((f) => heartsOf(t.bonds[f.name]) >= HEARTS.length).length, FOLKS.length)),
    ...pages,
    el('div.list', el('h3', `Người trong phố ${met}/${FOLKS.length}`), el('div.people', ...FOLKS.map((f) => {
      const b = t.bonds[f.name];
      const n = heartsOf(b);
      return el(`div.person${b ? '' : '.dim'}`, beanFace(PAINTS[f.color] ?? PAINTS[0]), el('div', el('b', b ? f.name : 'Chưa gặp'), el('span.hearts', { title: `Thân ${n} trên ${HEARTS.length}` }, ...HEARTS.map((_, i) => el(`i${i < n ? '.on' : ''}`)))));
    })), met < FOLKS.length && el('p.soft', 'Gặp ai thì bấm E để chào. Tặng món họ thích thì thân nhanh hơn.')),
  ];
}
