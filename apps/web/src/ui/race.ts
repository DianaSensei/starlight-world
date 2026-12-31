import type { Mirror } from '@starlight/net';
import { cargoDef, MEDALS, RACES, RULES, STAR_GOAL, STAR_HOT, type CargoKind, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import type { Tag } from './hud';
import { el, num, show, text } from './dom';

const secs = (t: number, digits: number): string => t.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const clockOf = (t: number): string => `${secs(t, 2)} giây`;
/** A round medal; 0 stands for none yet. */
export const medal = (m: number): HTMLElement => el(`span.medal.m${m}`, { title: m ? `Huy chương ${MEDALS[m]}` : 'Chưa có huy chương' });

/** The clock of a running race or brief, with the medal that is still within reach. */
export class RaceBox {
  readonly root = el('div.race', { hidden: true });
  private readonly name = el('b');
  private readonly time = el('span.time.num');
  private readonly ring = el('span.num');
  private readonly left = el('i');
  private readonly goal = el('span.goal-m');
  private medal = -1;

  constructor() {
    this.root.append(el('div.line', this.name, this.ring), this.time, el('div.meter', this.left), this.goal);
  }
  frame(m: Mirror): void {
    const c = clock(m);
    show(this.root, !!c);
    if (!c) return;
    const { t, times } = c;
    text(this.name, c.name);
    text(this.ring, c.count);
    text(this.time, secs(t, 1));
    const k = times.findIndex((x) => t <= x);
    const best = k < 0 ? 0 : 3 - k;
    if (best !== this.medal) {
      this.medal = best;
      this.goal.className = `goal-m g${best}`;
      this.left.style.background = best ? `var(--m${best})` : 'var(--soft)';
    }
    text(this.goal, best ? `${MEDALS[best][0].toUpperCase()}${MEDALS[best].slice(1)} dưới ${secs(times[k], times[k] % 1 ? 1 : 0)} giây` : c.last);
    const from = k > 0 ? times[k - 1] : 0;
    this.left.style.transform = `scaleX(${best ? (1 - (t - from) / (times[k] - from)).toFixed(3) : 0})`;
  }
}
/** The race this bean is in, or else the brief of the day whose goods left the depot last. */
export function clock(m: Mirror): { name: string; count: string; t: number; times: readonly number[]; last: string } | null {
  const { run } = m;
  // Somebody at work may only have come through the first ring on their way.
  const work = !!m.town && (m.town.orders.length > 0 || Object.values(m.town.regulars).some((r) => r.on));
  if (run && (run.next > 1 || !work)) {
    const race = RACES[run.race];
    // The clock starts when the bean leaves the first ring.
    return { name: race.name, count: `${run.next}/${race.rings.length}`, t: run.next <= 1 && m.shown - run.t0 < 0.15 ? 0 : Math.max(0, m.shown - run.t0), times: race.times, last: 'Cứ về đích đã' };
  }
  const o = (m.town?.orders ?? []).filter((x) => x.brief && x.t0 !== undefined).sort((a, b) => b.t0! - a.t0!)[0];
  return o ? { name: RULES[o.brief!.rule].name, count: `${o.done}/${o.total}`, t: Math.max(0, m.shown - o.t0!), times: o.brief!.times, last: 'Đồng: cứ tới nơi đã' } : null;
}

/** So close to the goods the hands have them, m, up or down as well as across. */
const HANDY = 2;
/** Beside the depot: a sign right over the nearest of the goods that wait there, for boxes that only stand about look much the same. */
export function pickUp(m: Mirror, items: readonly number[], me: Vec): Tag[] {
  if (m.players.get(m.you)?.carry) return [];
  const far = (p: Vec): number => Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z);
  const near = items.flatMap((id) => m.items.get(id) ?? []).sort((a, b) => far(a.track.p) - far(b.track.p))[0];
  if (!near || far(near.track.p) < HANDY) return [];
  const { x, y, z } = near.track.p;
  return [{ cls: 'from', text: cargoDef(near.kind as CargoKind).name, p: { x, y: y + 0.7, z }, edge: true }];
}

/** Lies on something that can drive off: on its floor, or on the goods below. */
function aboard(m: Mirror, p: Vec): boolean {
  for (const c of m.cons.values()) {
    if (c.anchored) continue;
    for (const part of c.parts) {
      const q = partPose(c, part).p;
      if (Math.hypot(q.x - p.x, q.z - p.z) > 12) break;
      if (Math.abs(q.x - p.x) < 0.7 && Math.abs(q.z - p.z) < 0.7 && q.y < p.y && p.y - q.y < 1.7) return true;
    }
  }
  return false;
}

/** Points at goods of an order that lie neither at the depot nor at the goal: rolled away, fallen off, left behind. */
export function strayed(m: Mirror, items: readonly number[], me: Vec, from: Vec, to: Vec & { r: number }): Tag | null {
  const held = new Set([...m.players.values()].map((p) => p.carry));
  let near: { kind: CargoKind; p: Vec; d: number } | undefined;
  let n = 0;
  for (const id of items) {
    const i = m.items.get(id);
    if (!i || held.has(id)) continue;
    const { p } = i.track;
    const d = Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z);
    if (d < HANDY || Math.hypot(p.x - from.x, p.z - from.z) < 3.4 || Math.hypot(p.x - to.x, p.z - to.z) < to.r || (d < 10 && aboard(m, p))) continue;
    n++;
    if (!near || d < near.d) near = { kind: i.kind as CargoKind, p, d };
  }
  return near ? { cls: 'from', text: `${cargoDef(near.kind).name}${n > 1 ? ` (${n})` : ''} ${near.d.toFixed(0)} m`, p: { x: near.p.x, y: near.p.y + 0.8, z: near.p.z }, edge: true } : null;
}

/** Signs for the next ring, the race somebody asked the way to, and the fallen star. */
export function eventTags(m: Mirror, me: Vec, guide: string): Tag[] {
  const list: Tag[] = [];
  const far = (p: Vec): number => Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z);
  if (m.run) {
    const race = RACES[m.run.race];
    const p = race.rings[m.run.next];
    if (p && far(p) > race.r) list.push({ cls: 'ring', text: `${m.run.next + 1 === race.rings.length ? 'Đích' : `Vòng ${m.run.next + 1}`} ${far(p).toFixed(0)} m`, p: { x: p.x, y: p.y + race.r + 0.5, z: p.z }, edge: true });
  } else {
    for (const race of RACES) {
      const p = race.rings[0];
      const d = far(p);
      const asked = guide === race.id;
      if (d < race.r || (d > 42 && !asked)) continue;
      list.push({ cls: asked ? 'goal' : 'ring', text: asked ? `${race.name} ${d.toFixed(0)} m` : race.name, p: { x: p.x, y: p.y + race.r + 0.6, z: p.z }, edge: asked });
    }
  }
  for (const i of m.items.values()) {
    if (i.kind !== 'star') continue;
    const mine = m.players.get(m.you)?.carry === i.id;
    const hot = i.temp >= STAR_HOT;
    const p = i.track.p;
    const heat = `${num(Math.round(i.temp / 5) * 5)} °C`;
    if (!mine) list.push({ cls: hot ? 'star hot' : 'star', text: far(p) > 6 ? `${cargoDef('star').name} ${far(p).toFixed(0)} m, ${heat}` : heat, p: { x: p.x, y: p.y + 0.7, z: p.z }, edge: true });
    else list.push({ cls: hot ? 'star hot' : 'star', text: `Gốc đa ${Math.hypot(STAR_GOAL.x - me.x, STAR_GOAL.z - me.z).toFixed(0)} m, sao ${heat}`, p: { x: STAR_GOAL.x, y: STAR_GOAL.y + 3.5, z: STAR_GOAL.z }, edge: true });
  }
  return list;
}
