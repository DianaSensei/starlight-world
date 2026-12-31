import type { Cargo } from './cargo';
import type { Construct, Part } from './construct';
import type { Game } from './game';
import { clamp, dist, v3, type Vec } from './math';
import { MATS, put, type Bag, type MatId } from './materials';
import { partDef } from './parts';
import type { Player } from './players';
import { hourAt, SKY, sunlight } from './terrain';
import { PLACE_NAMES } from './town';

/** Where customers live. `far` is what they pay on top, because hardly anything gets there. */
export interface Market {
  x: number;
  z: number;
  r: number;
  crowd: number;
  far: number;
  /** The town store reaches here: goods go from the bag straight onto a counter. */
  store?: boolean;
}
export const MARKETS: Record<string, Market> = {
  home: { x: -72, z: 40, r: 46, crowd: 0.5, far: 1, store: true },
  market: { x: 12, z: 44, r: 52, crowd: 1.2, far: 1, store: true },
  hill: { x: 24, z: -60, r: 44, crowd: 0.5, far: 1.4 },
  village: { x: 126, z: 72, r: 46, crowd: 0.7, far: 1.5 },
  frost: { x: -95, z: -84, r: 46, crowd: 0.45, far: 2.1 },
  forge: { x: 112, z: -60, r: 50, crowd: 0.6, far: 1.9 },
  sky: { x: SKY.x, z: SKY.z, r: 24, crowd: 0.35, far: 2.8 },
};
export function marketAt(p: Vec): string | undefined {
  if (p.y > SKY.h - 8) return Math.hypot(p.x - SKY.x, p.z - SKY.z) < MARKETS.sky.r ? 'sky' : undefined;
  let best: string | undefined;
  let near = 1;
  for (const [id, m] of Object.entries(MARKETS)) {
    const d = Math.hypot(p.x - m.x, p.z - m.z) / m.r;
    if (id !== 'sky' && d < near) {
      near = d;
      best = id;
    }
  }
  return best;
}

const bump = (h: number, at: number, wide: number): number => Math.exp(-(((((h - at + 36) % 24) - 12) / wide) ** 2));
const meal = (h: number): number => 0.35 + bump(h, 7, 1.2) + bump(h, 12, 1.2) + bump(h, 19, 1.6);
const thirst = (t: number): number => clamp((t - 18) / 11, 0.05, 2.4);
const chill = (t: number): number => clamp((22 - t) / 12, 0.12, 2.4);
interface Scene {
  place: string;
  /** Air, °C. */
  t: number;
  hour: number;
}
/** How much people somewhere want a thing: 1 is ordinary. Weather, the clock and their work decide. */
const WANTS: Partial<Record<MatId, (s: Scene) => number>> = {
  water: (s) => 0.7 * thirst(s.t),
  icetea: (s) => thirst(s.t),
  pop: (s) => 0.8 * thirst(s.t) + (s.place === 'market' ? 0.3 : 0),
  hottea: (s) => chill(s.t),
  noodles: (s) => meal(s.hour) * clamp((30 - s.t) / 14, 0.35, 1.8),
  riceball: (s) => meal(s.hour),
  friedrice: (s) => 1.1 * meal(s.hour),
  stew: (s) => 0.9 * meal(s.hour) * clamp((34 - s.t) / 14, 0.4, 1.5),
  grilled: (s) => 1.2 * meal(s.hour),
  sour: (s) => meal(s.hour) * clamp((36 - s.t) / 14, 0.5, 1.4),
  sauce: (s) => (s.place === 'forge' || s.place === 'frost' ? 1.3 : 0.7),
  fish: (s) => (s.place === 'frost' ? 0.2 : s.place === 'forge' || s.place === 'hill' ? 1.1 : 0.6),
  squid: (s) => (s.place === 'forge' || s.place === 'hill' ? 1.1 : 0.7),
  candy: (s) => (s.place === 'market' || s.place === 'village' ? 0.6 : 0.35),
  soap: (s) => (s.place === 'forge' ? 1.6 : s.place === 'village' ? 1.1 : 0.5),
  oil: (s) => (s.place === 'market' ? 0.8 : 0.4),
  salt: (s) => (s.place === 'village' ? 1 : 0.4),
  spark: (s) => (sunlight(s.hour) < 0.1 ? 1.2 : 0.12),
  charcoal: (s) => 0.25 + 0.6 * chill(s.t),
  heatpack: (s) => 0.8 * chill(s.t),
  coldpack: (s) => 0.6 * thirst(s.t),
  ice: (s) => 0.7 * thirst(s.t),
};
export const sells = (m: MatId): boolean => !!WANTS[m];
export const wanted = (m: MatId, s: Scene): number => WANTS[m]?.(s) ?? 0;
/** What one costs here at a price setting in percent. */
export const priceAt = (m: MatId, place: string, percent: number): number => Math.max(1, Math.round((MATS[m].price * MARKETS[place].far * percent) / 100));
/** Share of people who still buy: the more they need it, the less the price puts them off. */
export const willing = (want: number, percent: number): number => 2 ** ((-(percent / 100 - 1) * 2.2) / clamp(want, 0.5, 2));

export const STALL_ROOM = 60;
export const PACK = 10;
/** Crates of goods for sale that may lie about at once. */
export const MOST_PACKS = 24;
const total = (b: Bag | undefined): number => Object.values(b ?? {}).reduce((a, n) => a + n, 0);

/** What a stall remembers between sales; people get tired of the same thing for some minutes. */
export class Trade {
  readonly tired = new Map<string, number>();
  readonly due = new Map<string, number>();
}

/** Puts goods from the store on a counter, or takes them back. */
export function stock(g: Game, pl: Player, con: Construct | undefined, part: Part | undefined, mat: MatId, n: number): string | void {
  const m = con && g.world.machines.get(con.id);
  if (!con || !m || part?.kind !== 'stall') return;
  const at = m.posOf(part);
  if (!g.near(pl, at, 6)) return 'Đứng gần quầy hơn.';
  if (!sells(mat)) return 'Khách không mua món này.';
  const have = part.stock?.[mat] ?? 0;
  if (n > 0) {
    const place = marketAt(at);
    if (!g.sandbox && !(place && MARKETS[place].store)) return 'Kho không với tới đây. Đóng thùng ở Bến Xưởng rồi chở tới.';
    n = Math.min(n, STALL_ROOM - total(part.stock), g.sandbox ? n : g.bag[mat] ?? 0);
    if (n <= 0) return total(part.stock) >= STALL_ROOM ? 'Quầy đầy rồi.' : `Hết ${MATS[mat].name.toLowerCase()} rồi.`;
    g.take({ [mat]: n });
  } else {
    n = -Math.min(-n, have);
    if (!n) return;
    g.give({ [mat]: -n });
  }
  part.stock ??= {};
  put(part.stock, { [mat]: n });
  g.world.dirty.add(con.id);
  g.world.emit({ t: 'grab', at });
}

/** Ten of something in a crate, to be driven, shipped or flown to a stall far away. */
export function pack(g: Game, pl: Player, mat: MatId): string | void {
  const at = pl.body.translation();
  const place = marketAt(at);
  if (!sells(mat)) return 'Khách không mua món này nên khỏi đóng thùng.';
  if (!g.sandbox && !(place && MARKETS[place].store)) return 'Chỉ đóng thùng được ở Bến Xưởng hoặc Chợ Đêm.';
  if ([...g.world.items.values()].filter((i) => i.load).length >= MOST_PACKS) return 'Đang có quá nhiều thùng hàng bán ở ngoài.';
  if (!g.take({ [mat]: PACK })) return `Cần ${PACK} ${MATS[mat].name.toLowerCase()} cho một thùng.`;
  const it = g.world.spawnItem('pack', v3(at.x + Math.sin(pl.input.yaw) * 0.9, at.y + 0.1, at.z + Math.cos(pl.input.yaw) * 0.9));
  it.load = { mat, n: PACK, ...(pl.folk && { made: pl.folk }) };
  g.world.emit({ t: 'grab', at });
}
/** Opens a crate and puts what is inside back into the store. */
export function unpack(g: Game, pl: Player, id: number): string | void {
  const it = g.world.items.get(id);
  if (!it?.load || !g.near(pl, g.world.itemPos(id), 4)) return;
  g.give({ [it.load.mat]: it.load.n });
  g.world.emit({ t: 'drop', at: g.world.itemPos(id) });
  g.world.removeItem(id);
}
/** Empties a crate onto a counter. False when there is no room. */
export function shelve(g: Game, con: Construct, part: Part, it: Cargo): boolean {
  if (!it.load || total(part.stock) + it.load.n > STALL_ROOM) return false;
  part.stock ??= {};
  put(part.stock, { [it.load.mat]: it.load.n });
  g.world.dirty.add(con.id);
  g.world.emit({ t: 'grab', at: g.world.itemPos(it.id) });
  g.world.removeItem(it.id);
  return true;
}

/** Customers come by twice a second in small fractions; a whole one buys something. */
export function stepTrade(g: Game, dt: number): void {
  const w = g.world;
  const { tired, due } = g.trade;
  for (const [k, n] of tired) if (n < 0.05) tired.delete(k);
    else tired.set(k, n * Math.exp(-dt / 240));
  const hour = hourAt(w.time);
  for (const m of w.machines.values())
    for (const p of m.con.parts) {
      if (p.kind !== 'stall') continue;
      const at = m.posOf(p);
      for (const it of [...w.items.values()]) if (it.load && !it.held && dist(w.itemPos(it.id), at) < 1.15) shelve(g, m.con, p, it);
      const place = marketAt(at);
      if (!place || !total(p.stock) || w.speedOf(m.con.id) > 0.5 || at.y - w.terrain.ground(at.x, at.y, at.z) > 3) continue;
      const market = MARKETS[place];
      const scene: Scene = { place, t: w.tempAt(at), hour };
      const open = sunlight(hour) > 0.1 ? 1 : lit(g, at) ? 1.15 : 0.3;
      for (const mat of Object.keys(p.stock!) as MatId[]) {
        const want = wanted(mat, scene) / (1 + (tired.get(`${place}:${mat}`) ?? 0) / 8);
        const key = `${p.id}:${mat}`;
        // The first customer of a new thing comes soon, so an owner sees that it works.
        const n = (due.get(key) ?? 0.75) + Math.min(0.12, (market.crowd * want * willing(want, p.cfg) * open) / 16) * dt;
        due.set(key, n % 1);
        if (n >= 1) sale(g, m.con, p, at, place, mat);
      }
    }
}
/** After dark people only walk where there is light. */
function lit(g: Game, at: Vec): boolean {
  for (const m of g.world.machines.values()) {
    if (!m.con.live || dist(m.con.pos, at) > 60) continue;
    for (const p of m.con.parts) if (p.kind === 'lamp' && (m.effort.get(p.id) ?? 0) * m.served > 0.3 && dist(m.posOf(p), at) < 6) return true;
  }
  return false;
}
function sale(g: Game, con: Construct, p: Part, at: Vec, place: string, mat: MatId): void {
  const xu = priceAt(mat, place, p.cfg);
  put(p.stock!, { [mat]: -1 });
  p.earned = (p.earned ?? 0) + xu;
  g.xu += xu;
  g.stats.earned += xu;
  g.changed = true;
  const key = `${place}:${mat}`;
  g.trade.tired.set(key, (g.trade.tired.get(key) ?? 0) + 1);
  g.world.emit({ t: 'sale', at, con: con.id, part: p.id, mat, left: p.stock![mat] ?? 0, earned: p.earned, xu });
  g.discover('sale', undefined, `Bán được ${MATS[mat].name.toLowerCase()}, ${xu} Xu. Mỗi đảo cần thứ khác nhau, càng xa càng trả cao.`);
  if (!total(p.stock)) g.note(0, 'info', `${partDef('stall').name} ở ${PLACE_NAMES[place]} đã bán hết sạch.`);
}
