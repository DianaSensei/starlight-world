import type { Mirror } from '@starlight/net';
import { v3, type Vec } from '@starlight/sim';
import { HIGH, signAt, take, type Aid, type Asked, type Line } from './bridge';
import type { Hold } from './carting';
import type { Flag } from './flags';

/** A flag this near to the middle of a ring brings the machine down inside it, m. */
const FLAGGED = 1.3;
/** Nobody aims at the ground from farther away than that, m. */
const AIMS = 9;
export const flat = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.z - b.z);

interface Ring extends Vec {
  r: number;
}
/** The flag that stands in the middle of a ring. */
export const flagIn = (flags: readonly Flag[], ring: Ring): Flag | undefined => flags.find((f) => flat(f.at, ring) < FLAGGED && Math.abs(f.at.y - ring.y) < 4);
/** The key that turns a flag or a pilot to another channel. */
export const tune = (touch: boolean): Line => (touch ? ['chạm nút Kênh'] : ['bấm ', ['G']]);

/** A flag in the middle of a ring, for machines that find their way there alone. */
export function planting(m: Mirror, ring: Ring, flags: readonly Flag[], asked: Asked, hold: Hold): Aid {
  if (hold.ride) return { line: ['Hạ xong rồi. Bấm ', ['E'], ' xuống máy, đi bộ tới vòng sáng cắm cờ hiệu.'] };
  const sign = signAt('Cắm cờ hiệu ở đây', ring.x, ring.y + HIGH, ring.z);
  const off = flags.some((f) => flat(f.at, ring) < ring.r + 3 && Math.abs(f.at.y - ring.y) < 4) ? 'Cờ hiệu cắm lệch rồi, máy sẽ đáp ra ngoài. ' : '';
  if (flat(asked.me!, ring) > AIMS) return { sign, line: [off || 'Máy sẽ tự bay tới chỗ có cờ hiệu. ', 'Đi tới vòng sáng, chỗ có nhãn vàng.'] };
  const short = m.town && !m.town.sandbox && !(m.town.bag.chip && m.town.bag.bamboo) ? [' Thiếu gì thì bấm ', ['M'], ' mua.'] as Line : [];
  return { sign, foot: { ...v3(ring.x, ring.y, ring.z), part: 'beacon' }, line: [off, ...take(asked, 'beacon'), 'Nhìn xuống giữa vòng sáng rồi ', asked.touch ? 'chạm Đặt.' : 'bấm chuột trái.', ...short] };
}
