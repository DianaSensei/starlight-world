import type { ConView, Mirror, PlayerView } from '@starlight/net';
import { CANAL, HARBOURS, isMachine, isPlank, kitOf, MATS, partDef, sells, v3, type Ashore, type MatId, type Part, type PartKind, type Terrain, type Vec } from '@starlight/sim';
import type { Tag } from '../ui/hud';
import { partPose } from '../view/machines';
import { BUILD_REACH } from './hands';
import { sagOf, Slowly } from './pull';

/** Words, and keys in brackets of their own. */
type Line = (string | [string])[];

/** The old bridge stood in the middle of the path, m. */
const PATH = 40;
/** So near a harbour somebody may like to hear of fishing, m. */
const QUAY = 15;
/** So high over a block its sign leaves it free to aim at, m. */
const HIGH = 1.1;
/** Whoever swims for so long is shown the way out, s, but nobody who has found it so often, or is this far out and has a boat to go back to, m. */
const SWIMS = 1.4;
const OFTEN = 4;
const OUT = 60;
/** A row of blocks from bank to bank takes so many. */
const ROW = 12;
/** For so long it says how to get the wood of a broken bridge back, s; without wood for another row until that is done. */
const FELL = 25;
/**
 * What stands at the canal: a foot on this bank and on the other one, the front of the deck that starts here, whether it has come across
 * and what it is part of, and how many blocks lie loose in there.
 */
interface Crossing {
  near?: Vec;
  far?: Vec;
  tip?: Vec;
  over: boolean;
  con?: ConView;
  loose: number;
}
const afloat = (c: ConView): boolean => {
  if (!c.live || !isPlank(c.parts)) return false;
  const { p } = partPose(c, c.parts[0]);
  return p.x > CANAL.x0 - 1 && p.x < CANAL.x1 + 1 && p.z > CANAL.z0 && p.z < CANAL.z1 && p.y < 3.4;
};
function crossing(m: Mirror): Crossing {
  const now: Crossing = { over: false, loose: 0 };
  for (const c of m.cons.values()) {
    if (!c.anchored) {
      if (afloat(c)) now.loose += c.parts.length;
      continue;
    }
    let here = false;
    let tip: Vec | undefined;
    for (const part of c.parts) {
      const { p } = partPose(c, part);
      if (p.x < CANAL.x0 - 9 || p.x > CANAL.x1 + 9) break;
      if (p.y < 1.8 || p.y > 5 || p.z < CANAL.z0 || p.z > CANAL.z1) continue;
      if (p.x > CANAL.x0 - 3 && p.x < CANAL.x0 + 1.2) (here = true), (now.near ??= p);
      if (p.x > CANAL.x1 - 1.2 && p.x < CANAL.x1 + 3) now.far ??= p;
      if (!tip || p.x > tip.x) tip = p;
    }
    if (here && tip && (!now.tip || tip.x > now.tip.x)) [now.tip, now.con] = [tip, c];
  }
  now.over = !!now.tip && now.tip.x > CANAL.x1 - 0.9;
  return now;
}

/** Most of them have a trackpad, where two fingers turn the view best. */
const MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
/** Short help for the first minutes, chosen by what the player has done so far. */
export class Coach {
  /** Places it points at, the order that can wait, so that nothing leads away from what is to be done first, and whether all of them can. */
  signs: Tag[] = [];
  later = '';
  alone = false;
  /** Metres walked. */
  moved = 0;
  /** Has been under an open lantern, over the canal while the bridge was asked for, at the wheel, and had a rope in its hands. */
  flew = false;
  bridged = false;
  drove = false;
  roped = false;
  private canal: Crossing = { over: false, loose: 0 };
  private lookAt = 0;
  /** When the bridge last stood, since when it has been lying in the canal, and what gives in on the one that stands, looked up once for each change to it. */
  private whole = -9;
  private fell = 0;
  /** It broke, so whoever has been over it needs to hear about it once more. */
  private again = false;
  private sag = new Slowly<Part | null>();
  /** Since when it swims and last stood on its feet, how often it has come out by the sign, and where that points. */
  private wet = 0;
  private stood = 0;
  private landed = 0;
  private shore?: ReturnType<Ashore['from']>;
  private shoreAt = 0;
  /** When each hint that goes away by itself was first said. */
  private readonly since = new Map<string, number>();

  constructor(private readonly keys: { readonly touch: boolean }, private readonly way: Ashore, private readonly terrain: Terrain) {}

  say(m: Mirror, bar: readonly (PartKind | null)[], time: number): Line | null {
    const line = this.words(m, bar, time);
    const me = m.players.get(m.you);
    this.alone = false;
    return (me && this.ashore(me, time)) ?? line;
  }
  /** Most coasts are walls that nobody climbs, and from the water one does not see where the beaches are. */
  private ashore(me: PlayerView, time: number): Line | null {
    const { p } = me.track;
    if (me.swim) {
      this.wet ||= time;
      this.stood = time;
    } else if (this.wet && !me.dive && time - this.stood > 1) {
      if (this.shore) this.landed++;
      this.wet = 0;
      this.shore = undefined;
    }
    if (!me.swim || time - this.wet < SWIMS || this.landed >= OFTEN) return null;
    if (time > this.shoreAt) {
      this.shoreAt = time + 0.3;
      this.shore = this.way.from(p);
    }
    if (!this.shore || this.shore.far > OUT) return null;
    const { at, far } = this.shore;
    this.alone = true;
    this.signs = [{ cls: 'goal', text: `Lên bờ ${far.toFixed(0)} m`, p: v3(at.x, at.y + 1.5, at.z), edge: true }];
    return ['Bơi theo nhãn Lên bờ: chỗ đó thoai thoải, đi bộ lên được. Vách cao thì không leo nổi.'];
  }
  /** Looks at the canal now and then. */
  private look(m: Mirror, time: number): void {
    this.lookAt = time + 0.4;
    const now = (this.canal = crossing(m));
    if (now.over) [this.whole, this.again] = [time, false];
    if (now.over || !now.loose) this.fell = 0;
    else if (!this.fell && time - this.whole < 2) {
      this.fell = time;
      this.again = true;
      this.since.delete('firm');
    }
  }
  /** Where the way across needs a pier, null for nowhere, undefined while that is not known. */
  private weak(): Vec | null | undefined {
    const { over, con } = this.canal;
    if (!over || !con) return undefined;
    const p = this.sag.ask(`${con.id}:${con.rev}`, () =>
      sagOf(this.terrain, con, (q) => {
        const { x } = partPose(con, q).p;
        return x > CANAL.x0 && x < CANAL.x1;
      }));
    return p && partPose(con, p).p;
  }
  private words(m: Mirror, bar: readonly (PartKind | null)[], time: number): Line | null {
    const t = m.town;
    this.signs = [];
    this.later = '';
    if (!t) return null;
    const { touch } = this.keys;
    const once = (id: string, s: number): boolean => time - (this.since.get(id) ?? this.since.set(id, time).get(id)!) < s;
    const has = (id: string): boolean => t.orders.some((o) => o.id === id);
    const me = m.players.get(m.you);
    if (t.sandbox) return null;
    if (this.moved < 6 && !t.done.length) return touch ? ['Ngón trái kéo để đi, kéo hết cỡ để chạy. Ngón phải kéo để nhìn, chụm hay xoè hai ngón để xa, gần.'] : [MAC ? 'Rê chuột hoặc vuốt hai ngón để nhìn, ' : 'Rê chuột để nhìn, ', ['W'], ' ', ['A'], ' ', ['S'], ' ', ['D'], ' để đi, ', ['Shift'], ' để chạy.'];
    if (!t.orders.length && !t.done.length) return touch ? ['Bác Mộc đứng cạnh bảng tin có việc cho bạn. Tới gần rồi chạm nút hiện ra.'] : ['Bác Mộc đứng cạnh bảng tin có việc cho bạn. Tới gần rồi bấm ', ['E'], '.'];
    if (has('first')) {
      const o = t.orders.find((x) => x.id === 'first')!;
      if (!me?.carry) {
        const up = o.done && (m.items.get(o.items[0])?.track.p.y ?? 0) > 7;
        return up ? ['Thùng còn lại nằm trên chòi gác phía bờ kênh. Leo thang lên lấy.'] : touch ? ['Đi theo nhãn xanh tới thùng gỗ, chạm nút Ôm để ôm lên.'] : ['Đi theo nhãn xanh tới thùng gỗ, bấm ', ['E'], ' để ôm lên.'];
      }
      if (me.track.p.y > 7.5) return touch ? ['Nhìn về vòng sáng, nhảy ra rồi giữ nút Nhảy để mở đèn lồng bay về.'] : ['Nhìn về vòng sáng, nhảy ra rồi giữ ', ['Space'], ' để mở đèn lồng bay về.'];
      return touch ? ['Mang tới vòng sáng cạnh bàn thợ rồi chạm Giao hàng.'] : ['Mang tới vòng sáng cạnh bàn thợ, bấm ', ['E'], ' để giao.'];
    }
    if (has('bridge')) {
      if (time > this.lookAt) this.look(m, time);
      const { near, far, tip, over } = this.canal;
      // What a crate has been carried over is good enough.
      const weak = t.orders.find((o) => o.id === 'bridge')!.done ? null : this.weak();
      const key = (k: PartKind): string => (bar.includes(k) ? `${bar.indexOf(k) + 1}` : 'Q');
      const been = this.bridged && !this.again;
      if ((!been && !over) || (over && weak !== null) || this.fell) this.later = 'bridge';
      const drag = touch ? 'giữ nút Đặt rồi kéo' : 'giữ chuột trái rồi kéo';
      const sign = (text: string, x: number, y: number, z: number): void => void (this.signs = [{ cls: 'goal', text, p: v3(x, y, z), edge: true }]);
      /** Too far off, a click would put the stone wherever the arm ends. */
      const reaches = (x: number, z: number): boolean => !me || Math.hypot(x - me.track.p.x, z - me.track.p.z) < BUILD_REACH - 0.4;
      if (weak) {
        sign('Chống móng ở đây', weak.x, weak.y + HIGH, weak.z);
        return ['Cầu còn yếu, ôm thùng ra giữa là gãy. Bấm ', [key('foundation')], ' cầm móng đá, ngắm vào mặt sàn chỗ có nhãn vàng để chống từ dưới lên.'];
      }
      if (this.fell && (time - this.fell < FELL || (t.bag.wood ?? 0) < ROW)) {
        if (tip) sign('Kéo lại từ đây', tip.x, tip.y + HIGH, tip.z);
        return ['Cầu gãy rồi, nhưng gỗ còn nguyên. ', ...(touch ? ['Chạm Dừng, chọn Hoàn tác'] : ['Bấm ', ['Z']] as Line), ' để lấy lại cả dãy, kéo lại rồi chống thêm móng ở giữa.'];
      }
      // Whoever swims over and starts there, or builds without a foot at all, needs no more words than the last ones.
      if (!been && !over && (!tip || tip.x < CANAL.x0 + 1.3)) {
        if (!near) {
          sign('Đặt móng ở đây', CANAL.x0 - 0.3, 3.5, PATH);
          if (!reaches(CANAL.x0, PATH)) return ['Kênh mất cầu rồi. Đi tới mép nước, chỗ có nhãn vàng.'];
          return ['Bấm ', [key('foundation')], ' cầm móng đá, nhìn xuống mép kênh chỗ có nhãn vàng rồi ', ...(touch ? ['chạm Đặt.'] : ['bấm chuột trái.'])];
        }
        if (!far) {
          if (!reaches(CANAL.x1 + 0.3, near.z)) {
            sign('Đứng sát mép kênh', CANAL.x0 - 0.8, 3.9, near.z);
            return ['Lại sát mép kênh đã, từ đây với chưa tới bờ bên kia.'];
          }
          sign('Móng bờ bên kia', CANAL.x1 + 0.3, 3.5, near.z);
          return ['Đặt thêm một móng ở mép bên kia, chỗ có nhãn vàng. Hai đầu có móng thì cầu mới vững.'];
        }
        const foot = me && me.track.p.x > (CANAL.x0 + CANAL.x1) / 2 ? far : near;
        sign('Kéo gỗ từ đây', foot.x, foot.y + HIGH, foot.z);
        return ['Bấm ', [key('wood')], ` cầm khối gỗ, ngắm cạnh móng, ${drag} sang bờ bên kia. Kéo chéo thì cầu rộng ra.`];
      }
      if (!been && !over && tip) {
        sign('Kéo tiếp từ đây', tip.x, tip.y + HIGH, tip.z);
        return ['Sàn chưa tới bờ. Ngắm đầu sàn, ', `${drag} cho chạm bờ bên kia.`];
      }
      return over && weak === null && !been && !me?.carry && once('firm', 30) ? ['Cầu vững rồi. Về ôm thùng hàng mang sang Chợ Đêm.'] : null;
    }
    if (t.done.includes('first') && !t.orders.length && !this.flew && t.level < 3 && once('fly', 18)) return touch ? ['Nhảy lên rồi giữ nút Nhảy để mở đèn lồng bay. Giữ Lăn để lăn xuống dốc.'] : ['Nhảy lên rồi giữ ', ['Space'], ' để mở đèn lồng bay. Giữ ', ['C'], ' để lăn xuống dốc.'];
    // Until the first cart has been driven, the next to ask for something is all there is to do.
    const ask = !t.orders.length && !t.done.includes('cart') && t.offers.find((o) => o.story);
    if (ask) return [`${ask.who} có việc cho bạn. Đi theo nhãn trắng tới gặp, hoặc bấm `, ['J'], ' mở sổ đơn.'];
    if (!t.orders.length && t.level >= 2 && !t.found.includes('sale') && (Object.keys(t.bag) as MatId[]).some((k) => sells(k) && MATS[k].kind === 'made' && k !== 'charcoal' && t.bag[k]! >= 4)) return ['Trong túi có món khách thích. Bấm ', ['Q'], ', đặt một Quầy hàng rồi bày lên bán.'];
    if (!t.orders.length && t.done.includes('cart') && !t.stats.briefs && once('brief', 20)) return ['Hôm nay có ba đề ráp máy, mỗi đề một luật riêng. Bấm ', ['J'], ', chọn Đề hôm nay.'];
    if (has('cart') && !this.drove) {
      const cars = [...m.cons.values()].filter((c) => !c.anchored && isMachine(c.parts));
      if (!cars.length) return ['Tự ráp xe: kéo một sàn gỗ, gắn bánh mô-tơ, ghế lái, pin. Hoặc bấm ', ['B'], ' lấy bản vẽ Xe thồ. Thiếu gì thì bấm ', ['M'], ' mua đủ.'];
      if (cars.every((c) => !c.live)) return ['Thẻ Khám máy cho biết xe còn thiếu gì. Đủ rồi thì bấm ', ['F'], ' thả cho chạy.'];
      return ['Xếp thùng lên xe rồi tới ghế lái bấm ', ['E'], '. Xe rộng 3,5 m, cầu hẹp hơn thì kéo thêm sàn bên cạnh.'];
    }
    const job = t.orders.find((o) => o.story && o.id !== 'bridge' && o.id !== 'cart' && !kitOf(o.id).every((k) => bar.includes(k) || partDef(k).level > t.level));
    if (job && once(job.id, 25)) return ['Bấm ', ['J'], ' rồi chọn Xếp vào ô nhanh để có sẵn linh kiện cho đơn này.'];
    if (!t.orders.length && t.done.includes('bridge') && !this.roped && !t.found.includes('zipline') && once('rope', 24)) return touch ? ['Chạm Dây thừng rồi buộc hai đầu vào đâu cũng được. Nối chòi gác xuống đất là có đường trượt.'] : ['Bấm ', ['U'], ' cầm dây thừng, buộc hai đầu vào đâu cũng được. Nối chòi gác xuống đất là có đường trượt.'];
    const by = me && HARBOURS.some((h) => Math.hypot(h.x - me.track.p.x, h.z - me.track.p.z) < QUAY);
    if (by && !me.rod && !t.orders.length && !Object.keys(t.book ?? {}).length && once('fish', 24)) return touch ? ['Đang đứng ở bến: chạm hình phao câu để lấy cần. Giữ Quăng câu lấy đà rồi thả, phao chìm hẳn thì giật.'] : ['Đang đứng ở bến: bấm ', ['I'], ' lấy cần câu. Giữ chuột trái lấy đà rồi thả, phao chìm hẳn thì giật.'];
    return null;
  }
}
