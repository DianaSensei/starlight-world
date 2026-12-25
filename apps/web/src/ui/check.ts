import type { ConView } from '@starlight/net';
import { forecast, HILL, rimless, type Forecast, type PartKind, type Side } from '@starlight/sim';
import { el, fill, num, show } from './dom';

const LEANS: Record<Side, string> = { front: 'phía trước', back: 'phía sau', left: 'bên trái', right: 'bên phải' };
const DRIVES = new Set<PartKind>(['motor', 'fan', 'prop', 'rocket', 'sail']);
const kilos = (v: number): string => num(Math.floor(v / 5) * 5);

/** Floats or rolls, and nothing on board can move it. */
const idle = (f: Forecast, c: Pick<ConView, 'parts'>): boolean => (f.wheels > 0 || (f.floats ?? 0) > 0) && !c.parts.some((p) => DRIVES.has(p.kind));

/** What would go wrong, most important first, each with the way out. */
export function faults(f: Forecast, c: Pick<ConView, 'parts'>): string[] {
  const out: string[] = [];
  const has = (k: string): boolean => c.parts.some((p) => p.kind === k);
  const works = has('motor') || has('fan') || has('prop');
  // A raft or a cart without any drive is fine to push, but it will not go anywhere by itself.
  if (idle(f, c)) out.push(f.floats !== undefined && !f.wheels ? 'Chưa có gì đẩy, dựng buồm hoặc gắn chân vịt chìm dưới nước' : 'Chưa có gì đẩy, gắn bánh mô-tơ');
  if (!f.driver && (works || f.wheels > 0 || has('rudder'))) out.push('Chưa có ghế lái');
  if (works && f.served <= 0) out.push('Chưa có điện, gắn thêm pin');
  else if (works && f.served < 0.95) out.push(`Điện chỉ đủ ${Math.round(f.served * 100)}% sức, thêm pin`);
  if (f.driver && f.loose) out.push(`${f.loose} món chưa nối dây với ghế lái`);
  if (has('sail') && f.driver && !f.wheels && !works && !has('rudder')) out.push('Chưa có bánh lái ở đuôi, thuyền sẽ không quay được');
  if (f.sideways) out.push('Ghế quay ngang nên không chạy tới được, tháo ra xoay lại');
  if (f.wheels > 0 && f.wheels < 3) out.push('Chưa đủ bánh để đứng vững');
  else if (f.tips) out.push(f.wheels ? `Nặng về ${LEANS[f.tips]}, sẽ đổ` : `Nặng về ${LEANS[f.tips]}, thuyền sẽ nghiêng`);
  if (f.drags) out.push('Có chỗ thấp hơn bánh, sẽ lê dưới đất');
  if (f.floats !== undefined && f.floats < 0) out.push(`Nặng hơn sức nổi ${kilos(5 - f.floats)} kg, thêm phao`);
  if (f.lifts !== undefined && f.lifts < 0 && !f.wheels) out.push(`Thiếu sức nâng ${kilos(5 - f.lifts)} kg`);
  if (f.tumbles && !f.wheels) out.push('Chưa có con quay, bay lên là lật');
  return out;
}
/** What it can do as it stands. */
export function skills(f: Forecast, c: Pick<ConView, 'parts'>): string[] {
  const out: string[] = [];
  if (f.wheels && f.driven && !f.tips && !f.drags && !f.sideways && f.served > 0) {
    out.push(`Leo dốc tới ${Math.round(f.climb)}°`);
    out.push(f.carry > 0 ? `Lên Đồi Gió chở thêm được ${kilos(f.carry)} kg` : `Chưa lên nổi Đồi Gió, dốc ${Math.round((Math.atan(HILL) * 180) / Math.PI)}°`);
  }
  if (f.floats !== undefined && f.floats > 0) out.push(`Trên nước chở thêm được ${kilos(f.floats)} kg`);
  if (f.lifts !== undefined && f.lifts > 0) out.push(`Bay chở thêm được ${kilos(f.lifts)} kg`);
  if (c.parts.some((p) => p.kind === 'sail')) out.push('Có gió là chạy, không tốn điện');
  if (f.minutes >= 1) out.push(`Hết ga chạy được ${Math.round(f.minutes)} phút`);
  return out;
}

/** Card beside a machine in the making: what is still missing, and what physics says it will do. */
export class CheckCard {
  readonly root = el('div.check', { hidden: true });
  private key = '';

  /** `goods`: somebody waits for goods, so what they stand on matters. */
  frame(c: ConView | null, goods: boolean): void {
    show(this.root, !!c);
    if (!c) return;
    const key = `${c.id}:${c.live}:${c.rev}:${Math.round(c.stored / 20)}:${goods}`;
    if (key === this.key) return;
    this.key = key;
    const f = forecast(c);
    if (!f) return show(this.root, false);
    const bad = faults(f, c);
    fill(this.root,
      el('div.line', el('b', c.name ?? 'Khám máy'), el('span.num', `${num(Math.round(f.kg))} kg`)),
      ...bad.slice(0, 3).map((t) => el('div.no', t)),
      goods && f.driver && rimless(c.parts) && el('div.no', 'Sàn trống mép, chạy là hàng trượt xuống: dựng thành quanh sàn'),
      ...skills(f, c).map((t) => el('div.can', t)),
      !bad.length && !c.live && el('div.yes', 'Sẵn sàng chạy', el('span.desk', ', bấm F')));
  }
}
