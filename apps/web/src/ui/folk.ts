import type { Mirror } from '@starlight/net';
import { KEEPER, makerName, PAINTS, type Command } from '@starlight/sim';
import { copy, el, fill } from './dom';
import { qrPicture } from './qr';

export interface FolkHost {
  m: Mirror;
  /** What the town is called in its address, and the way in for a friend, '' when there is none from another machine. */
  code: string;
  link: string;
  toast(kind: 'good' | 'bad', text: string): void;
  send(c: Command): void;
  /** Goes to a friend at once. */
  visit(id: number): void;
  /** Shows a player out of the town. */
  out(id: number): void;
}

/** How a friend gets here. A phone needs no typing: its camera reads the way in. */
export const inviteCard = (h: FolkHost): HTMLElement =>
  el('div.card.invite', h.link && qrPicture(h.link, `Mã QR vào phố ${h.code}`), el('div.foot',
    el('div', el('h3', `Rủ bạn vào phố ${h.code}`), el('p.soft', h.link ? 'Điện thoại cùng mạng: mở máy ảnh, soi mã này. Máy tính: gửi link.' : 'Bạn ấy gõ mã này ở màn hình đầu, rồi bấm Chơi chung.'), h.link && el('p.way', h.link)),
    h.link && el('button.go', { onclick: () => void copy(h.link).then(() => h.toast('good', 'Đã chép, gửi cho bạn ấy thôi.'), () => h.toast('bad', 'Trình duyệt không cho chép. Đọc địa chỉ này cho bạn ấy nhé.')) }, 'Chép link')));

/** Who is in the shared town, and who may change whose things. */
export function folkCard(h: FolkHost): HTMLElement {
  const card = el('div.card.folk');
  const draw = (): void => {
    const d = h.m.town?.deeds;
    if (!d) return;
    const me = h.m.folk;
    const keeper = me === KEEPER;
    const law = (own: boolean, name: string): HTMLElement => el(`button${d.own === own ? '.on' : ''}`, { disabled: !keeper, onclick: () => h.send({ c: 'law', own }) }, name);
    const rows = [...h.m.players.values()].map((p) => {
      const mine = d.folk[me - 1]?.pals.includes(p.folk);
      const you = p.id === h.m.you;
      return el('div.foot',
        el('div.who', el('i', { style: { background: PAINTS[p.color] ?? PAINTS[0] } }), el('b', p.name), el('span.soft', [you && 'bạn', p.folk === KEEPER && 'chủ phố', !p.folk && 'khách', p.away && 'mất mạng'].filter(Boolean).join(', '))),
        !you && el('div.rowb',
          el('button.go', { onclick: () => h.visit(p.id) }, 'Tới chỗ bạn ấy'),
          d.own && me > 0 && p.folk > 0 && el(`button${mine ? '.on' : ''}`, { onclick: () => h.send({ c: 'pal', who: p.folk, on: !mine }) }, mine ? 'Đang sửa chung' : 'Cho sửa đồ của tôi'),
          keeper && el('button.quiet', { onclick: (e: Event) => {
            // Asked twice: the way back is shut for ten minutes.
            const b = e.currentTarget as HTMLButtonElement;
            if (b.dataset.sure) return h.out(p.id);
            b.dataset.sure = '1';
            b.textContent = 'Mời ra 10 phút?';
          } }, 'Mời ra')));
    });
    fill(card,
      el('div', el('h3', 'Ai sửa được đồ trong phố?'), el('p.soft', d.own ? 'Đồ ai nấy sửa. Lái xe, chất hàng, bấm nút thì vẫn dùng chung.' : 'Ai cũng xây thêm, tháo, sơn được mọi thứ.', keeper ? '' : ` Chủ phố là ${makerName(d, KEEPER)}.`)),
      el('div.tabs', law(false, 'Ai cũng sửa'), law(true, 'Đồ ai nấy sửa')),
      ...rows);
  };
  card.addEventListener('phodau-town', draw);
  draw();
  return card;
}
