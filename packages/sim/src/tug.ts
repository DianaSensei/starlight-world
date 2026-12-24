import { fairOf } from './fair';
import type { Game } from './game';
import { clamp, v3, type Vec } from './math';
import { PLAYER_STAND, type Player } from './players';
import { FAIR, fairAt, fairOn } from './terrain';
import { climateAt, dayAt } from './weather';
import type { World } from './world';

/*
 * Tug of war on the festival ground. The rope pulls both sides with the same force, so the one whose feet hold better wins.
 * Four a side; folk take the places that no bean has. A steady pull, or the heave of one, is less than the feet of the
 * others hold: only a heave of all four at once moves them. Whoever has just heaved stands badly for a moment.
 */

/** Places on each side, the first one's way to the cloth, from one to the next, and beside the rope, m. */
export const SIDE = 4;
const NEAR = 1.6;
const APART = 0.95;
const BESIDE = 0.34;
/** The rope lies along the long side of the ground, this far from its middle line, m. */
export const TUG_B = -5.5;
/** As soon as the cloth is so far over, it is decided, m. After a while, s, the marks come closer: to the last distance, m, in so many seconds. */
export const LINE = 2;
const STAYS = 20;
const LAST = 0.35;
const CLOSES = 30;
/** Everybody finds a place before it begins, s; whoever comes late gets a moment, too. */
const GATHER = 6;
const LATER = 2.5;
/** From HÒ to DÔ, and from one DÔ to the next one of the same side at least, s. */
export const BEAT = 0.65;
export const REST = 1.05;
/** One heave lasts so long, s, and counts for the call when it comes this near to it, s. */
export const HEAVES = 0.5;
const WINDOW = 0.42;
/** So old a key press may be when it gets here over a slow line, s. */
const OLD = 0.45;
/** Pull of one that leans back, and what a heave adds to it; the heave of a bean counts for more than that of the folk. */
const LEAN = 1;
const HEAVE = 1.35;
const BEAN = 1.35;
/** What a heave is worth right at the DÔ, and what it loses for each second beside it. */
const BEST = 1.4;
const MISS = 2.6;
/** What the feet of one bean hold: just after a heave, on the move, and dug in. When these change, s after the heave is over. */
const FEET = { weak: 1.3, stand: 1.9, dug: 2.2 } as const;
export const WEAK = 0.6;
const DIGS = 1.1;
/** Feet that slide already hold less. */
const SLIDE = 0.85;
/** Everybody gets tired: after so long, s, feet hold so much less with every second. */
const TIRED = 20;
const TIRES = 0.012;
/** How a pull that is stronger than the feet of the others moves them all, m/s² for each part of it, how fast at most, m/s, and how soon they stand again, m/s². */
const PULLS = 1.8;
const FAST = 1.15;
const STOPS = 6;
/** On ice feet hold so much less, of 1, and stop so much later: there the right moment is worth more than strength. */
const ICE = 0.2;
const GLIDE = 0.6;
/** Breath that a heave takes, of 1, and that comes back in a second. */
const COSTS = 0.3;
const BREATHES = 0.115;
/** With nobody over the line after so long, the side that is ahead wins, s. */
const LASTS = 60;
/** They cheer for so long, s. */
const CHEER = 4;
/** Two heaves so close together are one, s. */
const TWINS = 0.1;
/** Folk teams, each a little better than the one before: how far apart their heaves are, s, how strong they are, and how often they answer a heave at once. */
export const FOES = [
  { name: 'đội Bé Na', apart: 0.3, strong: 1, sly: 0 },
  { name: 'đội Chợ Đêm', apart: 0.24, strong: 1.02, sly: 0.1 },
  { name: 'đội Làng Chài', apart: 0.2, strong: 1.04, sly: 0.2 },
  { name: 'đội Đồi Gió', apart: 0.16, strong: 1.06, sly: 0.3 },
  { name: 'đội Đảo Lửa', apart: 0.13, strong: 1.08, sly: 0.4 },
] as const;
/** A folk team pulls so much harder for each bean more it is up against. */
const MORE = 0.03;
/** Folk who pull with a bean, or on both sides. */
const MATES = { apart: 0.15, strong: 0.95 } as const;
/** A row of wins ends when nobody has pulled for so long, s. */
const ROW = 300;
const PRIZE = 10;

/** What everybody is told. All times are world times. */
export interface TugState {
  /** Beans by place, 0 where folk pull; once it is over the numbers of the beans that stood there are below zero. The first four pull towards -a, the others towards +a. */
  at: number[];
  from: number;
  /** The DÔ of each side: the next one, or the last. */
  call: [number, number];
  /** When each place began its last heave, and when it is or was back at full breath. */
  heaved: number[];
  full: number[];
  /** Number of the folk team on one side; none when beans pull on both. */
  foe?: { side: 0 | 1; no: number };
  won?: { side: 0 | 1; t: number };
}
export interface Tug extends TugState {
  /** Where the cloth is along the ground, m; how fast it goes, m/s. */
  x: number;
  v: number;
  /** How hard each place heaves just now, and until when. */
  amp: number[];
  till: number[];
  /** How far off the beat each of the folk will be this time, s, and when each side is called next, s after the last one. */
  off: number[];
  gap: [number, number];
  /** The call for which a place has heaved, and the one each side has been heard at. */
  did: number[];
  told: [number, number];
  /** Two beans of this side heaved as one. */
  twins?: 0 | 1;
  /** Snow on the ground, trodden to ice, 0..1. */
  ice: number;
}
const r3 = (v: number): number => Math.round(v * 1000) / 1000;
/** The part of it that everybody is told. */
export const tugState = (t: Tug): TugState => ({ at: t.at, from: r3(t.from), call: [r3(t.call[0]), r3(t.call[1])], heaved: t.heaved.map(r3), full: t.full.map(r3), foe: t.foe, won: t.won && { side: t.won.side, t: r3(t.won.t) } });
export const sideOf = (i: number): 0 | 1 => (i < SIDE ? 0 : 1);
/** Where a place is, with the cloth at `x`, and which way one looks there. */
export function tugSpot(i: number, x = 0): { x: number; z: number; yaw: number } {
  const [s, n] = [sideOf(i) ? 1 : -1, i % SIDE];
  const p = fairAt(s * (NEAR + APART * n) + x, TUG_B + s * (n % 2 ? BESIDE : -BESIDE));
  return { ...p, yaw: Math.atan2(-0.8 * s, 0.6 * s) };
}
/** How far over the cloth has to be at a moment, m. */
export const lineAt = (t: TugState, time: number): number => LINE - (LINE - LAST) * clamp(((t.won?.t ?? time) - t.from - STAYS) / CLOSES, 0, 1);
/** Breath of a place, 0..1. */
export const breath = (t: TugState, i: number, time: number): number => clamp(1 - Math.max(0, t.full[i] - time) * BREATHES, 0, 1);

export interface Puller {
  x: number;
  z: number;
  yaw: number;
  /** 0 for folk. */
  who: number;
  /** How far it leans back, and how much of that is a heave just now, 0..1. */
  lean: number;
  heave: number;
  breath: number;
  slips: boolean;
}
/** How the rope and everybody on it look at a moment, with the cloth at `x` and moving at `v`. */
export function tugAt(t: TugState, time: number, x: number, v: number): { x: number; tight: number; places: Puller[] } {
  const slips = Math.abs(v) > 0.12 ? (v > 0 ? 0 : 1) : -1;
  const places = t.at.map((who, i) => {
    const u = time - t.heaved[i];
    const heave = u < 0 || u > HEAVES + 0.25 ? 0 : u < 0.12 ? u / 0.12 : clamp((HEAVES + 0.25 - u) / 0.4, 0, 1);
    const on = time < t.from || t.won ? 0.25 : 1;
    return { ...tugSpot(i, x), who, heave, breath: breath(t, i, time), slips: slips === sideOf(i), lean: on * (0.55 + 0.45 * heave) };
  });
  return { x, tight: t.won ? 0 : clamp(1 - (t.from - time) / 1.2, 0.2, 1), places };
}

/** Is this near enough to the rope to take hold of it? */
export function nearTug(p: Vec, m = 3.4): boolean {
  const { a, b } = fairOn(p.x, p.z);
  return Math.abs(b - TUG_B) < m && Math.abs(a) < NEAR + APART * SIDE + m && Math.abs(p.y - FAIR.h) < 2.5;
}
/** The place of a bean on the rope, or -1. */
export const placeOf = (w: World, id: number): number => w.tug?.at.indexOf(id) ?? -1;
const beans = (t: Tug, side: 0 | 1): number => t.at.filter((id, i) => id && sideOf(i) === side).length;

/** Takes hold of the rope where it lies, or lets go of it. Says what is wrong when that does not work. */
export function takeTug(g: Game, pl: Player): string | undefined {
  const w = g.world;
  const held = placeOf(w, pl.id);
  if (held >= 0) {
    free(w.tug!, held);
    w.tugAt++;
    return undefined;
  }
  const at = pl.body.translation();
  if (!nearTug(at)) return 'Xa quá, lại gần sợi dây hơn.';
  if (pl.seat || pl.by) return undefined;
  const now = w.time;
  if (!w.tug || w.tug.won) {
    const zero = (): number[] => Array.from({ length: SIDE * 2 }, () => 0);
    w.tug = { at: zero(), from: now + GATHER, call: [now, now], heaved: zero().map(() => -9), full: zero().map(() => now), x: 0, v: 0, amp: zero(), till: zero(), off: zero(), gap: [0, 0], did: zero(), told: [now, now], ice: 0 };
  }
  const t = w.tug;
  const mine = fairOn(at.x, at.z).a > t.x ? 1 : 0;
  const free8 = t.at.flatMap((id, i) => (id ? [] : [i])).sort((i, j) => Number(sideOf(i) !== mine) - Number(sideOf(j) !== mine) || far(i, t.x, at) - far(j, t.x, at));
  if (!free8.length) return 'Dây đã đủ tám người kéo.';
  const i = free8[0];
  w.letGo(pl);
  t.at[i] = pl.id;
  t.full[i] = now;
  if (now < t.from) {
    t.from = Math.max(t.from, now + LATER);
    t.foe = foeOf(w, t);
  }
  w.tugAt++;
  return undefined;
}
/** The folk team that pulls against beans who are all on one side: a better one after every win in a row. */
function foeOf(w: World, t: Tug): TugState['foe'] {
  const [l, r] = [beans(t, 0), beans(t, 1)];
  const row = w.tugRow;
  return l && r ? undefined : { side: l ? 1 : 0, no: Math.min(FOES.length - 1, row && w.time - row.t < ROW ? row.n : 0) };
}
const far = (i: number, x: number, p: Vec): number => Math.hypot(tugSpot(i, x).x - p.x, tugSpot(i, x).z - p.z);
/** Folk take over at once. */
function free(t: Tug, i: number): false {
  t.at[i] = 0;
  return false;
}

/** A bean presses the key: HÒ when nothing is called on its side, and a heave at the DÔ. `seen`: the world time on its screen. */
export function heave(g: Game, pl: Player, seen: number): void {
  const w = g.world;
  const i = placeOf(w, pl.id);
  const t = w.tug;
  if (!t || i < 0 || t.won || w.time < t.from) return;
  const s = sideOf(i);
  const at = clamp(seen, w.time - OLD, w.time);
  if (Math.abs(at - t.call[s]) <= WINDOW && t.did[i] !== t.call[s]) return pull(w, t, i, at, BEAN * (pl.fx.strong ? 1.2 : 1));
  if (w.time > t.call[s] + REST) call(g, t, s, pl.id);
}
/** Somebody calls HÒ: the DÔ follows. */
function call(g: Game, t: Tug, s: 0 | 1, by: number): void {
  const w = g.world;
  t.call[s] = w.time + BEAT;
  t.gap[s] = 2.1 + g.whim() * 1.1;
  const team = t.foe?.side === s ? FOES[t.foe.no] : MATES;
  for (let i = s * SIDE; i < s * SIDE + SIDE; i++) t.off[i] = (g.whim() + g.whim() - 1) * team.apart;
  w.emit({ t: 'tug', at: middle(s, t.x), side: s, what: 'ho', k: 1, by });
  w.tugAt++;
  // A sly team heaves just when the feet of the others are weakest.
  const o = s ? 0 : 1;
  if (t.foe?.side === o && g.whim() < FOES[t.foe.no].sly && w.time > t.call[o] + REST) {
    t.call[o] = t.call[s] + HEAVES + 0.12;
    t.gap[o] = 2.1 + g.whim() * 1.1;
    for (let i = o * SIDE; i < o * SIDE + SIDE; i++) t.off[i] = (g.whim() + g.whim() - 1) * FOES[t.foe.no].apart;
  }
}
const middle = (s: 0 | 1, x: number): Vec => {
  const p = fairAt((s ? 1 : -1) * (NEAR + 1.5 * APART) + x, TUG_B);
  return v3(p.x, FAIR.h + 0.6, p.z);
};
/** One heave. What a slow line took from it is made up for by pulling harder. */
function pull(w: World, t: Tug, i: number, at: number, strong: number): void {
  const now = w.time;
  const b = breath(t, i, now);
  t.did[i] = t.call[sideOf(i)];
  t.heaved[i] = at;
  t.till[i] = Math.max(at + HEAVES, now + 0.1);
  const near = Math.max(0.3, BEST - MISS * Math.abs(at - t.call[sideOf(i)]));
  t.amp[i] = HEAVE * near * strong * clamp(b / COSTS, 0.15, 1) * Math.min(2, HEAVES / (t.till[i] - now));
  t.full[i] = Math.max(t.full[i], now) + COSTS / BREATHES;
  const s = sideOf(i);
  if (t.at[i] && t.at.some((id, j) => id && j !== i && sideOf(j) === s && t.did[j] === t.call[s] && Math.abs(t.heaved[j] - at) < TWINS)) t.twins = s;
  w.tugAt++;
}

/** Holds the beans at their places; true while a bean is on the rope. */
export function onTug(w: World, p: Player, dt: number): boolean {
  const { tug } = w;
  const i = placeOf(w, p.id);
  if (!tug || i < 0) return false;
  if (p.seat || p.by || p.carry || p.lift) return free(tug, i);
  const at = p.body.translation();
  const to = tugSpot(i, tug.x);
  if (Math.hypot(to.x - at.x, to.z - at.z) > 9) return free(tug, i);
  const k = Math.min(1, 9 * dt);
  const go = (d: number): number => clamp(d * k, -7 * dt, 7 * dt) / dt;
  p.body.setLinvel(v3(go(to.x - at.x), (FAIR.h + PLAYER_STAND - 0.02 - at.y) * 12 + 9.81 * dt, go(to.z - at.z)), true);
  p.face += Math.atan2(Math.sin(to.yaw - p.face), Math.cos(to.yaw - p.face)) * k;
  p.grounded = true;
  p.floor = null;
  p.swim = p.glide = p.roll = false;
  p.jumpWas = p.input.jump;
  p.air = 0;
  return true;
}

/** Runs with every step of the world. */
export function stepTug(g: Game, dt: number): void {
  const w = g.world;
  const t = w.tug;
  if (!t) return;
  const now = w.time;
  t.at.forEach((id, i) => {
    if (id > 0 && !w.players.has(id)) free(t, i);
  });
  if (!t.at.some(Boolean) && !t.won) return end(w);
  if (t.won) {
    if (now > t.won.t + CHEER) end(w);
    return;
  }
  if (now < t.from) return;
  if (!t.gap[0]) begin(g, t);
  for (const s of [0, 1] as const) if (now >= t.call[s] + t.gap[s] - BEAT) call(g, t, s, 0);
  const strong = t.foe ? FOES[t.foe.no].strong * (1 + MORE * (beans(t, t.foe.side ? 0 : 1) - 1)) : 1;
  t.at.forEach((id, i) => {
    const s = sideOf(i);
    if (id || t.did[i] === t.call[s] || now < t.call[s] + t.off[i] || now > t.call[s] + 0.6) return;
    pull(w, t, i, now, t.foe?.side === s ? strong : MATES.strong);
  });
  for (const s of [0, 1] as const) {
    if (t.told[s] === t.call[s] || now < t.call[s] + HEAVES / 2) continue;
    t.told[s] = t.call[s];
    const all = t.at.filter((_, i) => sideOf(i) === s && t.did[i] === t.call[s] && now < t.till[i]).length;
    w.emit({ t: 'tug', at: middle(s, t.x), side: s, what: 'do', k: all / SIDE, by: 0 });
  }
  const pulls = [0, 0];
  const feet = [0, 0];
  t.at.forEach((id, i) => {
    const s = sideOf(i);
    const p = w.players.get(id);
    const since = now - t.till[i];
    pulls[s] += LEAN * (p?.fx.strong ? 1.2 : 1) + (since < 0 ? t.amp[i] : 0);
    // Soap and glue under the feet count here as anywhere.
    const sole = p?.coat ? (p.coat.k === 'soap' ? 0.5 : 1.4) : 1;
    feet[s] += sole * (1 - ICE * t.ice) * (1 - TIRES * Math.max(0, now - t.from - TIRED)) * (since < 0 ? FEET.stand : since < WEAK ? FEET.weak : since < DIGS ? FEET.stand : FEET.dug);
  });
  const over = (s: 0 | 1): number => {
    const o = s ? 0 : 1;
    const slides = t.v * (s ? 1 : -1) > 0.05;
    return pulls[s] - Math.max(pulls[o], feet[o] * (slides ? SLIDE : 1));
  };
  const [left, right] = [over(0), over(1)];
  if (left > 0 || right > 0) t.v = clamp(t.v + (right > 0 ? right : -left) * PULLS * dt, -FAST, FAST);
  else t.v -= Math.sign(t.v) * Math.min(Math.abs(t.v), STOPS * (1 - GLIDE * t.ice) * dt);
  t.x += t.v * dt;
  if (Math.abs(t.x) >= lineAt(t, now) || (now > t.from + LASTS && Math.abs(t.x) > 0.05)) win(g, t, t.x > 0 ? 1 : 0);
}
function begin(g: Game, t: Tug): void {
  const w = g.world;
  t.foe = foeOf(w, t);
  t.ice = climateAt(w.time, w.wish).cover;
  t.call = [t.from, t.from];
  t.gap = [1.5 + g.whim() * 0.4, 1.9 + g.whim() * 0.6];
  w.tugAt++;
}
const end = (w: World): void => {
  w.tug = undefined;
  w.tugAt++;
};

/** What the town has paid for this evening, by game. */
const paid = new WeakMap<Game, { day: number; no: Set<number> }>();
function win(g: Game, t: Tug, side: 0 | 1): void {
  const w = g.world;
  t.won = { side, t: w.time };
  t.v = 0;
  w.tugAt++;
  w.emit({ t: 'tug', at: middle(side, t.x), side, what: 'won', k: 1, by: 0 });
  const way = side ? 1 : -1;
  const beansBefore = [beans(t, 0), beans(t, 1)];
  const ours = t.at.flatMap((id, i) => (id && sideOf(i) === side ? [w.players.get(id)!] : []));
  const names = ours.map((p) => p.name).join(', ');
  t.at.forEach((id, i) => {
    const p = w.players.get(id);
    if (!p) return;
    // The losers are off their feet, forwards; the winners sit down backwards.
    const loses = sideOf(i) !== side;
    const speed = loses ? 4.2 : 1.5;
    p.body.setLinvel(v3(0.8 * way * speed, loses ? 3.4 : 2.4, -0.6 * way * speed), true);
    p.grounded = false;
    p.jumpLock = 0.25;
    t.at[i] = -id;
  });
  if (t.twins === side) g.discover('heave2');
  // Beans on both sides, or some who changed over to the folk: nobody's row.
  if (!t.foe || beansBefore[t.foe.side]) return g.note(0, 'good', ours.length ? `Đội của ${names} thắng keo này!` : 'Kéo co xong một keo!');
  const foe = FOES[t.foe.no];
  if (!ours.length) {
    w.tugRow = { n: 0, t: w.time };
    return g.note(0, 'info', `${foe.name[0].toUpperCase()}${foe.name.slice(1)} thắng keo này.`, 'Chờ họ vừa hô DÔ xong rồi hãy kéo: lúc đó chân họ yếu nhất.');
  }
  const n = (w.tugRow && w.time - w.tugRow.t < ROW ? w.tugRow.n : 0) + 1;
  g.discover('heave');
  if (n >= FOES.length) g.discover('heave3');
  g.stats.tug = Math.max(g.stats.tug ?? 0, n);
  g.changed = true;
  w.tugRow = { n, t: w.time };
  const next = FOES[Math.min(FOES.length - 1, n)].name;
  const { day } = dayAt(w.time);
  let p = paid.get(g);
  if (p?.day !== day) paid.set(g, (p = { day, no: new Set() }));
  const xu = fairOf(w.time, w.wish)?.on && !p.no.has(t.foe.no) ? PRIZE * (t.foe.no + 1) : 0;
  if (xu) {
    p.no.add(t.foe.no);
    g.xu += xu;
  }
  g.note(0, 'good', `${names} kéo đổ ${foe.name}!`, `${xu ? `Hội thưởng ${xu} Xu. ` : ''}${n >= FOES.length ? `Thắng liền ${n} keo.` : `Keo sau gặp ${next}.`}`);
}
