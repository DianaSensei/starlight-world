import { MAT_IDS, MATS, PACK, partDef, REGULARS, sells, stepOf, type TownState } from '@starlight/sim';
import { el, fill, icon } from './dom';
import { frame } from './frame';
import type { PanelHost } from './panels';

/** What a packing machine puts into its crates, one press to change it. */
export function packerPanel(h: PanelHost, con: number, part: number): HTMLElement {
  const list = el('div.list.scroll');
  const now = el('span.pay');
  const { bag, regulars } = h.m.town!;
  const asks = new Map<string, string>();
  for (const [k, r] of Object.entries(regulars)) if (r.on) {
    const { mat } = stepOf(k, r.grade);
    asks.set(mat, asks.has(mat) ? `${asks.get(mat)}, ${REGULARS[k].who}` : REGULARS[k].who);
  }
  // What a customer waits for comes first, then what there is most of. The order stays as it was when the panel opened, so that nothing moves away under a finger.
  const goods = MAT_IDS.filter(sells).sort((a, b) => Number(asks.has(b)) - Number(asks.has(a)) || (bag[b] ?? 0) - (bag[a] ?? 0));
  const draw = (t: TownState): void => {
    const p = h.m.cons.get(con)?.byId.get(part);
    if (!p) return h.close();
    const have = (k: (typeof goods)[number]): number => t.bag[k] ?? 0;
    now.textContent = p.good ? `Đang đóng ${MATS[p.good].name.toLowerCase()}` : 'Chưa chọn món';
    fill(list, el('p.soft', `Mỗi thùng ${PACK} món, lấy thẳng từ kho. Nối công tắc, Nhịp hay mắt thần vào thì máy chỉ chạy khi có tín hiệu.`),
      el('div.cost', ...goods.map((k) => el(`button${k === p.good ? '.on' : ''}`, { 'aria-pressed': k === p.good, onclick: () => h.send({ c: 'choose', con, part, mat: k }) }, icon(`m_${k}`, 'mini'), `${MATS[k].name} ${have(k)}`, asks.has(k) && el('span.mood.hot', `${asks.get(k)} cần`)))));
  };
  draw(h.m.town!);
  const p = frame(partDef('packer').name, now, list, h.close);
  p.addEventListener('phodau-town', () => draw(h.m.town!));
  return p;
}
