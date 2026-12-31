import type { ItemView, Mirror } from '@starlight/net';
import { cargoDef, isFish, type CargoKind, type Vec } from '@starlight/sim';
import type { Tag } from './hud';

/** From here on a piece says how warm it is, m. */
const SEEN = 14;
/** Pieces that lie this near to each other share a label, m: on a phone two would lie over one another. */
const TOGETHER = 1.3;

/** How warm the goods round about are, for those that are only taken hot or cold. */
export function heatTags(m: Mirror, me: Vec): Tag[] {
  const carried = new Set([...m.players.values()].map((p) => p.carry));
  const out: (Tag & { kind: string; n: number; left: number; held: boolean; at: Vec })[] = [];
  for (const i of m.items.values()) {
    if (i.kind === 'star' || i.kind === 'snow' || isFish(i.kind)) continue;
    const { p } = i.track;
    const d = cargoDef(i.kind as CargoKind);
    if (Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) > SEEN || (d.t0 === undefined && !i.broken)) continue;
    const left = spare(i);
    const cls = i.broken || left < 0 || (d.min !== undefined && i.temp < d.min + 8) || (d.max !== undefined && d.max < 50 && i.temp > d.max - 4) ? 'warn' : '';
    const text = i.broken ? 'Hỏng' : `${i.temp.toFixed(0)} °C`;
    const held = carried.has(i.id);
    const by = held ? undefined : out.find((o) => o.kind === i.kind && !o.held && o.cls === cls && Math.hypot(o.at.x - p.x, o.at.y - p.y, o.at.z - p.z) < TOGETHER);
    if (!by) {
      out.push({ cls, text, p: { x: p.x, y: p.y + 0.42, z: p.z }, kind: i.kind, n: 1, left, held, at: { ...p } });
      continue;
    }
    // One label in the middle, with the piece that will not keep the longest.
    by.n++;
    for (const k of ['x', 'y', 'z'] as const) by.p[k] += (p[k] + (k === 'y' ? 0.42 : 0) - by.p[k]) / by.n;
    const worst = left < by.left ? text : by.text.replace(/^\d+ × /, '');
    by.left = Math.min(by.left, left);
    by.text = `${by.n} × ${worst}`;
  }
  return out.map(({ cls, text, p }) => ({ cls, text, p }));
}

/** How far it is from being refused, °C. */
function spare(i: ItemView): number {
  const d = cargoDef(i.kind as CargoKind);
  return i.broken ? -1e3 : Math.min(d.min === undefined ? 1e3 : i.temp - d.min, d.max === undefined ? 1e3 : d.max - i.temp);
}
