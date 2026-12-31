import type { Mirror } from '@starlight/net';
import { bagText, cratePay, dueNow, folkByName, gameDay, JOBS, lack, makerName, marketAt, MARKETS, MATS, PACK, PAINTS, PLACE_NAMES, REGULARS, stepOf, wants, ZONES, type Job, type MatId, type Regular, type TownState, type Vec } from '@starlight/sim';
import { autoCost, AUTO_LEVEL } from '../play/automating';
import { shopping, type Dish } from '../play/dealing';
import { beanFace, el, icon, num } from './dom';
import type { Tag } from './hud';
import { buyRest } from './frame';
import type { PanelHost } from './panels';

/** A crate so close is one the player means to bring, m. */
const AT_HAND = 12;
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);
const NEW: Regular = { on: false, grade: 0, days: 0, got: 0, day: -1 };

/** Ten of them are there: what is said, and the button that makes a crate of them where that can be done. */
function packing(h: PanelHost, t: TownState, mat: MatId): [string, HTMLElement] {
  const dish = MATS[mat].name.toLowerCase();
  const place = marketAt(h.m.players.get(h.m.you)?.track.p ?? ZONES.home);
  const store = t.sandbox || !!(place && MARKETS[place].store);
  return [store ? `Đủ ${PACK} ${dish} cho một thùng.` : `Đủ ${PACK} ${dish}. Đóng thùng ở Bến Xưởng hoặc Chợ Đêm.`, el('button.go', { disabled: !store, onclick: () => { h.send({ c: 'crate', mat }); h.close(); } }, 'Đóng thùng')];
}
/** The next step for a crate of today, right where one reads what is wanted: buy, cook or pack. */
function todo(h: PanelHost, t: TownState, mat: MatId): HTMLElement {
  const dish = MATS[mat].name.toLowerCase();
  if ([...h.m.items.values()].some((i) => i.load?.mat === mat)) return el('p.soft', `Có thùng ${dish} rồi, chở tới vòng sáng của họ.`);
  if (t.sandbox || (t.bag[mat] ?? 0) >= PACK) {
    const [says, pack] = packing(h, t, mat);
    return el('div.foot.todo', el('span', says), pack);
  }
  const need = shopping(h.m, mat);
  const less = lack(t.bag, need);
  if (Object.keys(less).length) {
    const buy = buyRest(h, need);
    if (buy) buy.classList.add('go');
    return el('div.foot.todo', el('span', `Để nấu còn thiếu ${bagText(less)}.`), buy);
  }
  return el('p.soft', Object.keys(need).length ? `Đủ nguyên liệu nấu ${dish}, ra bếp thôi.` : `Món này làm ở lò phản ứng. Đang có ${t.bag[mat] ?? 0}/${PACK}.`);
}
/** What a customer waits for, in the panel of the stove: what the signs say is hidden behind that. One button after the other in the same place, up to the crate. `full`: all of it is in the pot, with the right heat under it. */
export function dishCard(h: PanelHost, t: TownState, { who, mat, next }: Dish, full: boolean, act: { fill(): void; cook(): void }): HTMLElement {
  const card = (says: string, button: HTMLElement | false): HTMLElement =>
    el('div.card.here', el('div.head.pot', beanFace(PAINTS[folkByName(who)?.color ?? 4]), el('div', el('h3', `${who} cần ${MATS[mat].name.toLowerCase()}`), el('div', says)), button));
  if (!next) return card(...packing(h, t, mat));
  const first = next.r.out[mat] ? '' : `Nấu ${next.r.name.toLowerCase()} trước. `;
  const need = shopping(h.m, mat);
  const less = bagText(lack(t.bag, need));
  if (less) {
    const buy = buyRest(h, need);
    if (buy) buy.classList.add('go');
    return card(`${first}Còn thiếu ${less}.`, buy);
  }
  return card(`${first}${next.times} mẻ, mỗi mẻ ${bagText(next.r.in)}, ${next.heat.toLowerCase()}.`, el('button.go', { onclick: full ? act.cook : act.fill }, full ? 'Nấu' : 'Cho vào nồi'));
}
const own = (h: PanelHost): number => h.m.players.get(h.m.you)?.folk ?? 0;
/** Who makes the goods and who brings them. Alone there is nothing to share out. */
function jobsRow(h: PanelHost, t: TownState, place: string, r: Regular): HTMLElement | false {
  if (h.m.players.size < 2) return false;
  const me = own(h);
  const here = new Set([...h.m.players.values()].map((p) => p.folk));
  return el('div.jobs', ...(Object.keys(JOBS) as Job[]).map((job) => {
    const who = r.jobs?.[job];
    const taken = !!who && who !== me && here.has(who);
    return el(`button${who === me && me ? '.on' : ''}`, { disabled: taken || !me, onclick: () => h.send({ c: 'job', place, job, on: who !== me }) }, JOBS[job], el('span', who === me && me ? 'Bạn lo' : taken ? makerName(t.deeds, who) : 'Để tôi'));
  }));
}
/** Crates each of them has seen to, once there are several. */
function shares(h: PanelHost, t: TownState, r: Regular): HTMLElement | false {
  const by = Object.entries(r.by ?? {});
  if (by.length < 2) return false;
  const me = own(h);
  return el('p.soft', by.map(([who, n]) => `${Number(who) === me ? 'Bạn' : makerName(t.deeds, Number(who))} ${[n.make && `làm ${n.make}`, n.bring && `chở ${n.bring}`].filter(Boolean).join(', ')} thùng`).join('. '), '.');
}

/** Once somebody is a regular, machines can serve them alone: a button that has the signs lead there, step by step. */
function autoRow(h: PanelHost, t: TownState, place: string, r: Regular): HTMLElement | false {
  if (t.sandbox || !(r.auto || r.grade)) return false;
  if (t.level < AUTO_LEVEL) return el('p.soft', `Từ phố cấp ${AUTO_LEVEL} có thể để máy tự chở tới đây.`);
  const xu = r.auto ? 0 : autoCost(h.m, t);
  const says = r.auto ? 'Đang dẫn từng bước. Đóng sổ rồi làm theo nhãn vàng.' : `Máy tự đóng thùng rồi tự bay tới đây${xu ? `, dựng hết chừng ${num(xu)} Xu` : ''}.`;
  const ask = (): void => {
    h.send({ c: 'auto', place, on: !r.auto });
    if (!r.auto) h.close();
  };
  return el('div.foot.todo', el('span', says), el('button', { onclick: ask }, r.auto ? 'Thôi dẫn' : 'Để máy tự chở'));
}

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
        el(`button${r.on ? '.quiet' : '.go'}`, { disabled: shut, onclick: () => h.send({ c: 'deal', place, on: !r.on }) }, r.on ? 'Tạm nghỉ' : 'Nhận mối')),
      r.on && (left > 0 || r.auto) && todo(h, t, s.mat), r.on && autoRow(h, t, place, r), r.on && jobsRow(h, t, place, r), shares(h, t, r));
  });
  return [
    el('div.list', el('h3', 'Khách quen'), el('p.soft', `Họ cần hàng đều mỗi ngày trong game, tức 24 phút. Đóng ${PACK} món thành một thùng ở Túi hoặc bằng Máy đóng thùng, rồi đưa vào vòng sáng của họ. Xe, thuyền hay máy bay tự chạy chở tới cũng được.`), ...cards.slice(0, 2)),
    el('div.list', ...cards.slice(2)),
  ];
}

/** A card in the list at the side of the screen: with a line of text, or a row for each customer. */
export interface Owed {
  id: string;
  title: string;
  count: string;
  line: string;
  rows?: { text: string; count: string }[];
}
/** So many customers are named there, the nearest first. */
const ROWS = 3;
/** What is still owed today. Several customers share one card, or five of them would fill the side of a phone. */
export function owed(m: Mirror, me: Vec): Owed[] {
  const all = dueNow(m.town!.regulars, gameDay(m.shown)).map(({ place, step, left }) => {
    const z = ZONES[place];
    const far = Math.round(Math.hypot(z.x - me.x, z.y - me.y, z.z - me.z) / 5) * 5;
    return { place, step, far, got: step.crates - left, title: `${REGULARS[place].who}: ${MATS[step.mat].name.toLowerCase()}`, count: `${step.crates - left}/${step.crates}` };
  }).sort((a, b) => a.far - b.far);
  if (all.length < 2) return all.map((r) => ({ id: `regular-${r.place}`, title: r.title, count: r.count, line: `Thùng hàng bán tới ${cap(PLACE_NAMES[r.place])}, còn ${r.far} m` }));
  const sum = (f: (r: (typeof all)[number]) => number): number => all.reduce((n, r) => n + f(r), 0);
  const more = all.length - ROWS;
  return [{ id: 'regulars', title: 'Khách quen hôm nay', count: `${sum((r) => r.got)}/${sum((r) => r.step.crates)}`, rows: all.slice(0, ROWS).map((r) => ({ text: r.title, count: r.count })), line: more > 0 ? `và ${more} mối nữa trong Sổ đơn` : '' }];
}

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
