import type { ConView, Mirror, RopeRow } from '@starlight/net';
import { dist, FALLEN, v3, ZONES, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { HIGH, signAt, type Aid, type Asked } from './bridge';
import type { Hold } from './carting';
import { friends, sitter } from './friends';
import { hoists, looseEnd } from './rope';

/** Only from here does the arm of the mast reach in under the roof of the lookout: a metre beside it the bell hangs outside. */
const SPOT = v3(-48.25, 3, 30.75);
const FOOT = { ...SPOT, plan: 'mast', exact: true } as const;
const NEAR = 7;

/** A winch with a seat, close enough to where the bell lies. */
function mastBy(m: Mirror, at: Vec): ConView | null {
  for (const c of m.cons.values()) {
    if (!c.anchored) continue;
    const seat = c.parts.find((p) => p.kind === 'seat');
    if (!seat || !c.parts.some((p) => p.kind === 'winch')) continue;
    const { p } = partPose(c, seat);
    if (Math.hypot(p.x - at.x, p.z - at.z) < NEAR) return c;
  }
  return null;
}

/** The bell so close under the wheel at the end of the arm is as high as it goes, m. */
const TOP = 0.8;
/** It has been wound all the way up and still hangs outside: the mast stands in the wrong place. */
function outside(mast: ConView, { x, y, z }: Vec): boolean {
  const { lookout } = ZONES;
  return Math.hypot(x - lookout.x, z - lookout.z) > lookout.r && mast.parts.some((p) => p.kind === 'pulley' && dist(partPose(mast, p).p, v3(x, y, z)) < TOP);
}

/** The order for the bell that fell off the lookout, step by step: a mast with a winch, its hook on the bell, and up. */
export function hoisting(m: Mirror, terrain: Terrain, { touch }: Asked, hold: Hold): Aid | null {
  const o = m.town?.orders.find((x) => x.id === 'bell');
  if (!o) return null;
  const bell = m.items.get(o.items[0] ?? 0);
  if (!bell || Math.hypot(bell.track.p.x - FALLEN.x, bell.track.p.z - FALLEN.z) > 60 || bell.track.p.y < 1) return { line: ['Quả chuông đi đâu mất rồi. Bấm ', ['J'], ' mở sổ đơn, chọn Gọi lại hàng.'] };
  const { p } = bell.track;
  const on = signAt('Quả chuông', p.x, p.y + 0.9, p.z);
  const you = m.players.get(m.you);
  if (you?.lifting) return { sign: signAt('Lên cầu thang', -46.5, 4.4, 33.4), line: ['Cùng khiêng lên cầu thang, đặt chuông xuống sàn chòi là xong.'] };
  const mast = mastBy(m, SPOT);
  if (!mast) {
    const sign = signAt('Dựng cột tời ở đây', SPOT.x, SPOT.y + HIGH, SPOT.z);
    if (hold.tool.t === 'stamp') return { sign, foot: FOOT, line: ['Nhìn vào nhãn vàng dưới chân chòi rồi ', touch ? 'chạm Dựng.' : 'bấm chuột trái.', ' Thiếu gì thì bấm ', ['M'], touch ? '.' : ' mua đủ.'] };
    return { sign, foot: FOOT, line: ['Chuông nặng 60 kg. Bấm ', ['B'], ', chọn Cột tời rồi dựng ở chỗ có nhãn vàng.', m.players.size > 1 ? ' Có bạn thì hai đậu cùng khiêng lên cầu thang cũng được.' : ''] };
  }
  const rope = [...m.ropes.values()].find((r): r is RopeRow => hoists(m, r) && [r.a, r.b].some((e) => e?.k === 'part' && e.c === mast.id));
  if (!rope) return { sign: on, line: ['Cột tời chưa có dây. Bấm ', ['U'], ' lấy dây thừng, buộc từ tời, luồn qua ròng rọc rồi móc vào chuông.'] };
  const tied = [rope.a, rope.b].some((e) => e?.k === 'item' && e.id === bell.id);
  if (tied) {
    if (outside(mast, p)) return { line: ['Cột tời đứng lệch nên chuông treo ngoài mái. ', ...(hold.ride ? ['Xuống ghế, '] : ['Đứng cạnh cột, ']), 'bấm ', ['B'], ', chọn Của bạn, Tháo cả máy, rồi dựng lại đúng nhãn vàng.'] };
    if (hold.ride?.id === mast.id) return { line: [touch ? 'Giữ nút Cuốn' : 'Giữ ', ...(touch ? [] : [['Space']]), ' để cuốn dây. Lên tới dưới mái là chuông vào chỗ.'] as Aid['line'] };
    const seat = partPose(mast, mast.parts.find((x) => x.kind === 'seat')!).p;
    const friend = sitter(m, seat);
    if (friend) return { line: [`${friend.name} đang cuốn dây. Đứng xa ra một chút mà nhìn chuông lên.`] };
    return { sign: signAt('Lên ghế này', seat.x, seat.y + 1.2, seat.z), line: ['Móc chắc rồi. Tới ghế bên cột tời, bấm ', ['E'], ' ngồi lên.'] };
  }
  if (you?.rope === rope.id) return { sign: signAt('Móc vào chuông', p.x, p.y + 0.9, p.z), line: ['Nhìn vào quả chuông rồi ', touch ? 'chạm nút Móc.' : 'bấm chuột trái để móc.'] };
  const holds = friends(m).find((x) => x.rope === rope.id);
  if (holds) return { line: [`${holds.name} đang cầm móc tới chuông.`] };
  const end = looseEnd(m, rope, terrain);
  return { ...(end && { sign: signAt('Cầm móc này', end.x, end.y + 0.5, end.z) }), line: ['Tới móc cẩu đang thả xuống, bấm ', ['E'], ' để cầm.'] };
}
