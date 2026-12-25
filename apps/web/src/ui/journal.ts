import { cargoDef, CLAMS, FINDS, FISH, FLAMES, FOLKS, FREE_HATS, HATS, HEARTS, heartsOf, kgText, PAGES, PAINTS, RACES, REACTIONS, SPECIES, type FishKind, type TownState } from '@starlight/sim';
import { beanFace, el, icon } from './dom';

export const findsDone = (t: TownState): number => FINDS.filter((f) => t.found.includes(f.id)).length;

/** Every kind that swims in the sea: the heaviest one that somebody has brought home, or where to look for it. */
function fishBook(t: TownState): HTMLElement {
  const best = (k: FishKind): number => t.book?.[k]?.kg ?? 0;
  const all = [...SPECIES].sort((a, b) => Number(best(b) > 0) - Number(best(a) > 0));
  const card = (k: FishKind): HTMLElement => {
    const c = t.book?.[k];
    return el(`div.card.know${c ? '' : '.dim'}`, icon(`c_${k}`), el('div',
      el('h3', c ? cargoDef(k).name : 'Chưa ai câu được'),
      c && el('p.num', `Nặng nhất ${kgText(c.kg)}${c.who ? `, ${c.who} câu` : ''}. Đã bắt ${c.n} con.`),
      el('p', FISH[k].hint)));
  };
  return el('div.list', { 'data-page': 'fish' }, el('h3', `Sổ cá ${all.filter(best).length}/${all.length}`), el('div.knows', ...all.map(card)));
}

/** What the town has found out, hints for the rest, what it collects and whom it knows. */
export function journalBox(t: TownState): HTMLElement[] {
  const tally = (pic: string, name: string, have: number, all: number): HTMLElement =>
    el(`div.tally${have >= all ? '.full' : ''}`, icon(pic), el('div', el('div.line', el('span', name), el('b.num', `${have}/${all}`)), el('div.filled', el('i', { style: { width: `${(100 * Math.min(have, all)) / all}%` } }))));
  const card = (f: (typeof FINDS)[number]): HTMLElement => {
    const got = t.found.includes(f.id);
    return el(`div.card.know${got ? '' : '.dim'}`, icon(f.icon), el('div', el('h3', got ? f.name : 'Chưa ai biết', !got && f.two && el('span.rule', 'Cần hai đậu')), el('p', got ? f.text : f.hint), got && t.taken[f.id] && el('p.soft', `${t.taken[f.id]} chụp tấm đầu tiên`)));
  };
  const pages = (Object.keys(PAGES) as (keyof typeof PAGES)[]).flatMap((k) => {
    // What is known comes first: a book fills up from the front.
    const all = FINDS.filter((f) => f.of === k).sort((a, b) => Number(t.found.includes(b.id)) - Number(t.found.includes(a.id)));
    const page = el('div.list', { 'data-page': k }, el('h3', `${PAGES[k]} ${all.filter((f) => t.found.includes(f.id)).length}/${all.length}`), el('div.knows', ...all.map(card)));
    return k === 'sea' ? [page, fishBook(t)] : [page];
  });
  const met = FOLKS.filter((f) => t.bonds[f.name]).length;
  return [
    el('div.tallies',
      tally('lamp', 'Đốm lửa', t.flames.length, FLAMES.length),
      tally('j_pearls', 'Ngọc trai', t.pearls.length, CLAMS.length),
      tally('h_ace', 'Huy chương vàng', RACES.filter((r) => t.best[r.id]?.medal === 3).length, RACES.length),
      tally('m_noodles', 'Công thức', REACTIONS.filter((r) => t.found.includes(r.id)).length, REACTIONS.length),
      tally('c_fish_nuc', 'Loài cá', SPECIES.filter((k) => t.book?.[k]).length, SPECIES.length),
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
