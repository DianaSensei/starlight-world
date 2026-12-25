import type { Mirror } from '@starlight/net';
import { CARGO, marchOf, MATS, PARTS, walkerAt, WALK_SECS, type Vec } from '@starlight/sim';
import type { Tag } from './hud';

/** How long a sign stays up, s, and how far away a friend has to be for an arrow to them. */
const STAYS = 8;
const AWAY = 26;

export interface Ping {
  at: Vec;
  who: number;
  what: string;
  t: number;
}

/** Name of what somebody points at: `item`, `mat`, `part` or `bean` in front of its own name. */
function nameOf(m: Mirror, what: string): string {
  const [, kind, id] = /^(item|mat|part|bean)(.+)$/.exec(what) ?? [];
  if (kind === 'bean') return m.players.get(Number(id))?.name ?? 'Đây';
  const book: Record<string, { name: string }> = kind === 'item' ? CARGO : kind === 'mat' ? MATS : kind === 'part' ? PARTS : {};
  return id && Object.hasOwn(book, id) ? book[id].name : 'Ở đây';
}

/** Signs players put up for each other, one each. */
export class Pings {
  private readonly list = new Map<number, Ping>();
  add(at: Vec, who: number, what: string): void {
    this.list.set(who, { at: { ...at }, who, what, t: 0 });
  }
  /** What stands where, with the share of its time that is left and the colour of whoever put it up. */
  signs(m: Mirror): { at: Vec; left: number; paint: number }[] {
    return [...this.list.values()].map((p) => ({ at: p.at, left: 1 - p.t / STAYS, paint: m.players.get(p.who)?.color ?? 3 }));
  }
  tags(m: Mirror, me: Vec, dt: number): Tag[] {
    const out: Tag[] = [];
    for (const [id, p] of this.list) {
      if ((p.t += dt) > STAYS) {
        this.list.delete(id);
        continue;
      }
      const far = Math.hypot(p.at.x - me.x, p.at.y - me.y, p.at.z - me.z);
      const who = id === m.you ? '' : `${m.players.get(id)?.name ?? 'Đậu'}: `;
      out.push({ cls: 'ping', text: `${who}${nameOf(m, p.what)}${far > 8 ? ` ${far.toFixed(0)} m` : ''}`, p: { x: p.at.x, y: p.at.y + 0.6, z: p.at.z }, edge: true });
    }
    return out;
  }
}

/** Where the lantern walk is, for whoever has just heard of it or never went along. */
export function marchTags(m: Mirror, me: Vec): Tag[] {
  const march = marchOf(m.shown, m.town?.wish);
  const own = m.players.get(m.you);
  if (!march || !own || own.lamp || own.seated || march.t > WALK_SECS * 0.8 || (m.town?.found.includes('march') && march.t > 15)) return [];
  const w = walkerAt(march, 0);
  const far = Math.hypot(w.x - me.x, w.z - me.z);
  return far < 9 || far > 160 ? [] : [{ cls: 'ring', text: `Rước đèn ${far.toFixed(0)} m`, p: { x: w.x, y: 3 + 2, z: w.z }, edge: true }];
}

/** Friends carry their name; those far away also have an arrow and the distance. */
export function mateTags(m: Mirror, me: Vec): Tag[] {
  const out: Tag[] = [];
  for (const p of m.players.values()) {
    if (p.id === m.you) continue;
    const at = p.track.p;
    const far = Math.hypot(at.x - me.x, at.y - me.y, at.z - me.z);
    const away = far > AWAY;
    const name = p.away ? `${p.name} (mất mạng)` : p.name;
    out.push({ cls: away ? 'mate' : '', text: away ? `${name} ${far.toFixed(0)} m` : name, p: { x: at.x, y: at.y + 0.95, z: at.z }, edge: away });
  }
  return out;
}
