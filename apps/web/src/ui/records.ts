import { FLAMES, RACES, type TownState } from '@starlight/sim';
import { el, icon, num } from './dom';
import type { PanelHost } from './panels';
import { clockOf, medal } from './race';

const limit = (t: number): string => t.toLocaleString('vi-VN');

/** Races with their best runs, and what the town has done so far. */
export function recordsBox(h: PanelHost, t: TownState): HTMLElement[] {
  const races = RACES.map((r) => {
    const b = t.best[r.id];
    return el('div.card', el('div.head', medal(b?.medal ?? 0), el('div', el('h3', r.name), el('div.soft', b ? `${clockOf(b.t)}, ${b.by}` : 'Chưa ai về đích')), el('button', { onclick: () => { h.guide.set(h.guide.get() === r.id ? '' : r.id); h.close(); } }, h.guide.get() === r.id ? 'Thôi chỉ' : 'Chỉ đường')),
      el('p', r.text), el('div.limits', ...r.times.map((x, i) => el('span.num', medal(3 - i), `${limit(x)} s`))));
  });
  const row = (name: string, value: string): HTMLElement[] => [el('dt', name), el('dd.num', value)];
  const s = t.stats;
  return [
    el('div.list', el('h3', 'Đua vòng'), ...races),
    el('div.list', el('h3', 'Sổ vàng của phố'),
      el('div.card.sum', el('dl', ...row('Đốm lửa đã gom', `${t.flames.length}/${FLAMES.length}`), ...row('Sao đã mang về', num(s.stars ?? 0)), ...row('Hũ Xu heo đào được', num(s.jars ?? 0)), ...row('Cú ném đậu xa nhất', s.toss ? `${num(s.toss)} m` : 'chưa có'), ...row('Bật cao nhất từ Thang Sứa', s.leap ? `${num(s.leap)} m` : 'chưa có'), ...row('Diều bay cao nhất', s.kite ? `${num(s.kite)} m` : 'chưa có'), ...row('Nhảy sạp dài nhất', s.sap ? `${s.sap} cặp` : 'chưa có'), ...row('Kéo co thắng liền', s.tug ? `${s.tug} keo` : 'chưa có'), ...row('Niêu đã đập trúng', num(s.pots ?? 0)), ...row('Lộc lân đã hái', num(s.luck ?? 0)), ...row('Bịt mắt tìm niêu nhanh nhất', s.potIn ? `${limit(s.potIn)} giây` : 'chưa có'), ...row('Món đã giao', num(s.delivered)), ...row('Linh kiện đã đặt', num(s.placed)), ...row('Xu kiếm được', num(s.earned)))),
      el('div.card', el('div.head', icon('c_star'), el('div', el('h3', 'Sao rơi'), el('div.soft', 'Mỗi đêm một ngôi, khoảng 20 tới 22 giờ'))), el('p', 'Tìm cột sáng, ôm sao về gốc đa Chợ Đêm trước 6 giờ sáng. Sao còn trên 300 °C được thưởng thêm, nhưng ôm lâu thì bỏng tay: uống trà đá, chở bằng xe, hoặc ném cho nhau.'))),
  ];
}
