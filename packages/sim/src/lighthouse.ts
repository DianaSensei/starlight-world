import type { Game } from './game';
import type { Machine } from './machine';
import type { PartKind } from './parts';
import { hourAt } from './terrain';
import { LIGHTHOUSE } from './town';
import { daylight, type Climate } from './weather';

/** What the lamp takes, W, and how near its foot the power has to be made, m. */
export const LAMP_WATTS = 200;
export const LAMP_REACH = 9;
/** Whatever makes current or keeps it. A charging station is no use here: it hangs on the grid of the large islands. */
const SOURCES = new Set<PartKind>(['turbine', 'solar', 'battery', 'saltcell', 'generator']);
/** So much of what it takes is enough to see it by. */
const ENOUGH = 0.92;
/** Burning for so long on end counts as lit, s, and so long as a night worth paying for. */
const STEADY = 3;
const NIGHT = 300;
/** Share of the night it has to burn, and what the fishermen who find home pay, Xu. */
const SHARE = 0.9;
const PAY = 30;

/** What everybody can see of it. */
export interface Lamp {
  /** What is made around it right now, W, and stored, Wh, in steps of ten. */
  w: number;
  wh: number;
  lit: boolean;
}
/** How this night has gone, s. */
export interface Watch {
  on: number;
  off: number;
  /** Lit on end. */
  held: number;
  told: boolean;
}
export const newWatch = (): Watch => ({ on: 0, off: 0, held: 0, told: false });

/** Time for a lamp: the same dusk in which lamps of the first order go on. */
export const darkOut = (t: number, sky: Climate): boolean => daylight(hourAt(t), sky) < 0.1;

/** Standing machines round its foot that make or keep current. */
function feeders(g: Game): Machine[] {
  return [...g.world.machines.values()].filter((m) => m.anchored && m.con.parts.some((p) => {
    if (!SOURCES.has(p.kind)) return false;
    const at = m.posOf(p);
    return Math.hypot(at.x - LIGHTHOUSE.x, at.z - LIGHTHOUSE.z) < LAMP_REACH;
  }));
}
const tens = (n: number): number => Math.round(n / 10) * 10;

/** The lamp draws its current from the machines around it, each giving its share, and the town is paid for a night without a gap. */
export function stepLighthouse(g: Game, dt: number): void {
  const w = g.world;
  const all = feeders(g);
  const dark = darkOut(w.time, w.sky);
  const made = all.reduce((s, m) => s + m.supply, 0);
  const got = all.reduce((s, m) => s + m.tap * m.served, 0);
  for (const m of w.machines.values()) m.tap = 0;
  if (dark && made > 0) for (const m of all) m.tap = (LAMP_WATTS * m.supply) / made;
  const lit = dark && got >= LAMP_WATTS * ENOUGH;
  const now: Lamp = { w: tens(Math.min(made, 990)), wh: tens(all.reduce((s, m) => s + m.stored, 0)), lit };
  if (now.w !== g.lamp.w || now.wh !== g.lamp.wh || now.lit !== g.lamp.lit) {
    g.lamp = now;
    g.changed = true;
  }
  const t = g.watch;
  if (dark) {
    t.held = lit ? t.held + dt : 0;
    if (lit) t.on += dt;
    else t.off += dt;
    if (t.held >= STEADY) g.discover('lamp');
    if (!lit && t.on > 30 && !t.told) {
      t.told = true;
      g.note(0, 'info', `Hải đăng vừa tắt: quanh chân đèn không đủ ${LAMP_WATTS} W.`);
    }
    return;
  }
  if (t.on >= NIGHT && t.on / (t.on + t.off) >= SHARE) {
    g.xu += PAY;
    g.stats.lamp = (g.stats.lamp ?? 0) + 1;
    g.changed = true;
    g.note(0, 'good', 'Cả đêm hải đăng không tắt, thuyền chài về đủ.', `Nhận ${PAY} Xu.`);
  }
  if (t.on || t.off) g.watch = newWatch();
}
