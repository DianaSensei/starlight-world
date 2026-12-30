import type { ItemView, Mirror } from '@starlight/net';
import { beansToLift, cargoDef, earNames, isCritter, isFish, lifted, LIFT_LIMIT, LIFT_STRONG, MATS, weightOf, type CargoKind, type Command, type Terrain } from '@starlight/sim';
import { band } from '../view/band';
import { wallTip } from '../view/wall';
import type { Eye } from './camera';
import { snowy } from './carry';
import { aboutFish, aboutScale } from './catch';
import type { Tip } from './hands';
import type { Hit } from './pick';

/** What the label says, and what E or the button does. */
export interface Say {
  tip: Tip | null;
  cmd: Command | null;
}
/** Up to this weight one bean can still drag a thing along, kg. */
const DRAG = 50;

/** Something it ate or drank makes it lift more. */
export const strong = (m: Mirror): boolean => m.me.fx.some(([k]) => k === 'strong');
export const beanName = (m: Mirror, id: number): string => m.players.get(id)?.name || 'bạn';
/** The animal under the reticle. */
export function petAt(m: Mirror, hit: Hit | null): ItemView | undefined {
  const i = hit?.t === 'item' ? m.items.get(hit.id) : undefined;
  return i && isCritter(i.kind) ? i : undefined;
}

function aboutGoods(m: Mirror, id: number): Say {
  const it = m.items.get(id);
  if (!it) return { tip: null, cmd: null };
  const d = cargoDef(it.kind as CargoKind);
  if (it.kind === 'turtle') return { tip: { title: d.name, lines: [d.text], keys: [['E', 'Bế lên']] }, cmd: { c: 'grab', item: id } };
  if (isCritter(it.kind)) {
    const rice = m.town?.sandbox || !!m.town?.bag.rice;
    return { tip: { title: d.name, lines: it.ear ? [d.text, `Quen chuông ${earNames(it.ear)}.`] : [d.text], keys: [['E', 'Bế lên'], ['G', rice ? 'Cho ăn gạo' : 'Cho ăn (hết gạo)']] }, cmd: { c: 'grab', item: id } };
  }
  if (isFish(it.kind)) return aboutFish(m, it);
  const kg = Math.round(weightOf(it) - lifted(it, it.track.p.y));
  const heavy = kg > (strong(m) ? LIFT_STRONG : LIFT_LIMIT);
  const keys: [string, string][] = [['E', heavy ? 'Khiêng chung' : 'Ôm']];
  const lines = [`${kg} kg${d.t0 !== undefined ? `, ${it.temp.toFixed(0)} °C` : ''}. ${d.text}`];
  if (it.load) keys.push(['G', 'Mở thùng, cất vào túi']);
  const tip: Tip = { title: it.broken ? `${d.name} (hỏng)` : it.load ? `Thùng ${MATS[it.load.mat].name.toLowerCase()}, ${it.load.n} phần` : d.name, lines, keys, bad: it.broken ? 'Mở sổ đơn (J) để gọi hàng mới' : undefined };
  if (heavy) tip.warn = kg <= DRAG && it.kind !== 'snow' ? 'Một mình thì kéo lê được. Hai đậu thì nhấc bổng' : `Cần ${beansToLift(kg)} đậu cùng khiêng. ${it.kind === 'snow' ? 'Không thì đi vào nó mà đẩy' : 'Không thì dùng tời, cần cẩu, tay kẹp, hoặc bôi xà phòng lên sàn mà đẩy'}`;
  return { tip, cmd: { c: heavy ? 'haul' : 'grab', item: id } };
}

function aboutPlace(m: Mirror, hit: Extract<Hit, { t: 'building' }>): Tip | null {
  switch (hit.b.kind) {
    case 'board':
      return { title: 'Bảng đơn hàng', lines: [], keys: [['E', 'Xem đơn']] };
    case 'bench':
      return { title: 'Ghế đá', lines: ['Ngồi chờ tới sáng hoặc tối.'], keys: [['E', 'Ngồi chờ']] };
    case 'photowall':
      return { ...wallTip(m.town ?? undefined, hit.at), keys: [['E', 'Xem sổ ảnh']] };
    case 'drum':
      return { title: 'Trống hội', lines: band.says(m), keys: [['E', 'Tùng'], ['G', 'Cắc']] };
    case 'stall':
      return { title: 'Sạp vật liệu', lines: [], keys: [['E', 'Mua bán']] };
    case 'portal':
      return { title: 'Cổng Starlight Arcade', lines: ['Sang chơi các trò tiệc tùng.'], keys: [['E', 'Mở']] };
    default:
      return null;
  }
}

/** With bare hands: what the reticle is on, all but machines. */
export function aboutThing(m: Mirror, terrain: Terrain, eye: Eye, hit: Exclude<Hit, { t: 'part' }>): Say {
  const me = m.players.get(m.you);
  switch (hit.t) {
    case 'bean':
      return { tip: { title: beanName(m, hit.id), lines: [], keys: [['E', 'Nhấc lên']] }, cmd: { c: 'lift', who: hit.id } };
    case 'item':
      return aboutGoods(m, hit.id);
    case 'node': {
      const left = m.nodeLow.get(hit.node.id) ?? 24;
      return { tip: { title: MATS[hit.node.mat].name, lines: [left < 2 ? 'Cạn rồi, lát nữa sẽ mọc lại.' : `Còn ${left} phần`], keys: left < 2 ? [] : [['Giữ E', 'Lấy']] }, cmd: { c: 'mine', node: hit.node.id } };
    }
    case 'person':
      return { tip: { title: hit.person.name, lines: [hit.person.idle], keys: [['E', 'Nói chuyện']] }, cmd: null };
    case 'building':
      return hit.b.kind === 'scale' ? aboutScale(m, hit.at) : { tip: aboutPlace(m, hit), cmd: null };
    case 'ground':
      // A swimmer has water on every side: E still takes some, but no label about it stands in the view.
      if (hit.at.y < 0.7 || hit.water) return { tip: me?.swim ? null : { title: 'Nước biển', lines: ['Nguyên liệu làm muối, hydro, gói tự nóng.'], keys: [['Giữ E', 'Múc']] }, cmd: { c: 'scoop' } };
      if (me && eye.pitch < -0.42 && snowy(m, terrain, me.track.p)) return { tip: { title: 'Tuyết', lines: ['Lăn cho to dần, hoặc ném nhau.'], keys: [['E', 'Nắm tuyết']] }, cmd: { c: 'snow' } };
      return { tip: null, cmd: null };
  }
}
