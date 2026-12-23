import { briefsFor, cargoDef, MEDALS, PAINTS, PEOPLE, PLACE_NAMES, RULES, type OrderDef, type TownState } from '@starlight/sim';
import { beanFace, el, icon, num } from './dom';
import type { PanelHost } from './panels';
import { medal } from './race';

const secs = (t: number): string => t.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const date = (day: number): string => new Date(day * 86_400_000).toLocaleDateString('vi-VN', { timeZone: 'UTC', day: 'numeric', month: 'numeric' });
/** What the clipboard gets: enough for a friend in another town to take up the same brief. */
const boast = (d: OrderDef, t: number, m: number): string => `Phố Đậu, đề ngày ${date(d.brief!.day)}. ${RULES[d.brief!.rule].name}: ${d.title}. Mình làm hết ${secs(t)} giây, huy chương ${MEDALS[m]}.`;

/** How many of today's briefs have a medal. */
export const briefsDone = (t: TownState): number => briefsFor(t.today.day).filter((d) => t.today.best[d.id]).length;

/** The three briefs of the day, each with its rule, its medals and the best of the town. */
export function dailyBox(h: PanelHost, t: TownState): HTMLElement[] {
  const cards = briefsFor(t.today.day).map((d, i) => {
    const b = d.brief!;
    const best = t.today.best[d.id];
    const on = t.orders.some((o) => o.id === d.id);
    const why = !t.sandbox && !t.done.includes('bridge') ? 'Bắc cầu qua kênh trước đã' : !t.sandbox && d.level > t.level ? `Cần phố cấp ${d.level}` : t.orders.length >= 4 && !on ? 'Đang ôm bốn đơn rồi' : '';
    const go = on
      ? el('div', el('button.quiet', { onclick: () => h.send({ c: 'abandon', id: d.id }) }, 'Bỏ đề'), ' ', el('button', { onclick: () => { h.send({ c: 'resend', id: d.id }); h.close(); } }, 'Làm lại'))
      : el('button.go', { disabled: !!why, onclick: () => { h.send({ c: 'accept', id: d.id }); h.close(); } }, best ? 'Làm lại' : 'Nhận đề');
    return el(`div.card.brief${on ? '.here' : ''}`,
      el('div.head', icon(`c_${d.cargo![0].kind}`), el('div', el('span.rule', RULES[b.rule].name), el('h3', d.title), el('div.soft', `Lấy ở ${PLACE_NAMES[d.from!]}`)), medal(best?.medal ?? 0)),
      el('p', RULES[b.rule].text), el('p.said', beanFace(PAINTS[PEOPLE.find((p) => p.name === d.who)?.color ?? 4 + (d.who.length % 5)]), `${d.text} ${cargoDef(d.cargo![0].kind).text}`),
      el('div.limits', el('span.num', medal(3), `${b.times[0]} s`), el('span.num', medal(2), `${b.times[1]} s`), el('span', medal(1), 'tới nơi')),
      best && el('div.foot', el('span', `${secs(best.t)} giây, ${best.by}`), el('button.quiet', { onclick: () => void navigator.clipboard.writeText(boast(d, best.t, best.medal)).then(() => h.toast('good', 'Đã chép, dán cho bạn bè được rồi.'), () => h.toast('bad', 'Trình duyệt không cho chép.')) }, 'Chép khoe')),
      el('div.foot', why ? el('span.soft', why) : el('span.pay.num', best?.medal === 3 ? 'Đã đủ thưởng' : `Tới ${num(d.xu)} Xu`), go));
  });
  const s = t.stats.briefs ?? [0, 0, 0, 0];
  return [
    el('div.daily', el('p', `Đề ngày ${date(t.today.day)}, phố nào cũng như nhau. Đồng hồ chạy từ lúc món đầu tiên rời kho, nên cứ thong thả mà ráp máy. Nửa đêm có đề mới.`), el('div.limits', ...[3, 2, 1].map((m) => el('span.num', medal(m), String(s[m]))))),
    el('div.briefs', ...cards),
  ];
}
