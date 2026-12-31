import { cargoDef, isCritter, type Cargo } from './cargo';
import { RULES } from './daily';
import type { ActiveOrder, Game } from './game';
import { DIRS } from './grid';
import { crew } from './haul';
import { dist, type Vec } from './math';
import { hourAt, turbineWatts } from './terrain';
import { DEPOTS, inField, ZONES } from './town';
import { daylight, type Climate } from './weather';

/** Goods that are to come alone are not taken in with somebody this near, m, and that is said so often, s. */
export const SHY = 25;
const SAYS = 12;

function good(it: Cargo): boolean {
  const d = cargoDef(it.kind);
  return !it.broken && (d.min === undefined || it.temp >= d.min) && (d.max === undefined || d.fragile !== undefined || it.temp <= d.max);
}

/** Looks at every open order four times a second. */
export function checkOrders(g: Game, dt: number): void {
  const w = g.world;
  for (const a of [...g.active]) {
    if (a.def.kind === 'deliver') checkDelivery(g, a, dt);
    else if (a.def.kind === 'lights') checkLights(g, a);
    else checkPower(g, a, dt);
  }
  for (const id of g.settle.keys()) if (!w.items.has(id)) g.settle.delete(id);
}

function checkDelivery(g: Game, a: ActiveOrder, dt: number): void {
  const w = g.world;
  const z = ZONES[a.def.to];
  const from = DEPOTS[a.def.from!];
  for (const id of [...a.items]) {
    const it = w.items.get(id);
    if (!it) {
      a.items = a.items.filter((i) => i !== id);
      g.changed = true;
      continue;
    }
    const p = w.itemPos(id);
    if (it.kept && (it.held || it.fixed || crew(w, id) || Math.hypot(p.x - from.x, p.z - from.z) > from.r + 1)) delete it.kept;
    const inside = Math.hypot(p.x - z.x, p.z - z.z) < z.r + 0.3 && p.y > z.y - 1.2 && p.y < z.y + 5 && !it.held && !crew(w, id);
    if (!inside) {
      g.settle.delete(id);
      continue;
    }
    if (!good(it)) {
      if (!g.settle.has(id)) {
        g.settle.set(id, -1e9);
        const d = cargoDef(it.kind);
        g.note(0, 'bad', it.broken ? `${d.name} đã vỡ, khách không nhận.` : `${d.name} ${Math.round(it.temp)} °C, khách không nhận.`);
      }
      continue;
    }
    // Goods may stay clamped or boxed: a machine parked in the ring is unloaded for the driver.
    const b = w.itemBody(id)!.linvel();
    const speed = it.fixed ? w.speedOf(it.fixed.c) : Math.hypot(b.x, b.y, b.z);
    // Animals never stand still, being in the ring is enough.
    const t = (g.settle.get(id) ?? 0) + (speed < 0.9 || isCritter(it.kind) ? dt : 0);
    g.settle.set(id, t);
    if (t < 0.7) continue;
    const rule = a.def.brief?.rule;
    if (rule === 'sky' && !a.trek!.fell.has(id)) {
      g.settle.set(id, -1e9);
      g.note(0, 'bad', RULES.sky.text);
      continue;
    }
    // One trip: nothing is taken in before everything is there.
    if (rule === 'trip' && a.items.some((i) => (g.settle.get(i) ?? 0) < 0.5)) continue;
    if (a.def.unmanned) {
      // They are, as soon as everybody has gone.
      if ([...w.players.values()].some((pl) => dist(pl.body.translation(), p) < SHY)) {
        if (w.time - (a.shy ?? -SAYS) >= SAYS) {
          a.shy = w.time;
          g.note(0, 'bad', `Có đậu đứng quá gần. Ra xa ${SHY} m thì khách mới nhận.`);
        }
        continue;
      }
    }
    const total = a.def.cargo!.reduce((s, c) => s + c.n, 0);
    w.emit({ t: 'deliver', at: p, kind: it.kind, to: a.def.to, n: a.done + 1, of: total, xu: a.done + 1 >= total ? a.def.xu : 0 });
    w.removeItem(id);
    a.items = a.items.filter((i) => i !== id);
    a.done++;
    g.stats.delivered++;
    g.changed = true;
    if (a.done >= total) return g.finish(a);
    g.note(0, 'good', `Đã giao ${a.done}/${total}: ${a.def.title}`);
  }
}

function checkLights(g: Game, a: ActiveOrder): void {
  const w = g.world;
  let on = 0;
  let all = 0;
  for (const m of w.machines.values())
    for (const p of m.con.parts) {
      if (p.kind !== 'lamp') continue;
      if (!inField('lamps', m.posOf(p))) continue;
      // Each lamp must be driven by a circuit, not left on.
      if (!m.con.wires.some((x) => x.b === p.id)) continue;
      all++;
      if ((m.effort.get(p.id) ?? 0) * m.served > 0.5) on++;
    }
  const dark = daylight(hourAt(w.time), w.sky) < 0.1;
  const bright = daylight(hourAt(w.time), w.sky) > 0.16;
  if (a.now !== on) {
    a.now = on;
    g.changed = true;
  }
  if (dark && on >= a.def.goal! && !a.night) {
    a.night = true;
    g.changed = true;
    // The second half of the order says for itself that all is done.
    if (!a.day) g.note(0, 'good', 'Trời tối, đủ đèn sáng. Giờ chờ trời sáng xem đèn có tự tắt không.');
  }
  if (bright && all >= a.def.goal! && on === 0 && !a.day) {
    a.day = true;
    g.changed = true;
    if (!a.night) g.note(0, 'good', 'Trời sáng, đèn tự tắt. Giờ xem ban đêm có tự bật không.');
  }
  if (a.night && a.day) g.finish(a);
}

/** Power on the hill has to last so long, s, and gusts come and go within so long. */
const LASTS = 8;
const GUSTS = 34;
/** What turbines at those places will give for that long on end, once the next gusts have passed, W. */
export function windOutlook(at: readonly Vec[], t: number, sky: Pick<Climate, 'gale'>): number {
  const w = Array.from({ length: GUSTS + LASTS }, (_, i) => at.reduce((s, p) => s + turbineWatts(p, t + i, sky), 0));
  let best = 0;
  for (let i = 0; i < GUSTS; i++) best = Math.max(best, Math.min(...w.slice(i, i + LASTS + 1)));
  return best;
}

function checkPower(g: Game, a: ActiveOrder, dt: number): void {
  const w = g.world;
  let watts = 0;
  for (const m of w.machines.values())
    for (const p of m.con.parts) {
      if (!(p.kind === 'turbine' || p.kind === 'solar') || !inField('wind', m.posOf(p))) continue;
      if (p.kind === 'turbine') watts += (m.effort.get(p.id) ?? 0) * 900;
      else watts += 110 * daylight(hourAt(w.time), w.sky) * Math.max(0, m.dirOf(p, DIRS[p.dir]).y);
    }
  const now = Math.round(watts / 10) * 10;
  if (now !== a.now) {
    a.now = now;
    g.changed = true;
  }
  a.held = watts >= a.def.goal! ? (a.held ?? 0) + dt : 0;
  if (a.held >= LASTS) g.finish(a);
}
