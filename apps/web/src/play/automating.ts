import type { ConView, Mirror } from '@starlight/net';
import { blueprintCost, blueprintLevel, dist, gameDay, lack, marketAt, MARKETS, MATS, PACK, partDef, PLACE_NAMES, presetPlan, priceOf, put, REGULARS, stepOf, v3, wants, ZONES, type Bag, type Part, type PresetId, type Terrain, type TownState, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { HIGH, signAt, type Aid, type Asked, type Foot, type Line } from './bridge';
import { Carting, type Hold } from './carting';
import { cooking } from './dealing';
import { flagsOf, type Flag } from './flags';
import { friends } from './friends';
import { flagIn, flat, inTheWay, planting, tune } from './planting';
import type { Trip } from './trips';

const [WORKS, FERRY] = ['works', 'ferry'].map((id) => presetPlan(id as PresetId));
/** The town has all that both drawings are made of from this level on. */
export const AUTO_LEVEL = Math.max(blueprintLevel(WORKS), blueprintLevel(FERRY));
/** Channels a flag can have. */
const CHANNELS = partDef('beacon').cfg!.values as readonly number[];
/** A flag so near to the packing machine calls the machines home, m. */
const HOME = 12;
/** What wants no hand of anybody is said for so long, s. */
const BRIEF = 20;
/** Where there is room for the drawings, at home and at the market, and how far around each of them has to be empty, m. */
export const SHOPS: readonly Vec[] = [v3(-72, 3, 38), v3(-60, 3, 42), v3(-78, 3, 42), v3(-56, 3, 52)];
export const YARDS: readonly Vec[] = [v3(-66, 3, 46), v3(-56, 3, 44), v3(-80, 3, 44), v3(-50, 3, 50), v3(16, 3, 52), v3(38, 3, 38), v3(30, 3, 50)];
const ROOM = { works: 4.2, ferry: 2.8, stove: 1.6 } as const;
/** Where a stove stands in nobody's way: on the floor of the station it would stop the belt. */
export const STOVES: readonly Vec[] = [v3(-66, 3, 38), v3(-66, 3, 34), v3(-60, 3, 36), v3(-76, 3, 33)];

const ferry = {
  order: 'auto', plan: 'ferry', name: FERRY.name, short: 'máy chở hàng', needs: 'tám quạt đẩy quay lên trời, con quay, hai bộ lái tự động, pin và tay kẹp dưới bụng',
  could: (parts) => pilots(parts).length > 1 && ['fan', 'gyro', 'clamp'].every((k) => parts.some((p) => p.kind === k)), afloat: false, holds: 'clamp', piece: 'thùng',
  stock: YARDS[0], road: [], rows: 0, past: 0, drive: '', arrive: '', pilot: true,
} satisfies Omit<Trip, 'yard'>;
const pilots = (parts: readonly Part[]): Part[] => parts.filter((p) => p.kind === 'autopilot');
const low = (s: string): string => s[0].toLowerCase() + s.slice(1);

/** What the machines that serve a customer alone still cost, with what the town has already. */
export function autoCost(m: Mirror, t: TownState): number {
  const need: Bag = {};
  if (!shopOf(m)) put(need, blueprintCost(WORKS));
  if (![...m.cons.values()].some((c) => !c.anchored && ferry.could(c.parts))) put(need, blueprintCost(FERRY));
  put(need, partDef('beacon').cost);
  return priceOf(lack(t.bag, need));
}

interface Shop {
  con: ConView;
  packer: Part;
  at: Vec;
}
/** The packing machine that the store reaches. */
function shopOf(m: Mirror): Shop | undefined {
  for (const con of m.cons.values()) for (const packer of con.parts) {
    if (packer.kind !== 'packer') continue;
    const { p: at } = partPose(con, packer);
    const place = marketAt(at);
    if (place && MARKETS[place].store) return { con, packer, at };
  }
  return undefined;
}
/** Which autopilot brings it home: the one that works the clamp there, not only after a while. */
export function homing({ parts, wires }: Pick<ConView, 'parts' | 'wires'>): [out: Part, home: Part] {
  const all = pilots(parts);
  const kind = new Map(parts.map((p) => [p.id, p.kind]));
  const clamps = (from: number, seen = new Set<number>()): boolean => wires.some((w) => {
    if (w.a !== from || seen.has(w.b)) return false;
    seen.add(w.b);
    const k = kind.get(w.b);
    return k === 'clamp' || ((k === 'or' || k === 'and') && clamps(w.b, seen));
  });
  const home = all.find((p) => clamps(p.id)) ?? all[1];
  return [all.find((p) => p !== home)!, home];
}

/**
 * The way to goods that arrive by themselves, for whoever has asked to be shown: a station that packs, a machine that flies between two flags, and one of
 * those in the ring of the customer. What comes next is seen from what there is, so several can build at once and in any order.
 */
export class Automating {
  private readonly room: Record<keyof typeof ROOM, Foot> = { works: SHOPS[0], ferry: YARDS[0], stove: STOVES[0] };
  private roomAt = -1;
  private by: { key: string; trip: Carting };
  private said = '';
  private saidAt = 0;

  constructor(private readonly terrain: Terrain) {
    this.by = this.carting();
  }

  next(m: Mirror, time: number, asked: Asked, hold: Hold): Aid | null {
    const t = m.town;
    const { me, touch } = asked;
    const place = Object.keys(t?.regulars ?? {}).find((k) => t!.regulars[k].on && t!.regulars[k].auto);
    if (!t || !me || !place) return null;
    const ring = ZONES[place];
    const { who } = REGULARS[place];
    const { mat } = stepOf(place, t.regulars[place].grade);
    const dish = low(MATS[mat].name);
    const flags = flagsOf(m);
    const there = flagIn(flags, ring);
    const shop = shopOf(m);
    const home = shop && flags.filter((f) => dist(f.at, shop.at) < HOME).sort((a, b) => dist(a.at, shop.at) - dist(b.at, shop.at))[0];
    const plane = this.plane(m, time, asked, hold);
    const [out, back] = 'con' in plane ? homing(plane.con) : [];
    const want = channel(flags, there, home?.cfg, out?.cfg);
    // Whoever is with the customer sees to the flag there first: it is a long way back.
    if (marketAt(me) === place) {
      const old = inTheWay(m, ring);
      if (old) return this.shove(old, hold);
      if (!there) return planting(m, ring, flags, asked, hold);
      if (there.cfg !== want) return this.turned(there, want, flags, touch);
    }
    if (!shop) return this.station(t, time, asked, hold);
    const sign = (text: string, p: Vec): Aid['sign'] => signAt(text, p.x, p.y + HIGH, p.z);
    const go: Line = touch ? ['chạm Thả cho chạy'] : ['bấm ', ['F']];
    if (shop.packer.good !== mat) return { sign: sign('Chọn món ở đây', shop.at), line: [`${who} cần ${dish}. Nhìn vào Máy đóng thùng, `, ...(touch ? ['chạm Chọn món'] : ['bấm ', ['E']] as Line), `, rồi chọn ${dish}.`] };
    if (!home) return { sign: sign('Cắm cờ gần đây', shop.at), line: ['Máy chở hàng cần một cờ hiệu để biết đường về. Cắm một lá cạnh sàn đáp của trạm.'] };
    if (!shop.con.live) return { sign: sign('Cho trạm chạy', shop.at), line: ['Trạm chọn món xong rồi. Nhìn vào trạm, ', ...go, ' là nó tự lấy hàng trong kho ra đóng thùng.'] };
    // The first crate before the machine: that one leaves its yard with whatever lies there, and nobody wants to see it come empty.
    const packed = [...m.items.values()].some((i) => i.load?.mat === mat && !i.load.moved);
    if (!packed && !t.sandbox && (t.bag[mat] ?? 0) < PACK) return cooking(m, mat, who, asked, hold, this.room.stove) ?? { line: [`Kho có ${t.bag[mat] ?? 0}/${PACK} ${dish}, chưa đủ một thùng. Món này làm ở lò phản ứng.`] };
    if (!('con' in plane)) return plane.line.some((l) => typeof l === 'string' && l.includes('còn thiếu chừng')) ? this.brief('poor-ferry', plane, time) : plane;
    const { con } = plane;
    for (const [p, cfg, to] of [[back!, home.cfg, 'về trạm'], [out!, want, `tới ${PLACE_NAMES[place]}`]] as const) {
      if (p.cfg !== cfg) return { sign: signAt('Đổi kênh ở đây', ...at(con, p)), knob: { con: con.id, part: p.id }, line: [`Bộ lái này lo chuyến ${to}, phải nghe kênh ${cfg} mà đang ở kênh ${p.cfg}. Nhìn vào nó, `, ...tune(touch), ` cho tới kênh ${cfg}.`] };
    }
    if (!con.live) return { sign: signAt('Cho máy bay', ...at(con, out!)), line: ['Máy chở hàng nghe đúng hai kênh rồi. Nhìn vào máy, ', ...go, there ? ' là nó tự đi tự về.' : ' để nó ôm thùng đợi sẵn. Có cờ ở nơi giao là nó tự bay.'] };
    if (!there) {
      const friend = friends(m).find((p) => marketAt(p.track.p) === place);
      if (friend) return { line: [`${friend.name} đang ở ${PLACE_NAMES[place]}. Đợi bạn ấy cắm cờ hiệu giữa vòng sáng là máy tự bay.`] };
      return { sign: signAt('Cắm cờ hiệu ở đây', ring.x, ring.y + HIGH, ring.z), line: [`Chỉ còn thiếu lá cờ ở nơi giao. Sang ${PLACE_NAMES[place]}, cắm một cờ hiệu giữa vòng sáng của ${who}.`] };
    }
    if (there.cfg !== want) return this.turned(there, want, flags, touch);
    if (!wants(place, t.regulars[place], gameDay(m.shown))) return this.brief('rest', { line: [`Hôm nay ${who} nhận đủ rồi. Trạm đóng sẵn thùng, sáng mai máy tự chở tiếp.`] }, time);
    return this.brief('runs', { sign: signAt('Máy đang chở', ...at(con, out!)), line: [`Máy tự lo từ đây: đóng thùng, chở tới ${PLACE_NAMES[place]} rồi quay về. Bạn đi làm việc khác cũng được.`] }, time);
  }

  /** Says a thing for a while, and once more when something else has come in between. */
  private brief(key: string, aid: Aid, time: number): Aid | null {
    if (this.said !== key) [this.said, this.saidAt] = [key, time];
    return time - this.saidAt < BRIEF ? aid : null;
  }
  /** An old machine stands where the new one is to come down. */
  private shove({ con, at: p }: NonNullable<ReturnType<typeof inTheWay>>, { ride }: Hold): Aid {
    const how: Line = ride === con ? ['Lái nó ra khỏi vòng rồi xuống.'] : [...(ride ? ['Bấm ', ['E'], ' xuống đã. '] as Line : []), con.parts.some((x) => x.kind === 'seat') ? 'Lái nó đi, hoặc nhìn vào nó, bấm ' : 'Nhìn vào nó, bấm ', ['B'], ', chọn Của bạn, Tháo cả máy để lấy lại nguyên liệu.'];
    return { sign: signAt('Dời máy này ra', p.x, p.y + HIGH, p.z), line: ['Máy cũ đang đứng giữa vòng sáng, máy bay không có chỗ đáp. ', ...how] };
  }
  private turned(f: Flag, cfg: number, flags: readonly Flag[], touch: boolean): Aid {
    const twin = flags.some((o) => o !== f && o.cfg === f.cfg);
    return { sign: signAt('Đổi kênh ở đây', f.at.x, f.at.y + 0.9, f.at.z), line: [twin ? `Kênh ${f.cfg} đã có cờ khác, máy sẽ bay nhầm. ` : `Máy chở hàng nghe kênh ${cfg}. `, 'Nhìn vào cờ này, ', ...tune(touch), ` cho tới kênh ${cfg}.`] };
  }
  /** The packing station, where there is room for it. */
  private station(t: TownState, time: number, { touch }: Asked, hold: Hold): Aid | null {
    const yard = this.room.works;
    const sign = signAt('Dựng trạm ở đây', yard.x, yard.y + HIGH, yard.z);
    const poor = t.sandbox ? 0 : Math.max(0, priceOf(lack(t.bag, blueprintCost(WORKS))) - t.xu);
    if (poor) return this.brief('poor-works', { sign, line: [`${WORKS.name} còn thiếu chừng ${poor} Xu. Giao thêm vài chuyến, hoặc làm Đề hôm nay trong sổ đơn.`] }, time);
    if (hold.tool.t === 'stamp') return { sign, foot: { ...yard, plan: 'works' }, line: ['Nhìn xuống chỗ có nhãn vàng rồi ', touch ? 'chạm Dựng.' : 'bấm chuột trái.', ' Thiếu gì thì bấm ', ['M'], touch ? '.' : ' mua đủ.'] };
    return { sign, line: ['Đầu tiên là trạm tự đóng thùng. Bấm ', ['B'], `, chọn ${WORKS.name} rồi dựng ở chỗ có nhãn vàng.`] };
  }
  /** The machine that flies there and back, or what has to be done to have one. */
  private plane(m: Mirror, time: number, asked: Asked, hold: Hold): ReturnType<Carting['machine']> {
    this.look(m, time);
    const { x, z } = this.room.ferry;
    if (this.by.key !== `${x},${z}`) this.by = this.carting();
    return this.by.trip.machine(m, [], time, asked, hold);
  }
  private carting(): Automating['by'] {
    const yard = this.room.ferry;
    return { key: `${yard.x},${yard.z}`, trip: new Carting(this.terrain, { ...ferry, yard }) };
  }
  /** Where the drawings are to go up: the first place where nothing else stands, for the machine the nearest one to the station. */
  private look(m: Mirror, time: number): void {
    if (time < this.roomAt) return;
    this.roomAt = time + 0.5;
    const parts = [...m.cons.values()].flatMap((c) => c.parts.map((p) => partPose(c, p).p));
    const free = (q: Vec, r: number): boolean => !parts.some((p) => flat(p, q) < r && Math.abs(p.y - q.y) < 4);
    const shop = shopOf(m)?.at;
    const yards = shop ? [...YARDS].sort((a, b) => flat(a, shop) - flat(b, shop)) : YARDS;
    // Where the sign stands it stays for as long as it can.
    for (const [k, all] of [['works', SHOPS], ['ferry', yards], ['stove', STOVES]] as const) if (!free(this.room[k], ROOM[k]) || (k === 'ferry' && shop && flat(this.room[k], shop) > 30)) this.room[k] = all.find((q) => free(q, ROOM[k])) ?? all[0];
  }
}
const at = (con: ConView, p: Part): [number, number, number] => {
  const { p: q } = partPose(con, p);
  return [q.x, q.y + 0.9, q.z];
};

/** The channel for the flag of the customer: its own if no other flag has that, or else what the machine listens to, or the first one that is free. */
export function channel(flags: readonly Flag[], there: Flag | undefined, home: number | undefined, out: number | undefined): number {
  const used = new Set(flags.filter((f) => f !== there).map((f) => f.cfg));
  if (home) used.add(home);
  const free = (c: number | undefined): c is number => !!c && !used.has(c);
  return [there?.cfg, out, ...CHANNELS].find(free) ?? there?.cfg ?? CHANNELS[0];
}
