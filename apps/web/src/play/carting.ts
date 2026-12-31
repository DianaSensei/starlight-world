import type { ConView, Mirror } from '@starlight/net';
import { addScaled, blueprintCost, CANAL, cargoDef, CELL, DIRS, dist, dot, forecast, ISLANDS, isMachine, lack, type MatId, partDef, presetPlan, priceOf, qConj, rotate, SKY, sub, v3, type Bag, type CargoKind, type Forecast, type Over, type Part, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { crossing, dragOf, footAt, HIGH, signAt, span, take, Widening, type Aid, type Asked, type Foot, type Way } from './bridge';
import type { Tool } from './hands';
import { Bearing } from './bearing';
import { friends, sitter } from './friends';
import { belly, pierSpot, Slowly } from './pull';
import { emptyBoxes } from './reach';
import { landward, Soar } from './soar';
import { homeward, onward, TRIPS, type Trip } from './trips';

/** What the hands are busy with, and the machine the player sits in. */
export interface Hold {
  tool: Tool;
  pulls: boolean;
  ride?: ConView;
}
/** More than the cart is wide a floor should be, m. */
const SPARE = 0.3;
/** Legs of a foundation reach so far down, m. */
const PILE = 6;
/** Goods this near to the cart are still to be put on it, m: farther to a boat, which cannot come up the shore. */
const NEAR = 15;
const FAR = 40;
/** What flies has to lift this much more than itself, kg. */
const SPARES = 12;
/** Its middle no higher than this over the ground, m, what flies is down; and it stays so until it is above the second. */
const DOWN = [1, 2.2] as const;
/** A machine so far above or below cannot be got at, m. */
const STOREY = 8;
/** An old machine is worth the way to it when it leaves no more than this share still to be paid. A metre up or down counts as so many along the ground, and each Xu that is still missing as so many metres. */
const LITTLE = 0.8;
const STEEP = 3;
const WORTH = 0.5;
/** Nobody is sent farther than that for a part of the price, and for all of it, m: the boats lie beyond the sea by then. */
const STROLL = 100;
const TREK = 170;
/** The land that somebody or something is on or nearest to: the three green islands hang together, the others lie across the sea, one in the sky. */
const shoreOf = (p: Vec): number => {
  if (p.y > SKY.h - 9) return -1;
  const off = ISLANDS.map((s) => Math.hypot(p.x - s.x, p.z - s.z) - s.r);
  const k = off.indexOf(Math.min(...off));
  return ISLANDS[k].biome === 'green' ? 0 : k;
};
const leave = ({ afloat, aloft }: Trip): string => (afloat ? 'rời thuyền' : aloft ? 'xuống máy' : 'xuống xe');
const capital = (s: string): string => s[0].toUpperCase() + s.slice(1);
/** Crates and melons swim: whatever fell off the boat is fished out again. Lower than that it has sunk, m. */
const ADRIFT = -0.6;
/** Goods that have just left somebody's hands are still on their way in the picture, s: nobody is sent after them yet. */
const LANDS = 0.6;
/** For so long a driver is asked to wait for a friend who is bringing a piece, or for one that would spoil where it lies, s: they may have other plans with it. */
const PATIENCE = 20;
/** Goods this near to the store have not been fetched yet, m: there they keep. */
const STORED = 4;
/** Whoever is this near to a piece that lies about is there to pick it up, m. */
const BY = 5;
/** With anything this near to the middle of a yard there is no room for a drawing, m. */
const ROOM = 2;
/** Whoever is this near to the middle of its floor and this far above it rides along, m: not who stands beside it. */
const ABOARD = 2.2;
const UP = 0.5;
/** The floor of a boat that swims lies lower than that, whatever the waves, m. */
const DRY = 1.6;
/** What a clamp holds is this near to the middle of its mouth, m. */
const BITES = 0.55;
/** What it holds for good is right in it, m. */
export const GRIPS = 0.25;
/** Two pieces this near to each other are driven at together, m, and one that is left behind is given up for this trip from here on. */
const PAIR = 1.3;
const LEFT = 8;
/** Rows of floor for two who carry something together. */
const TWO = 2;
/** The cart lines up with the bridge between these places before it, m, and what it is to drive at stays so far ahead of it. */
const RUNUP = [6.5, 0.5] as const;
const LOOKS = 5;

export interface Cart {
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
 * An order that goes by machine, step by step. For the cart: a bridge wide and strong enough for wheels, the cart, the goods on it, and over.
 * What comes next is seen from what there is, so it does not matter who did what and in which order.
 */
export class Carting {
  private readonly wide = new Widening();
  private readonly pier = new Slowly<Vec | null>();
  private readonly bearing = new Bearing();
  private readonly known = new WeakMap<ConView, { key: string; able: Forecast | null }>();
  private way: Way | null = null;
  private lookAt = 0;
  private weak: Vec | null = null;
  /** When each piece was last in somebody's hands, s. */
  private readonly held = new Map<number, number>();
  /** Since when a friend has been bringing a piece to the cart, s. */
  private since = 0;
  /** Since when a piece that spoils has been lying outside while somebody sits at the wheel, s. */
  private out = 0;
  /** Where the drawing is to go up, and when that was last looked at, s. */
  private room: Foot | null = null;
  private roomAt = -1;
  /** Which old machine is to be taken apart, and when that is looked at again, s. */
  private spent: { at: Vec; enough: boolean } | null = null;
  private oldAt = -1;
  private readonly cost: Bag;
  private readonly soar: Soar | null;
  /** Back to the goods, for what flies. */
  private readonly home: Soar | null;
  private landed = false;

  constructor(private readonly terrain: Terrain, private readonly trip: Trip = TRIPS[0]) {
    this.cost = blueprintCost(presetPlan(trip.plan));
    this.soar = trip.aloft ? new Soar(trip.aloft) : null;
    this.home = trip.aloft ? new Soar(landward('Bãi hàng', trip.yard)) : null;
  }

  /** `all`: what has still to be delivered. Without an aid there is nothing to say. */
  next(m: Mirror, all: readonly number[], time: number, asked: Asked, hold: Hold): Aid | null {
    const { me } = asked;
    if (!me) return null;
    for (const { carry } of m.players.values()) if (carry) this.held.set(carry, time);
    for (const [id, at] of this.held) if (time - at > LANDS) this.held.delete(id);
    const goods = all.filter((id) => !this.spoilt(m, id));
    if (all.length && !goods.length) return { line: [`${this.spoilt(m, all[0])}, khách không nhận. Bấm `, ['J'], ' mở sổ đơn, chọn Gọi lại hàng.'] };
    const cart = this.cart(m, goods, me);
    // Whoever has the drawing in hand has made up their mind.
    const two = this.trip.holds === 'clamp' && !hold.ride && hold.tool.t !== 'stamp' ? this.bearing.next(m, goods, this.trip.back!, time, me, !!cart) : null;
    if (two) {
      const floor = this.floor(m, null, time, asked, hold, TWO);
      // With their hands full they are not asked to better a bridge that is there.
      return floor && (!m.players.get(m.you)?.haul || !crossing(m).over) ? floor : two;
    }
    const carry = m.players.get(m.you)?.carry ?? 0;
    const late = cart?.load.size ? this.late(m, cart, goods, time) : null;
    // Who gets up and sits down again is told anew.
    if (!hold.ride) this.out = 0;
    // On the way with goods nobody stops to build.
    if (cart?.load.size && hold.ride === cart.con && !this.lost(cart)) return late ?? this.spilt(m, cart, goods, time) ?? this.drive(m, cart, goods, asked.touch, time);
    // First out of the water, then the bridge.
    if (cart && hold.ride === cart.con && this.lost(cart)) return this.build(m, cart, time, asked, hold);
    return (this.trip.rows ? this.floor(m, cart, time, asked, hold) : null) ?? this.build(m, cart, time, asked, hold) ?? (this.trip.holds === 'clamp' ? this.bite(m, cart!, goods, hold) : this.fetch(cart!, goods, m, asked.touch, time, hold) ?? this.stow(m, cart!, goods, carry, me, hold, late));
  }

  /** The machine it goes by, or what has to be done first to have one that goes. */
  machine(m: Mirror, goods: readonly number[], time: number, asked: Asked, hold: Hold): Cart | Aid {
    const cart = this.cart(m, goods, asked.me!, hold.ride);
    return this.build(m, cart, time, asked, hold) ?? cart!;
  }

  /** Nobody drives off while a friend is still on the way to the cart with a piece in their arms. */
  private late(m: Mirror, cart: Cart, goods: readonly number[], time: number): Aid | null {
    const who = friends(m).find((p) => goods.includes(p.carry) && Math.hypot(p.track.p.x - cart.p.x, p.track.p.z - cart.p.z) < NEAR);
    this.since = who ? this.since || time : 0;
    return who && time - this.since < PATIENCE ? { line: [`${who.name} đang mang ${this.trip.piece} tới. Đợi xếp lên rồi hãy chạy.`] } : null;
  }
  /** A piece that would spoil lies outside, on the floor or fallen off, and there is a box for it: that comes before the way. */
  private spilt(m: Mirror, cart: Cart, goods: readonly number[], time: number): Aid | null {
    const { piece, short, keeps, stock } = this.trip;
    const lies = this.freeBox(m, cart.con) ? goods.flatMap((id) => {
      const it = m.items.get(id);
      const p = it?.track.p;
      return p && !it.boxed && !this.held.has(id) && Math.hypot(p.x - cart.p.x, p.z - cart.p.z) < LEFT && Math.hypot(p.x - stock.x, p.z - stock.z) > STORED ? [p] : [];
    })[0] : undefined;
    this.out = lies ? this.out || time : 0;
    if (!lies || time - this.out > PATIENCE) return null;
    const friend = friends(m).find((p) => !p.seated && dist(p.track.p, lies) < BY);
    if (friend) return { line: [`Một ${piece} còn nằm ngoài, ${friend.name} đang ở gần đó. Đợi cất vào thùng giữ nhiệt rồi hãy chạy.`] };
    return { sign: signAt(`${capital(piece)} này nằm ngoài`, lies.x, lies.y + 0.8, lies.z), line: ['Khoan chạy đã. Bấm ', ['E'], ` rời ${short}, ôm ${piece} này cất vào thùng giữ nhiệt ${keeps}.`] };
  }
  /** What is wrong with a piece of the goods, if nobody would take it any more. */
  private spoilt(m: Mirror, id: number): string | null {
    const it = m.items.get(id);
    if (!it) return null;
    const d = cargoDef(it.kind as CargoKind);
    if (it.broken) return `${d.name} vỡ rồi`;
    if (d.min !== undefined && it.temp < d.min) return `${d.name} nguội rồi`;
    return d.max !== undefined && d.fragile === undefined && it.temp > d.max ? `${d.name} chảy rồi` : null;
  }
  private floor(m: Mirror, cart: Cart | null, time: number, asked: Asked, hold: Hold, feet = 0): Aid | null {
    const canal = crossing(m);
    if (!canal.over) return span(canal, asked);
    const rows = feet || Math.min(12, Math.max(4, cart ? Math.ceil((cart.wide + SPARE) / CELL) : this.trip.rows));
    if (!this.way || time > this.lookAt) {
      this.lookAt = time + 0.25;
      this.way = this.wide.find(m, rows, asked.me!);
    }
    const { way } = this;
    const { lead, on } = way;
    if (way.missing) {
      const wood = m.town?.bag.wood ?? 0;
      const cut = wood < Math.min(6, way.missing) ? ' Hết gỗ thì chặt cây, hoặc cầm khối gỗ rồi mua thêm.' : '';
      if (!lead) return { sign: signAt('Đặt móng ở đây', CANAL.x0 - 0.3, 3.5, way.z), foot: footAt(CANAL.x0 - 0.3, way.z), line: [`${feet ? 'Khiêng nặng thì mặt cầu phải ngang bờ' : 'Xe không leo được bậc'}. Đặt móng ở mép kênh cho ngang mặt bờ, rồi kéo sàn từ móng ra.`] };
      if (hold.pulls) return { lead, sign: signAt('Kéo tới đây', lead.to.x, lead.to.y + HIGH, lead.to.z), line: [`Kéo chéo tới nhãn vàng ở góc bên kia rồi thả.${cut}`] };
      return { lead, sign: signAt('Nới cầu từ đây', lead.from.x, lead.from.y + HIGH, lead.from.z), line: [`${feet ? 'Khiêng đồ nặng' : 'Xe'} cần cầu rộng ${metres(rows)}, cầu mới rộng ${metres(way.rows)}. `, ...take(asked, 'wood'), `Ngắm nhãn vàng, ${dragOf(asked.touch)} chéo sang góc bên kia.${cut}`] };
    }
    if (on) {
      const spot = this.pier.ask(`${on.con.id}:${on.con.rev}:${m.cons.size}:${feet}`, () => this.weakest(m, on.con, on.part, feet ? 'crew' : 'cart'));
      if (spot !== undefined) this.weak = spot;
    }
    if (!this.weak) return null;
    return { sign: signAt('Chống móng ở đây', this.weak.x, this.weak.y + HIGH, this.weak.z), line: [`${feet ? 'Hai đậu với một thùng sắt' : 'Xe đầy hàng'} nặng lắm, cầu này chưa chịu nổi. `, ...take(asked, 'foundation'), 'Ngắm vào mặt sàn chỗ có nhãn vàng để chống từ dưới lên.'] };
  }
  private *weakest(m: Mirror, con: ConView, on: Part, over: Over): Generator<void, Vec | null> {
    const at = yield* pierSpot(this.terrain, con, m.cons.values(), on, over, (p) => (belly(this.terrain, con, p)?.air ?? 99) < PILE);
    return at && partPose(con, { ...on, ...at }).p;
  }

  private build(m: Mirror, cart: Cart | null, time: number, { touch, me }: Asked, hold: Hold): Aid | null {
    const { plan, name, short, needs, or, beware, afloat } = this.trip;
    if (cart && this.lost(cart)) {
      const [said, there, back] = afloat ? ['Thuyền nằm trên cạn, không chạy được. ', 'Thuyền ở đây', 'dưới nước, chỗ có nhãn vàng.'] : [`${capital(short)} rơi xuống nước rồi. `, `${capital(short)} ở dưới này`, 'trên bờ.'];
      return { sign: signAt(there, cart.p.x, cart.p.y + 1.6, cart.p.z), line: [said, ...(hold.ride === cart.con ? ['Bấm ', ['E'], ` ${afloat ? 'rời thuyền' : 'xuống xe'}, nhìn vào ${short} rồi bấm `] : [`Nhìn vào ${short}, bấm `]), ['B'], `, chọn Của bạn, Tháo cả máy để lấy lại hết linh kiện, rồi ráp lại ${back}`] as Aid['line'] };
    }
    if (cart?.seat && this.goes(cart.able)) return null;
    if (cart) return { line: [`Thẻ Khám máy cho biết ${short} còn thiếu gì. Thiếu linh kiện thì bấm `, ['M'], touch ? '.' : ' mua.'] };
    const yard = this.yard(m, time);
    const sign = signAt(`Ráp ${short} ở đây`, yard.x, yard.y + HIGH, yard.z);
    const poor = this.poor(m);
    if (poor) {
      const old = this.old(m, me, time);
      const says = !old ? 'Tháo máy cũ là lấy lại linh kiện: nhìn vào máy' : old.enough ? 'Tháo máy cũ ở nhãn vàng là đủ linh kiện: tới gần, nhìn vào nó' : 'Tháo máy cũ ở nhãn vàng là bớt được một phần: tới gần, nhìn vào nó';
      return { sign: old ? signAt('Tháo máy này', old.at.x, old.at.y + 1.6, old.at.z) : sign, line: [...(hold.ride ? ['Bấm ', ['E'], ' xuống đã. '] as Aid['line'] : []), `${name} còn thiếu chừng ${poor} Xu. ${or ?? ''}${says}, bấm `, ['B'], ', chọn Của bạn, Tháo cả máy.'] };
    }
    if (hold.tool.t === 'stamp') return { sign, foot: { ...yard, plan }, line: [`Nhìn xuống ${afloat ? 'mặt nước ' : ''}chỗ có nhãn vàng rồi `, touch ? 'chạm Dựng.' : 'bấm chuột trái.', ' Thiếu gì thì bấm ', ['M'], touch ? '.' : ' mua đủ.'] };
    return { sign, line: [...(beware ? [`${beware} Dựng ${short} trước đã. `] : []), 'Bấm ', ['B'], `, chọn ${name} rồi dựng ở chỗ có nhãn vàng. Muốn tự ráp thì cần ${needs}.`] };
  }
  /** Where the drawing is to go up: the second place when something else stands in the first one. */
  private yard(m: Mirror, time: number): Foot {
    const { yard, spare } = this.trip;
    if (!spare) return yard;
    if (this.room && time < this.roomAt) return this.room;
    this.roomAt = time + 0.5;
    const taken = (q: Foot): boolean => [...m.cons.values()].some((c) => c.parts.some((p) => {
      const at = partPose(c, p).p;
      return Math.hypot(at.x - q.x, at.z - q.z) < ROOM && Math.abs(at.y - q.y) < 3;
    }));
    return (this.room = taken(yard) && !taken(spare) ? spare : yard);
  }
  /** Money that is missing for the drawing, with what is in the bag. */
  private poor(m: Mirror): number {
    const { bag, xu } = m.town!;
    return Math.max(0, priceOf(lack(bag, this.cost)) - xu);
  }
  /** The old machine that pays for what is missing, or for most of it, without a long way there. Nobody sits in it. */
  private old(m: Mirror, me: Vec | undefined, time: number): { at: Vec; enough: boolean } | null {
    if (!me || time < this.oldAt) return this.spent;
    this.oldAt = time + 0.5;
    const { bag, xu } = m.town!;
    const poor = this.poor(m);
    let low = Infinity;
    this.spent = null;
    for (const c of m.cons.values()) {
      if (c.anchored || !isMachine(c.parts) || m.locked(c)) continue;
      const seat = c.parts.find((p) => p.kind === 'seat');
      if (seat && sitter(m, partPose(c, seat).p)) continue;
      const more: Bag = { ...bag };
      for (const [k, n] of Object.entries(blueprintCost(c)) as [MatId, number][]) more[k] = (more[k] ?? 0) + n;
      const left = Math.max(0, priceOf(lack(more, this.cost)) - xu);
      if (left > poor * LITTLE) continue;
      const at = partPose(c, seat ?? c.parts[0]).p;
      if (shoreOf(at) !== shoreOf(me)) continue;
      const far = Math.hypot(at.x - me.x, at.z - me.z) + Math.abs(at.y - me.y) * STEEP;
      if (far > (left ? STROLL : TREK)) continue;
      const cost = far + left * WORTH;
      if (cost < low) [low, this.spent] = [cost, { at, enough: !left }];
    }
    return this.spent;
  }
  /** Whether a machine gets anywhere as it is. */
  private goes(able: Forecast): boolean {
    if (this.trip.aloft || this.trip.pilot) return able.driver && !able.tumbles && ((able.lifts ?? 0) > SPARES || (!!this.trip.pilot && (able.floats ?? 0) > 0)) && able.served > 0;
    return this.trip.afloat ? able.driver && (able.floats ?? 0) > 0 && able.served > 0 : able.driven > 0 && able.served > 0;
  }

  /** In the canal with a cart, up on the land with a boat: from there it gets nowhere. */
  private lost({ p }: Pick<Cart, 'p'>): boolean {
    return this.trip.afloat ? p.y > DRY : p.y < 1.4 && this.terrain.ground(p.x, 4, p.z) < 1;
  }

  /** Whoever comes back through the air for goods that are still there is brought down first: up there nobody gets out. */
  private fetch(cart: Cart, goods: readonly number[], m: Mirror, touch: boolean, time: number, hold: Hold): Aid | null {
    const { p } = cart;
    if (!this.home || hold.ride !== cart.con || !goods.length) return null;
    const air = p.y - this.terrain.ground(p.x, p.y, p.z);
    const by = goods.some((id) => {
      const q = m.items.get(id)?.track.p;
      return q && Math.hypot(q.x - p.x, q.z - p.z) < NEAR;
    });
    this.landed = by && air < DOWN[this.landed ? 1 : 0];
    return this.landed ? null : this.home.next(p, air, time, touch, [`Còn ${goods.length} ${this.trip.piece} ở bãi. `], 'Đáp rồi, buông tay ra.');
  }

  private stow(m: Mirror, cart: Cart, goods: readonly number[], carry: number, me: Vec, hold: Hold, late: Aid | null): Aid {
    const { trip } = this;
    const { short, piece } = trip;
    const boxes = trip.holds === 'box';
    const free = this.freeBox(m, cart.con);
    const loose = this.beside(m, cart);
    const n = cart.load.size - loose.size;
    const all = goods.length;
    const own = goods.includes(carry);
    // Whoever takes one over by hand goes their own way.
    if (own && trip.rows && me.x > CANAL.x0) return { line: ['Mang tới vòng sáng ở Chợ Đêm.'] };
    if (own) {
      if (free) return { sign: signAt('Cất vào thùng này', free.x, free.y + 0.9, free.z), line: [`Nhìn vào thùng giữ nhiệt trên ${short}, bấm `, ['E'], ` để cất ${piece} vào ${trip.keeps} (${n}/${all}).`] };
      return { sign: signAt(`Đặt lên ${short}`, cart.p.x, cart.p.y + 1.1, cart.p.z), line: [`Nhìn vào sàn ${short}, bấm `, ['E'], ` để xếp ${piece} lên (${n}/${all}).`] };
    }
    let next: Vec | undefined;
    let least = Infinity;
    let left = 0;
    let beside = false;
    for (const id of goods) {
      const p = m.items.get(id)?.track.p;
      if (!p || (cart.load.has(id) && !loose.has(id)) || this.held.has(id) || p.y < (trip.afloat ? ADRIFT : 1.4)) continue;
      left++;
      const d = Math.hypot(p.x - cart.p.x, p.z - cart.p.z) < (trip.afloat ? FAR : NEAR) ? Math.hypot(p.x - me.x, p.z - me.z) : Infinity;
      if (d < least) [next, least, beside] = [p, d, cart.load.has(id)];
    }
    const seat = partPose(cart.con, cart.seat!).p;
    const board = signAt('Lên lái', seat.x, seat.y + 1.3, seat.z);
    const driver = sitter(m, seat);
    const off = leave(trip);
    if (next && beside && !hold.ride) return { sign: signAt(`Ôm ${piece} này`, next.x, next.y + 0.8, next.z), line: [`${capital(piece)} này nằm ngoài thùng giữ nhiệt. Bấm `, ['E'], ` ôm lên, nhìn vào thùng rồi bấm `, ['E'], ` để cất vào ${trip.keeps} (${n}/${all}).`] };
    if (next) return { sign: signAt(`Ôm ${piece} này`, next.x, next.y + 0.8, next.z), line: [`${boxes ? `Cất ${piece} vào thùng giữ nhiệt` : `Xếp ${piece === 'món' ? 'hàng' : piece} lên sàn ${short}`}: ${n}/${all}. `, ...(hold.ride ? ['Bấm ', ['E'], ` ${off} trước đã.`] : ['Bấm ', ['E'], ` để ôm từng ${piece}.`, ...(trip.beware ? [` ${trip.beware}`] : [])])] as Aid['line'] };
    if (driver && left && Math.hypot(me.x - cart.p.x, me.z - cart.p.z) > NEAR) return { line: [`${driver.name} chở chuyến này rồi, còn ${left} ${piece} cho chuyến sau. Đợi ${short} quay về rồi xếp tiếp.`] };
    if (driver) return Math.hypot(me.x - cart.p.x, me.z - cart.p.z) < ABOARD && me.y > cart.p.y + UP ? { line: [`${driver.name} lái, bạn đi cùng. Món nào rơi thì xuống nhặt lên giúp.`] } : { sign: signAt(`Đi cùng ${driver.name}`, cart.p.x, cart.p.y + 1.6, cart.p.z), line: [`${driver.name} đang lái. Nhảy lên sàn ${short} đi cùng, món nào rơi thì nhặt lên giúp.`] };
    if (n && late) return late;
    if (n) return { sign: board, board: { con: cart.con.id, load: cart.load }, line: [left ? `Trên ${short} có ${n} ${piece}, còn ${left} ${piece} chở chuyến sau. ` : 'Đủ hàng rồi. ', trip.afloat && !hold.ride && Math.hypot(me.x - cart.p.x, me.z - cart.p.z) > ABOARD ? 'Nhảy lên thuyền, tới ghế lái bấm ' : 'Tới ghế lái bấm ', ['E'], '.'] };
    if (!left && this.held.size) return { line: [friends(m).some((p) => goods.includes(p.carry)) ? `Bạn trong phố đang mang ${piece} tới ${short}.` : `Đợi ${piece} nằm yên đã.`] };
    if (!left) return { line: [`${piece === 'thùng' ? 'Thùng hàng' : 'Hàng'} rơi mất rồi. Bấm `, ['J'], ' mở sổ đơn để xin lại hàng.'] };
    const back = homeward(trip, cart.p);
    return hold.ride ? { sign: signAt(back.end ? 'Bãi hàng' : 'Đi tới đây', back.to.x, Math.max(back.to.y, this.terrain.ground(back.to.x, 60, back.to.z)) + 1.6, back.to.z), line: [`Còn ${left} ${piece} ở bãi. Lái ${short} lại gần rồi xếp hàng lên.`] } : { sign: board, board: { con: cart.con.id, load: cart.load }, line: [`Còn ${left} ${piece} ở bãi. Tới ghế lái bấm `, ['E'], `, lái ${short} lại gần hàng.`] };
  }
  /** A truck with clamps: nobody lifts a thing, its driver rolls up to the goods until they have hold of them. */
  private bite(m: Mirror, cart: Cart, goods: readonly number[], hold: Hold): Aid {
    const { trip } = this;
    const { piece } = trip;
    const { con, load, p } = cart;
    const n = load.size;
    const seat = partPose(con, cart.seat!).p;
    const driver = sitter(m, seat);
    if (driver) return { line: [`${driver.name} đang lái. Đứng tránh đầu xe ra, tay kẹp chạm gì là giữ nấy.`] };
    const at = this.ahead(m, cart, goods);
    if (!n && !at) return { line: ['Thùng sắt rơi mất rồi. Bấm ', ['J'], ' mở sổ đơn để xin lại hàng.'] };
    if (hold.ride !== con) {
      const off: Aid['line'] = hold.ride ? ['Bấm ', ['E'], ' xuống xe này. '] : [];
      return { sign: signAt('Lên lái', seat.x, seat.y + 1.3, seat.z), board: { con: con.id, load }, line: [...off, n ? `Xe đang giữ ${n}/${goods.length} ${piece}. ` : 'Xe kẹp khỏi cần ai khiêng. ', 'Tới ghế lái bấm ', ['E'], '.'] };
    }
    // Back from the other side the way goes round the workbench.
    const { back } = trip;
    if (back && p.x > back.x + 3) return { sign: signAt('Bãi hàng', back.x, back.y + 1.6, back.z), line: [`Còn ${goods.length} ${piece} ở bãi. Lái xe về đó.`] };
    return { sign: signAt('Chạm vào đây', at!.p.x, at!.p.y + 0.9, at!.p.z), line: [`Lái thẳng tới ${piece}, chậm thôi. Tay kẹp ở đầu xe chạm vào là tự giữ.`] };
  }
  /** Where the clamps are to touch: the nearest goods that lie free, or the middle of two when both of them fit. And on which side the clamp is that is left. */
  private ahead(m: Mirror, { con, seat, load, p }: Cart, goods: readonly number[]): { p: Vec; side: string } | null {
    const free = mouths(con).filter(({ at }) => !goods.some((id) => load.has(id) && dist(m.items.get(id)!.track.p, at) < BITES));
    if (!free.length) return null;
    const lie = goods.filter((id) => !load.has(id)).map((id) => m.items.get(id)?.track.p).filter((q): q is Vec => !!q && q.y > 1.4)
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const [a, b] = lie;
    if (!a) return null;
    if (free.length > 1) return { p: b && dist(a, b) < PAIR ? v3((a.x + b.x) / 2, a.y, (a.z + b.z) / 2) : a, side: 'trống' };
    const s = partPose(con, seat!);
    return { p: a, side: rotate(qConj(s.q), sub(free[0].at, s.p)).x > 0 ? 'bên trái' : 'bên phải' };
  }
  /** An icebox of the machine with nothing in it, for goods that belong in one. */
  private freeBox(m: Mirror, con: ConView): Vec | null {
    const box = this.trip.holds === 'box' && emptyBoxes(m, con)[0];
    return box ? partPose(con, box).p : null;
  }
  /** Goods on the floor beside a box that is free: there they only spoil. */
  private beside(m: Mirror, { con, load }: Cart): Set<number> {
    return new Set(this.freeBox(m, con) ? [...load].filter((id) => !m.items.get(id)?.boxed) : []);
  }

  private drive(m: Mirror, cart: Cart, goods: readonly number[], touch: boolean, time: number): Aid {
    const { trip } = this;
    const { p, load } = cart;
    const more = trip.holds === 'clamp' && load.size < goods.length ? this.ahead(m, cart, goods) : null;
    if (more && Math.hypot(more.p.x - p.x, more.p.z - p.z) < LEFT) return { sign: signAt('Kẹp nốt thùng này', more.p.x, more.p.y + 0.9, more.p.z), line: [`Giữ được ${load.size}/${goods.length} thùng. Lùi ra rồi lái cho tay kẹp ${more.side} chạm thùng còn lại, hoặc qua cầu luôn rồi về chở chuyến sau.`] };
    const loose = this.beside(m, cart).size;
    // Whoever sat down too soon hears of what still lies beside it.
    const rest = goods.filter((id) => {
      const q = m.items.get(id)?.track.p;
      return q && !load.has(id) && !this.held.has(id) && Math.hypot(q.x - p.x, q.z - p.z) < NEAR;
    }).length;
    const has: Aid['line'] = loose ? [`Mới cất ${load.size - loose}/${goods.length} ${trip.piece} vào thùng giữ nhiệt, ${loose} ${trip.piece} còn nằm ngoài. Bấm `, ['E'], ` ${leave(trip)}, cất nốt cho khỏi hỏng. `] : rest ? [`Mới xếp ${load.size}/${goods.length} ${trip.piece}, còn ${rest} ở gần đây. Bấm `, ['E'], ' xuống xếp nốt, hoặc chở chuyến sau. '] : [`Chở ${load.size}/${goods.length} ${trip.piece}. `];
    if (this.soar) return this.soar.next(p, p.y - this.terrain.ground(p.x, p.y, p.z), time, touch, has, trip.arrive);
    const to = onward(trip, p);
    if (to) {
      const end = to === trip.road.at(-1);
      return { sign: signAt(end ? 'Đỗ ở đây' : 'Đi tới đây', to.x, Math.max(to.y, this.terrain.ground(to.x, 60, to.z)) + (end ? 2.2 : 1.6), to.z), line: [...has, end ? trip.arrive : trip.drive] };
    }
    const z = this.way?.z ?? 40;
    if (p.x > CANAL.x1 + 1) return { line: [...has, trip.arrive] };
    const line: Aid['line'] = ['Chạy chậm, giữ giữa cầu. Xe tự nắn khi bánh gần mép.'];
    const [a, b] = RUNUP;
    // From the store one goes round the workbench, not into it.
    const { back } = trip;
    if (back && p.x < back.x - 1.5) return { sign: signAt('Đi tới đây', back.x, back.y + 1.6, back.z), line: [...has, 'Ra đường đã, rồi thẳng hàng với cầu.'] };
    if (p.x < CANAL.x0 - b - LOOKS) return { sign: signAt('Vào cầu ở đây', Math.max(CANAL.x0 - a, p.x + LOOKS), 4.2, z), line };
    return { sign: signAt('Đi thẳng tới đây', CANAL.x1 + 3, 4.2, z), line };
  }

  /** The cart that is meant: the one with most of the goods on it, or else the nearest. */
  private cart(m: Mirror, goods: readonly number[], me: Vec, ride?: ConView): Cart | null {
    const { near = Infinity, pilot } = this.trip;
    const held = new Set([...m.players.values()].map((p) => p.carry));
    let best: Cart | null = null;
    let most = -Infinity;
    for (const con of m.cons.values()) {
      if (con.anchored || !isMachine(con.parts)) continue;
      const able = this.able(con);
      if (!able) continue;
      const seat = con.parts.find((p) => p.kind === (pilot ? 'autopilot' : 'seat'));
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
      if (this.trip.holds === 'clamp') for (const { at: mouth } of mouths(con)) for (const id of goods) {
        const q = m.items.get(id)?.track.p;
        if (q && dist(q, mouth) < BITES) load.add(id);
      }
      if (!this.trip.could(con.parts, load.size)) continue;
      const p = v3(body.p.x + at.x, body.p.y + at.y, body.p.z + at.z);
      if (con !== ride && !load.size && (Math.hypot(p.x - me.x, p.z - me.z) > near || (near < Infinity && Math.abs(p.y - me.y) > STOREY))) continue;
      const rank = load.size * 100 - Math.hypot(p.x - me.x, p.z - me.z) - (this.goes(able) ? 0 : 50) - (this.trip.afloat && this.lost({ p }) ? 1000 : 0);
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
/** Where the clamps of a machine take hold of things. */
export const mouths = (con: ConView): { at: Vec }[] => con.parts.filter((p) => p.kind === 'clamp').map((p) => ({ at: addScaled(partPose(con, p).p, rotate(con.bodies.get(p.g)!.q, DIRS[p.dir]), CELL) }));
const metres = (rows: number): string => (rows ? `${(rows * CELL).toLocaleString('vi-VN')} m` : 'chưa tới 1 m');
const extent = (l: readonly Part[], k: 'x' | 'z'): [number, number] => [Math.min(...l.map((p) => p[k])), Math.max(...l.map((p) => p[k]))];
