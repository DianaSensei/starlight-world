import { berth, type Berth } from './cargo';
import type { Game } from './game';
import { v3, type Vec } from './math';
import { DAY_SECONDS, hourAt, ISLANDS, MAP, PADS, START_HOUR } from './terrain';
import { BUILDINGS } from './town';

/** Where a fallen star is wanted: under the banyan of the night market. */
export const STAR_GOAL = { x: 14, y: 3, z: 38, r: 6.5 } as const;
export const STAR_XU = 120;
/** Extra for a star that is still this hot when it arrives, °C. */
export const STAR_HOT = 300;
export const STAR_HOT_XU = 80;
/** Seconds from the first glint to the ground. */
const FALL = 3.4;

export interface Star {
  item: number;
  landed: boolean;
  /** Night it fell in. */
  night: number;
}
/** Counts nights from the first evening. */
const nightOf = (t: number): number => Math.floor(t / DAY_SECONDS + (START_HOUR - 12) / 24);
/** Hour of the evening at which the star of this night falls. */
const hourOf = (night: number): number => 20 + ((night * 0.618) % 1) * 2.6;

/** Open ground on some island, away from houses and cliffs. */
function landing(g: Game): Vec {
  const { rng, terrain: t } = g.world;
  for (let i = 0; i < 80; i++) {
    const s = ISLANDS[Math.floor(rng() * ISLANDS.length)];
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * (s.r - s.edge - 2);
    const x = s.x + Math.cos(a) * r;
    const z = s.z + Math.sin(a) * r;
    if (x < MAP.x0 + 10 || t.at(x, z) < 1.5 || t.slope(x, z) > 0.55 || Math.hypot(x - STAR_GOAL.x, z - STAR_GOAL.z) < 40) continue;
    if (BUILDINGS.some((b) => Math.hypot(b.x - x, b.z - z) < 5)) continue;
    return v3(x, t.at(x, z), z);
  }
  return v3(-60, 3, 48);
}
/** Drops a star now. It comes in on a real arc and lands about where it is aimed. */
export function dropStar(g: Game, at = landing(g)): Star {
  const w = g.world;
  const from = v3(at.x - 46, at.y + 92, at.z - 30);
  const it = w.spawnItem('star', from);
  const body = w.itemBody(it.id)!;
  body.setLinearDamping(0);
  body.setLinvel(v3((at.x - from.x) / FALL, (at.y - from.y) / FALL + 0.5 * 9.81 * FALL, (at.z - from.z) / FALL), true);
  g.star = { item: it.id, landed: false, night: nightOf(w.time) };
  const near = [...PADS].sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
  w.emit({ t: 'star', at: from, landed: false });
  g.note(0, 'level', 'Sao rơi!', `Nó rớt gần ${near.name}. Mang về gốc đa Chợ Đêm trước khi trời sáng, còn nóng thì được thưởng thêm.`);
  return g.star;
}

export interface StarSave {
  p: Vec;
  temp: number;
  night: number;
  /** How it was falling; nothing once it lies on the ground. */
  v?: Vec;
  in?: Berth;
}
export function saveStar(g: Game): StarSave | undefined {
  const it = g.star && g.world.items.get(g.star.item);
  return it && { p: { ...g.world.itemPos(it.id) }, temp: it.temp, night: g.star!.night, v: g.star!.landed ? undefined : { ...g.world.itemBody(it.id)!.linvel() }, in: berth(g.world, it) };
}
/** `cons`: the numbers that the machines have got now, in the order of the save. */
export function loadStar(g: Game, s: StarSave, cons: readonly number[]): void {
  const w = g.world;
  const it = w.spawnItem('star', s.p);
  it.temp = s.temp;
  g.star = { item: it.id, landed: !s.v, night: s.night };
  if (s.v) {
    const body = w.itemBody(it.id)!;
    body.setLinearDamping(0);
    body.setLinvel(s.v, true);
  }
  if (s.in && cons[s.in.c]) w.fix(it.id, cons[s.in.c], s.in.p, s.in.box);
}

/** A town that has just finished an order is left alone with that for so long, s. */
const REST = 45;
const lately = new WeakMap<Game, { n: number; at: number }>();
function rests(g: Game): boolean {
  const { time } = g.world;
  let l = lately.get(g);
  if (l?.n !== g.done.length) lately.set(g, (l = { n: g.done.length, at: l ? time : -REST }));
  return time >= l.at && time < l.at + REST;
}

/** One star falls each night once there is a bridge to the old tree it has to go to. Runs ten times a second. */
export function stepStar(g: Game): void {
  const w = g.world;
  const hour = hourAt(w.time);
  const night = nightOf(w.time);
  const s = g.star;
  const busy = rests(g);
  if (!s) {
    if (!busy && night > g.starNight && w.players.size && g.done.includes('bridge') && hour >= hourOf(night) && hour < 23.8) {
      g.starNight = night;
      dropStar(g);
    }
    return;
  }
  const it = w.items.get(s.item);
  if (!it) {
    g.star = undefined;
    return;
  }
  const p = w.itemPos(s.item);
  const v = w.itemBody(s.item)!.linvel();
  if (!s.landed) {
    // It comes in faster and faster until something stops it. The ground swallows most of what is left.
    if (v.y < -8) return;
    s.landed = true;
    const b = w.itemBody(s.item)!;
    b.setLinvel(v3(v.x * 0.2, Math.min(3, Math.abs(v.y) * 0.2), v.z * 0.2), true);
    b.setAngvel(v3(), true);
    b.setLinearDamping(0.05);
    w.emit({ t: 'star', at: p, landed: true });
    return;
  }
  if (hour > 6 && hour < 18) {
    w.emit({ t: 'steam', at: p });
    w.removeItem(s.item);
    g.star = undefined;
    g.note(0, 'info', 'Trời sáng, sao đã tắt. Tối mai lại có sao khác.');
    return;
  }
  if (it.held || Math.hypot(v.x, v.y, v.z) > 1.2 || Math.hypot(p.x - STAR_GOAL.x, p.z - STAR_GOAL.z) > STAR_GOAL.r || p.y > STAR_GOAL.y + 4) return;
  const hot = it.temp >= STAR_HOT;
  const xu = STAR_XU + (hot ? STAR_HOT_XU : 0);
  w.emit({ t: 'star', at: p, landed: true });
  w.removeItem(s.item);
  g.star = undefined;
  g.xu += xu;
  g.stats.earned += xu;
  g.stats.stars = (g.stats.stars ?? 0) + 1;
  g.changed = true;
  g.note(0, 'story', 'Sao đã treo lên cây đa', `${hot ? 'Vẫn còn đỏ rực! ' : ''}Nhận ${xu} Xu.`);
  g.discover('star');
}
