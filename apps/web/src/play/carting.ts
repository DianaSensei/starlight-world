import type { ConView, Mirror } from '@starlight/net';
import { CANAL, CELL, DEPOTS, dot, forecast, isMachine, isWheel, partDef, qConj, rotate, sub, v3, type Forecast, type Part, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { crossing, dragOf, footAt, HIGH, signAt, span, take, Widening, type Aid, type Asked, type Way } from './bridge';
import type { Tool } from './hands';
import { belly, pierSpot, Slowly } from './pull';

/** What the hands are busy with, and the machine the player sits in. */
export interface Hold {
  tool: Tool;
  pulls: boolean;
  ride?: ConView;
}
/** Rows of floor for the cart out of the drawing: 4 m for 3.5 m of cart. */
const ROWS = 8;
/** More than the cart is wide a floor should be, m. */
const SPARE = 0.3;
/** Here a cart has room, not far from the goods and in line with the bridge, m. */
const YARD = v3(-70, 3, 39);
/** Legs of a foundation reach so far down, m. */
const PILE = 6;
/** Goods this near to the cart are still to be put on it, m. */
const NEAR = 15;
/** The cart lines up with the bridge between these places before it, m, and what it is to drive at stays so far ahead of it. */
const RUNUP = [6.5, 0.5] as const;
const LOOKS = 5;

interface Cart {
  con: ConView;
  seat?: Part;
  /** Middle of its floor, seen from above, and how wide it is with its wheels, m. */
  p: Vec;
  wide: number;
  /** What it says of itself, and which goods lie on it. */
  able: Forecast;
  load: Set<number>;
}

/**
 * The order that wants a cart, step by step: a bridge wide and strong enough for wheels, the cart, the goods on it, and over.
 * What comes next is seen from what there is, so it does not matter who did what and in which order.
 */
export class Carting {
  private readonly wide = new Widening();
  private readonly pier = new Slowly<Vec | null>();
  private readonly known = new WeakMap<ConView, { key: string; able: Forecast | null }>();
  private way: Way | null = null;
  private lookAt = 0;
  private weak: Vec | null = null;

  constructor(private readonly terrain: Terrain) {}

  /** `goods`: what has still to be delivered. Without an aid there is nothing to say. */
  next(m: Mirror, goods: readonly number[], time: number, asked: Asked, hold: Hold): Aid | null {
    const { me } = asked;
    if (!me) return null;
    const cart = this.cart(m, goods, me);
    const carry = m.players.get(m.you)?.carry ?? 0;
    // On the way with goods nobody stops to build.
    if (cart?.load.size && hold.ride === cart.con && !this.sunk(cart)) return this.drive(m, cart, goods);
    // First out of the water, then the bridge.
    if (cart && hold.ride === cart.con && this.sunk(cart)) return this.build(m, cart, asked, hold);
    return this.floor(m, cart, time, asked, hold) ?? this.build(m, cart, asked, hold) ?? this.stow(m, cart!, goods, carry, me, hold);
  }

  private floor(m: Mirror, cart: Cart | null, time: number, asked: Asked, hold: Hold): Aid | null {
    const canal = crossing(m);
    if (!canal.over) return span(canal, asked);
    const rows = Math.min(12, Math.max(4, cart ? Math.ceil((cart.wide + SPARE) / CELL) : ROWS));
    if (!this.way || time > this.lookAt) {
      this.lookAt = time + 0.25;
      this.way = this.wide.find(m, rows, asked.me!);
    }
    const { way } = this;
    const { lead, on } = way;
    if (way.missing) {
      const wood = m.town?.bag.wood ?? 0;
      const cut = wood < Math.min(6, way.missing) ? ' Hết gỗ thì chặt cây, hoặc cầm khối gỗ rồi mua thêm.' : '';
      if (!lead) return { sign: signAt('Đặt móng ở đây', CANAL.x0 - 0.3, 3.5, way.z), foot: footAt(CANAL.x0 - 0.3, way.z), line: ['Xe không leo được bậc. Đặt móng ở mép kênh cho ngang mặt bờ, rồi kéo sàn từ móng ra.'] };
      if (hold.pulls) return { lead, sign: signAt('Kéo tới đây', lead.to.x, lead.to.y + HIGH, lead.to.z), line: [`Kéo chéo tới nhãn vàng ở góc bên kia rồi thả.${cut}`] };
      return { lead, sign: signAt('Nới cầu từ đây', lead.from.x, lead.from.y + HIGH, lead.from.z), line: [`Xe thồ rộng 3,5 m, cầu mới rộng ${metres(way.rows)}. `, ...take(asked, 'wood'), `Ngắm nhãn vàng, ${dragOf(asked.touch)} chéo sang góc bên kia.${cut}`] };
    }
    if (on) {
      const spot = this.pier.ask(`${on.con.id}:${on.con.rev}:${m.cons.size}`, () => this.weakest(m, on.con, on.part));
      if (spot !== undefined) this.weak = spot;
    }
    if (!this.weak) return null;
    return { sign: signAt('Chống móng ở đây', this.weak.x, this.weak.y + HIGH, this.weak.z), line: ['Xe đầy hàng nặng hơn 300 kg, cầu này chưa chịu nổi. ', ...take(asked, 'foundation'), 'Ngắm vào mặt sàn chỗ có nhãn vàng để chống từ dưới lên.'] };
  }
  private *weakest(m: Mirror, con: ConView, on: Part): Generator<void, Vec | null> {
    const at = yield* pierSpot(this.terrain, con, m.cons.values(), on, true, (p) => (belly(this.terrain, con, p)?.air ?? 99) < PILE);
    return at && partPose(con, { ...on, ...at }).p;
  }

  private build(m: Mirror, cart: Cart | null, { touch }: Asked, hold: Hold): Aid | null {
    if (cart && this.sunk(cart)) return { sign: signAt('Xe ở dưới này', cart.p.x, cart.p.y + 1.6, cart.p.z), line: ['Xe rơi xuống nước rồi. ', ...(hold.ride === cart.con ? ['Bấm ', ['E'], ' xuống xe, nhìn vào xe rồi bấm '] : ['Nhìn vào xe, bấm ']), ['B'], ', chọn Tháo cả máy để lấy lại hết linh kiện, rồi ráp lại trên bờ.'] as Aid['line'] };
    if (cart?.seat && cart.able.driven && cart.able.served > 0) return null;
    if (cart) return { line: ['Thẻ Khám máy cho biết xe còn thiếu gì. Thiếu linh kiện thì bấm ', ['M'], touch ? '.' : ' mua.'] };
    const sign = signAt('Ráp xe ở đây', YARD.x, YARD.y + HIGH, YARD.z);
    if (hold.tool.t === 'stamp') return { sign, line: ['Nhìn xuống chỗ có nhãn vàng rồi ', touch ? 'chạm Dựng.' : 'bấm chuột trái.', ' Thiếu gì thì bấm ', ['M'], touch ? '.' : ' mua đủ.'] };
    return { sign, line: ['Bấm ', ['B'], ', chọn Xe thồ rồi dựng ở chỗ có nhãn vàng. Muốn tự ráp thì cần sàn gỗ, bánh mô-tơ, ghế lái và pin.'] };
  }

  private sunk({ p }: Cart): boolean {
    return p.y < 1.4 && this.terrain.ground(p.x, 4, p.z) < 1;
  }

  private stow(m: Mirror, cart: Cart, goods: readonly number[], carry: number, me: Vec, hold: Hold): Aid {
    const n = cart.load.size;
    const all = goods.length;
    const own = goods.includes(carry);
    // Whoever takes one over by hand goes their own way.
    if (own && me.x > CANAL.x0) return { line: ['Mang tới vòng sáng ở Chợ Đêm.'] };
    if (own) return { sign: signAt('Đặt lên xe', cart.p.x, cart.p.y + 1.1, cart.p.z), line: ['Nhìn vào sàn xe, bấm ', ['E'], ` để xếp thùng lên (${n}/${all}).`] };
    const held = new Set([...m.players.values()].map((p) => p.carry));
    let next: Vec | undefined;
    let least = NEAR;
    let left = 0;
    for (const id of goods) {
      const p = m.items.get(id)?.track.p;
      if (!p || cart.load.has(id) || held.has(id) || p.y < 1.4) continue;
      left++;
      const d = Math.hypot(p.x - cart.p.x, p.z - cart.p.z) < NEAR ? Math.hypot(p.x - me.x, p.z - me.z) : Infinity;
      if (d < least) [next, least] = [p, d];
    }
    const seat = partPose(cart.con, cart.seat!).p;
    const board = signAt('Lên lái', seat.x, seat.y + 1.3, seat.z);
    if (next) return { sign: signAt('Ôm thùng này', next.x, next.y + 0.8, next.z), line: [`Xếp thùng lên sàn xe: ${n}/${all}. `, ...(hold.ride ? ['Bấm ', ['E'], ' xuống xe trước đã.'] : ['Bấm ', ['E'], ' để ôm từng thùng.'])] as Aid['line'] };
    if (n) return { sign: board, board: { con: cart.con.id, load: cart.load }, line: [left ? `Trên xe có ${n} thùng, còn ${left} thùng chở chuyến sau. ` : 'Đủ hàng rồi. ', 'Tới ghế lái bấm ', ['E'], '.'] };
    if (!left) return { line: ['Thùng hàng rơi mất rồi. Bấm ', ['J'], ' mở sổ đơn để xin lại hàng.'] };
    const yard = DEPOTS.home;
    return hold.ride ? { sign: signAt('Bãi hàng', yard.x + 5, yard.y + 1.6, yard.z + 4), line: [`Còn ${left} thùng ở bãi. Lái xe lại gần rồi xếp hàng lên.`] } : { sign: board, line: [`Còn ${left} thùng ở bãi. Tới ghế lái bấm `, ['E'], ', lái xe lại gần hàng.'] };
  }

  private drive(m: Mirror, { p, load }: Cart, goods: readonly number[]): Aid {
    const z = this.way?.z ?? 40;
    if (p.x > CANAL.x1 + 1) return { line: [`Chở ${load.size}/${goods.length} thùng. Vào vòng sáng ở Chợ Đêm rồi dừng hẳn, cô Sen tự lấy hàng xuống.`] };
    const line: Aid['line'] = ['Chạy chậm, giữ giữa cầu. Xe tự nắn khi bánh gần mép.'];
    const [a, b] = RUNUP;
    if (p.x < CANAL.x0 - b - LOOKS) return { sign: signAt('Vào cầu ở đây', Math.max(CANAL.x0 - a, p.x + LOOKS), 4.2, z), line };
    return { sign: signAt('Đi thẳng tới đây', CANAL.x1 + 3, 4.2, z), line };
  }

  /** The cart that is meant: the one with most of the goods on it, or else the nearest. */
  private cart(m: Mirror, goods: readonly number[], me: Vec): Cart | null {
    const held = new Set([...m.players.values()].map((p) => p.carry));
    let best: Cart | null = null;
    let most = -Infinity;
    for (const con of m.cons.values()) {
      if (con.anchored || con.parts.filter((p) => isWheel(p.kind)).length < 3 || !isMachine(con.parts)) continue;
      const able = this.able(con);
      if (!able) continue;
      const seat = con.parts.find((p) => p.kind === 'seat');
      const g = (seat ?? con.parts[0]).g;
      const body = con.bodies.get(g);
      if (!body) continue;
      const own = con.parts.filter((p) => p.g === g);
      const floor = own.filter((p) => partDef(p.kind).cat === 'frame' && !con.cells.get(p.x, p.y + 1, p.z));
      const mid = floor.length ? v3(...(['x', 'y', 'z'] as const).map((k) => floor.reduce((s, p) => s + p[k], 0) / floor.length) as [number, number, number]) : own[0];
      const at = rotate(body.q, v3(mid.x * CELL, mid.y * CELL, mid.z * CELL));
      const box = { x: extent(own, 'x'), z: extent(own, 'z') };
      const low = Math.min(...own.map((p) => p.y));
      const load = new Set<number>();
      for (const id of goods) {
        const q = m.items.get(id)?.track.p;
        if (!q || held.has(id) || Math.abs(q.x - body.p.x) + Math.abs(q.z - body.p.z) > 14) continue;
        const l = rotate(qConj(body.q), sub(q, body.p));
        if (l.y > low * CELL && l.y < (low + 6) * CELL && (['x', 'z'] as const).every((k) => l[k] > (box[k][0] - 0.5) * CELL && l[k] < (box[k][1] + 0.5) * CELL)) load.add(id);
      }
      const p = v3(body.p.x + at.x, body.p.y + at.y, body.p.z + at.z);
      const rank = load.size * 100 - Math.hypot(p.x - me.x, p.z - me.z) - (able.driven ? 0 : 50);
      if (rank <= most) continue;
      most = rank;
      // The drawing looks along x; whoever builds their own may have it look along z.
      const ahead = seat ? rotate({ x: 0, y: Math.sin((seat.yaw * Math.PI) / 4), z: 0, w: Math.cos((seat.yaw * Math.PI) / 4) }, v3(0, 0, 1)) : v3(1, 0, 0);
      const across = Math.abs(dot(ahead, v3(1, 0, 0))) > 0.5 ? 'z' : 'x';
      // Its wheels turn on their own, but take up room as well.
      const [l, r] = extent(con.parts, across);
      const wide = (r - l + 1) * CELL;
      best = { con, seat, p, wide, able, load };
    }
    return best;
  }
  private able(c: ConView): Forecast | null {
    const key = `${c.rev}:${Math.round(c.stored / 20)}`;
    let k = this.known.get(c);
    if (k?.key !== key) this.known.set(c, (k = { key, able: forecast(c) }));
    return k.able;
  }
}
const metres = (rows: number): string => (rows ? `${(rows * CELL).toLocaleString('vi-VN')} m` : 'chưa tới 1 m');
const extent = (l: readonly Part[], k: 'x' | 'z'): [number, number] => [Math.min(...l.map((p) => p[k])), Math.max(...l.map((p) => p[k]))];
