import type { Mirror } from '@starlight/net';
import { daylight, hourAt, v3, ZONES } from '@starlight/sim';
import { partPose } from '../view/machines';
import { HIGH, signAt, type Aid, type Asked } from './bridge';
import type { Hold } from './carting';

/** Room for a row of lamps on the square, and the bench where one can wait for the night. */
const YARD = v3(6, 3, 43);
const BENCH = v3(-66, 3, 23);
/** Lamps count this far around the square, m. */
const ROUND = 34;

/** The order for street lamps that know the time, step by step. */
export function lighting(m: Mirror, asked: Asked, hold: Hold): Aid | null {
  const o = m.town?.orders.find((x) => x.id === 'lamps');
  if (!o) return null;
  const { touch } = asked;
  const z = ZONES[o.to];
  let wired = 0;
  let bare: { x: number; y: number; z: number } | null = null;
  for (const c of m.cons.values()) for (const p of c.parts) {
    if (p.kind !== 'lamp') continue;
    const at = partPose(c, p).p;
    if (Math.hypot(at.x - z.x - 14, at.z - z.z) > ROUND) continue;
    if (c.wires.some((w) => w.b === p.id)) wired++;
    // The lamps of a cart that stands on the square are not meant.
    else if (c.parts.some((x) => x.kind === 'lightsensor')) bare ??= at;
  }
  if (wired < o.total) {
    const sign = signAt('Dựng đèn ở đây', YARD.x, YARD.y + HIGH, YARD.z);
    if (hold.tool.t === 'stamp') return { sign, foot: { ...YARD, plan: 'lights' }, line: ['Nhìn xuống chỗ có nhãn vàng rồi ', touch ? 'chạm Dựng.' : 'bấm chuột trái.', ' Thiếu gì thì bấm ', ['M'], touch ? '.' : ' mua đủ.'] };
    if (wired || bare) return { ...(bare && { sign: signAt('Đèn này chưa nối dây', bare.x, bare.y + HIGH, bare.z) }), line: [`Mới có ${wired}/${o.total} đèn nối với mắt sáng. Bấm `, ['X'], ', chọn mắt sáng rồi chọn từng đèn.'] };
    return { sign, line: ['Bấm ', ['B'], ', chọn Hàng đèn tự sáng rồi dựng ở chỗ có nhãn vàng. Muốn tự ráp thì cần mắt sáng, năm đèn lồng và pin, nối dây từ mắt sáng tới từng đèn.'] };
  }
  const light = daylight(hourAt(m.time), m.sky);
  const on = o.now ?? 0;
  if (!o.night && light < 0.1 && on < o.total) return { line: [`Trời tối mà mới sáng ${on}/${o.total} đèn. Bấm `, ['T'], ' soi điện: thiếu pin, hay đèn chưa nối với mắt sáng.'] };
  if (o.night && !o.day && light > 0.16 && on > 0) return { line: [`Trời sáng rồi mà còn ${on} đèn chưa tắt. Nối đèn vào mắt sáng thay cho công tắc.`] };
  const to = o.night ? 'sáng' : 'tối';
  return { sign: signAt('Ghế chờ trời ' + to, BENCH.x, BENCH.y + 1.6, BENCH.z), line: [o.night ? 'Đèn đã tự sáng. Giờ xem trời sáng có tự tắt không. ' : 'Đủ đèn rồi. Giờ xem trời tối có tự sáng không. ', `Chờ, hoặc tới ghế đá ở Bến Xưởng bấm `, ['E'], ` rồi chọn Tới ${o.night ? 'sáng' : 'đêm'}.`] };
}
