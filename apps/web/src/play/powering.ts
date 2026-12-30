import type { Mirror } from '@starlight/net';
import { daylight, DIRS, hourAt, inField, rotate, v3, windOutlook, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { HIGH, signAt, type Aid, type Asked } from './bridge';
import type { Hold } from './carting';

/** Clear ground on top of the hill, between the shrine and the ring. */
const YARD = v3(24, 24, -64);

/** The order for power on the hill, step by step. */
export function powering(m: Mirror, { touch }: Asked, hold: Hold): Aid | null {
  const o = m.town?.orders.find((x) => x.id === 'wind');
  if (!o) return null;
  const mills: Vec[] = [];
  let panels = 0;
  let suns = 0;
  let astray = 0;
  let high = v3(0, -99, 0);
  for (const c of m.cons.values()) for (const p of c.parts) {
    if (p.kind !== 'turbine' && p.kind !== 'solar') continue;
    const at = partPose(c, p).p;
    if (!inField('wind', at)) {
      astray++;
      continue;
    }
    if (p.kind === 'turbine') mills.push(at);
    else {
      panels++;
      // Lying flat it has all of the light, on its edge none.
      suns += Math.max(0, rotate(c.bodies.get(p.g)!.q, DIRS[p.dir]).y);
    }
    if (at.y > high.y) high = at;
  }
  const now = o.now ?? 0;
  if (now >= o.total) return { line: [`Đủ ${now} W rồi. Giữ được tám giây liền là xong.`] };
  const stamp = hold.tool.t === 'stamp';
  if (stamp || !(mills.length + panels)) {
    const sign = signAt('Dựng tua-bin ở đây', YARD.x, YARD.y + HIGH, YARD.z);
    if (stamp) return { sign, foot: { ...YARD, plan: 'windmill' }, line: ['Nhìn xuống chỗ có nhãn vàng rồi ', touch ? 'chạm Dựng.' : 'bấm chuột trái.', ' Thiếu gì thì bấm ', ['M'], touch ? '.' : ' mua đủ.'] };
    return { sign, line: [astray ? 'Tua-bin phải ở trên đỉnh đồi mới tính. ' : 'Lên đỉnh Đồi Gió. ', 'Bấm ', ['B'], ', chọn Cột tua-bin rồi dựng ở chỗ có nhãn vàng. Muốn tự ráp thì dựng tua-bin gió hay pin mặt trời, chỗ nào trên đỉnh đồi cũng được.'] };
  }
  const sign = signAt(`${now}/${o.total} W`, high.x, high.y + HIGH, high.z);
  // Gusts come and go: what is enough most of the time needs patience, not another mast.
  const sun = 110 * suns * daylight(hourAt(m.time), m.sky);
  if (mills.length && windOutlook(mills, m.time, m.sky) + sun >= o.total) return { sign, line: [`Gió đang lặng nên mới được ${now} W. Đợi một lát, gió lên lại là đủ ${o.total} W.`] };
  const more = mills.length ? 'Lên cao hơn thì gió mạnh hơn: nối cột cho cao, hoặc dựng thêm tua-bin.' : 'Một tấm pin mặt trời chỉ được 110 W lúc nắng to, đêm thì tắt. Dựng thêm tua-bin gió.';
  return { sign, line: [`Mới được ${now} W, còn thiếu ${o.total - now} W. ${more}`] };
}
