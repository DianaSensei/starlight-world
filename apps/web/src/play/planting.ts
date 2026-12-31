import type { ConView, Mirror } from '@starlight/net';
import { v3, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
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
/** What stands this near to the middle of a ring, m, is in the way of a flag and of a machine that comes down beside it. */
const CLEAR = 2.6;
/** The part of an old machine that stands in the middle of a ring, a cart left behind most often. A flag would go on top of it. */
export function inTheWay(m: Mirror, ring: Vec): { con: ConView; at: Vec } | undefined {
  let best: { con: ConView; at: Vec } | undefined;
  for (const con of m.cons.values()) {
    if (con.parts.some((p) => p.kind === 'beacon' || p.kind === 'autopilot')) continue;
    for (const p of con.parts) {
      const { p: at } = partPose(con, p);
      if (flat(at, ring) < CLEAR && Math.abs(at.y - ring.y - 1) < 3 && (!best || flat(at, ring) < flat(best.at, ring))) best = { con, at };
    }
  }
  return best;
}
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
