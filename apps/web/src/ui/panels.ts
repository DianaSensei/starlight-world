import type { ConView, Mirror } from '@starlight/net';
import {
  bagText, blueprintCost, blueprintLevel, buildPreset, CATEGORY_NAMES, decodeBlueprint, encodeBlueprint, FLAME_STEP, FLAMES, FOODS, has, HEATS, kitOf, lack, MAT_IDS, MATS, PAINTS, PART_KINDS, partDef, PEOPLE, PLACE_NAMES, PRESETS, priceOf, REACTIONS, STORY, STOVE_HEATS, toBlueprint,
  type Bag, type Blueprint, type Category, type Command, type Construct, type HeatId, type MatId, type PartKind, type PresetId, type TownState,
} from '@starlight/sim';
import type { Smear } from '../play/hands';
import { loadPlans, savePlans } from '../play/store';
import { beanFace, el, fill, icon, num } from './dom';
import { briefsDone, dailyBox } from './daily';
import { recordsBox } from './records';
import { thumb } from './thumb';

export interface PanelHost {
  /** Played with fingers. */
  readonly touch: boolean;
  m: Mirror;
  send(c: Command): void;
  close(): void;
  /** Eats or drinks one, and remembers it for the quick key. */
  eat(k: MatId): void;
  toast(kind: 'good' | 'bad' | 'info', text: string): void;
  pickPart(k: PartKind, slot?: number): void;
  /** Puts parts into the first quick slots. */
  lineUp(kinds: readonly PartKind[]): void;
  pickPlan(p: Blueprint): void;
  /** Holds food out for a friend. */
  feed(k: MatId): void;
  /** Takes the brush in hand. */
  brush(what: Smear): void;
  paint: { get(): number; set(n: number): void };
  /** Race the player asked the way to, empty for none. */
  guide: { get(): string; set(id: string): void };
  /** Machine under the reticle or closest to the player. */
  aimed(): ConView | null;
}
const faceOf = (who: string): HTMLElement => beanFace(PAINTS[PEOPLE.find((p) => p.name === who)?.color ?? 4 + (who.length % 5)]);
export const frame = (title: string, head: Node | null, body: Node, close: () => void): HTMLElement => el('div.panel', el('header', el('h2', title), head, el('button.quiet', { onclick: close }, 'Đóng', el('span.esc', ' (Esc)'))), body);
/** One button that buys everything still missing. */
const buyRest = (h: PanelHost, cost: Bag): HTMLElement | false => {
  const t = h.m.town!;
  const short = lack(t.bag, cost);
  const price = priceOf(short);
  return !t.sandbox && price > 0 && el('button', { disabled: price > t.xu, title: bagText(short), onclick: () => h.send({ c: 'shop', goods: short }) }, 'Mua đủ', el('span.xu', ` ${num(price)} Xu`));
};
const costRow = (cost: Bag, bag: Bag, free: boolean): HTMLElement => el('div.cost', ...(Object.keys(cost) as MatId[]).map((k) => el(`span${free || (bag[k] ?? 0) >= cost[k]! ? '' : '.no'}`, icon(`m_${k}`, 'mini'), `${MATS[k].name} ${free ? '' : `${bag[k] ?? 0}/`}${cost[k]}`)));

let category: Category = 'frame';
export function palettePanel(h: PanelHost): HTMLElement {
  const town = h.m.town!;
  const info = el('div.info');
  const grid = el('div.grid.scroll');
  const tabs = el('div.tabs');
  const paints = el('div.paints');
  let over: PartKind | null = null;
  const tell = (k: PartKind): void => {
    over = k;
    const d = partDef(k);
    const locked = d.level > town.level && !town.sandbox;
    const rows: [string, string][] = [['Khối lượng', `${d.kg.toLocaleString('vi-VN')} kg`], ['Mối nối chịu', `${num(d.strength)} N·m`]];
    if (d.use) rows.push(['Dùng điện', `${num(d.use)} W`]);
    if (d.supply) rows.push(['Cấp điện', `${num(d.supply)} W`]);
    if (d.store) rows.push(['Chứa', `${num(d.store)} Wh`]);
    if (d.vol * 1000 > d.kg * 2) rows.push(['Sức nổi', `${num(d.vol * 1000 - d.kg)} kg`]);
    fill(info, icon(k), el('h3', d.name), el('p.soft', d.text), el('dl', ...rows.flatMap(([a, b]) => [el('dt', a), el('dd.num', b)])), costRow(d.cost, h.m.town!.bag, town.sandbox), !locked && buyRest(h, d.cost), h.touch && !locked && el('button.go', { onclick: () => { h.pickPart(k); h.close(); } }, 'Cầm lên'), locked && el('p', { style: { color: 'var(--lamp)' } }, `Mở ở phố cấp ${d.level}`), !h.touch && el('p.soft', { style: { fontSize: '13px' } }, 'Bấm phím 1 tới 9 khi đang rê chuột để đặt vào ô nhanh.'));
  };
  const draw = (): void => {
    fill(tabs, ...(Object.keys(CATEGORY_NAMES) as Category[]).map((c) => el(`button${c === category ? '.on' : ''}`, { onclick: () => { category = c; draw(); } }, CATEGORY_NAMES[c])));
    const list = PART_KINDS.filter((k) => partDef(k).cat === category).sort((a, b) => partDef(a).level - partDef(b).level);
    fill(grid, ...list.map((k) => {
      const d = partDef(k);
      const locked = !town.sandbox && d.level > town.level;
      return el(`button.cell${locked ? '.off' : ''}`, { onpointerenter: () => !h.touch && tell(k), onfocus: () => !h.touch && tell(k), onclick: () => (h.touch && over !== k ? tell(k) : locked ? h.toast('bad', `${d.name} mở ở phố cấp ${d.level}. Làm thêm đơn chính để lên cấp.`) : (h.pickPart(k), h.close())) }, icon(k), d.name, locked && el('span.lock', `Cấp ${d.level}`));
    }));
    tell(list[0]);
  };
  const drawPaints = (): void => fill(paints, el('span.soft', 'Màu sơn'), el(`button.auto${h.paint.get() < 0 ? '.on' : ''}`, { onclick: () => { h.paint.set(-1); drawPaints(); } }, 'Tự chọn'), ...PAINTS.map((c, i) => el(`button${h.paint.get() === i ? '.on' : ''}`, { style: { background: c }, 'aria-label': `Màu ${i + 1}`, onclick: () => { h.paint.set(i); drawPaints(); } })), el('button.auto', { onclick: () => { h.brush('paint'); h.close(); } }, 'Sơn lại đồ đã xây'));
  draw();
  drawPaints();
  const p = frame('Linh kiện', tabs, el('div.parts', el('div.scroll', { style: { display: 'grid', gap: '14px', alignContent: 'start' } }, grid, paints), info), h.close);
  p.addEventListener('phodau-town', () => over && tell(over));
  p.addEventListener('phodau-digit', (e) => {
    if (over && (town.sandbox || partDef(over).level <= town.level)) {
      h.pickPart(over, (e as CustomEvent<number>).detail);
      h.toast('info', `${partDef(over).name} vào ô ${(e as CustomEvent<number>).detail + 1}`);
    }
  });
  return p;
}

/** The parts of one common answer, one click away from the quick slots. */
function kitRow(h: PanelHost, t: TownState, kit: readonly PartKind[]): HTMLElement {
  const open = kit.filter((k) => t.sandbox || partDef(k).level <= t.level);
  return el('div.kit', el('div.kinds', ...open.map((k) => el('span', { title: partDef(k).name }, icon(k), partDef(k).name))), el('button', { onclick: () => { h.lineUp(open); h.close(); } }, 'Xếp vào ô nhanh'));
}

let book: 'orders' | 'daily' | 'records' = 'orders';
export function ordersPanel(h: PanelHost): HTMLElement {
  const box = el('div.split.scroll');
  const tabs = el('div.tabs');
  const draw = (t: TownState): void => {
    fill(tabs, ...([['orders', 'Đơn'], ['daily', `Đề hôm nay ${briefsDone(t)}/3`], ['records', 'Đua và kỷ lục']] as const).map(([k, n]) => el(`button${book === k ? '.on' : ''}`, { onclick: () => { book = k; draw(h.m.town!); } }, n)));
    box.classList.toggle('wide', book === 'daily');
    if (book === 'records') return fill(box, ...recordsBox(h, t));
    if (book === 'daily') return fill(box, ...dailyBox(h, t));
    const act = t.orders.filter((o) => !o.brief).map((o) => el('div.card',
      el('div.head', faceOf(o.who), el('div', el('h3', o.title), el('div.soft', `${o.who}, ${PLACE_NAMES[o.to]}`)), el('span.pay.num', `${num(o.xu)} Xu`)),
      el('p', o.text), el('p.soft', o.tip), kitOf(o.id).length > 0 && kitRow(h, t, kitOf(o.id)),
      el('div.foot', el('span', o.from ? `Đã giao ${o.done}/${o.total}` : `${o.now ?? 0}/${o.total}`), el('div', o.from && el('button', { onclick: () => h.send({ c: 'resend', id: o.id }) }, 'Gọi lại hàng'), ' ', el('button.quiet', { onclick: () => h.send({ c: 'abandon', id: o.id }) }, 'Bỏ đơn')))));
    const story = t.offers.filter((o) => o.story);
    const side = t.offers.filter((o) => !o.story);
    const offer = (o: TownState['offers'][number]): HTMLElement => el('div.card',
      el('div.head', faceOf(o.who), el('div', el('h3', o.title), el('div.soft', o.who)), el('span.pay.num', `${num(o.xu)} Xu`)), el('p', o.text), o.gift && el('p.soft', `Thưởng thêm ${bagText(o.gift)}.`),
      el('div.foot', el('span.soft', o.from ? `${PLACE_NAMES[o.from]} tới ${PLACE_NAMES[o.to]}` : PLACE_NAMES[o.to]), el('button.go', { disabled: t.orders.length >= 4, onclick: () => { h.send({ c: 'accept', id: o.id }); h.close(); } }, 'Nhận đơn')));
    const main = el('div.list', el('h3', 'Đơn chính'), ...(story.length ? story.map(offer) : [el('p.soft', t.done.length >= STORY.length ? 'Cả quần đảo đã sáng đèn.' : 'Làm xong đơn đang nhận để mở đơn mới.')]));
    const odd = el('div.list', el('h3', 'Việc vặt'), ...(side.length ? side.map(offer) : [el('p.soft', 'Người ở Chợ Đêm sẽ gửi việc khi cầu qua kênh đã xong.')]));
    if (act.length) fill(box, el('div.list', el('h3', 'Đang làm'), ...act), el('div.list', main, odd));
    else fill(box, main, odd);
  };
  draw(h.m.town!);
  const lamps = el('div.story', { title: 'Đơn chính đã xong' }, ...STORY.map((s) => el(`i${h.m.town!.done.includes(s.id) ? '.on' : ''}`, { title: s.title })));
  const p = frame('Sổ đơn', el('div.heads', tabs, lamps), box, h.close);
  p.addEventListener('phodau-town', () => draw(h.m.town!));
  return p;
}

/** What the dish is good for, as a reason to go looking for its recipe. */
const foodText = (out: Bag): string => {
  const f = (Object.keys(out) as MatId[]).map((k) => FOODS[k]).find(Boolean);
  return f ? `. ${f.text}` : '';
};
const mix: Bag = {};
let heat: HeatId = 'cold';
/** The reactor and the stove are the same bench: the stove has less heat and its own book. */
export function reactorPanel(h: PanelHost, con: number, part: number, stove = false): HTMLElement {
  const heats = HEATS.filter((x) => !stove || STOVE_HEATS.includes(x.id));
  const book = REACTIONS.filter((r) => !stove || r.food);
  if (!heats.some((x) => x.id === heat)) heat = 'cold';
  const left = el('div.list.scroll');
  const right = el('div.list.scroll');
  const draw = (t: TownState): void => {
    const add = (k: MatId, n: number): void => {
      const v = Math.max(0, Math.min(30, (mix[k] ?? 0) + n));
      if (v) mix[k] = v;
      else delete mix[k];
      draw(h.m.town!);
    };
    const inside = Object.keys(mix) as MatId[];
    const avail = MAT_IDS.filter((k) => (t.bag[k] ?? 0) > 0 && !inside.includes(k));
    fill(left, el('h3', stove ? 'Trong nồi' : 'Trong lò'),
      ...(inside.length ? inside.map((k) => el('div.mixrow', el('span', icon(`m_${k}`, 'mini'), MATS[k].name, el('span.soft', ` có ${t.bag[k] ?? 0}`)), el('button', { onclick: () => add(k, -1), 'aria-label': 'Bớt' }, '−'), el('span.num', String(mix[k])), el('button', { onclick: () => add(k, 1), 'aria-label': 'Thêm' }, '+'))) : [el('p.soft', 'Bấm nguyên liệu bên dưới để cho vào.')]),
      el('div.cost', ...avail.map((k) => el('button', { onclick: () => add(k, 1) }, icon(`m_${k}`, 'mini'), `${MATS[k].name} ${t.bag[k]}`))),
      el('h3', 'Nhiệt'), el('div.heats', ...heats.map((x) => el(`button${x.id === heat ? '.on' : ''}`, { onclick: () => { heat = x.id; draw(h.m.town!); }, title: x.text }, x.name, el('span', x.id === 'cell' ? 'dòng điện' : `${num(x.t)} °C`)))),
      el('p.soft', HEATS.find((x) => x.id === heat)!.text),
      el('button.go', { disabled: !inside.length, onclick: () => h.send({ c: 'mix', con, part, mix: { ...mix }, heat }) }, stove ? 'Nấu' : 'Trộn'));
    fill(right, el('h3', `${stove ? 'Sổ bếp' : 'Sổ công thức'} ${book.filter((r) => t.found.includes(r.id)).length}/${book.length}`), ...book.map((r) => {
      if (!t.found.includes(r.id)) return el('div.card', el('div.head', el('div', el('h3.soft', r.name), el('div.soft', `Chưa tìm ra, gồm ${Object.keys(r.in).length} thứ${foodText(r.out)}`))));
      const best = heats.find((x) => x.t >= r.min && x.t <= r.max && !!(x as { electric?: boolean }).electric === !!r.electric)!;
      return el('div.card', el('div.head', el('div', el('h3', r.name), el('div', `${(Object.keys(r.in) as MatId[]).map((k) => `${r.in[k]} ${MATS[k].name.toLowerCase()}`).join(' + ')}, ${best.name.toLowerCase()}`)), el('button', { onclick: () => { for (const k of Object.keys(mix) as MatId[]) delete mix[k]; Object.assign(mix, r.in); heat = best.id; draw(h.m.town!); } }, 'Dùng')), el('div.eq', r.eq), el('p.soft', r.why));
    }));
  };
  draw(h.m.town!);
  const p = frame(stove ? 'Bếp nấu' : 'Lò phản ứng', null, el('div.split', left, right), h.close);
  p.addEventListener('phodau-town', () => draw(h.m.town!));
  return p;
}

export function plansPanel(h: PanelHost): HTMLElement {
  const box = el('div.split');
  const aimed = h.aimed();
  const name = el<'input'>('input', { value: aimed?.name ?? '', placeholder: 'Tên máy', maxLength: 30 });
  const code = el<'textarea'>('textarea', { rows: 2, placeholder: 'Dán mã PHODAU1.… của bạn bè', style: { width: '100%', resize: 'none' } });
  const draw = (): void => {
    const t = h.m.town!;
    const mine = loadPlans();
    const card = (b: Blueprint, text: string, extra: (Node | string)[]): HTMLElement => {
      const cost = blueprintCost(b);
      const lvl = blueprintLevel(b);
      const locked = !t.sandbox && lvl > t.level;
      return el('div.card', el('div.head', thumb(b), el('div', el('h3', b.name), el('p.soft', text), el('div.soft', `${b.parts.length} linh kiện${locked ? `, cần phố cấp ${lvl}` : ''}`))), costRow(cost, t.bag, t.sandbox),
        el('div.foot', el('div', !locked && buyRest(h, cost), ...extra), el('button.go', { disabled: locked, onclick: () => { if (!t.sandbox && !has(t.bag, cost)) h.toast('info', 'Chưa đủ nguyên liệu, bấm M để mua phần còn thiếu.'); h.pickPlan(b); h.close(); } }, 'Dựng')));
    };
    fill(box,
      el('div.list.scroll', el('h3', 'Bản vẽ có sẵn'), ...(Object.keys(PRESETS) as PresetId[]).map((id) => card(toBlueprint(buildPreset(id), PRESETS[id].name), PRESETS[id].text, []))),
      el('div.list.scroll', el('h3', 'Của bạn'),
        aimed ? el('div.card', el('div.head', el('div', el('h3', 'Lưu máy đang ngắm'), el('div.soft', `${aimed.parts.length} linh kiện`))), el('div.foot', name, el('button.go', { onclick: () => {
          const b = toBlueprint(aimed as unknown as Construct, name.value.trim() || `Máy ${mine.length + 1}`);
          if (savePlans([b, ...mine])) h.toast('good', `Đã lưu ${b.name}.`);
          else h.toast('bad', 'Trình duyệt không cho lưu.');
          draw();
        } }, 'Lưu')), el('div.foot', el('span.soft', 'Tháo hết, trả lại nguyên liệu'), el('button', { onclick: () => { h.send({ c: 'scrap', con: aimed.id }); h.close(); } }, 'Tháo cả máy'))) : el('p.soft', 'Đứng cạnh một máy rồi mở bảng này để lưu nó thành bản vẽ.'),
        el('div.card', el('h3', 'Nhập mã'), code, el('div.foot', el('span'), el('button', { onclick: () => {
          const b = decodeBlueprint(code.value);
          if (!b) return h.toast('bad', 'Mã này không đọc được.');
          savePlans([b, ...mine]);
          h.toast('good', `Đã nhận bản vẽ ${b.name}.`);
          draw();
        } }, 'Thêm'))),
        ...mine.map((b, i) => card(b, 'Bản vẽ đã lưu', [el('button', { onclick: () => void navigator.clipboard.writeText(encodeBlueprint(b)).then(() => h.toast('good', 'Đã chép mã chia sẻ.'), () => h.toast('bad', 'Trình duyệt không cho chép.')) }, 'Chép mã'), ' ', el('button.quiet', { onclick: () => { savePlans(mine.filter((_, j) => j !== i)); draw(); } }, 'Xoá')]))));
  };
  draw();
  const p = frame('Bản vẽ', null, box, h.close);
  let was = JSON.stringify(h.m.town!.bag);
  p.addEventListener('phodau-town', () => {
    const now = JSON.stringify(h.m.town!.bag);
    if (now === was) return;
    was = now;
    const y = box.firstElementChild?.scrollTop ?? 0;
    draw();
    box.firstElementChild?.scrollTo(0, y);
  });
  return p;
}

export function benchPanel(h: PanelHost): HTMLElement {
  const go = (to: 'day' | 'night') => () => {
    h.send({ c: 'sleep', to });
    h.close();
  };
  return frame('Ngồi chờ', null, el('div.list', el('p', 'Thời gian trôi nhanh tới lúc đó. Hàng nóng vẫn nguội và pin mặt trời vẫn sạc như thường.'), el('div', el('button.go', { onclick: go('day') }, 'Tới sáng'), ' ', el('button.go', { onclick: go('night') }, 'Tới đêm'))), h.close);
}

export function helpPanel(h: PanelHost): HTMLElement {
  const keys: [string, string][] = h.touch ? [
    ['Nửa trái', 'Kéo để đi, kéo xa thì chạy'], ['Nửa phải', 'Kéo để nhìn quanh'], ['Giữ Nhảy', 'Mở đèn lồng bay khi đang rơi'], ['Giữ Lăn', 'Cuộn tròn lăn, xuống dốc rất nhanh'], ['Nút hiện ra', 'Việc làm được với thứ đang ngắm'], ['Ô nhanh', 'Chọn linh kiện, chạm lại để cất'], ['Giữ nút Đặt', 'Kéo cùng ngón đó để đặt cả dãy'], ['Linh kiện', 'Kho linh kiện'], ['Bản vẽ', 'Máy có sẵn và máy đã lưu'], ['Túi', 'Mua bán, ăn uống, bôi xà phòng'], ['Đơn', 'Sổ đơn'], ['Dây', 'Nối dây tín hiệu: giữ Nối rồi quét qua mọi nơi nhận'], ['Dừng', 'Hoàn tác, biểu cảm, nhắn tin, cài đặt'],
  ] : [
    ['W A S D', 'Đi'], ['Shift', 'Chạy'], ['Space', 'Nhảy. Giữ khi đang rơi: mở đèn lồng bay'], ['C', 'Cuộn tròn lăn. Đang xây: đi rón rén'], ['Lăn chuột', 'Xa, gần. Đang xây: nâng, hạ'], ['E', 'Dùng, ôm, nói chuyện'], ['Chuột trái', 'Đặt linh kiện, giữ và kéo để đặt cả dãy, sàn, tường. Đang ôm hàng: giữ để ngắm, thả để ném'], ['Chuột phải', 'Tháo linh kiện'], ['Q', 'Kho linh kiện'], ['1 tới 9', 'Ô nhanh, bấm lại để cất'], ['R', 'Xoay. Shift R đổi hướng'],
    ['Y', 'Đang cầm linh kiện: gắn cả hai bên máy, hay một bên'], ['X', 'Nối dây tín hiệu: bấm nơi phát, giữ chuột quét qua mọi nơi nhận'], ['G', 'Đổi thông số của linh kiện'], ['P', 'Sơn linh kiện đang ngắm'], ['F', 'Thả máy chạy, hoặc giữ lại để sửa'], ['T', 'Soi lực trên mối nối'], ['M', 'Mua đủ nguyên liệu còn thiếu cho thứ đang cầm'], ['Z', 'Hoàn tác lần đặt cuối, kể cả một dãy hay một bản vẽ'], ['B', 'Bản vẽ'], ['Tab', 'Túi, mua bán, ăn uống'], ['N', 'Ăn lại món vừa ăn'], ['J', 'Sổ đơn'], ['V', 'Biểu cảm'], ['Enter', 'Nhắn tin'],
  ];
  const facts = [
    `Đèn lồng bay theo khí thật: gió đẩy, sườn đồi hắt gió lên, khí nóng từ máy sưởi, máy phát hay miệng núi lửa nâng lên. Quạt gắn úp xuống thì thổi ngược lên trời. Ôm hàng nặng thì rơi nhanh hơn.`,
    `Bão thổi ${FLAMES.length} đốm lửa đi khắp nơi. Cứ ${FLAME_STEP} đốm, đèn lồng rơi chậm hơn và bay nhanh hơn một bậc.`,
    'Bay hoặc lăn qua vòng tre để đua lấy huy chương, đi bằng gì cũng được. Mỗi đêm có một ngôi sao rơi: mang về gốc đa Chợ Đêm trước khi trời sáng. Xem trong Sổ đơn, mục Đua và kỷ lục.',
    'Mỗi ngày có ba đề ráp máy, phố nào cũng nhận đúng ba đề đó: cấm bánh xe, cấm ôm, một chuyến, thả từ trên trời, máy tí hon hay máy không người lái. Ráp bao lâu cũng được, đồng hồ chỉ tính lúc chở. Xem trong Sổ đơn, mục Đề hôm nay.',
    'Vật thật, lực thật: khối lượng, trọng tâm, ma sát và sức bền mối nối đều được tính. Dầm vươn xa gấp đôi thì mối nối ở gốc chịu gấp bốn.',
    'Máy chạy được khi có ghế lái hoặc cảm biến, dây nối và nguồn điện. Pin cấp 3.000 W, một bánh mô-tơ dùng tối đa 750 W.',
    'Dây mang tín hiệu từ −1 tới 1. Đảo chiều dây thì thứ ở đầu kia chạy ngược.',
    'Thuyền nổi khi nước bị chiếm chỗ nặng hơn cả máy. Phao chiếm 120 lít, khối gỗ chỉ 11 lít.',
    'Máy bay cần lực đẩy lớn hơn trọng lượng. Mỗi quạt đẩy 125 N, tức nâng khoảng 12,7 kg.',
    'Đảo Băng làm đậu cóng, Đảo Lửa làm đậu lả đi. Ăn uống đúng món thì chịu được.',
    `Xà phòng làm mặt linh kiện trơn tuột, hồ dán làm nó dính. Mở túi${h.touch ? '' : ' (Tab)'}, bấm Bôi. Nước biển rửa trôi cả hai.`,
    `Chơi cùng bạn: ngắm vào bạn rồi ${h.touch ? 'chạm nút nhấc lên, chạm nút ném để ném' : 'bấm E để nhấc lên, giữ chuột trái ngắm rồi thả để ném'}. Mời ăn, bôi xà phòng hay hồ lên bạn cũng được. Đang bị nhấc thì ${h.touch ? 'chạm Nhảy' : 'bấm Space'} để nhảy xuống. Tay kẹp gắp được cả đậu.`,
    `Gà, vịt, heo có ý riêng: ${h.touch ? 'chạm Cho ăn' : 'bấm G để cho ăn gạo'} thì chúng đi theo bạn, còi và tiếng nổ làm chúng chạy. Dắt heo đi dạo thì nó đào được hũ Xu, gà ăn no thì đẻ trứng. Món lạ như đậu hầm, ớt, nước có ga thì… cứ thử.`,
    'Hàng rơi xuống biển: gỗ, dưa, thùng kín thì nổi, sắt đá thì chìm.',
    'Quầy hàng bán cho khách qua lại: chỗ nóng mua trà đá, chỗ lạnh mua trà nóng, đảo càng xa trả càng cao. Hàng ra đảo xa phải đóng thùng rồi chở. Quầy gắn lên xe thì thành xe bán rong.',
    'Lò phản ứng dùng phản ứng thật. Thử trộn, sai cũng không mất nguyên liệu, chỉ mất nhiên liệu.',
  ];
  return frame('Trợ giúp', null, el('div.scroll', { style: { display: 'grid', gap: '16px' } }, el('div.keysgrid', ...keys.map(([k, t]) => el('div', el('span', t), el('kbd', k)))), el('div.list', ...facts.map((f) => el('p', f)))), h.close);
}

export function endingPanel(h: PanelHost): HTMLElement {
  const s = h.m.town!.stats;
  const stat = (n: number, t: string): HTMLElement => el('div', el('b.num', num(n)), t);
  return el('div.panel.ending', el('h2', 'Đèn Lớn đã sáng'), el('div.list', { style: { justifyItems: 'center' } }, el('p', { style: { maxWidth: '560px', fontSize: '18px' } }, 'Cả quần đảo thấy ánh đèn từ Đảo Mây. Bão qua rồi, đường đã nối lại, và mọi thứ bạn xây vẫn còn đó.'), el('div.stats', stat(s.delivered, 'món đã giao'), stat(s.placed, 'linh kiện đã đặt'), stat(s.earned, 'Xu kiếm được'), s.toss ? stat(s.toss, 'mét, cú ném đậu xa nhất') : null), el('p.soft', 'Phố vẫn mở: còn việc vặt mỗi ngày, còn máy chưa ai nghĩ ra.'), el('button.go', { onclick: h.close }, 'Chơi tiếp')));
}
