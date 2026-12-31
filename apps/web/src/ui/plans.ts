import {
  bagText, blueprintCost, blueprintLevel, checkBlueprint, decodeBlueprint, encodeBlueprint, has, lack, MATS, plansFor, PRESETS, presetPlan, toBlueprint,
  type Blueprint, type Construct, type MatId, type PresetId, type TownState,
} from '@starlight/sim';
import { loadPlans, savePlans } from '../play/store';
import { copy, el, fill, icon } from './dom';
import { buyRest, frame } from './frame';
import type { PanelHost } from './panels';
import { inHand } from './thumbs';

const READY = (Object.keys(PRESETS) as PresetId[]).map((id) => ({ id, text: PRESETS[id].text, plan: presetPlan(id) }));
const size = (b: Blueprint): string => ` ${b.parts.length} linh kiện${b.ropes ? `, ${b.ropes.length} dây` : ''}`;
let tab: 'ready' | 'mine' = 'ready';
/** Orders, and customers who are to be served by machines alone, whose drawing it has opened on. */
const shown = new Set<string>();
/** The drawings that suit what is asked for now, the first one first, each with what it is for. */
function suited(t: TownState): Map<PresetId, string> {
  const all = new Map<PresetId, string>();
  if (Object.values(t.regulars).some((r) => r.on && r.auto)) for (const id of ['works', 'ferry'] as const) all.set(id, 'Để máy tự chở');
  for (const o of t.orders) for (const id of plansFor(o)) if (!all.has(id)) all.set(id, `Hợp đơn ${o.title}`);
  return all;
}

/** Ready-made drawings and those of the player, each with a picture of the machine. */
export function plansPanel(h: PanelHost): HTMLElement {
  const box = el('div.scroll');
  const tabs = el('div.tabs');
  const aimed = h.aimed();
  // Whoever looks at nothing of their own wants a drawing, and a new order has one that suits it. After that they know the way.
  const { orders, regulars } = h.m.town!;
  const news = [...orders.filter((o) => plansFor(o).length).map((o) => o.id), ...Object.keys(regulars).filter((k) => regulars[k].auto).map((k) => `auto ${k}`)].filter((k) => !shown.has(k));
  if (!aimed && news.length) {
    tab = 'ready';
    for (const k of news) shown.add(k);
  }
  /** The machine looked at, with the ropes that belong to it. */
  const drawn = (as: string): Blueprint => toBlueprint(aimed as unknown as Construct, as, [...h.m.ropes.values()].map((r) => ({ ...r, via: r.via?.map(([c, id, s]) => ({ c, id, s })) })));
  const name = el<'input'>('input', { value: aimed?.name ?? '', placeholder: 'Tên máy', maxLength: 30 });
  const code = el<'textarea'>('textarea', { rows: 2, placeholder: 'Dán mã PHODAU1.… của bạn bè' });
  const go = (to: typeof tab) => () => {
    tab = to;
    draw();
    box.scrollTo(0, 0);
  };
  const card = (b: Blueprint, text: string, extra: Node[], fits?: string): HTMLElement => {
    const t = h.m.town!;
    const cost = blueprintCost(b);
    const lvl = blueprintLevel(b);
    const locked = !t.sandbox && lvl > t.level;
    const short = t.sandbox ? {} : lack(t.bag, cost);
    const kinds = Object.keys(short) as MatId[];
    return el(`div.card.plan${locked ? '.off' : ''}${fits ? '.fits' : ''}`, el('div.shot', h.picture(b), fits && el('span.rule', fits), locked && el('span.lock', `Mở ở phố cấp ${lvl}`), extra.length > 0 && el('div.tools', ...extra)),
      el('h3', b.name, el('span.soft.num', size(b))), text && el('p.soft', inHand(h.touch, text)),
      el('div.foot', !locked && (kinds.length ? el('div.kinds', { title: bagText(cost) }, 'Thiếu', ...kinds.map((k) => el('span', { title: MATS[k].name }, icon(`m_${k}`, 'mini'), `${short[k]}`))) : el('div.ready', { title: bagText(cost) }, 'Đủ nguyên liệu'))),
      el('div.foot', el('div', !locked && buyRest(h, cost)), el('button.go', { disabled: locked, onclick: () => { if (!t.sandbox && !has(t.bag, cost)) h.toast('info', h.touch ? 'Chưa đủ nguyên liệu, chạm Mua đủ là có.' : 'Chưa đủ nguyên liệu, bấm M để mua phần còn thiếu.'); h.pickPlan(b); h.close(); } }, 'Dựng')));
  };
  const ready = (): Node[] => {
    const t = h.m.town!;
    const fits = suited(t);
    const rank = (x: (typeof READY)[number]): number => (fits.has(x.id) ? [...fits.keys()].indexOf(x.id) : t.sandbox || blueprintLevel(x.plan) <= t.level ? 90 : 99);
    return [...READY].sort((a, b) => rank(a) - rank(b)).map((x) => card(x.plan, x.text, [], fits.get(x.id)));
  };
  const own = (): Node[] => {
    const mine = loadPlans();
    const save = aimed
      ? el('div.card.plan', el('div.shot', h.picture(drawn(''))), el('h3', 'Lưu máy đang ngắm', el('span.soft.num', size(drawn('')))),
        el('div.foot', name, el('button.go', { onclick: () => {
          const b = drawn(name.value.trim() || `Máy ${mine.length + 1}`);
          // What cannot be read again must not look saved.
          if (!checkBlueprint(b)) h.toast('bad', 'Máy này lớn quá, một bản vẽ không chứa hết.');
          else if (savePlans([b, ...mine])) h.toast('good', `Đã lưu ${b.name}.`);
          else h.toast('bad', 'Trình duyệt không cho lưu.');
          draw();
        } }, 'Lưu')),
        el('div.foot', el('span.soft', 'Tháo hết, trả lại nguyên liệu'), el('button', { onclick: () => { h.send({ c: 'scrap', con: aimed.id }); tab = 'ready'; h.close(); } }, 'Tháo cả máy')))
      : el('div.card.plan', el('h3', 'Lưu máy của bạn'), el('p.soft', 'Đứng cạnh một máy rồi mở bảng này để lưu nó thành bản vẽ.'));
    const paste = el('div.card.plan', el('h3', 'Nhập mã'), code, el('div.foot', el('span.soft', 'Mã do bạn bè gửi'), el('button', { onclick: () => {
      const b = decodeBlueprint(code.value);
      if (!b) return h.toast('bad', 'Mã này không đọc được.');
      savePlans([b, ...mine]);
      h.toast('good', `Đã nhận bản vẽ ${b.name}.`);
      code.value = '';
      draw();
    } }, 'Thêm')));
    const share = (b: Blueprint) => (): void => void copy(encodeBlueprint(b)).then(() => h.toast('good', 'Đã chép mã chia sẻ.'), () => h.toast('bad', 'Trình duyệt không cho chép.'));
    return [save, paste, ...mine.map((b, i) => card(b, '', [el('button.quiet', { onclick: share(b) }, 'Chép mã'), el('button.quiet', { onclick: () => { savePlans(mine.filter((_, j) => j !== i)); draw(); } }, 'Xoá')]))];
  };
  const draw = (): void => {
    const n = loadPlans().length;
    fill(tabs, el(`button${tab === 'ready' ? '.on' : ''}`, { onclick: go('ready') }, 'Có sẵn'), el(`button${tab === 'mine' ? '.on' : ''}`, { onclick: go('mine') }, `Của bạn${n ? ` ${n}` : ''}`));
    const y = box.scrollTop;
    fill(box, el('div.plans', ...(tab === 'ready' ? ready() : own())));
    box.scrollTo(0, y);
  };
  draw();
  const p = frame('Bản vẽ', tabs, box, h.close);
  let was = JSON.stringify(h.m.town!.bag);
  p.addEventListener('phodau-town', () => {
    const now = JSON.stringify(h.m.town!.bag);
    if (now === was) return;
    was = now;
    draw();
  });
  return p;
}
