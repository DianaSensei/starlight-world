import type { MatId } from './materials';
import { BUILDINGS, HOMES, PEOPLE, type Person } from './town';
import { DAY_SECONDS, fairAt, resourceNodes, type ResourceNode, type Terrain } from './terrain';
import { Ways, type Pt } from './ways';
import { dayAt, wetHours, type SkyWish } from './weather';

/** What a resident is up to. `in`: at home, not to be seen. */
export type Doing = 'in' | 'sell' | 'stand' | 'sit' | 'doze' | 'run' | 'stroll' | 'drum' | 'watch' | 'water' | 'load';
interface Place extends Pt {
  yaw: number;
  doing: Doing;
  /** Height of the seat, m. */
  seat?: number;
  /** Height of what they stand on, m. */
  on?: number;
  /** Under the open sky: nobody stays there in the rain. */
  open?: boolean;
  /** Round and round something: its middle, the radius, and the speed, negative the other way round. */
  loop?: { x: number; z: number; r: number; v: number };
}
export interface Resident extends Person {
  /** 1 is a grown bean. */
  size: number;
  /** Legs, m/s. */
  pace: number;
  home: number;
}
/** People of the night market. They live there, and hand out side orders. */
export const RESIDENTS: readonly Resident[] = ([
  { name: 'Bé Na', color: 8, hat: 'h_cat', home: 0, size: 0.8, pace: 2, idle: 'Bạn chơi đuổi bắt không?' },
  { name: 'Anh Lực', color: 2, hat: 'h_band', home: 2, size: 1.2, pace: 1.7, idle: 'Khiêng gì cứ gọi anh.' },
  { name: 'Dì Út', color: 4, hat: 'h_cone', home: 0, size: 1.08, pace: 1.5, idle: 'Dưa hôm nay ngọt lắm.' },
  { name: 'Cụ Đồ', color: 9, hat: 'h_turban', home: 3, size: 1.02, pace: 1.05, idle: 'Chữ xấu cũng được, miễn là mình viết.' },
  { name: 'Chị Mận', color: 5, hat: 'h_flower', home: 2, size: 1.06, pace: 1.6, idle: 'Vải mới nhuộm, đừng chạm vào nhé.' },
  { name: 'Thằng Tí', color: 7, hat: 'h_propel', home: 1, size: 0.84, pace: 2.2, idle: 'Tớ chạy nhanh nhất phố đấy.' },
  { name: 'Cô Ba', color: 1, hat: 'h_bowl', home: 1, size: 1.12, pace: 1.45, idle: 'Ăn gì chưa cháu?' },
] as const).map((r, i) => ({ ...r, no: PEOPLE.length + i, x: 0, y: 3, z: 0, yaw: 0 }));
/** Everybody with a name, by number: first those who stay at their posts. */
export const FOLKS: readonly Person[] = [...PEOPLE.map((p, no) => ({ ...p, no })), ...RESIDENTS];
export const folkByName = (name: string): Person | undefined => FOLKS.find((p) => p.name === name);

/** What each of them loves, likes well enough, and would rather not have. */
export interface Taste {
  love: readonly MatId[];
  like: readonly MatId[];
  no: readonly MatId[];
}
export const TASTES: Record<string, Taste> = {
  'Bác Mộc': { love: ['friedrice'], like: ['hottea', 'riceball'], no: ['pop'] },
  'Cô Sen': { love: ['icetea'], like: ['candy', 'chili'], no: ['noodles'] },
  'Chú Tám': { love: ['stew'], like: ['hottea', 'noodles'], no: ['candy'] },
  'Ông Năm': { love: ['noodles'], like: ['riceball', 'coconut'], no: ['pop'] },
  'Chị Than': { love: ['icetea'], like: ['pop', 'ice'], no: ['hottea', 'noodles'] },
  'Sư thầy Mây': { love: ['hottea'], like: ['riceball', 'beans'], no: ['noodles', 'pop'] },
  'Bà Tuyết': { love: ['hottea'], like: ['stew', 'noodles'], no: ['icetea', 'ice'] },
  'Bé Na': { love: ['candy'], like: ['pop', 'coconut'], no: ['noodles', 'chili'] },
  'Anh Lực': { love: ['friedrice'], like: ['riceball', 'stew'], no: ['candy'] },
  'Dì Út': { love: ['hottea'], like: ['candy', 'coconut'], no: ['pop'] },
  'Cụ Đồ': { love: ['hottea'], like: ['charcoal', 'riceball'], no: ['noodles', 'pop'] },
  'Chị Mận': { love: ['soap'], like: ['icetea', 'candy'], no: ['stew'] },
  'Thằng Tí': { love: ['pop'], like: ['spark', 'candy'], no: ['stew', 'hottea'] },
  'Cô Ba': { love: ['chili'], like: ['oil', 'salt', 'icetea'], no: ['noodles'] },
};

const M = { x: 14, z: 38 };
const all = (kind: string, pad = 'market'): typeof BUILDINGS[number][] => BUILDINGS.filter((b) => b.kind === kind && b.pad === pad);
const beside = (b: { x: number; z: number; yaw: number }, x: number, z: number): Pt => ({ x: b.x + Math.cos(b.yaw) * x + Math.sin(b.yaw) * z, z: b.z - Math.sin(b.yaw) * x + Math.cos(b.yaw) * z });
const STALLS = all('stall');
const TABLES = all('table');
const DRUM = all('drum')[0];
const SHOW = all('zoetrope')[0];
const PLANTERS = all('planter');

const door = (h: number): Place => ({ ...beside(HOMES[h], 0, 2.75), yaw: HOMES[h].yaw, doing: 'in' });
/** In front of a corner of a stall, where the goods do not hide them. */
const shop = (i: number, side: 1 | -1 = 1): Place => ({ ...beside(STALLS[i], side * 2.05, 1.1), yaw: STALLS[i].yaw - side * 0.25, doing: 'sell' });
const seat = (t: number, k: number, doing: Doing = 'sit'): Place => {
  const a = (k / 3) * Math.PI * 2 + 0.5;
  const at = beside(TABLES[t], Math.cos(a), Math.sin(a));
  return { ...at, yaw: Math.atan2(TABLES[t].x - at.x, TABLES[t].z - at.z), doing, seat: 0.52 };
};
/** On the bench round the old tree, looking out. */
const bank = (deg: number, doing: Doing = 'sit'): Place => {
  const a = (deg * Math.PI) / 180;
  return { x: M.x + Math.sin(a) * 2.3, z: M.z + Math.cos(a) * 2.3, yaw: a, doing, seat: 0.52 };
};
const quay = (i: number, doing: Doing = 'watch'): Place => ({ x: 46.4 - (i % 2) * 0.7, z: 46.6 + i * 1.15, yaw: Math.PI / 2, doing, open: true });
const drum = (): Place => ({ ...beside(DRUM, 0, 1.05), yaw: DRUM.yaw + Math.PI, doing: 'drum', on: 0.34, open: true });
const show = (deg: number): Place => {
  const a = (deg * Math.PI) / 180;
  return { x: SHOW.x + Math.sin(a) * 1.9, z: SHOW.z + Math.cos(a) * 1.9, yaw: a + Math.PI, doing: 'stand', open: true };
};
const chase = (r: number, v: number, doing: Doing = 'run'): Place => ({ x: M.x, z: M.z + r, yaw: 0, doing, open: true, loop: { x: M.x, z: M.z, r, v } });
const water = (i: number): Place => ({ ...beside(PLANTERS[i], 0, 0.85), yaw: PLANTERS[i].yaw + Math.PI, doing: 'water', open: true });
/** At the edge of the festival ground towards the sea, with the ropes and the poles in front. */
const fan = (i: number): Place => ({ ...fairAt(-3.2 + i * 1.5, -7.45 + (i % 2) * 0.22), yaw: Math.atan2(0.6, 0.8), doing: 'watch', open: true });
/** Once there are festivals, that is from the second day on, they go there instead. */
const feast = (d: number, i: number, other: Place): Place => (d ? fan(i) : other);
const crates = (): Place => ({ x: 41.2, z: 52.6, yaw: 1.2, doing: 'load', open: true });

/** Hour and place; a day begins and ends at home. `d` counts the days, so that not all of them are alike. */
type Plan = (d: number) => [number, Place][];
const PLANS: Record<string, Plan> = {
  'Bé Na': (d) => [[7.1, chase(5.4, 2.7)], [8.8, seat(2, 0)], [11.2, seat(0, 1)], [12.5, door(0)], [14.4, d % 2 ? show(200) : quay(1)], [15.8, chase(5.4, 2.7)], [17, shop(0, -1)], [18.1, feast(d, 2, show(150))], [19.4, quay(2)], [21, shop(0, -1)], [21.9, door(0)]],
  'Thằng Tí': (d) => [[6.8, chase(6.1, 2.9)], [8.9, seat(2, 1)], [11.3, seat(3, 0)], [12.4, d % 2 ? bank(200, 'doze') : door(1)], [14.2, quay(0)], [15.8, chase(6.1, 2.9)], [17.6, drum()], [18.4, feast(d, 3, show(210))], [19.9, quay(3)], [21.1, chase(6.1, 2.9)], [22.2, door(1)]],
  'Anh Lực': (d) => [[6.4, quay(5)], [7.4, shop(1)], [9.2, crates()], [9.7, shop(1)], [10.2, crates()], [10.7, shop(1)], [11.6, seat(1, 0)], [12.8, bank(100, 'doze')], [14.5, crates()], [15, shop(1)], ...(d % 2 ? [[15.6, crates()], [16.1, shop(1)]] as [number, Place][] : []), [18.9, feast(d, 0, quay(5))], [21, shop(1)], [22.6, door(2)]],
  'Dì Út': () => [[6, shop(0)], [11.3, seat(0, 0)], [12.6, door(0)], [14.2, shop(0)], [22.4, door(0)]],
  'Cụ Đồ': (d) => [[5.6, chase(15, -1.05, 'stroll')], [7.2, shop(6)], [8.7, seat(2, 2)], [11.4, door(3)], [14, d % 3 ? bank(250) : seat(3, 1)], [16.2, shop(6)], ...(d ? [[17.3, fan(4)], [19.2, shop(6)]] as [number, Place][] : []), [21.3, door(3)]],
  'Chị Mận': (d) => [[6.7, shop(4)], [9.3, water(6)], [9.7, water(5)], [10.1, water(4)], [10.6, shop(4)], [11.5, seat(1, 1)], [12.8, door(2)], [14.6, shop(4)], ...(d % 2 ? [[16, bank(300)], [16.8, shop(4)]] as [number, Place][] : []), [18.6, feast(d, 1, quay(4))], [20.4, shop(4)], [22.3, door(2)]],
  'Cô Ba': (d) => [[5.3, shop(7, -1)], [10.4, door(1)], [11.5, seat(3, 2)], [12.7, door(1)], [15.2, d % 2 ? bank(330) : shop(7, -1)], [16.4, shop(7, -1)], [23.3, door(1)]],
};

interface Leg {
  from: number;
  place: Place;
  start?: Pt;
  path?: Pt[];
  long?: number;
}
export interface Stand extends Pt {
  yaw: number;
  doing: Doing;
  /** Speed over the ground, m/s. */
  speed: number;
  seat: number;
  /** Height of what they stand on, m. */
  on: number;
  /** Can be seen and spoken to. */
  out: boolean;
  /** Carries a crate from the quay to the shop. */
  load: boolean;
}
const HOUR = DAY_SECONDS / 24;

/** Where every resident is at any moment. Follows from the clock and the weather alone, so nothing has to be sent or kept. */
export class Townsfolk {
  private ways?: Ways;
  private readonly days: { day: number; wish?: SkyWish; legs: Leg[] }[] = [];

  constructor(private readonly terrain: Terrain, private readonly nodes: () => readonly ResourceNode[] = () => resourceNodes(terrain)) {}

  /** The day of a resident with the rainy hours taken out of it. */
  legs(i: number, day: number, wish?: SkyWish): Leg[] {
    const had = this.days[i];
    if (had && had.day === day && had.wish === wish) return had.legs;
    const r = RESIDENTS[i];
    const late = (((day * 7 + i * 5) % 9) - 4) * 0.035;
    let legs: Leg[] = [{ from: 5, place: door(r.home) }, ...PLANS[r.name](day).map(([h, place]) => ({ from: h + late, place }))];
    for (const w of wetHours(day, wish)) {
      const from = w.from - 0.25;
      const cut: Leg[] = [];
      legs.forEach((l, k) => {
        const until = legs[k + 1]?.from ?? 29;
        if (l.place.doing === 'in' || !(w.hard || l.place.open) || until <= from || l.from >= w.to) return void cut.push(l);
        if (l.from < from) cut.push(l);
        // Too short a walk out is not worth it.
        cut.push({ from: Math.max(from, l.from), place: door(r.home) });
        if (until > w.to + 0.6) cut.push({ from: w.to + 0.1, place: l.place });
      });
      legs = cut;
    }
    // Nobody sets out for a place they would have to leave at once.
    legs = legs.filter((l, k) => !k || (legs[k + 1]?.from ?? 29) - l.from > 0.65 / r.pace);
    legs = legs.filter((l, k) => !k || l.place.doing !== 'in' || legs[k - 1].place.doing !== 'in');
    this.days[i] = { day, wish, legs };
    return legs;
  }

  private walked(legs: Leg[], k: number, h: number, pace: number): { l: Leg; far: number } {
    const l = legs[k];
    if (!l.path) {
      this.ways ??= new Ways(this.terrain, this.nodes());
      l.start = k ? this.spot(legs, k - 1, l.from, pace) : l.place;
      l.path = k ? this.ways.path(l.start, l.place) : [l.place, l.place];
      l.long = 0;
      for (let j = 1; j < l.path.length; j++) l.long += Math.hypot(l.path[j].x - l.path[j - 1].x, l.path[j].z - l.path[j - 1].z);
    }
    return { l, far: (h - l.from) * HOUR * pace };
  }
  private spot(legs: Leg[], k: number, h: number, pace: number): Pt & { yaw: number; there: boolean } {
    const { l, far } = this.walked(legs, k, h, pace);
    const p = l.place;
    if (far >= l.long!) {
      if (!p.loop) return { x: p.x, z: p.z, yaw: p.yaw, there: true };
      const { x, z, r, v } = p.loop;
      const a = ((far - l.long!) / pace) * (v / r);
      return { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, yaw: a + (Math.sign(v) * Math.PI) / 2, there: true };
    }
    let left = far;
    for (let j = 1; j < l.path!.length; j++) {
      const a = l.path![j - 1];
      const b = l.path![j];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (left <= d && d > 0) return { x: a.x + ((b.x - a.x) * left) / d, z: a.z + ((b.z - a.z) * left) / d, yaw: Math.atan2(b.x - a.x, b.z - a.z), there: false };
      left -= d;
    }
    return { x: p.x, z: p.z, yaw: p.yaw, there: true };
  }

  /** Resident number `i` of `RESIDENTS` at a moment of world time. */
  at(i: number, t: number, wish?: SkyWish): Stand {
    const { day, h } = dayAt(Math.max(0, t));
    const legs = this.legs(i, day, wish);
    let k = legs.length - 1;
    while (k > 0 && legs[k].from > h) k--;
    const { pace } = RESIDENTS[i];
    const p = this.spot(legs, k, h, pace);
    const { doing, loop, seat = 0, on = 0 } = legs[k].place;
    return { x: p.x, z: p.z, yaw: p.yaw, doing: p.there ? doing : 'stand', speed: p.there ? Math.abs(loop?.v ?? 0) : pace, seat: p.there ? seat : 0, on: p.there ? on : 0, out: !p.there || doing !== 'in', load: k > 0 && legs[k - 1].place.doing === 'load' && doing === 'sell' && !p.there };
  }
  /** Where anybody with a name stands, or nothing while they are at home. */
  find(no: number, t: number, wish?: SkyWish): { x: number; y: number; z: number } | undefined {
    if (no < PEOPLE.length) return PEOPLE[no];
    if (!RESIDENTS[no - PEOPLE.length]) return undefined;
    const s = this.at(no - PEOPLE.length, t, wish);
    return s.out ? { x: s.x, y: this.terrain.at(s.x, s.z) + s.seat + s.on, z: s.z } : undefined;
  }
}
