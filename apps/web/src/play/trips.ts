import { DEPOTS, isWheel, v3, type Part, type PresetId, type Vec } from '@starlight/sim';
import type { Foot } from './bridge';

/** A story order that goes by machine: the drawing that suits it, where there is room for that, and the way it takes. */
export interface Trip {
  order: string;
  plan: PresetId;
  /** What the drawing is called, what people call such a machine, and what one needs to put one together by hand. */
  name: string;
  short: string;
  needs: string;
  /** Whether parts could make a machine for it at all. */
  could: (parts: readonly Part[]) => boolean;
  afloat: boolean;
  /** Goods go into the iceboxes of the machine, not onto its floor. */
  boxes: boolean;
  /** What a piece of the goods is called. */
  piece: string;
  yard: Foot;
  stock: Vec;
  /** Places the driver goes through, the ring last. The cart has a bridge to line up with instead. */
  road: readonly Vec[];
  /** So far before a place the sign goes on to the next one: a boat turns late, m. */
  past: number;
  drive: string;
  arrive: string;
}
const rolls = (parts: readonly Part[]): boolean => parts.filter((p) => isWheel(p.kind)).length >= 3;

export const TRIPS: readonly Trip[] = [
  {
    order: 'cart', plan: 'cart', name: 'Xe thồ', short: 'xe', needs: 'sàn gỗ, bánh mô-tơ, ghế lái và pin', could: rolls, afloat: false, boxes: false, piece: 'thùng',
    // Here a cart has room, not far from the goods and in line with the bridge.
    yard: v3(-70, 3, 39), stock: DEPOTS.home, road: [], past: 0, drive: '', arrive: 'Vào vòng sáng ở Chợ Đêm rồi dừng hẳn, cô Sen tự lấy hàng xuống.',
  },
  {
    order: 'pho', plan: 'hillvan', name: 'Xe leo dốc giữ nhiệt', short: 'xe', needs: 'sàn gỗ, sáu bánh mô-tơ, ghế lái, hai pin và thùng giữ nhiệt', could: (parts) => rolls(parts) && parts.some((p) => p.kind === 'icebox'), afloat: false, boxes: true, piece: 'nồi',
    yard: { ...v3(21, 3, 36), yaw: 1 }, stock: DEPOTS.market,
    // Left of the middle of the gate: the toy stall stands close to the other side.
    road: [v3(21, 3, 22), v3(21.4, 3, 12), v3(20.8, 3, -6), v3(20, 3, -20), v3(20.6, 3, -35), v3(22, 3, -47), v3(20.2, 24, -57.5)], past: 5,
    drive: 'Phở trong thùng giữ nhiệt nguội rất chậm, không cần vội. Giữ ga đều khi leo dốc.', arrive: 'Đỗ hẳn trong vòng sáng, khách tự dỡ hàng.',
  },
  {
    order: 'boat', plan: 'boat', name: 'Thuyền phao', short: 'thuyền', needs: 'sàn gỗ, phao hai bên, chân vịt chìm dưới nước, ghế lái và pin', could: (parts) => parts.some((p) => p.kind === 'float') && parts.some((p) => p.kind === 'prop' || p.kind === 'sail'), afloat: true, boxes: false, piece: 'món',
    // Alongside the quay, near enough to put the goods on it with dry feet.
    yard: { ...v3(52.2, 0, 49.2), yaw: 3, wet: true }, stock: DEPOTS.market,
    road: [v3(66, 0, 50), v3(88, 0, 67), v3(98, 0, 71), v3(104, 0, 71)], past: 11,
    drive: 'Quẹo sớm và êm, va mạnh là dưa vỡ.', arrive: 'Thuyền không có phanh: nhả ga từ sớm rồi trôi vào vòng sáng, người làng tự dỡ hàng.',
  },
];
/** The next place on the way: the first one ahead that is not under the wheels already. */
export function onward({ road, past }: Pick<Trip, 'road' | 'past'>, p: Vec): Vec | null {
  if (!road.length) return null;
  let at = 0;
  let least = Infinity;
  for (let i = 0; i + 1 < road.length; i++) {
    const [a, b] = [road[i], road[i + 1]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
    if (d < least) [least, at] = [d, t > 0 ? i + 1 : i];
  }
  while (at < road.length - 1 && Math.hypot(road[at].x - p.x, road[at].z - p.z) < past) at++;
  return road[at];
}
/** The way back to the goods that are still in store: the same road the other way round, then to where a machine can stand by them. */
export function homeward({ road, past, afloat, yard, stock }: Pick<Trip, 'road' | 'past' | 'afloat' | 'yard' | 'stock'>, p: Vec): { to: Vec; end: boolean } {
  const by = afloat ? yard : v3(stock.x + 5, stock.y, stock.z + 4);
  const far = (q: Vec): number => Math.hypot(q.x - by.x, q.z - by.z);
  const to = road.length && far(p) > far(road[0]) + past ? onward({ road: [...road].reverse(), past }, p) : null;
  return to ? { to, end: false } : { to: by, end: true };
}
