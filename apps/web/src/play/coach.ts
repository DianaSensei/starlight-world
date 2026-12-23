import type { Mirror } from '@starlight/net';
import { isMachine, kitOf, MATS, partDef, sells, type MatId, type PartKind } from '@starlight/sim';

/** Words, and keys in brackets of their own. */
type Line = (string | [string])[];

/** Short help for the first minutes, chosen by what the player has done so far. */
export class Coach {
  /** Metres walked. */
  moved = 0;
  /** Has been under an open lantern, over the canal while the bridge was asked for, at the wheel, and had a rope in its hands. */
  flew = false;
  bridged = false;
  drove = false;
  roped = false;
  /** When each hint that goes away by itself was first said. */
  private readonly since = new Map<string, number>();

  constructor(private readonly keys: { readonly touch: boolean }) {}

  say(m: Mirror, bar: readonly (PartKind | null)[], time: number): Line | null {
    const t = m.town;
    if (!t) return null;
    const { touch } = this.keys;
    const once = (id: string, s: number): boolean => time - (this.since.get(id) ?? this.since.set(id, time).get(id)!) < s;
    const has = (id: string): boolean => t.orders.some((o) => o.id === id);
    const me = m.players.get(m.you);
    if (t.sandbox) return null;
    if (this.moved < 6 && !t.done.length) return touch ? ['Ngón trái kéo để đi, kéo hết cỡ để chạy. Ngón phải kéo để nhìn.'] : ['Rê chuột để nhìn, ', ['W'], ' ', ['A'], ' ', ['S'], ' ', ['D'], ' để đi, ', ['Shift'], ' để chạy.'];
    if (!t.orders.length && !t.done.length) return touch ? ['Bác Mộc đứng cạnh bảng tin có việc cho bạn. Tới gần rồi chạm nút hiện ra.'] : ['Bác Mộc đứng cạnh bảng tin có việc cho bạn. Tới gần rồi bấm ', ['E'], '.'];
    if (has('first')) {
      const o = t.orders.find((x) => x.id === 'first')!;
      if (!me?.carry) return o.done && (m.items.get(o.items[0])?.track.p.y ?? 0) > 7 ? ['Thùng còn lại nằm trên chòi gác phía bờ kênh. Leo thang lên lấy.'] : null;
      if (me.track.p.y > 7.5) return touch ? ['Nhìn về vòng sáng, nhảy ra rồi giữ nút Nhảy để mở đèn lồng bay về.'] : ['Nhìn về vòng sáng, nhảy ra rồi giữ ', ['Space'], ' để mở đèn lồng bay về.'];
      return touch ? ['Mang tới vòng sáng cạnh bàn thợ rồi chạm Giao hàng.'] : ['Mang tới vòng sáng cạnh bàn thợ, bấm ', ['E'], ' để giao.'];
    }
    if (has('bridge')) {
      const n = t.stats.placed;
      const drag = touch ? 'giữ nút Đặt rồi kéo' : 'giữ chuột trái rồi kéo';
      if (n < 2) return ['Bấm ', ['1'], ` cầm móng đá, đặt ${n ? 'thêm một móng ở bờ bên kia' : 'một móng sát mép kênh'}. Nhìn vào khối đã đặt thì khối mới nối vào nó.`];
      if (n < 6) return ['Bấm ', ['2'], ` cầm khối gỗ, ngắm cạnh móng, ${drag} sang bờ bên kia. Kéo chéo thì cầu rộng ra.`];
      return this.bridged ? null : ['Cầu yếu thì cầm móng, ngắm vào giữa sàn để chống từ dưới lên.', ...(touch ? [] : [' ', ['Z'], ' hoàn tác, ', ['T'], ' soi mối nối.'] as Line)];
    }
    if (t.done.includes('first') && !t.orders.length && !this.flew && t.level < 3 && once('fly', 18)) return touch ? ['Nhảy lên rồi giữ nút Nhảy để mở đèn lồng bay. Giữ Lăn để lăn xuống dốc.'] : ['Nhảy lên rồi giữ ', ['Space'], ' để mở đèn lồng bay. Giữ ', ['C'], ' để lăn xuống dốc.'];
    if (t.done.includes('first') && !t.done.includes('bridge')) return ['Có đơn mới. Bấm ', ['J'], ' để mở sổ đơn.'];
    if (!t.orders.length && t.level >= 2 && !t.found.includes('sale') && (Object.keys(t.bag) as MatId[]).some((k) => sells(k) && MATS[k].kind === 'made' && k !== 'charcoal' && t.bag[k]! >= 4)) return ['Trong túi có món khách thích. Bấm ', ['Q'], ', đặt một Quầy hàng rồi bày lên bán.'];
    if (!t.orders.length && t.done.includes('bridge') && !t.stats.briefs && once('brief', 20)) return ['Hôm nay có ba đề ráp máy, mỗi đề một luật riêng. Bấm ', ['J'], ', chọn Đề hôm nay.'];
    if (has('cart') && !this.drove) {
      const cars = [...m.cons.values()].filter((c) => !c.anchored && isMachine(c.parts));
      if (!cars.length) return ['Tự ráp xe: kéo một sàn gỗ, gắn bánh mô-tơ, ghế lái, pin. Hoặc bấm ', ['B'], ' lấy bản vẽ Xe thồ. Thiếu gì thì bấm ', ['M'], ' mua đủ.'];
      if (cars.every((c) => !c.live)) return ['Thẻ Khám máy cho biết xe còn thiếu gì. Đủ rồi thì bấm ', ['F'], ' thả cho chạy.'];
      return ['Xếp thùng lên xe rồi tới ghế lái bấm ', ['E'], '. Xe rộng 3,5 m, cầu hẹp hơn thì kéo thêm sàn bên cạnh.'];
    }
    const job = t.orders.find((o) => o.story && o.id !== 'bridge' && o.id !== 'cart' && !kitOf(o.id).every((k) => bar.includes(k) || partDef(k).level > t.level));
    if (job && once(job.id, 25)) return ['Bấm ', ['J'], ' rồi chọn Xếp vào ô nhanh để có sẵn linh kiện cho đơn này.'];
    if (!t.orders.length && t.done.includes('bridge') && !this.roped && !t.found.includes('zipline') && once('rope', 24)) return touch ? ['Chạm Dây thừng rồi buộc hai đầu vào đâu cũng được. Nối chòi gác xuống đất là có đường trượt.'] : ['Bấm ', ['U'], ' cầm dây thừng, buộc hai đầu vào đâu cũng được. Nối chòi gác xuống đất là có đường trượt.'];
    return null;
  }
}
