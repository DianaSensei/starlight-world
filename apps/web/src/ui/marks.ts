import type { ConView, Mirror } from '@starlight/net';
import { DEPOTS, dueNow, gameDay, isletById, ISLANDS, ISLETS, LAMP_REACH, LAMP_WATTS, MAP, MAP_D, MAP_W, makerName, MATS, MEDALS, NODES, PADS, PLACE_NAMES, REGULARS, RACES, REEFS, seaway, SKY, v3, ZONES, type Brood, type Lamp, type LaneId, type MatId, type Part, type Vec } from '@starlight/sim';
import { swims } from '../play/trips';
import type { Tag } from './hud';
import { partPose } from '../view/machines';
import { FOLK } from '../view/residents';

export type MarkKind = 'me' | 'mate' | 'goal' | 'from' | 'ask' | 'ride' | 'race' | 'reef' | 'place' | 'spot' | 'flag';
/** One thing on the map. */
export interface Mark {
  id: string;
  kind: MarkKind;
  name: string;
  /** What is there, or how to get there. */
  line: string;
  at: Vec;
  /** Picture, or the paint of a bean. */
  icon?: string;
  paint?: number;
  /** Where it looks, for whoever walks. */
  yaw?: number;
  /** What can be gathered there. */
  mats?: MatId[];
  /** Machine or friend it moves with. */
  con?: number;
  who?: number;
}
/** Where somebody wants to go: a place, or a machine that may drift off. */
export interface Flag {
  name: string;
  at: Vec;
  con?: number;
  /** From so near on somebody has arrived, m. */
  r: number;
}

/** A place as a share of the map, 0..1, from its north-western corner. */
export const onChart = (p: { x: number; z: number }): [number, number] => [(p.x - MAP.x0) / MAP_W, (p.z - MAP.z0) / MAP_D];
/** How far an arrow that points up is turned for somebody who looks that way, clockwise, rad. */
export const turnOf = (yaw: number): number => Math.atan2(Math.sin(yaw), -Math.cos(yaw));

/** What each island is for, and how beans get there. */
const ABOUT: Record<string, string> = {
  home: 'Nhà của thợ: bàn bác Mộc, tre, gỗ và bãi trống để dựng xe.',
  market: 'Quảng trường cây đa, quầy hàng và hội hè. Thuyền đi các đảo đều rời Bến Chợ ở phía đông.',
  hill: 'Theo đường đất từ cổng bắc của chợ. Trên đỉnh gió thổi mạnh, hợp dựng tuabin và thả diều.',
  village: 'Đi thuyền theo đèn lồng vàng từ Bến Chợ. Có bãi cát, dừa và cá.',
  forge: 'Đi thuyền theo đèn lồng đỏ từ Bến Chợ. Đất nóng, có lò rèn và quặng.',
  frost: 'Đi thuyền theo đèn lồng xanh từ Bến Chợ, cập bãi cát phía bắc. Nhớ mang đồ uống nóng.',
  sky: 'Lên bằng cột khí nóng trên miệng núi lửa, hoặc tự làm máy bay.',
};
/** Things of the town that everybody asks for sooner or later. */
const SPOTS: readonly Mark[] = [
  { id: 'spot-bench', kind: 'spot', name: 'Ghế của bác Mộc', line: 'Ngồi chờ ở đây thì trời mau sáng hoặc mau tối.', at: v3(-66, 3, 23), icon: 'seat' },
  { id: 'spot-shop', kind: 'spot', name: 'Quầy hàng', line: 'Mua vật liệu còn thiếu.', at: v3(25, 3, 57), icon: 'stall' },
  { id: 'spot-board', kind: 'spot', name: 'Bảng đơn', line: 'Nhận đơn và mở sổ của phố.', at: v3(8, 3, 24), icon: 'j_town' },
  { id: 'spot-quay', kind: 'spot', name: 'Bến Chợ', line: 'Bến sâu, thả thuyền xuống nước ở đây. Ba đường đèn lồng cùng bắt đầu từ bến này.', at: v3(50, 1, 50), icon: 'j_boat' },
];
/** So far from a place its things still lie on the same island, m. */
const REACH = 45;
const matsAt = (p: { x: number; z: number }): MatId[] => {
  const near = (n: { x: number; z: number }): number => Math.hypot(n.x - p.x, n.z - p.z);
  return [...new Set(NODES.filter((n) => near(n) < REACH && !PADS.some((o) => Math.hypot(n.x - o.x, n.z - o.z) < near(n) - 0.01)).map((n) => n.mat as MatId))];
};
const PLACES: readonly Mark[] = [...PADS, SKY].map((p) => ({ id: `place-${p.id}`, kind: 'place', name: p.name, line: ABOUT[p.id], at: v3(p.x, p.h, p.z), mats: p.id === 'sky' ? [] : matsAt(p) }));

const LIGHT = isletById('light');
/** The lamp out at sea: what it wants, and what it gets. */
export const lampLine = (l: Lamp): string => (l.lit ? `Đang sáng, quanh chân đèn có ${l.w} W.` : `Đêm cần ${LAMP_WATTS} W, đang có ${l.w} W${l.wh ? `, pin còn ${l.wh} Wh` : ''}.`);
const lampMark = (l: Lamp | undefined): Mark => ({
  id: 'place-light', kind: 'place', mats: [], name: LIGHT.name, at: v3(LIGHT.x, LIGHT.h, LIGHT.z + 2.4),
  line: `Cập bãi cát phía nam. Dựng tuabin, pin mặt trời hoặc bình trữ điện trong vòng ${LAMP_REACH} m quanh chân tháp thì đêm đến đèn sáng.${l ? ` ${lampLine(l)}` : ''}`,
});

const DUNE = isletById('dune');
const duneMark = (b: Brood | undefined): Mark => ({
  id: 'place-dune', kind: 'place', mats: [], name: DUNE.name, at: v3(DUNE.x, DUNE.h, DUNE.z),
  line: b ? `Rùa con đang nở, ${b.safe}/${b.of} con đã ra biển. Đặt đèn hoặc đậu thuyền có đèn ở mép nước phía nam.` : 'Cồn cát giữa biển. Đêm đến rùa con nở và bò về chỗ sáng nhất, nhưng đèn phố dễ làm chúng lạc hướng.',
});

const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);
/** What the town calls a machine nobody gave a name. */
export function kindOf(parts: readonly Part[]): { name: string; icon: string } {
  const has = (...kinds: Part['kind'][]): boolean => parts.some((p) => kinds.includes(p.kind));
  if (swims(parts)) return { name: 'Thuyền', icon: 'j_boat' };
  if (has('fan') && has('gyro')) return { name: 'Máy bay', icon: 'fan' };
  if (has('balloon', 'hydro')) return { name: 'Khinh khí cầu', icon: 'balloon' };
  if (has('rocket')) return { name: 'Xe tên lửa', icon: 'rocket' };
  if (has('float')) return { name: 'Bè', icon: 'float' };
  return { name: 'Xe', icon: 'wheel' };
}
/** Where a machine is: at its seat, or else at its first part. */
export function placeOf(c: ConView): Vec {
  const p = c.parts.find((x) => x.kind === 'seat') ?? c.parts[0];
  return p ? partPose(c, p).p : v3(0, -99, 0);
}
const MOVERS = new Set<Part['kind']>(['wheel', 'motor', 'prop', 'sail', 'fan', 'balloon', 'hydro', 'rocket']);
/** Machines somebody can drive, and nothing that only lies about. */
const drives = (c: ConView): boolean => !c.anchored && c.parts.length > 2 && c.parts.some((p) => p.kind === 'seat') && c.parts.some((p) => MOVERS.has(p.kind));

/** Everything worth a sign on the map right now, what matters most last, so that it lies on top. */
export function marksOf(m: Mirror, yaw: number, flag: Flag | null): Mark[] {
  const t = m.town;
  const own = m.players.get(m.you);
  const found = new Set(t?.found ?? []);
  const out: Mark[] = [...PLACES, lampMark(t?.lamp), duneMark(t?.brood), ...SPOTS];
  for (const r of REEFS) {
    // Whoever has been under water knows their names. The others see that there is something.
    const known = found.has('dive');
    out.push({ id: `reef-${r.id}`, kind: 'reef', name: known ? r.name : 'Vùng nước lạ', line: known ? 'Lặn xuống tìm ngọc trai và đàn cá.' : 'Màu nước ở đây khác hẳn. Lặn xuống xem thử.', at: v3(r.x, 0, r.z), icon: 'j_pearls' });
  }
  RACES.forEach((r) => {
    const best = t?.best[r.id];
    const p = r.rings[0];
    out.push({ id: `race-${r.id}`, kind: 'race', name: r.name, line: `${r.text} ${best?.medal ? `Đang giữ huy chương ${MEDALS[best.medal]}.` : 'Chưa có huy chương.'}`, at: v3(p.x, p.y, p.z), icon: 'j_speed' });
  });
  for (const c of m.cons.values()) {
    if (!drives(c)) continue;
    const { name, icon } = kindOf(c.parts);
    const mine = !!own && c.owner === own.folk;
    out.push({ id: `con-${c.id}`, kind: 'ride', name: c.name || name, line: mine ? 'Đồ của bạn.' : c.owner && t ? `Đồ của ${makerName(t.deeds, c.owner)}.` : 'Đồ của cả phố.', at: placeOf(c), icon, con: c.id });
  }
  for (const o of (t?.offers ?? []).filter((x) => x.story && !t?.sandbox)) {
    const w = FOLK.find((x) => x.name === o.who);
    if (w) out.push({ id: `ask-${o.id}`, kind: 'ask', name: `${w.name} có việc`, line: o.title, at: v3(w.x, w.y, w.z), paint: w.color });
  }
  for (const o of t?.orders ?? []) {
    const to = ZONES[o.to];
    const from = o.from ? DEPOTS[o.from] : undefined;
    const waits = !!from && o.items.some((id) => {
      const i = m.items.get(id);
      return !!i && Math.hypot(i.track.p.x - from.x, i.track.p.z - from.z) < 3.4;
    });
    if (from && waits) out.push({ id: `from-${o.id}`, kind: 'from', name: `Lấy hàng: ${o.title}`, line: `Hàng đang chờ ở ${PLACE_NAMES[o.from!]}.`, at: v3(from.x, from.y, from.z) });
    out.push({ id: `goal-${o.id}`, kind: 'goal', name: o.title, line: o.from ? `Giao tới ${PLACE_NAMES[o.to]}, đã xong ${o.done}/${o.total}.` : o.text, at: v3(to.x, to.y, to.z) });
  }
  for (const { place, step, left } of t ? dueNow(t.regulars, gameDay(m.shown)) : []) {
    const { x, y, z } = ZONES[place];
    out.push({ id: `regular-${place}`, kind: 'goal', name: `${REGULARS[place].who} đợi hàng`, line: `Hôm nay còn ${left} thùng ${MATS[step.mat].name.toLowerCase()}, giao vào vòng sáng.`, at: v3(x, y, z) });
  }
  for (const p of m.players.values()) {
    if (p.id === m.you) continue;
    const { x, y, z } = p.track.p;
    out.push({ id: `mate-${p.id}`, kind: 'mate', name: p.name, line: p.away ? 'Đang mất mạng, phố chờ bạn ấy.' : `Đang ở ${whereabouts({ x, y, z })}.`, at: v3(x, y, z), paint: p.color, who: p.id });
  }
  if (flag) out.push({ id: 'flag', kind: 'flag', name: flag.name, line: 'Cờ của bạn. Trên đường đi có biển chỉ về đây.', at: flag.at, icon: 'beacon' });
  if (own) {
    const { x, y, z } = own.track.p;
    out.push({ id: 'me', kind: 'me', name: own.name, line: `Bạn đang ở ${whereabouts({ x, y, z })}.`, at: v3(x, y, z), paint: own.color, yaw });
  }
  return out;
}

/** In words where somebody is: on an island, over a reef, or at sea near something. */
export function whereabouts(p: Vec): string {
  if (p.y > 40) return Math.hypot(SKY.x - p.x, SKY.z - p.z) < SKY.r + 3 ? SKY.name : 'trên trời';
  // The pads are listed in the order of the islands they lie on.
  const [near] = ISLANDS.map((o, i) => ({ name: PADS[i].name, out: Math.hypot(o.x - p.x, o.z - p.z) / o.r })).sort((x, y) => x.out - y.out);
  if (near.out < 1) return near.name;
  const islet = ISLETS.find((o) => Math.hypot((o.x - p.x) / (o.long ?? 1), o.z - p.z) < o.r + (o.sand ? 8 : 3));
  if (islet) return islet.name;
  const reef = REEFS.find((r) => Math.hypot(r.x - p.x, r.z - p.z) < r.r);
  return reef ? 'vùng nước lạ' : `biển gần ${near.name}`;
}

/** Higher or lower than this a flag is not reached, though it lies straight below or above, m. */
const STOREY = 8;
/** The sign that leads to the flag, `there` once somebody has arrived, and nothing when the machine it stood on is gone. */
export function flagTag(m: Mirror, f: Flag, me: Vec): Tag | 'there' | null {
  if (f.con !== undefined) {
    const c = m.cons.get(f.con);
    if (!c?.parts.length) return null;
    f.at = placeOf(c);
  }
  const d = Math.hypot(f.at.x - me.x, f.at.z - me.z);
  if (d < f.r && Math.abs(f.at.y - me.y) < STOREY) return 'there';
  return { cls: 'flag', text: `${f.name} ${d.toFixed(0)} m`, p: { x: f.at.x, y: f.at.y + 2.4, z: f.at.z }, edge: true };
}

const LANE: Record<string, LaneId> = { 'place-village': 'village', 'place-forge': 'forge', 'place-frost': 'frost' };
/** How far it is, as the crow flies, and along the lanterns where a lane goes there. */
export function farOf(m: Mark, me: Vec): string {
  const d = Math.round(Math.hypot(m.at.x - me.x, m.at.z - me.z));
  if (d < 4) return 'ngay đây';
  const lane = LANE[m.id];
  return lane && d > REACH ? `cách ${d} m, đường thuyền ${Math.round(seaway(me, lane) / 5) * 5} m` : `cách ${d} m`;
}
export const matNames = (mats: readonly MatId[]): string => mats.map((k) => cap(MATS[k].name)).join(', ');

/** What stays readable where signs lie on each other: the sign and its name, the sign alone, or nothing. */
export type Seen = 'all' | 'sign' | 'none';
/** How much each kind matters; names of the small ones are only written from close by. */
const WEIGHT: Record<MarkKind, number> = { me: 9, flag: 8, goal: 7, from: 6, mate: 5, ask: 4, place: 3, ride: 2, race: 1, reef: 1, spot: 0 };
const SMALL = new Set<MarkKind>(['ride', 'race', 'reef', 'spot']);
/** Half the size of a sign, and how high a line of writing is, px. */
const SIGN = 13;
const LINE = 19;
export function legible(all: readonly { x: number; y: number; wide: number; kind: MarkKind; first: boolean; named: boolean }[]): Seen[] {
  type Box = [l: number, t: number, r: number, b: number];
  const hits = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const out: Seen[] = all.map(() => 'none');
  const taken: Box[] = [];
  const order = all.map((_, i) => i).sort((a, b) => Number(all[b].first) - Number(all[a].first) || WEIGHT[all[b].kind] - WEIGHT[all[a].kind] || a - b);
  for (const i of order) {
    const { x, y, wide, kind, first, named } = all[i];
    const place = kind === 'place';
    // A place is only its name, in the middle of the island. Everything else has its name under the sign.
    const sign: Box | null = place ? null : [x - SIGN, y - SIGN, x + SIGN, y + SIGN];
    const name: Box = place ? [x - wide / 2, y - LINE / 2, x + wide / 2, y + LINE / 2] : [x - wide / 2, y + SIGN, x + wide / 2, y + SIGN + LINE];
    if (sign && !first && kind !== 'me' && taken.some((b) => hits(sign, b))) continue;
    if (sign) taken.push(sign);
    if (kind === 'me' || (SMALL.has(kind) && !first && !named) || (!first && taken.some((b) => b !== sign && hits(name, b)))) {
      if (sign) out[i] = 'sign';
      continue;
    }
    taken.push(name);
    out[i] = 'all';
  }
  return out;
}
