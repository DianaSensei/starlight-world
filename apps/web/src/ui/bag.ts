import { COATS, eats, FOODS, isBrush, MAT_IDS, MATS, PACK, pays, REACTIONS, sells, type MatId, type TownState } from '@starlight/sim';
import { el, fill, icon, num } from './dom';
import { hatShelf } from './hats';
import { frame } from './frame';
import type { PanelHost } from './panels';

const SOURCE: Partial<Record<MatId, string>> = {
  bamboo: 'Bụi tre ở Bến Xưởng, chân Đồi Gió', wood: 'Cây ở Bến Xưởng, Làng Chài', stone: 'Tảng đá phía nam Bến Xưởng', ironore: 'Mỏ phía đông Chợ Đêm', copperore: 'Mỏ xanh đông Đồi Gió, Đảo Lửa', sand: 'Bãi cát gần kênh', latex: 'Cây cao su nam Chợ Đêm',
  sulfur: 'Mỏ vàng ở Đảo Lửa', limestone: 'Đá trắng nam Chợ Đêm', ice: 'Đảo Băng', rice: 'Ruộng lúa phía bắc Bến Xưởng', beans: 'Giàn đậu cạnh Bến Xưởng', tea: 'Vườn trà chân Đồi Gió, phía đông', chili: 'Bụi ớt ở Làng Chài', coconut: 'Dừa lùn cuối Làng Chài', seawater: 'Múc ở mép nước bằng E', soda: 'Chỉ mua', vinegar: 'Chỉ mua', sugar: 'Chỉ mua', helium: 'Chỉ mua',
};
const ALL: readonly MatId[] = MAT_IDS.filter((k) => k !== 'slag');
type Shelf = 'own' | 'raw' | 'made' | 'food';
type Tab = Shelf | 'hat';
const TABS: Record<Shelf, [string, (k: MatId, t: TownState) => boolean]> = {
  own: ['Đang có', (k, t) => (t.bag[k] ?? 0) > 0],
  raw: ['Nhặt được', (k) => MATS[k].kind === 'raw'],
  made: ['Chế ra', (k) => MATS[k].kind === 'made' && !FOODS[k]],
  food: ['Ăn uống', (k) => !!FOODS[k]],
};
const NAMES: Record<Tab, string> = { own: TABS.own[0], raw: TABS.raw[0], made: TABS.made[0], food: TABS.food[0], hat: 'Tủ mũ' };
let tab: Tab = 'own';
let pick: MatId = 'wood';

const about = (k: MatId, t: TownState): string => {
  const food = FOODS[k];
  if (food) return food.text;
  if (isBrush(k) && k !== 'water') return COATS[k].text;
  if (SOURCE[k]) return `Lấy ở đâu: ${SOURCE[k]}.`;
  const made = REACTIONS.find((r) => r.out[k] && t.found.includes(r.id));
  return made ? `${made.food ? 'Nấu ở bếp' : 'Làm trong lò'}: ${(Object.keys(made.in) as MatId[]).map((x) => `${made.in[x]} ${MATS[x].name.toLowerCase()}`).join(' + ')}.` : 'Mua ở đây, hoặc tự tìm công thức trong lò phản ứng.';
};

/** The bag and the material stall: a shelf to look over on the left, the chosen thing on the right. */
export function bagPanel(h: PanelHost): HTMLElement {
  const grid = el('div.grid.scroll');
  const tabs = el('div.tabs');
  const info = el('div.info');
  const draw = (t: TownState): void => {
    if (tab === 'own' && !ALL.some((k) => TABS.own[1](k, t))) tab = 'raw';
    const now = tab;
    fill(tabs, ...(Object.keys(NAMES) as Tab[]).map((x) => el(`button${x === tab ? '.on' : ''}`, { onclick: () => { tab = x; draw(h.m.town!); } }, NAMES[x])));
    if (now === 'hat') return hatShelf(h, t, grid, info, () => draw(h.m.town!));
    const list = ALL.filter((k) => TABS[now][1](k, t));
    if (!list.includes(pick)) pick = list[0];
    fill(grid, ...list.map((k) => {
      const n = t.bag[k] ?? 0;
      return el(`button.cell.good${k === pick ? '.on' : ''}${n || t.sandbox ? '' : '.none'}`, { onclick: () => { pick = k; draw(h.m.town!); } }, icon(`m_${k}`), MATS[k].name, el('span.have.num', num(n)));
    }));
    const k = pick;
    const d = MATS[k];
    const n = t.bag[k] ?? 0;
    const none = n < 1 && !t.sandbox;
    const food = FOODS[k];
    const coat = isBrush(k) ? k : undefined;
    const pack = sells(k) && (n >= PACK || t.sandbox);
    fill(info, icon(`m_${k}`), el('div.name', el('h3', d.name), el('span.soft.num', `có ${num(n)}`)), el('p.soft', about(k, t)),
      (food || coat || eats(k)) && el('div.row2',
        food && el('button.go', { disabled: none, onclick: () => h.eat(k) }, food.drink ? 'Uống' : 'Ăn'),
        (eats(k) || (food && h.m.players.size > 1)) && el('button', { disabled: none, onclick: () => { h.feed(k); h.close(); } }, h.m.players.size > 1 && food ? 'Mời bạn' : 'Cho thú ăn'),
        coat && el('button.go', { disabled: none, onclick: () => { h.brush(coat); h.close(); } }, coat === 'water' ? 'Rửa' : 'Bôi lên đồ')),
      el('div.row2', el('span.soft', 'Mua'), ...[1, 10].map((q) => el('button', { disabled: !t.sandbox && t.xu < d.price * q, onclick: () => h.send({ c: 'buy', mat: k, n: q }) }, `${q}`, el('span.xu', ` ${num(d.price * q)} Xu`)))),
      el('div.row2', el('span.soft', 'Bán'), ...[1, 5].map((q) => el('button', { disabled: n < q || !pays(k, q), onclick: () => h.send({ c: 'sell', mat: k, n: q }) }, `${q}`, el('span.xu', ` ${num(pays(k, q))} Xu`))), pack && el('button', { title: 'Để chở tới quầy hàng ở đảo khác', onclick: () => h.send({ c: 'crate', mat: k }) }, `Đóng thùng ${PACK}`)));
  };
  draw(h.m.town!);
  const p = frame('Túi', tabs, el('div.parts.bag', grid, info), h.close);
  p.addEventListener('phodau-town', () => draw(h.m.town!));
  return p;
}
