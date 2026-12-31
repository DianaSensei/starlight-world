import { airTemp, hourAt, marketAt, MARKETS, MAT_IDS, MATS, PACK, partDef, PLACE_NAMES, priceAt, sells, STALL_ROOM, wanted, type MatId, type TownState } from '@starlight/sim';
import { partPose } from '../view/machines';
import { el, fill, num } from './dom';
import { frame } from './frame';
import type { PanelHost } from './panels';

const mood = (w: number): [string, string] => (w >= 1.1 ? ['hot', 'Đang rất cần'] : w >= 0.45 ? ['ok', 'Có người mua'] : ['cold', 'Ít ai mua']);

/** The counter of one stall: what is on it, the price, and what people around the islands want now. */
export function stallPanel(h: PanelHost, con: number, part: number): HTMLElement {
  const def = partDef('stall');
  const left = el('div.list.scroll');
  const right = el('div.list.scroll');
  const took = el('span.pay.num');
  const goods = MAT_IDS.filter(sells);
  const draw = (t: TownState): void => {
    const c = h.m.cons.get(con);
    const p = c?.byId.get(part);
    if (!c || !p) return h.close();
    const at = partPose(c, p).p;
    const hour = hourAt(h.m.shown);
    const place = marketAt(at);
    const here = place ? { place, t: airTemp(at.x, at.y, at.z, hour, h.m.sky), hour } : undefined;
    const stock = p.stock ?? {};
    const inside = Object.keys(stock) as MatId[];
    const full = inside.reduce((a, k) => a + stock[k]!, 0);
    took.textContent = `Đã thu ${num(p.earned ?? 0)} Xu`;
    const price = (k: MatId): string => (place ? `${priceAt(k, place, p.cfg)} Xu` : '');
    const tag = (k: MatId): HTMLElement | false => {
      if (!here) return false;
      const [cls, text] = mood(wanted(k, here));
      return el(`span.mood.${cls}`, text);
    };
    const move = (k: MatId, n: number): void => h.send({ c: 'stock', con, part, mat: k, n });
    const store = t.sandbox || (!!place && !!MARKETS[place].store);
    const more = goods.filter((k) => (t.bag[k] ?? 0) > 0);
    fill(left, el('h3', `Trên quầy ${full}/${STALL_ROOM}`),
      ...(inside.length ? inside.map((k) => el('div.mixrow', el('span', MATS[k].name, ' ', tag(k)), el('span.num.soft', price(k)), el('span.num', String(stock[k])), el('button', { onclick: () => move(k, -5), 'aria-label': 'Lấy về 5' }, '−'), el('button', { disabled: !store || !(t.bag[k] || t.sandbox), onclick: () => move(k, 5), 'aria-label': 'Bày thêm 5' }, '+'))) : [el('p.soft', 'Quầy còn trống.')]),
      el('h3', 'Giá bán'),
      el('div.prices', ...def.cfg!.values.map((v, i) => el(`button${v === p.cfg ? '.on' : ''}`, { onclick: () => h.send({ c: 'cfg', con, part, v }) }, def.cfg!.names![i]))),
      el('p.soft', 'Thứ người ta đang cần thì bán đắt vẫn chạy. Bán mãi một món thì khách chán, để vài phút họ lại thèm.'),
      el('h3', 'Bày thêm từ túi'),
      store ? el('div.cost', ...(more.length ? more.map((k) => el('button', { onclick: () => move(k, 5) }, `${MATS[k].name} ${t.bag[k]}`)) : [el('p.soft', 'Túi chưa có gì khách mua. Nấu ở bếp, trộn ở lò, hoặc mua ở sạp rồi chở đi xa.')])) : el('p.soft', `Túi không với tới đây. Ở Bến Xưởng hoặc Chợ Đêm, mở Túi (Tab), bấm Đóng thùng ${PACK}, chở tới rồi đặt sát quầy.`));
    const best = (id: string): [MatId, number][] => {
      const m = MARKETS[id];
      const s = { place: id, t: airTemp(m.x, id === 'sky' ? 25 : 3, m.z, hour, h.m.sky), hour };
      return goods.map((k): [MatId, number] => [k, wanted(k, s) * priceAt(k, id, 100)]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    };
    const dark = hour < 5.6 || hour > 18.6;
    fill(right, el('h3', 'Đảo nào đang cần gì'), dark && el('p.soft', 'Trời tối, khách chỉ ghé quầy có đèn sáng ở gần.'),
      ...Object.keys(MARKETS).map((id) => el(`div.card${id === place ? '.here' : ''}`, el('div.head', el('div', el('h3', PLACE_NAMES[id][0].toUpperCase() + PLACE_NAMES[id].slice(1)), el('div', best(id).map(([k]) => MATS[k].name).join(', '))), el('span.pay.num', `giá ×${MARKETS[id].far.toLocaleString('vi-VN')}`)))),
      !place && el('p.soft', 'Quầy đang ở chỗ không có ai qua lại.'));
  };
  draw(h.m.town!);
  const p = frame(def.name, took, el('div.split', left, right), h.close);
  p.addEventListener('phodau-town', () => draw(h.m.town!));
  return p;
}
