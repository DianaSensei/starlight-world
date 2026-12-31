import type { Mirror, PlayerView } from '@starlight/net';
import { bagText, DEPOTS, dueNow, gameDay, HEATS, lack, marketAt, MARKETS, MATS, PACK, partDef, PLACE_NAMES, put, REACTIONS, REGULARS, stepOf, STOVE_HEATS, wants, ZONES, type Bag, type Job, type MatId, type Reaction, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { HIGH, signAt, type Aid, type Asked, type Line } from './bridge';
import type { Hold } from './carting';

/** Nearer than this to a stove its panel is what comes next, m. */
const COOKS = 5;
const flat = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.z - b.z);
const low = (k: MatId): string => MATS[k].name.toLowerCase();
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

/** What is to be made first for so many of something: a dish may need another dish. */
export interface Step {
  r: Reaction;
  times: number;
  heat: string;
  /** What has to be bought for it, nothing when all is there. */
  lack: Bag;
}
/** The next thing to cook for `n` of `mat` with what the bag holds; null when there is enough, or no stove can make it. */
export function toCook(mat: MatId, n: number, bag: Bag): Step | null {
  const r = REACTIONS.find((x) => x.food && x.out[mat]);
  const heat = r && HEATS.find((h) => STOVE_HEATS.includes(h.id) && h.t >= r.min && h.t <= r.max);
  const left = n - (bag[mat] ?? 0);
  if (!r || !heat || left <= 0) return null;
  const times = Math.ceil(left / r.out[mat]!);
  const need: Bag = {};
  put(need, r.in, times);
  // Each time the button is pressed takes fuel of its own.
  if ('fuel' in heat) put(need, heat.fuel, times);
  const less = lack(bag, need);
  for (const k of Object.keys(less) as MatId[]) {
    const first = REACTIONS.some((x) => x.id === k && x.food) && toCook(k, need[k]!, bag);
    if (first) return first;
  }
  return { r, times, heat: heat.name, lack: less };
}

/** So much of one thing goes into the pot at the most, and so many helpings at once. */
export const POT = 30;
const HELPINGS = 10;
/** What a customer waits for that a stove makes: the dish to cook for it now, null once there is a crate full of it, and all that goes into the pot at once. */
export interface Dish {
  who: string;
  mat: MatId;
  next: Step | null;
  pot: Bag;
}
/** The dishes of today, those of the nearest customers first. One that two of them want is there once. */
export function dishes(m: Mirror): Dish[] {
  const t = m.town;
  const me = m.players.get(m.you)?.track.p;
  if (!t || t.sandbox || !me) return [];
  const day = gameDay(m.shown);
  const crates: Partial<Record<MatId, number>> = {};
  const all = Object.entries(t.regulars).filter(([, r]) => r.on).sort(([a], [b]) => flat(ZONES[a], me) - flat(ZONES[b], me)).map(([place, r]) => {
    const { mat } = stepOf(place, r.grade);
    // Machines that are to serve somebody need a crate to start with, whatever they have had today.
    const left = Math.max(wants(place, r, day), r.auto ? 1 : 0);
    crates[mat] = (crates[mat] ?? 0) + left;
    return { place, mat, left };
  });
  const done = new Set<MatId>();
  return all.flatMap(({ place, mat, left }) => {
    if (!left || done.has(mat) || [...m.items.values()].filter((i) => i.load?.mat === mat).length >= crates[mat]!) return [];
    const next = toCook(mat, PACK, t.bag);
    if (!next && ((t.bag[mat] ?? 0) < PACK || !REACTIONS.some((x) => x.food && x.out[mat]))) return [];
    done.add(mat);
    const pot: Bag = {};
    if (next) put(pot, next.r.in, Math.min(next.times, HELPINGS, Math.floor(POT / Math.max(...Object.values(next.r.in)))));
    return [{ who: REGULARS[place].who, mat, next, pot }];
  });
}

const stovesOf = (m: Mirror): Vec[] => [...m.cons.values()].flatMap((c) => c.parts.filter((p) => p.kind === 'stove').map((p) => partPose(c, p).p));
/** All that it takes to cook the next dish for a crate of this, a stove as well if the town has none. */
export function shopping(m: Mirror, mat: MatId): Bag {
  const t = m.town!;
  const next = t.sandbox ? null : toCook(mat, PACK, t.bag);
  if (!next) return {};
  const need: Bag = {};
  put(need, next.r.in, next.times);
  const heat = HEATS.find((h) => h.name === next.heat)!;
  if ('fuel' in heat) put(need, heat.fuel, next.times);
  if (!stovesOf(m).length) put(need, partDef('stove').cost);
  return need;
}

/** Whether anybody has become a regular yet: from then on people know how it goes. */
export const learnt = (m: Mirror): boolean => Object.values(m.town?.regulars ?? {}).some((r) => r.grade > 0);

/** Whether several are here, and nobody has said yet who does what. */
export const unshared = (m: Mirror): boolean => m.players.size > 1 && !learnt(m) && Object.values(m.town?.regulars ?? {}).some((r) => r.on && !Object.values(r.jobs ?? {}).some(Boolean));

/** The first customers have all they wanted today: what to do until they want more. */
export function rested(m: Mirror): { day: number; line: Line } | null {
  const day = gameDay(m.shown);
  const mine = Object.entries(m.town?.regulars ?? {}).filter(([, r]) => r.on && r.day === day);
  if (!mine.length || learnt(m) || dueNow(m.town!.regulars, day).length) return null;
  const [place, r] = mine[0];
  return { day, line: [`${REGULARS[place].who} nhận đủ hàng hôm nay rồi, đã được ${r.days}/${stepOf(place, r.grade).days} ngày. Sáng mai giao tiếp. Muốn tới sáng ngay thì ngồi ghế đá ở Bến Xưởng.`] };
}

/** The way to a first customer who wants goods every day, step by step: cook, pack, bring. */
export function dealing(m: Mirror, asked: Asked, hold: Hold): Aid | null {
  const { me, touch } = asked;
  const t = m.town;
  if (!t || !me || learnt(m)) return null;
  const due = dueNow(t.regulars, gameDay(m.shown)).sort((a, b) => flat(ZONES[a.place], me) - flat(ZONES[b.place], me))[0];
  if (!due) return null;
  const { place, step: { mat } } = due;
  const z = ZONES[place];
  const { who } = REGULARS[place];
  const to = signAt(cap(PLACE_NAMES[place]), z.x, z.y + 3, z.z);
  const own = m.players.get(m.you);
  // Whoever has said they do one half is told of that half only, as long as the other one is here.
  const friend = (job: Job): PlayerView | undefined => {
    const who = t.regulars[place].jobs?.[job];
    return who && who !== own?.folk ? [...m.players.values()].find((p) => p.folk === who && !p.away) : undefined;
  };
  const [cook, driver] = [friend('make'), friend('bring')];
  if (cook && driver) return null;
  const crates = [...m.items.values()].filter((i) => i.load?.mat === mat).map((i) => ({ id: i.id, p: i.track.p })).sort((a, b) => flat(a.p, me) - flat(b.p, me));
  const inHand = crates.find((i) => i.id === own?.carry);
  if (inHand && driver) return { sign: signAt(`${driver.name} chở hàng`, driver.track.p.x, driver.track.p.y + 2, driver.track.p.z), line: [`Đưa thùng này lên xe của ${driver.name}, bạn ấy chở tới ${PLACE_NAMES[place]}.`] };
  if (inHand) return { sign: to, line: [`Ôm tới vòng sáng của ${who} ở ${PLACE_NAMES[place]} rồi đặt xuống. Đường xa thì đặt lên sàn xe hoặc thuyền mà chở.`] };
  if (driver && crates.length >= due.left) return { line: [`Đủ hàng cho ${who} hôm nay rồi. ${driver.name} chở đi, bạn nghỉ tay hoặc ra xếp hàng cùng.`] };
  if (crates.length && !driver) {
    if (flat(crates[0].p, z) < z.r) return { line: [`Thùng hàng đang ở trong vòng sáng. Để nó đứng yên một chút là ${who} nhận.`] };
    if (own?.seated && flat(crates[0].p, me) < 5) return { sign: to, line: [`Chở tới ${PLACE_NAMES[place]}, đỗ trong vòng sáng rồi dừng hẳn. ${who} tự lấy hàng xuống.`] };
    const c = crates[0].p;
    return { sign: signAt(`Thùng ${low(mat)}`, c.x, c.y + HIGH, c.z), line: [touch ? 'Chạm Ôm' : 'Bấm ', ...(touch ? [] : [['E'] as [string]]), ` để ôm thùng ${low(mat)}, đặt lên sàn xe, thuyền hay máy bay rồi chở tới ${PLACE_NAMES[place]}.`] };
  }
  if (cook) return { sign: signAt(`${cook.name} làm hàng`, cook.track.p.x, cook.track.p.y + 2, cook.track.p.z), line: [`${cook.name} đang làm ${low(mat)}. Đưa xe, thuyền hay máy bay tới gần, có thùng là chở tới ${PLACE_NAMES[place]}.`] };
  const make = cooking(m, mat, who, asked, hold);
  if (make) return make;
  const store = marketAt(me);
  if (store && MARKETS[store].store) return { line: [`Đủ ${PACK} ${low(mat)} rồi. Bấm `, ['J'], ', chọn Khách quen rồi bấm Đóng thùng.'] };
  const near = [DEPOTS.home, DEPOTS.market].sort((a, b) => flat(a, me) - flat(b, me))[0];
  return { sign: signAt('Đóng thùng ở đây', near.x, near.y + 2, near.z), line: [`Đủ ${PACK} ${low(mat)} rồi. Về Bến Xưởng hoặc Chợ Đêm mà đóng thùng.`] };
}

/**
 * Ten of a dish, from what has to be bought to the stove; null when there are enough, or when no stove can make it. `spot`: where a stove is to go if there
 * is none, for a yard with things that one must not stand in the way of.
 */
export function cooking(m: Mirror, mat: MatId, who: string, { me, touch, key }: Asked, hold: Hold, spot?: Vec): Aid | null {
  const t = m.town!;
  const next = t.sandbox ? null : toCook(mat, PACK, t.bag);
  if (!next || !me) return null;
  const less = lack(t.bag, shopping(m, mat));
  if (Object.keys(less).length) return { line: [`${who} cần một thùng ${low(mat)}, tức ${PACK} món. Bấm `, ['J'], `, chọn Khách quen rồi bấm Mua đủ: ${bagText(less)}.`] };
  const stoves = stovesOf(m).sort((a, b) => flat(a, me) - flat(b, me));
  if (!stoves.length) {
    const sign = spot && signAt('Đặt bếp ở đây', spot.x, spot.y + HIGH, spot.z);
    if (hold.tool.t !== 'part' || hold.tool.kind !== 'stove') return { sign, line: ['Chưa có bếp. Bấm ', [key('stove')], `, chọn Bếp nấu trong mục Tủ, bếp, chế biến rồi đặt ${spot ? 'ở chỗ có nhãn vàng' : 'xuống đất'}.`] };
    return { sign, foot: spot && { ...spot, part: 'stove' }, line: [spot ? 'Nhìn xuống chỗ có nhãn vàng rồi ' : 'Nhìn xuống mặt đất chỗ trống rồi ', touch ? 'chạm Đặt.' : 'bấm chuột trái để đặt bếp.'] };
  }
  const s = stoves[0];
  const dish = next.r.name;
  return { sign: signAt(`Nấu ${dish.toLowerCase()}`, s.x, s.y + HIGH, s.z), line: flat(s, me) > COOKS ? [`Đủ nguyên liệu rồi. Tới bếp nấu ${next.times} mẻ ${dish.toLowerCase()}.`] : [...(touch ? ['Nhìn vào bếp, chạm Nấu ăn, chạm Cho vào nồi rồi chạm Nấu.'] : ['Bấm ', ['E'], ' vào bếp, bấm Cho vào nồi rồi bấm Nấu.']) as Line] };
}
