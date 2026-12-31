import { MAT_IDS, MATS, PACK, partDef, sells, type TownState } from '@starlight/sim';
import { el, fill, icon } from './dom';
import { frame, type PanelHost } from './panels';

/** What a packing machine puts into its crates, one press to change it. */
export function packerPanel(h: PanelHost, con: number, part: number): HTMLElement {
  const list = el('div.list.scroll');
  const now = el('span.pay');
  const goods = MAT_IDS.filter(sells);
  const draw = (t: TownState): void => {
    const p = h.m.cons.get(con)?.byId.get(part);
    if (!p) return h.close();
    const have = (k: (typeof goods)[number]): number => t.bag[k] ?? 0;
    now.textContent = p.good ? `Đang đóng ${MATS[p.good].name.toLowerCase()}` : 'Chưa chọn món';
    // What there is most of comes first, what cannot fill a crate last.
    const order = [...goods].sort((a, b) => have(b) - have(a));
    fill(list, el('p.soft', `Mỗi thùng ${PACK} món, lấy thẳng từ kho. Nối công tắc, Nhịp hay mắt thần vào thì máy chỉ chạy khi có tín hiệu.`),
      el('div.cost', ...order.map((k) => el(`button${k === p.good ? '.on' : ''}`, { 'aria-pressed': k === p.good, onclick: () => h.send({ c: 'choose', con, part, mat: k }) }, icon(`m_${k}`, 'mini'), `${MATS[k].name} ${have(k)}`))));
  };
  draw(h.m.town!);
  const p = frame(partDef('packer').name, now, list, h.close);
  p.addEventListener('phodau-town', () => draw(h.m.town!));
  return p;
}
