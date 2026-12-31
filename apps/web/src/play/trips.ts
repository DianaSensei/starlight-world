import { DEPOTS, isWheel, laneOf, SKY, v3, ZONES, type Part, type PresetId, type Vec } from '@starlight/sim';
import type { Foot } from './bridge';
import { skyward, type Aloft } from './soar';

/** A story order that goes by machine: the drawing that suits it, where there is room for that, and the way it takes. */
export interface Trip {
  order: string;
  plan: PresetId;
  /** What the drawing is called, what people call such a machine, and what one needs to put one together by hand. */
  name: string;
  short: string;
  needs: string;
  /** A cheaper way to such a machine, for whoever has something like it already. */
  or?: string;
  /** Whether parts could make a machine for it at all, with so many pieces of the goods on it as they are. */
  could: (parts: readonly Part[], load: number) => boolean;
  afloat: boolean;
  /** Goods lie on its floor, in its iceboxes, or in its clamps, which take what they are driven at. */
  holds: 'floor' | 'box' | 'clamp';
  /** What a piece of the goods is called, and what an icebox keeps it. */
  piece: string;
  keeps?: string;
  /** What to know before the first piece is lifted out of the store. */
  beware?: string;
  yard: Foot;
  /** Where else there is room for the drawing, when another machine stands in the yard. */
  spare?: Foot;
  stock: Vec;
  /** Where a machine that comes back for more turns off to the store. Without it that is right beside the goods. */
  back?: Vec;
  /** Places the driver goes through, the ring last. Whatever goes over the canal has a bridge to line up with instead, so many rows wide. */
  road: readonly Vec[];
  rows: number;
  /** So far before a place the sign goes on to the next one: a boat turns late, m. */
  past: number;
  drive: string;
  arrive: string;
  /** It goes there through the air. */
  aloft?: Aloft;
  /** It goes alone, with nobody in it. */
  pilot?: true;
  /** A machine without goods that is further away than that, or far above or below, is not meant, m. */
  near?: number;
}
const rolls = (parts: readonly Part[]): boolean => parts.filter((p) => isWheel(p.kind)).length >= 3;
export const swims = (parts: readonly Part[]): boolean => parts.some((p) => p.kind === 'float') && parts.some((p) => p.kind === 'prop' || p.kind === 'sail');
const some = (parts: readonly Part[], kind: Part['kind']): boolean => parts.some((p) => p.kind === kind);
/** Alongside the quay of the market, near enough to put the goods on a boat with dry feet. */
const QUAY: Foot = { ...v3(52.2, 0, 49.2), yaw: 3, wet: true };
const QUAY_TOO: Foot = { ...v3(52.2, 0, 54.7), yaw: 3, wet: true };

export const TRIPS: readonly Trip[] = [
  {
    order: 'cart', plan: 'cart', name: 'Xe thồ', short: 'xe', needs: 'sàn gỗ, bánh mô-tơ, ghế lái và pin', could: rolls, afloat: false, holds: 'floor', piece: 'thùng',
    // Here a cart has room, not far from the goods and in line with the bridge.
    yard: v3(-70, 3, 39), stock: DEPOTS.home, road: [], rows: 8, past: 0, drive: '', arrive: 'Vào vòng sáng ở Chợ Đêm rồi dừng hẳn, cô Sen tự lấy hàng xuống.',
  },
  {
    order: 'pho', plan: 'hillvan', name: 'Xe leo dốc giữ nhiệt', short: 'xe', needs: 'sàn gỗ, sáu bánh mô-tơ, ghế lái, hai pin và thùng giữ nhiệt', could: (parts) => rolls(parts) && some(parts, 'icebox'), afloat: false, holds: 'box', piece: 'nồi', keeps: 'cho nóng',
    yard: { ...v3(21, 3, 36), yaw: 1 }, stock: DEPOTS.market,
    // Left of the middle of the gate: the toy stall stands close to the other side.
    road: [v3(21, 3, 22), v3(21.4, 3, 12), v3(20.8, 3, -6), v3(20, 3, -20), v3(20.6, 3, -35), v3(22, 3, -47), v3(20.2, 24, -57.5)], rows: 0, past: 5,
    drive: 'Phở trong thùng giữ nhiệt nguội rất chậm, không cần vội. Giữ ga đều khi leo dốc.', arrive: 'Đỗ hẳn trong vòng sáng, khách tự dỡ hàng.',
  },
  {
    order: 'boat', plan: 'boat', name: 'Thuyền phao', short: 'thuyền', needs: 'sàn gỗ, phao hai bên, chân vịt chìm dưới nước, ghế lái và pin', could: swims, afloat: true, holds: 'floor', piece: 'món',
    yard: QUAY, spare: QUAY_TOO, stock: DEPOTS.market,
    road: laneOf('village').road, rows: 0, past: 11,
    drive: 'Đi theo phao đèn vàng. Quẹo sớm và êm, va mạnh là dưa vỡ.', arrive: 'Thuyền không có phanh: nhả ga từ sớm rồi trôi vào vòng sáng, người làng tự dỡ hàng.',
  },
  {
    order: 'heavy', plan: 'tug', name: 'Xe kẹp', short: 'xe', needs: 'xe có hai tay kẹp ở đầu', could: (parts, load) => rolls(parts) && (load > 0 || some(parts, 'clamp')), afloat: false, holds: 'clamp', piece: 'thùng sắt',
    // In line with the two of them: whoever just goes ahead has both.
    yard: { ...v3(-77.5, 3, 22), yaw: 3, exact: true }, stock: DEPOTS.home, back: v3(-68, 3, 39), road: [], rows: 6, past: 0, drive: '', arrive: 'Vào vòng sáng ở Chợ Đêm rồi dừng hẳn, người ở chợ tự dỡ hàng.',
  },
  {
    order: 'cream', plan: 'coldboat', name: 'Thuyền lạnh', short: 'thuyền', needs: 'thuyền có thùng giữ nhiệt và máy lạnh', or: 'Gắn thùng giữ nhiệt và máy lạnh lên thuyền cũ cũng được. ',
    could: (parts) => swims(parts) && some(parts, 'icebox'), afloat: true, holds: 'box', piece: 'thùng kem', keeps: 'cho lạnh', beware: 'Kem để ngoài trời chừng một phút là chảy.',
    yard: QUAY, spare: QUAY_TOO, stock: DEPOTS.market,
    road: laneOf('forge').road, rows: 0, past: 11,
    drive: 'Đi theo phao đèn đỏ. Kem trong thùng có máy lạnh thì không cần vội.', arrive: 'Thuyền không có phanh: nhả ga từ sớm rồi trôi vào vòng sáng, thợ lò tự dỡ hàng.',
  },
  {
    order: 'eggs', plan: 'drone', name: 'Máy bay 8 quạt', short: 'máy bay', needs: 'tám quạt đẩy quay lên trời, con quay, ghế lái, pin và thùng giữ nhiệt',
    could: (parts) => some(parts, 'fan') && some(parts, 'gyro') && some(parts, 'icebox'), afloat: false, holds: 'box', piece: 'giỏ trứng', keeps: 'cho khỏi văng, khỏi vỡ',
    yard: v3(26.75, 24, -60.75), spare: v3(17, 24, -60), stock: DEPOTS.hill, road: [], rows: 0, past: 0,
    drive: '', arrive: 'Đáp trong vòng sáng rồi. Buông tay, sư thầy tự dỡ trứng xuống.', aloft: skyward(ZONES.sky, SKY),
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
export function homeward({ road, past, afloat, yard, stock, back }: Pick<Trip, 'road' | 'past' | 'afloat' | 'yard' | 'stock' | 'back'>, p: Vec): { to: Vec; end: boolean } {
  const by = afloat ? yard : back ?? v3(stock.x + 5, stock.y, stock.z + 4);
  const far = (q: Vec): number => Math.hypot(q.x - by.x, q.z - by.z);
  const to = road.length && far(p) > far(road[0]) + past ? onward({ road: [...road].reverse(), past }, p) : null;
  return to ? { to, end: false } : { to: by, end: true };
}
