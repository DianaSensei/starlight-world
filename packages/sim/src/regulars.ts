import type { Game } from './game';
import type { Load } from './cargo';
import { makerName } from './deeds';
import { crew } from './haul';
import { dist } from './math';
import { MATS, type MatId } from './materials';
import type { Player } from './players';
import { DAY_SECONDS, START_HOUR } from './terrain';
import { PLACE_NAMES, ZONES } from './town';
import { MARKETS, PACK } from './trade';

/** What a customer wants each day, in crates, and for how many full days before asking for more. */
export interface Step {
  mat: MatId;
  crates: number;
  days: number;
  /** Paid once, on the last of those days. */
  xu: number;
}
/** Somebody on another island who wants goods every day. Whoever brings them, a bean or a machine alone, does not matter. */
export interface RegularDef {
  who: string;
  level: number;
  text: string;
  steps: readonly Step[];
}
export const REGULARS: Record<string, RegularDef> = {
  hill: { who: 'Cô Ba', level: 2, text: 'Người lên chùa leo dốc xong là đói, mà trên này chẳng có bếp nào.', steps: [{ mat: 'riceball', crates: 1, days: 2, xu: 150 }, { mat: 'hottea', crates: 2, days: 3, xu: 300 }, { mat: 'stew', crates: 3, days: 3, xu: 600 }] },
  village: { who: 'Ông Năm', level: 2, text: 'Thuyền ra khơi từ tinh mơ, có cơm nắm mang theo thì ấm bụng.', steps: [{ mat: 'riceball', crates: 1, days: 2, xu: 150 }, { mat: 'icetea', crates: 2, days: 3, xu: 300 }, { mat: 'friedrice', crates: 3, days: 3, xu: 700 }] },
  frost: { who: 'Bà Tuyết', level: 3, text: 'Ở đây nước chưa kịp rót đã đóng đá. Ngày nào cũng cần thứ gì nóng.', steps: [{ mat: 'hottea', crates: 1, days: 2, xu: 200 }, { mat: 'charcoal', crates: 2, days: 3, xu: 400 }, { mat: 'stew', crates: 3, days: 3, xu: 800 }] },
  forge: { who: 'Chị Than', level: 3, text: 'Đứng lò cả ngày, mồ hôi với muội than. Giúp chị thứ mát, thứ sạch.', steps: [{ mat: 'icetea', crates: 1, days: 2, xu: 200 }, { mat: 'soap', crates: 2, days: 3, xu: 400 }, { mat: 'pop', crates: 3, days: 3, xu: 800 }] },
  sky: { who: 'Sư thầy Mây', level: 4, text: 'Khách đi mây về gió, lên tới nơi chỉ ước có chén trà.', steps: [{ mat: 'hottea', crates: 1, days: 2, xu: 300 }, { mat: 'candy', crates: 2, days: 3, xu: 600 }, { mat: 'friedrice', crates: 3, days: 3, xu: 1200 }] },
};
/** Work that beans can share: one cooks and packs, one drives. */
export const JOBS = { make: 'Làm hàng', bring: 'Chở hàng' } as const;
export type Job = keyof typeof JOBS;
/** How things stand with one customer. */
export interface Regular {
  on: boolean;
  /** Steps that are through, 0..3. */
  grade: number;
  /** Full days of this step. */
  days: number;
  /** Crates of the day `day`. */
  got: number;
  day: number;
  /** The day a step was finished: nothing more is wanted before the next one. */
  rest?: number;
  /** Who has said they would see to it, and crates that each bean has made and brought so far, by the number of the bean. */
  jobs?: Partial<Record<Job, number>>;
  /** Somebody wants to be shown how machines bring the goods here all by themselves, until they do. */
  auto?: boolean;
  by?: Record<number, Record<Job, number>>;
}
export type Regulars = Record<string, Regular>;

/** They pay this much more than people at a stall, who may or may not come by. */
const SURE = 1.3;
/** Days turn at six in the morning. */
export const gameDay = (t: number): number => Math.floor((t + ((START_HOUR - 6) / 24) * DAY_SECONDS) / DAY_SECONDS);
export const stepOf = (place: string, grade: number): Step => REGULARS[place].steps[Math.min(grade, REGULARS[place].steps.length - 1)];
export const cratePay = (place: string, mat: MatId): number => Math.round((MATS[mat].price * PACK * MARKETS[place].far * SURE) / 5) * 5;
/** Crates still wanted today. */
export const wants = (place: string, l: Regular, day: number): number => (l.rest === day ? 0 : Math.max(0, stepOf(place, l.grade).crates - (l.day === day ? l.got : 0)));

/** Everything that is still owed today. */
export const dueNow = (all: Regulars, day: number): { place: string; step: Step; left: number }[] =>
  Object.entries(all).filter(([k, r]) => r.on && wants(k, r, day)).map(([place, r]) => ({ place, step: stepOf(place, r.grade), left: wants(place, r, day) }));

/** Customers of a saved town; one this version does not know is left out. */
export const loadRegulars = (s: Regulars | undefined): Regulars => Object.fromEntries(Object.entries(s ?? {}).filter(([k]) => Object.hasOwn(REGULARS, k)));

/** Says yes to a customer, or that it is enough for now. Nothing is lost by stopping. */
export function deal(g: Game, place: string, on: boolean): string | void {
  if (!Object.hasOwn(REGULARS, place)) return;
  const def = REGULARS[place];
  if (on && !g.sandbox && g.level < def.level) return `Phố cần lên cấp ${def.level}.`;
  const l = (g.regulars[place] ??= { on: false, grade: 0, days: 0, got: 0, day: -1 });
  if (l.on === on) return;
  l.on = on;
  g.changed = true;
  const s = stepOf(place, l.grade);
  if (on) g.note(0, 'good', `Đã nhận mối hàng ${PLACE_NAMES[place]}.`, `${def.who} cần ${s.crates} thùng ${MATS[s.mat].name.toLowerCase()} mỗi ngày. Lỡ ngày nào cũng không mất gì.`);
}

/** The signs lead to machines that serve this customer alone, or no longer. One at a time: nobody builds two of them at once. */
export function leadTo(g: Game, place: string, on: boolean): string | void {
  const l = Object.hasOwn(REGULARS, place) ? g.regulars[place] : undefined;
  if (on && !l?.on) return 'Chưa nhận mối này.';
  for (const r of Object.values(g.regulars)) delete r.auto;
  if (on) l!.auto = true;
  g.changed = true;
}

/** Somebody says they make the goods, or bring them. It is theirs until they stop or leave the town. */
export function setJob(g: Game, pl: Player, place: string, job: Job, on: boolean): string | void {
  if (!Object.hasOwn(REGULARS, place) || !Object.hasOwn(JOBS, job) || !pl.folk) return;
  const l = g.regulars[place];
  if (!l?.on) return 'Chưa nhận mối này.';
  const has = l.jobs?.[job];
  if (on === (has === pl.folk)) return;
  const here = [...g.world.players.values()].some((p) => p.folk === has);
  if (has && has !== pl.folk && here) return on ? `${makerName(g.deeds, has)} đang lo khâu này.` : undefined;
  l.jobs = { ...l.jobs, [job]: on ? pl.folk : undefined };
  g.changed = true;
  if (on) for (const p of g.world.players.values()) if (p !== pl) g.note(p.id, 'info', `${pl.name} lo khâu ${JOBS[job].toLowerCase()} cho ${REGULARS[place].who}.`);
}

/** As near as this to somebody who drives, a crate that moves is on their machine, m, m/s. */
const ABOARD = 5;
const MOVES = 1;
/** Somebody without a number: whoever plays alone has none. */
const SOMEBODY = -1;
/** Remembers who has a crate in hand, alone or with others, or drives it. */
function carried(g: Game, id: number, load: Load, held: number | null | undefined): void {
  const w = g.world;
  const who = held ? w.players.get(held) : [...w.players.values()].find((p) => p.haul?.id === id);
  if (who) load.moved = who.folk || SOMEBODY;
  if (who || ![...w.players.values()].some((p) => p.seat)) return;
  const v = w.itemBody(id)!.linvel();
  if (Math.hypot(v.x, v.y, v.z) < MOVES) return;
  const p = w.itemPos(id);
  for (const pl of w.players.values()) if (pl.seat && w.speedOf(pl.seat.c) > MOVES && dist(pl.body.translation(), p) < ABOARD) load.moved = pl.folk || SOMEBODY;
}
const credit = (l: Regular, who: number | undefined, job: Job): void => {
  if (!who || who === SOMEBODY) return;
  l.by ??= {};
  (l.by[who] ??= { make: 0, bring: 0 })[job]++;
};

/** Crates that come to rest in the ring of a customer are taken in, four times a second. What is too much for today waits there for tomorrow. */
export function stepRegulars(g: Game, dt: number): void {
  const w = g.world;
  const day = gameDay(w.time);
  for (const it of [...w.items.values()]) {
    if (!it.load) continue;
    carried(g, it.id, it.load, it.held);
    const p = w.itemPos(it.id);
    const place = Object.keys(g.regulars).find((k) => g.regulars[k].on && Math.hypot(p.x - ZONES[k].x, p.z - ZONES[k].z) < ZONES[k].r + 0.3 && Math.abs(p.y - ZONES[k].y - 1.9) < 3.1);
    if (!place || it.held || crew(w, it.id)) {
      // A crate that bobs at the edge of a quay has been told already.
      if (it.held || (g.settle.get(it.id) ?? 0) >= 0) g.settle.delete(it.id);
      continue;
    }
    const l = g.regulars[place];
    const s = stepOf(place, l.grade);
    if (!wants(place, l, day)) continue;
    const seen = g.settle.get(it.id) ?? 0;
    if (it.load.mat !== s.mat) {
      if (seen >= 0) g.note(0, 'bad', `${REGULARS[place].who} đang cần ${MATS[s.mat].name.toLowerCase()}, thùng này là ${MATS[it.load.mat].name.toLowerCase()}.`);
      g.settle.set(it.id, -1e9);
      continue;
    }
    const b = w.itemBody(it.id)!.linvel();
    const speed = it.fixed ? w.speedOf(it.fixed.c) : Math.hypot(b.x, b.y, b.z);
    const t = Math.max(0, seen) + (speed < 0.9 ? dt : 0);
    g.settle.set(it.id, t);
    if (t >= 0.7) take(g, place, l, s, it.id, day);
  }
}

/** Machines have brought it without anybody: that is what the signs were leading to. */
function byItself(g: Game, l: Regular, who: string): void {
  const led = l.auto;
  delete l.auto;
  if (!g.discover('auto') && !led) return;
  g.note(0, 'good', `Hàng tự tới tay ${who}, không ai phải chở.`, 'Gắn công tắc cạnh bếp, nối dây vào bếp rồi bật lên: bếp tự nấu lại món vừa nấu.');
}

function take(g: Game, place: string, l: Regular, s: Step, id: number, day: number): void {
  const w = g.world;
  const def = REGULARS[place];
  const xu = cratePay(place, s.mat);
  if (l.day !== day) Object.assign(l, { day, got: 0 });
  l.got++;
  const { made, moved } = w.items.get(id)!.load!;
  credit(l, made, 'make');
  credit(l, moved, 'bring');
  // Nobody has carried or driven it.
  if (!moved) byItself(g, l, def.who);
  g.xu += xu;
  g.stats.earned += xu;
  g.stats.delivered++;
  g.changed = true;
  w.emit({ t: 'deliver', at: w.itemPos(id), kind: 'pack', to: place, n: l.got, of: s.crates, xu: l.got < s.crates ? 0 : xu });
  w.removeItem(id);
  g.settle.delete(id);
  if (l.got < s.crates) return g.note(0, 'good', `${def.who} nhận ${l.got}/${s.crates} thùng ${MATS[s.mat].name.toLowerCase()}, trả ${xu} Xu.`);
  l.days++;
  if (l.days < s.days || l.grade >= def.steps.length) return g.note(0, 'good', `${PLACE_NAMES[place][0].toUpperCase()}${PLACE_NAMES[place].slice(1)}: đủ hàng hôm nay, trả ${xu} Xu.`, l.grade >= def.steps.length ? undefined : `Đã đủ ${l.days}/${s.days} ngày.`);
  l.grade++;
  l.days = 0;
  l.rest = day;
  g.xu += s.xu;
  const next = REGULARS[place].steps[l.grade];
  g.note(0, 'level', `${def.who} thành mối quen!`, `Thưởng ${s.xu} Xu. ${next ? `Từ mai ${def.who} cần ${next.crates} thùng ${MATS[next.mat].name.toLowerCase()} mỗi ngày.` : `${def.who} vẫn nhận hàng đều mỗi ngày.`}`);
}
