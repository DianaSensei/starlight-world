import type { MatId } from './materials';
import type { Vec } from './math';

/** Corners of a cage around the origin: a small square foot on each of the six sides, and the twelve crossings of its hoops. */
export function cage(r: number): Float32Array {
  const a = r * 1.08;
  const b = a * Math.SQRT1_2;
  const f = r * 0.27;
  const out: number[] = [];
  for (let i = 0; i < 3; i++) {
    const [j, k] = [(i + 1) % 3, (i + 2) % 3];
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        const p = [0, 0, 0];
        p[i] = s * b;
        p[j] = t * b;
        out.push(...p);
        for (const u of [-1, 1]) {
          const q = [0, 0, 0];
          q[i] = u * r;
          q[j] = s * f;
          q[k] = t * f;
          out.push(...q);
        }
      }
  }
  return new Float32Array(out);
}

/** Loose goods that can be carried, clamped, boxed and delivered. */
export interface CargoDef {
  name: string;
  kg: number;
  /** A cage is a ball of hoops: it comes to rest on them, where a smooth ball would roll on. */
  shape: 'box' | 'ball' | 'drum' | 'cage';
  /** Half size or radius, metres. */
  r: number;
  /** Starting temperature, °C; omitted when heat does not matter. */
  t0?: number;
  /** Heat capacity, J/K. */
  c?: number;
  /** Heat loss to the air, W/K. */
  ua?: number;
  /** Spoils above or below. */
  max?: number;
  min?: number;
  /** Blow that breaks it, N. */
  fragile?: number;
  /** How soon it stops turning, 1/s. */
  calm?: number;
  /** Lets water in, so it sinks. */
  open?: boolean;
  /** Water that its solid parts push away all the same, kg: it weighs that much less under water. */
  wet?: number;
  text: string;
}
export const CARGO = {
  crate: { name: 'Thùng gỗ', kg: 15, shape: 'box', r: 0.21, text: 'Hàng khô, chẳng sợ gì.' },
  heavy: { name: 'Thùng sắt', kg: 70, shape: 'box', r: 0.23, open: true, text: 'Quá nặng cho một đậu.' },
  pho: { name: 'Nồi phở', kg: 8, shape: 'drum', r: 0.21, t0: 95, c: 30400, ua: 5.5, min: 60, text: 'Phải còn từ 60 °C khi tới nơi.' },
  cream: { name: 'Thùng kem', kg: 8, shape: 'box', r: 0.2, t0: -18, c: 48000, ua: 4.5, max: -5, text: 'Phải lạnh hơn −5 °C khi tới nơi.' },
  eggs: { name: 'Giỏ trứng', kg: 5, shape: 'drum', r: 0.2, fragile: 1500, text: 'Va mạnh là vỡ.' },
  melon: { name: 'Dưa hấu', kg: 9, shape: 'ball', r: 0.22, fragile: 6500, text: 'Tròn nên lăn đi khắp nơi.' },
  boom: { name: 'Thùng pháo', kg: 10, shape: 'drum', r: 0.21, t0: 28, c: 9000, ua: 3, max: 120, fragile: 9000, text: 'Nóng quá hoặc va mạnh là nổ.' },
  core: { name: 'Lõi đèn', kg: 45, shape: 'cage', r: 0.24, open: true, text: 'Trái tim của Đèn Lớn. Nặng 45 kg.' },
  pack: { name: 'Thùng hàng bán', kg: 12, shape: 'box', r: 0.21, text: 'Đặt sát một quầy hàng là tự xếp lên quầy.' },
  star: { name: 'Sao rơi', kg: 22, shape: 'ball', r: 0.24, t0: 900, c: 24000, ua: 4, open: true, text: 'Nóng bỏng tay. Nhúng nước biển thì nguội nhanh.' },
  chest: { name: 'Hòm chìm', kg: 45, shape: 'box', r: 0.24, open: true, wet: 25, text: 'Dưới nước nhẹ, lên bờ nặng 45 kg. Để khô ráo là mở được.' },
  bell: { name: 'Chuông bão', kg: 60, shape: 'drum', r: 0.23, open: true, calm: 2.2, text: 'Đồng đúc đặc, một đậu kéo thẳng lên không nổi.' },
  snow: { name: 'Quả tuyết', kg: 4, shape: 'ball', r: 0.14, t0: -2, c: 8000, ua: 0, text: 'Lăn trên tuyết thì to dần. Ném trúng thì vỡ tung.' },
  hen: { name: 'Gà béo', kg: 2.5, shape: 'ball', r: 0.17, text: 'Nhát, thích gạo. Ôm nó mà nhảy thì rơi rất chậm.' },
  duck: { name: 'Vịt phao', kg: 2, shape: 'ball', r: 0.17, text: 'Nổi như phao và bơi giỏi.' },
  kite_ca: { name: 'Diều cá chép', kg: 0.5, shape: 'ball', r: 0.2, text: 'Nhẹ nhất, gió hiu hiu cũng bay. Đứt dây sớm nhất.' },
  kite_den: { name: 'Diều đèn', kg: 0.8, shape: 'ball', r: 0.2, text: 'Treo đèn nhỏ, đẹp nhất lúc trời tối.' },
  kite_sao: { name: 'Diều sáo', kg: 1.3, shape: 'ball', r: 0.2, text: 'To, nặng, cần gió lớn hay một người bạn. Lên cao thì sáo kêu.' },
  spool: { name: 'Cuộn dây diều', kg: 0.35, shape: 'drum', r: 0.12, text: 'Đầu kia của sợi dây là con diều.' },
  pig: { name: 'Heo đất', kg: 24, shape: 'ball', r: 0.26, text: 'Mũi rất thính. Cho ăn rồi dắt đi dạo, nó đào được hũ Xu.' },
} as const satisfies Record<string, CargoDef>;
export type CargoKind = keyof typeof CARGO;
export type CritterKind = 'hen' | 'duck' | 'pig';
export type KiteKind = 'kite_ca' | 'kite_den' | 'kite_sao';
export const isKite = (k: string): k is KiteKind => k.startsWith('kite_');
export const isCritter = (k: string): k is CritterKind => k === 'hen' || k === 'duck' || k === 'pig';
export const cargoDef = (k: CargoKind): CargoDef => CARGO[k];
/** Packed snow, kg/m³. */
export const SNOW_KG = 330;
interface Sized {
  kind: string;
  r?: number;
}
/** Radius and weight; snowballs come in all sizes. */
export const sizeOf = (i: Sized): number => i.r ?? CARGO[i.kind as CargoKind].r;
export const weightOf = (i: Sized): number => (i.r ? SNOW_KG * 4.18879 * i.r ** 3 : CARGO[i.kind as CargoKind].kg);

export interface Cargo {
  id: number;
  kind: CargoKind;
  /** Order this item belongs to; 0 for free goods. */
  order: number;
  temp: number;
  broken?: boolean;
  /** Water got in, so it no longer floats. */
  soaked?: boolean;
  /** What is inside a crate for a stall. */
  load?: { mat: MatId; n: number };
  /** Radius of a snowball, and whether it is the head of a snow bean. */
  r?: number;
  face?: boolean;
  /** Player carrying it. */
  held?: number;
  /** Who threw it, from where, and when. */
  flung?: { by: number; at: Vec; t: number };
  /** Clamp or icebox holding it. */
  fixed?: { c: number; p: number; box: boolean };
}
