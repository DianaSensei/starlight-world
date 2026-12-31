import type { Mirror, PlayerView } from '@starlight/net';
import { CANAL, HARBOURS, kitOf, MATS, partDef, sells, v3, type Ashore, type MatId, type Part, type PartKind, type Terrain, type Vec } from '@starlight/sim';
import type { Tag } from '../ui/hud';
import { partPose } from '../view/machines';
import { AUTO_LEVEL, Automating } from './automating';
import { crossing, HIGH, ROW, signAt, span, take, type Aid, type Asked, type Board, type Crossing, type Foot, type Knob, type Lead, type Line } from './bridge';
import { Carting, type Hold } from './carting';
import { dealing, learnt, rested, unshared } from './dealing';
import { Ghosting } from './ghosting';
import { hoisting } from './hoisting';
import { Lifting } from './lifting';
import { lighting } from './lighting';
import { powering } from './powering';
import { TRIPS } from './trips';
import { sagOf, Slowly } from './pull';

/** So near a harbour somebody may like to hear of fishing, m. */
const QUAY = 15;
/** Whoever swims for so long is shown the way out, s, but nobody who has found it so often, or is this far out and has a boat to go back to, m. */
const SWIMS = 1.4;
const OFTEN = 4;
const OUT = 60;
/** For so long it says how to get the wood of a broken bridge back, s; without wood for another row until that is done. */
const FELL = 25;
/** Most of them have a trackpad, where two fingers turn the view best. */
const MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
/** Short help for the first minutes, chosen by what the player has done so far. */
/** Whether that is said to somebody whose hands have to be empty. */
const grips = (line: Line): boolean => line.some((p) => (typeof p === 'string' ? /[Cc]hạm (nút )?(Ôm|Giao|Nấu ăn|Chọn món|Kênh|Thả cho chạy)/.test(p) : p[0] === 'E'));

export class Coach {
  /** Places it points at, the order that can wait, so that nothing leads away from what is to be done first, and whether all of them can. */
  signs: Tag[] = [];
  /** The pull it asks for: rough aim is enough for that one. */
  lead: Lead | null = null;
  /** Where it wants a foundation, or a drawing, on the ground. */
  foot: Foot | null = null;
  /** The loaded cart it asks to be driven. */
  board: Board | null = null;
  /** The part that is to be turned to another channel. */
  knob: Knob | null = null;
  later = '';
  alone = false;
  /** Metres walked. */
  moved = 0;
  /** Has been under an open lantern, over the canal while the bridge was asked for, and had a rope in its hands. */
  flew = false;
  bridged = false;
  roped = false;
  private canal: Crossing = { over: false, loose: 0 };
  private lookAt = 0;
  /** When the bridge last stood, since when it has been lying in the canal, and what gives in on the one that stands, looked up once for each change to it. */
  private whole = -9;
  private fell = 0;
  /** It broke, so whoever has been over it needs to hear about it once more. */
  private again = false;
  private sag = new Slowly<Part | null>();
  private readonly auto: Automating;
  private readonly trips: readonly (readonly [string, Carting | Ghosting | Lifting])[];
  /** Since when it swims and last stood on its feet, how often it has come out by the sign, and where that points. */
  private wet = 0;
  private stood = 0;
  private landed = 0;
  private shore?: ReturnType<Ashore['from']>;
  private shoreAt = 0;
  /** When each hint that goes away by itself was first said. */
  private readonly since = new Map<string, number>();

  constructor(private readonly keys: { readonly touch: boolean }, private readonly way: Ashore, private readonly terrain: Terrain) {
    this.auto = new Automating(terrain);
    this.trips = [...TRIPS.map((t) => [t.order, new Carting(terrain, t)] as const), ['ghost', new Ghosting(terrain)], ['great', new Lifting(terrain)]];
  }

  say(m: Mirror, bar: readonly (PartKind | null)[], time: number, hold: Hold = { tool: { t: 'none' }, pulls: false }): Line | null {
    const line = this.words(m, bar, time, hold);
    const me = m.players.get(m.you);
    this.alone = false;
    return (me && this.ashore(me, time)) ?? (line && this.keys.touch && hold.tool.t === 'part' && grips(line) ? ['Tay còn cầm linh kiện. Chạm ô đang sáng ở thanh dưới để cất đi đã.'] : line);
  }
  /** Most coasts are walls that nobody climbs, and from the water one does not see where the beaches are. */
  private ashore(me: PlayerView, time: number): Line | null {
    const { p } = me.track;
    const swims = me.swim && !me.seated;
    if (swims) {
      this.wet ||= time;
      this.stood = time;
    } else if (this.wet && !me.dive && time - this.stood > 1) {
      if (this.shore) this.landed++;
      this.wet = 0;
      this.shore = undefined;
    }
    if (!swims || time - this.wet < SWIMS || this.landed >= OFTEN) return null;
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
  private customer(m: Mirror, asked: Asked, hold: Hold, time: number, once: (id: string, s: number) => boolean): Line | null {
    if (unshared(m) && once('jobs', 24)) return ['Đông người thì chia khâu cho nhanh. Bấm ', ['J'], ', chọn Khách quen, rồi mỗi người nhận Làm hàng hoặc Chở hàng.'];
    const aid = dealing(m, asked, hold) ?? this.auto.next(m, time, asked, hold);
    if (aid) [this.signs, this.later, this.foot, this.knob] = [aid.sign ? [aid.sign] : [], 'regulars', aid.foot ?? null, aid.knob ?? null];
    return aid && aid.line;
  }
  private words(m: Mirror, bar: readonly (PartKind | null)[], time: number, hold: Hold): Line | null {
    const t = m.town;
    this.signs = [];
    this.lead = this.foot = this.board = this.knob = null;
    this.later = '';
    if (!t) return null;
    const { touch } = this.keys;
    const once = (id: string, s: number): boolean => time - (this.since.get(id) ?? this.since.set(id, time).get(id)!) < s;
    const has = (id: string): boolean => t.orders.some((o) => o.id === id);
    const me = m.players.get(m.you);
    if (t.sandbox) return null;
    const asked: Asked = { me: me?.track.p, touch, key: (k) => (bar.includes(k) ? `${bar.indexOf(k) + 1}` : 'Q'), held: hold.tool.t === 'part' ? hold.tool.kind : undefined };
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
      const { tip, over } = this.canal;
      // What a crate has been carried over is good enough.
      const weak = t.orders.find((o) => o.id === 'bridge')!.done ? null : this.weak();
      const been = this.bridged && !this.again;
      if ((!been && !over) || (over && weak !== null) || this.fell) this.later = 'bridge';
      if (weak) {
        this.signs = [signAt('Chống móng ở đây', weak.x, weak.y + HIGH, weak.z)];
        return ['Cầu còn yếu, ôm thùng ra giữa là gãy. ', ...take(asked, 'foundation'), 'Ngắm vào mặt sàn chỗ có nhãn vàng để chống từ dưới lên.'];
      }
      if (this.fell && (time - this.fell < FELL || (t.bag.wood ?? 0) < ROW)) {
        if (tip) this.signs = [signAt('Kéo lại từ đây', tip.x, tip.y + HIGH, tip.z)];
        return ['Cầu gãy rồi, nhưng gỗ còn nguyên. ', ...(touch ? ['Chạm Dừng, chọn Hoàn tác'] : ['Bấm ', ['Z']] as Line), ' để lấy lại cả dãy, kéo lại rồi chống thêm móng ở giữa.'];
      }
      if (!been && !over) {
        const { line, sign, foot } = span(this.canal, asked);
        this.signs = [sign!];
        this.foot = foot ?? null;
        return line;
      }
      return over && weak === null && !been && !me?.carry && once('firm', 30) ? ['Cầu vững rồi. Về ôm thùng hàng mang sang Chợ Đêm.'] : null;
    }
    // Whoever has just said yes to a customer wants to know how that goes, and hears about other things another time.
    const first = !t.orders.length && this.customer(m, asked, hold, time, once);
    if (first) return first;
    if (t.done.includes('first') && !t.orders.length && !this.flew && !hold.ride && t.level < 3 && once('fly', 18)) return touch ? ['Nhảy lên rồi giữ nút Nhảy để mở đèn lồng bay. Giữ Lăn để lăn xuống dốc.'] : ['Nhảy lên rồi giữ ', ['Space'], ' để mở đèn lồng bay. Giữ ', ['C'], ' để lăn xuống dốc.'];
    // Until the first cart has been driven, the next to ask for something is all there is to do.
    const ask = !t.orders.length && !t.done.includes('cart') && t.offers.find((o) => o.story);
    if (ask) return [`${ask.who} có việc cho bạn. Đi theo nhãn trắng tới gặp, hoặc bấm `, ['J'], ' mở sổ đơn.'];
    if (!t.orders.length && t.level >= 2 && !t.found.includes('sale') && (Object.keys(t.bag) as MatId[]).some((k) => sells(k) && MATS[k].kind === 'made' && k !== 'charcoal' && t.bag[k]! >= 4)) return ['Trong túi có món khách thích. Bấm ', ['Q'], ', đặt một Quầy hàng rồi bày lên bán.'];
    if (!t.orders.length && t.done.includes('cart') && !t.stats.briefs && once('brief', 20)) return ['Hôm nay có ba đề ráp máy, mỗi đề một luật riêng. Bấm ', ['J'], ', chọn Đề hôm nay.'];
    const [id, by] = this.trips.find(([x]) => has(x)) ?? [];
    const guides: [string, () => Aid | null | undefined][] = [
      [id ?? '', () => by?.next(m, t.orders.find((o) => o.id === id)!.items, time, asked, hold)],
      ['bell', () => hoisting(m, this.terrain, asked, hold)], ['lamps', () => lighting(m, asked, hold)], ['wind', () => powering(m, asked, hold)],
    ];
    for (const [order, next] of guides) {
      const aid = next();
      if (!aid) continue;
      if (aid.sign) [this.signs, this.later] = [[aid.sign], order];
      this.lead = aid.lead ?? null;
      this.foot = aid.foot ?? null;
      this.board = aid.board ?? null;
      this.knob = aid.knob ?? null;
      return aid.line;
    }
    const wish = this.customer(m, asked, hold, time, once);
    if (wish) return wish;
    const rest = rested(m);
    if (rest && once(`rest${rest.day}`, 20)) return rest.line;
    const job = t.orders.find((o) => o.story && o.id !== 'bridge' && o.id !== 'cart' && !kitOf(o.id).every((k) => bar.includes(k) || partDef(k).level > t.level));
    if (job && once(job.id, 25)) return ['Bấm ', ['J'], ' rồi chọn Xếp vào ô nhanh để có sẵn linh kiện cho đơn này.'];
    if (!t.orders.length && t.done.includes('bridge') && !this.roped && !t.found.includes('zipline') && once('rope', 24)) return touch ? ['Chạm Dây thừng rồi buộc hai đầu vào đâu cũng được. Nối chòi gác xuống đất là có đường trượt.'] : ['Bấm ', ['U'], ' cầm dây thừng, buộc hai đầu vào đâu cũng được. Nối chòi gác xuống đất là có đường trượt.'];
    if (!t.orders.length && t.done.includes('boat') && !Object.keys(t.regulars).length && once('deal', 24)) return ['Có người ở đảo khác muốn mua hàng đều mỗi ngày. Bấm ', ['J'], ', chọn Khách quen rồi nhận một mối.'];
    if (!t.orders.length && t.level >= AUTO_LEVEL && learnt(m) && !t.found.includes('auto') && once('auto', 24)) return ['Có mối quen rồi thì để máy tự chở cho nhàn. Bấm ', ['J'], ', chọn Khách quen rồi bấm Để máy tự chở.'];
    const quay = me && HARBOURS.some((h) => Math.hypot(h.x - me.track.p.x, h.z - me.track.p.z) < QUAY);
    if (quay && !me.rod && !t.orders.length && !Object.keys(t.book ?? {}).length && once('fish', 24)) return touch ? ['Đang đứng ở bến: chạm hình phao câu để lấy cần. Giữ Quăng câu lấy đà rồi thả, phao chìm hẳn thì giật.'] : ['Đang đứng ở bến: bấm ', ['I'], ' lấy cần câu. Giữ chuột trái lấy đà rồi thả, phao chìm hẳn thì giật.'];
    return null;
  }
}
