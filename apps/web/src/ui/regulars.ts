import type { Mirror } from '@starlight/net';
import { cratePay, dueNow, folkByName, gameDay, MATS, PACK, PAINTS, PLACE_NAMES, REGULARS, stepOf, wants, ZONES, type MatId, type Regular, type TownState, type Vec } from '@starlight/sim';
import { beanFace, el, icon, num } from './dom';
import type { Tag } from './hud';
import type { PanelHost } from './panels';

/** A crate so close is one the player means to bring, m. */
const AT_HAND = 12;
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);
const NEW: Regular = { on: false, grade: 0, days: 0, got: 0, day: -1 };

/** Customers who want goods every day: one card each, with how far it has come and what today still needs. */
export function regularsBox(h: PanelHost, t: TownState): HTMLElement[] {
  const day = gameDay(h.m.shown);
  const cards = Object.entries(REGULARS).map(([place, def]) => {
    const r = t.regulars[place] ?? NEW;
    const s = stepOf(place, r.grade);
    const shut = !t.sandbox && t.level < def.level;
    const left = wants(place, r, day);
    const dish = MATS[s.mat].name.toLowerCase();
    return el(`div.card${r.on ? '.here' : ''}`,
      el('div.head', beanFace(PAINTS[folkByName(def.who)?.color ?? 4]), el('div', el('h3', `${def.who}, ${PLACE_NAMES[place]}`), el('div.steps', { title: `Đã qua ${r.grade}/${def.steps.length} nấc` }, ...def.steps.map((_, i) => el(`i${i < r.grade ? '.on' : ''}`)))), el('span.pay.num', `${num(cratePay(place, s.mat))} Xu/thùng`)),
      el('p', def.text),
      el('p', icon(`m_${s.mat}`, 'mini'), ` ${s.crates} thùng ${dish} mỗi ngày`, r.grade < def.steps.length && el('span.soft', `, đủ ${s.days} ngày thưởng ${num(s.xu)} Xu`)),
      el('div.foot', el('span.soft', shut ? `Cần phố cấp ${def.level}` : !r.on ? 'Lỡ ngày nào cũng không mất gì.' : left ? `Hôm nay còn ${left} thùng${r.grade < def.steps.length ? `, đã đủ ${r.days}/${s.days} ngày` : ''}` : 'Hôm nay đủ rồi, mai giao tiếp.'),
        el(`button${r.on ? '.quiet' : '.go'}`, { disabled: shut, onclick: () => h.send({ c: 'deal', place, on: !r.on }) }, r.on ? 'Tạm nghỉ' : 'Nhận mối')));
  });
  return [
    el('div.list', el('h3', 'Khách quen'), el('p.soft', `Họ cần hàng đều mỗi ngày trong game, tức 24 phút. Đóng ${PACK} món thành một thùng ở Túi hoặc bằng Máy đóng thùng, rồi đưa vào vòng sáng của họ. Xe, thuyền hay máy bay tự chạy chở tới cũng được.`), ...cards.slice(0, 2)),
    el('div.list', ...cards.slice(2)),
  ];
}

/** What is still owed today, for the list at the side of the screen. */
export const owed = (m: Mirror, me: Vec): { id: string; title: string; count: string; line: string }[] =>
  dueNow(m.town!.regulars, gameDay(m.shown)).map(({ place, step, left }) => {
    const z = ZONES[place];
    return { id: `regular-${place}`, title: `${REGULARS[place].who}: ${MATS[step.mat].name.toLowerCase()}`, count: `${step.crates - left}/${step.crates}`, line: `Thùng hàng bán tới ${cap(PLACE_NAMES[place])}, còn ${Math.round(Math.hypot(z.x - me.x, z.y - me.y, z.z - me.z) / 5) * 5} m` };
  });

/** Whose ring is shown: that of everybody who wants what somebody near here has packed. */
export function regularTags(m: Mirror, me: Vec): Tag[] {
  const due = m.town ? dueNow(m.town.regulars, gameDay(m.shown)) : [];
  if (!due.length) return [];
  const near = new Set<MatId>();
  for (const i of m.items.values()) if (i.load && Math.hypot(i.track.p.x - me.x, i.track.p.y - me.y, i.track.p.z - me.z) < AT_HAND) near.add(i.load.mat);
  return due.filter((d) => near.has(d.step.mat)).flatMap(({ place }) => {
    const z = ZONES[place];
    const d = Math.hypot(z.x - me.x, z.z - me.z);
    return d > z.r ? [{ cls: 'goal', text: `${cap(PLACE_NAMES[place])} ${d.toFixed(0)} m`, p: { x: z.x, y: z.y + 3, z: z.z }, edge: true }] : [];
  });
}
