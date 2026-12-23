import { findOf } from '@starlight/sim';
import { forget, photos, ROOM, type Photo } from '../play/album';
import { el, fill } from './dom';

const urls = new Map<number, string>();
const urlOf = (p: Photo): string => {
  let u = urls.get(p.id);
  if (!u) urls.set(p.id, (u = URL.createObjectURL(p.blob)));
  return u;
};
const dayOf = (at: number): string => new Date(at).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric', year: 'numeric' });

/** The pictures taken in this browser, one large at a time when asked for. */
export function albumBox(touch: boolean, changed: () => void): HTMLElement {
  const box = el('div.album');
  const page = (list: Photo[]): void => {
    if (!list.length) return fill(box, el('div.none', el('h3', 'Chưa có tấm nào'), el('p.soft', touch ? 'Chạm nút Máy ảnh ở hàng trên cùng để ngắm và chụp.' : 'Đóng sổ rồi bấm O để đưa máy ảnh lên ngắm, bấm chuột trái để chụp.')));
    fill(box, el('p.soft', `Ảnh nằm trong trình duyệt này, giữ được ${ROOM} tấm. Đầy thì tấm cũ nhất nhường chỗ, nên tấm nào quý thì lưu về máy.`), el('div.shots', ...list.map((p) => el('button.shot', { onclick: () => one(list, p) }, el<'img'>('img', { src: urlOf(p), alt: p.where, loading: 'lazy' }), el('span', p.where)))));
  };
  const one = (list: Photo[], p: Photo): void => {
    const i = list.indexOf(p);
    const step = (d: number): HTMLElement => el('button', { disabled: !list[i + d], onclick: () => one(list, list[i + d]) }, d < 0 ? 'Mới hơn' : 'Cũ hơn');
    const names = p.of.map((k) => findOf(`snap_${k}`)?.name).filter(Boolean);
    let sure = false;
    const drop = el('button.quiet', { onclick: () => {
      // A picture cannot be taken again, so it asks once.
      if (!sure) {
        sure = true;
        drop.textContent = 'Bấm lần nữa để xoá';
        return;
      }
      void forget(p.id).then(() => {
        URL.revokeObjectURL(urlOf(p));
        urls.delete(p.id);
        const rest = list.filter((x) => x !== p);
        changed();
        if (rest.length) one(rest, rest[Math.min(i, rest.length - 1)]);
        else page(rest);
      });
    } }, 'Xoá');
    const save = el<'a'>('a.go', { href: urlOf(p), download: `pho-dau-${p.id}.jpg` }, 'Lưu về máy');
    fill(box, el('div.large', el<'img'>('img', { src: urlOf(p), alt: p.where }), el('div.line', el('div', el('h3', p.where), el('p.soft', [dayOf(p.at), p.who.length > 0 && `có ${p.who.join(', ')}`, names.join(', ')].filter(Boolean).join(' · ')))), el('div.row2', el('button', { onclick: () => page(list) }, 'Cả album'), step(-1), step(1), save, drop)));
  };
  photos().then(page, () => fill(box, el('p.soft', 'Trình duyệt này không cho cất ảnh.')));
  return box;
}
