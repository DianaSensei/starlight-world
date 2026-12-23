import type { Mirror } from '@starlight/net';
import { cargoDef, MEDALS, RACES, STAR_GOAL, STAR_HOT, type Vec } from '@starlight/sim';
import type { Tag } from './hud';
import { el, num, show, text } from './dom';

const secs = (t: number, digits: number): string => t.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const clockOf = (t: number): string => `${secs(t, 2)} giây`;
/** A round medal; 0 stands for none yet. */
export const medal = (m: number): HTMLElement => el(`span.medal.m${m}`, { title: m ? `Huy chương ${MEDALS[m]}` : 'Chưa có huy chương' });

/** The clock of a running race, with the medal that is still within reach. */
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
    const run = m.run;
    show(this.root, !!run);
    if (!run) return;
    const race = RACES[run.race];
    // The clock starts when the bean leaves the first ring.
    const t = run.next <= 1 && m.shown - run.t0 < 0.15 ? 0 : Math.max(0, m.shown - run.t0);
    text(this.name, race.name);
    text(this.ring, `${run.next}/${race.rings.length}`);
    text(this.time, secs(t, 1));
    const k = race.times.findIndex((x) => t <= x);
    const best = k < 0 ? 0 : 3 - k;
    if (best !== this.medal) {
      this.medal = best;
      this.goal.className = `goal-m g${best}`;
      this.left.style.background = best ? `var(--m${best})` : 'var(--soft)';
    }
    text(this.goal, best ? `${MEDALS[best][0].toUpperCase()}${MEDALS[best].slice(1)} dưới ${secs(race.times[k], race.times[k] % 1 ? 1 : 0)} giây` : 'Cứ về đích đã');
    const from = k > 0 ? race.times[k - 1] : 0;
    this.left.style.transform = `scaleX(${best ? (1 - (t - from) / (race.times[k] - from)).toFixed(3) : 0})`;
  }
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
