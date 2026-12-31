import type { Mirror } from '@starlight/net';
import { DEPOTS, dist, laneOf, SHY, v3, ZONES, type Part, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { HIGH, signAt, take, type Aid, type Asked } from './bridge';
import { GRIPS, Carting, mouths, type Cart, type Hold } from './carting';
import { friends, sitter } from './friends';
import { landward, Soar } from './soar';
import { homeward, onward, swims, type Trip } from './trips';

const RING = ZONES.frost;
/** A flag this near to the middle of the ring brings the machine down inside it, m. */
const FLAGGED = 1.3;
/** Whoever is on foot this near to the ring is on the frozen island, m: the cove where boats land is on its far side. */
const ISLE = 62;
/** On the island, but out of the way: from there one sees it come down. */
const ASIDE = v3(-84, 4, -112);
/** Goods so high above the ground are on their way, m. */
const OFF = 6;
/** Tea that lasts less than that does not last for the way, s. */
const LASTS = 60;
/** Whoever sits in a machine that has landed is no higher above the ground, m. */
const DOWN = 1.9;
const flat = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.z - b.z);
const flies = (parts: readonly Part[]): boolean => ['fan', 'gyro'].every((k) => parts.some((p) => p.kind === k));

/** Beside the ring, not in it: that has to stay free. */
const LANDS = v3(-96, 4, -80);
const YARD = v3(-72, 3, 50);
const ride = {
  order: 'ghost', plan: 'drone', name: 'Máy bay 8 quạt', short: 'máy bay', needs: 'tám quạt đẩy quay lên trời, con quay, ghế lái và pin',
  could: (parts) => flies(parts) && parts.some((p) => p.kind === 'seat'), afloat: false, holds: 'floor', piece: 'thùng', keeps: '',
  stock: DEPOTS.home, road: [], rows: 0, past: 0, drive: '', arrive: '', near: 60,
} satisfies Omit<Trip, 'yard'>;
const OUT: Trip = { ...ride, yard: YARD, spare: v3(-64, 3, 52), aloft: landward('Đảo Băng', LANDS) };
const BACK: Trip = { ...ride, yard: LANDS, aloft: landward('Bến Xưởng', YARD) };
const POST: Trip = {
  ...ride, plan: 'ghost', name: 'Máy bay tự lái', short: 'máy tự lái', needs: 'tám quạt đẩy quay lên trời, con quay, bộ lái tự động, pin và tay kẹp dưới bụng',
  could: (parts) => (flies(parts) || parts.some((p) => p.kind === 'float')) && ['autopilot', 'clamp'].every((k) => parts.some((p) => p.kind === k)), holds: 'clamp', yard: v3(-72, 3, 40), spare: v3(-62, 3, 42), near: undefined, pilot: true,
};
/** The same way by boat, for whoever would rather sail. */
const LANE = { road: laneOf('frost').road, past: 11, afloat: true, yard: v3(52.2, 0, 49.2), stock: DEPOTS.market };

export interface Flag {
  at: Vec;
  cfg: number;
}
/** Every beacon of the town. */
export const flagsOf = (m: Mirror): Flag[] => [...m.cons.values()].flatMap((c) => c.parts.filter((p) => p.kind === 'beacon').map((p) => ({ at: partPose(c, p).p, cfg: p.cfg })));
/** The order that nobody goes along with: a flag where it is to arrive, and a machine that finds its way there alone. */
export class Ghosting {
  private readonly out: Carting;
  private readonly back: Carting;
  private readonly post: Carting;
  private readonly there = new Soar(OUT.aloft!);
  private readonly home = new Soar(BACK.aloft!);

  constructor(private readonly terrain: Terrain) {
    this.out = new Carting(terrain, OUT);
    this.back = new Carting(terrain, BACK);
    this.post = new Carting(terrain, POST);
  }

  next(m: Mirror, goods: readonly number[], time: number, asked: Asked, hold: Hold): Aid | null {
    const { me } = asked;
    if (!me) return null;
    const flags = flagsOf(m);
    const flag = flags.find((f) => flat(f.at, RING) < FLAGGED);
    const isle = flat(me, RING) < ISLE && me.y > 1;
    const up = !!hold.ride && this.air(me) > DOWN;
    if (!flag) {
      if (isle && !up) return this.plant(m, me, asked, hold, flags);
      // One of two is enough for the flag: the other one gets the machine ready.
      const friend = friends(m).some((p) => flat(p.track.p, RING) < ISLE) || this.flown(m);
      if (!friend || hold.ride) return this.travel(m, time, asked, hold, true);
    } else if (isle && !hold.ride && this.comes(m, goods)) {
      if (flat(me, RING) > SHY + 2) return { line: ['Máy đang tới. Cứ đứng đây xem, đừng lại gần vòng sáng.'] };
      return { sign: signAt('Ra xa tới đây', ASIDE.x, this.terrain.ground(ASIDE.x, 9, ASIDE.z) + 1.6, ASIDE.z), line: [`Máy đang tới. Đứng cách vòng sáng ${SHY} m thì khách mới nhận hàng.`] };
    } else if (isle || up) return this.travel(m, time, asked, hold, false);
    if (hold.ride) return { line: ['Về tới Bến Xưởng rồi. Bấm ', ['E'], ' xuống máy.'] };
    return this.send(m, goods, flag, flags, time, asked, hold);
  }

  /** A friend sits in something that flies, and will be over there in half a minute. */
  private flown(m: Mirror): boolean {
    return [...m.cons.values()].some((c) => {
      const seat = flies(c.parts) && c.parts.find((p) => p.kind === 'seat');
      return !!seat && !!sitter(m, partPose(c, seat).p);
    });
  }
  private air(p: Vec): number {
    return p.y - this.terrain.ground(p.x, p.y, p.z);
  }
  private comes(m: Mirror, goods: readonly number[]): boolean {
    return goods.some((id) => {
      const p = m.items.get(id)?.track.p;
      return p && (this.air(p) > OFF || flat(p, RING) < RING.r + 1);
    });
  }
  private plant(m: Mirror, me: Vec, asked: Asked, hold: Hold, flags: readonly Flag[]): Aid {
    if (hold.ride) return { line: ['Hạ xong rồi. Bấm ', ['E'], ' xuống máy, đi bộ tới vòng sáng cắm cờ hiệu.'] };
    const sign = signAt('Cắm cờ hiệu ở đây', RING.x, RING.y + HIGH, RING.z);
    const off = flags.some((f) => flat(f.at, RING) < RING.r + 3) ? 'Cờ hiệu cắm lệch rồi, máy sẽ đáp ra ngoài. ' : '';
    if (flat(me, RING) > 9) return { sign, line: [off || 'Máy sẽ tự bay tới chỗ có cờ hiệu. ', 'Đi tới vòng sáng, chỗ có nhãn vàng.'] };
    const short = m.town && !m.town.sandbox && !(m.town.bag.chip && m.town.bag.bamboo) ? [' Thiếu gì thì bấm ', ['M'], ' mua.'] as Aid['line'] : [];
    return { sign, foot: { ...v3(RING.x, RING.y, RING.z), part: 'beacon' }, line: [off, ...take(asked, 'beacon'), 'Nhìn xuống giữa vòng sáng rồi ', asked.touch ? 'chạm Đặt.' : 'bấm chuột trái.', ...short] };
  }

  /** Out to the frozen island, or back from there. */
  private travel(m: Mirror, time: number, asked: Asked, hold: Hold, out: boolean): Aid {
    const me = asked.me!;
    const warm = (m.me.fx.find(([k]) => k === 'warm')?.[1] ?? 0) > LASTS;
    const tea: Aid['line'] = out && !warm ? ['Đảo Băng lạnh cóng. Bấm ', ['Tab'], ', vào Ăn uống, uống một ly Trà nóng đã. '] : [];
    if (hold.ride && swims(hold.ride.parts)) {
      const to = out ? onward(LANE, me) : homeward(LANE, me).to;
      const end = !to || to === LANE.road.at(-1) || to === LANE.yard;
      return to ? { sign: signAt(end ? 'Đỗ ở đây' : 'Đi tới đây', to.x, to.y + 1.6, to.z), line: [...tea, out ? 'Đi theo phao đèn sang Đảo Băng.' : 'Cờ hiệu cắm xong rồi. Đi theo phao đèn về chợ.'] } : { line: ['Bấm ', ['E'], ' rời thuyền, lên bờ rồi đi tới vòng sáng.'] };
    }
    const by = out ? this.out : this.back;
    const got = by.machine(m, [], time, asked, hold);
    const why = out ? 'Phải có cờ hiệu ở Đảo Băng thì máy mới biết đường tới. ' : 'Cờ hiệu cắm xong rồi, giờ về Bến Xưởng. ';
    if (!('con' in got)) return { ...got, line: hold.tool.t === 'stamp' ? got.line : [why, ...got.line] };
    const { con, p, seat } = got;
    if (hold.ride === con) return (out ? this.there : this.home).next(p, this.air(p), time, asked.touch, tea, '');
    const at = partPose(con, seat!).p;
    return { sign: signAt('Lên lái', at.x, at.y + 1.3, at.z), board: { con: con.id, load: new Set() }, line: [...(hold.ride ? ['Bấm ', ['E'], ' xuống máy này. '] as Aid['line'] : []), ...(tea.length ? tea : [why]), 'Tới ghế lái máy bay bấm ', ['E'], '.'] };
  }

  /** The machine that goes alone: its goods, its channel, and off. */
  private send(m: Mirror, goods: readonly number[], flag: Flag | undefined, flags: readonly Flag[], time: number, asked: Asked, hold: Hold): Aid {
    const got = this.post.machine(m, goods, time, asked, hold);
    if (!('con' in got)) return got;
    const { con } = got;
    const pilot = partPose(con, got.seat!).p;
    const here = (text: string, p: Vec): Aid['sign'] => signAt(text, p.x, p.y + 0.9, p.z);
    const mouth = mouths(con)[0].at;
    const held = goods.some((id) => dist(m.items.get(id)?.track.p ?? v3(0, -99, 0), mouth) < GRIPS);
    if (!held) return this.load(m, goods, got, mouth, asked);
    if (!flag) return { line: ['Máy có hàng rồi. Đợi bạn trong phố cắm xong cờ hiệu ở Đảo Băng.'] };
    const { cfg } = got.seat!;
    const tune = (asked.touch ? ['chạm nút Kênh'] : ['bấm ', ['G']]) as Aid['line'];
    if (cfg !== flag.cfg) return { sign: here('Đổi kênh ở đây', pilot), line: [`Cờ hiệu ở kênh ${flag.cfg}, máy đang nghe kênh ${cfg}. Nhìn vào bộ lái tự động, `, ...tune, ` cho tới kênh ${flag.cfg}.`] };
    // It takes the nearest one that it hears.
    const wrong = flags.filter((f) => f.cfg === cfg && f !== flag && flat(f.at, RING) > RING.r).find((f) => dist(f.at, pilot) < dist(flag.at, pilot));
    if (wrong) return { sign: here('Cờ này gần hơn', wrong.at), line: ['Máy bay tới cờ hiệu gần nhất cùng kênh, là lá này. Tháo nó ra, hoặc nhìn vào nó rồi ', ...tune, ' cho sang kênh khác.'] };
    if (!con.live) return { sign: here('Cho máy bay', pilot), line: ['Đủ cả rồi. Nhìn vào máy, ', ...(asked.touch ? ['chạm Thả cho chạy'] : ['bấm ', ['F']]) as Aid['line'], ' là nó tự bay.'] };
    const near = friends(m).find((p) => flat(p.track.p, RING) < SHY);
    if (near) return { line: [`${near.name} đang đứng gần vòng sáng ở Đảo Băng. Phải cách ${SHY} m thì khách mới nhận.`] };
    return { line: ['Máy tự tìm đường tới cờ hiệu. Đừng đi theo: không ai được đứng cách vòng sáng dưới ', `${SHY} m.`] };
  }
  private load(m: Mirror, goods: readonly number[], { con }: Cart, mouth: Vec, { me, touch }: Asked): Aid {
    const carry = m.players.get(m.you)?.carry ?? 0;
    if (goods.includes(carry)) return { sign: signAt('Đưa vào tay kẹp', mouth.x, mouth.y + 1.4, mouth.z), board: { con: con.id, load: new Set([carry]) }, line: ['Đứng sát máy, nhìn vào tay kẹp dưới bụng nó rồi bấm ', ['E'], '.', ...(con.live ? [' Máy đang chạy thì ', ...(touch ? ['chạm Giữ lại để sửa'] : ['bấm ', ['F'], ' giữ lại']), ' đã.'] as Aid['line'] : [])] };
    const friend = friends(m).find((p) => goods.includes(p.carry));
    if (friend) return { line: [`${friend.name} đang ôm thùng hàng tới máy.`] };
    const it = goods.map((id) => m.items.get(id)?.track.p).filter((p): p is Vec => !!p && p.y > 1.4).sort((a, b) => flat(a, me!) - flat(b, me!))[0];
    if (!it) return { line: ['Thùng hàng rơi mất rồi. Bấm ', ['J'], ' mở sổ đơn để xin lại hàng.'] };
    return { sign: signAt('Ôm thùng này', it.x, it.y + 0.8, it.z), line: ['Bấm ', ['E'], ' ôm thùng hàng, mang tới đặt vào tay kẹp dưới bụng máy.'] };
  }
}
