import type { Mirror } from '@starlight/net';
import { DISHES, eaten, ENOUGH, LEAP, MATS, POND_OUT, pondNear, SKY, type MatId, type Vec } from '@starlight/sim';
import type { Say } from './things';

const names = (l: readonly MatId[]): string => l.map((k) => MATS[k].name.toLowerCase()).join(', ');

/** Beside a pond of the island in the clouds: the carp get the next dish out of the bag that they have not had today. */
export function ponding(m: Mirror, at: Vec, dir: Vec): Say | null {
  const { town } = m;
  const k = pondNear(at);
  if (!town || k === undefined) return null;
  const [dx, dz] = [SKY.x + (k ? POND_OUT : -POND_OUT) - at.x, SKY.z - at.z];
  const d = Math.hypot(dx, dz);
  if (d > 2 && dir.x * dx + dir.z * dz < 0.5 * d * Math.hypot(dir.x, dir.z)) return null;
  if (town.dragon !== undefined) {
    if (m.shown > town.dragon - LEAP) return { tip: { title: 'Ao cá chép', lines: ['Con cá vàng đi vắng rồi.'], keys: [] }, cmd: null };
    return { tip: { title: 'Cá chép no bụng rồi', lines: ['18 giờ 30 tối nay, nhìn thác nước bên bờ đông.'], keys: [] }, cmd: null };
  }
  const ate = eaten(town.carp, m.shown);
  const left = DISHES.filter((x) => !ate.includes(x));
  const next = left.find((x) => town.sandbox || (town.bag[x] ?? 0) > 0);
  const lines = [ate.length ? `Hôm nay đã ăn ${names(ate)}. Được ${ate.length}/${ENOUGH} món.` : `Chúng thích đổi món: ${ENOUGH} món khác nhau trong một ngày.`];
  if (next) return { tip: { title: 'Cho cá chép ăn', lines, keys: [['E', `Thả ${MATS[next].name.toLowerCase()}`]] }, cmd: { c: 'feed', item: 0, mat: next } };
  return { tip: { title: 'Cho cá chép ăn', lines: [...lines, `Mang thêm: ${names(left)}.`], keys: [], bad: 'Trong túi không có món lạ' }, cmd: null };
}
