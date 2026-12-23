import type RAPIER from '@dimforge/rapier3d-compat';
import { cargoDef, sizeOf, SNOW_KG, weightOf, type Cargo } from './cargo';
import { outside } from './elements';
import type { Game } from './game';
import { clamp, dist, len, qConj, qMul, qYaw, rotate, sub, v3, type Vec } from './math';
import type { Player } from './players';
import { coldness, fireness, SLOW_CLOCK, type Terrain } from './terrain';
import type { Climate } from './weather';

/** Radius of a ball two hands press together, and of the biggest one that still holds together, metres. */
export const BALL = 0.14;
const HUGE = 0.5;
/** A rolling ball gets this much thicker for every metre of snow, metres. */
const PICKS = 0.012;
/** Balls up to this size fly apart when they hit something faster than this, m/s. */
const FRAIL = 0.27;
const SPLAT = 4.2;
/** Heat that melts a kilogram of ice, J, and what air and water bring to its surface, W/(m² K). */
const MELT = 334_000;
const AIR = 20;
const WATER = 600;
/** Snow gives way under a rolling ball, which slows it down, m/s²: a gentle slope is not enough to keep it going. */
const DRAG = 0.4;
/** Balls in one town; the oldest gives way. */
const MOST = 24;

/** What a ball did a moment ago. */
export interface Ball {
  at: Vec;
  v: Vec;
  /** Its true radius: the body only follows in steps that can be seen. */
  r: number;
  /** Who made or held it last. */
  by: number;
  /** World time it left the hands. */
  free: number;
  /** Ball it stands on, frozen to it. */
  on?: { id: number; joint: RAPIER.ImpulseJoint };
}

/** How deep in snow a spot of open ground is, 0..1. */
export function snowAt(c: Climate, t: Terrain, x: number, z: number): number {
  if (t.at(x, z) < 0.8) return 0;
  return Math.max(c.cover, coldness(x, z) > 0.5 ? 1 : 0) * (1 - fireness(x, z));
}

function resize(g: Game, it: Cargo, r: number): void {
  it.r = r;
  const c = g.world.itemCollider(it.id)!;
  c.setRadius(r);
  c.setMass(weightOf(it));
}

/** Two hands full of snow. Says what is wrong when there is none. */
export function scoopSnow(g: Game, p: Player): string | undefined {
  const w = g.world;
  if (p.carry || p.lift || p.seat) return undefined;
  const at = p.body.translation();
  if (p.roof) return 'Dưới mái che không có tuyết.';
  if (snowAt(w.sky, w.terrain, at.x, at.z) < 0.3 || at.y - w.terrain.at(at.x, at.z) > 1.3) return 'Chỗ này không có tuyết.';
  const old = [...g.snow].filter(([id]) => !w.items.get(id)?.held);
  if (g.snow.size >= MOST && old.length) w.removeItem(old[0][0]);
  const spot = v3(at.x + Math.sin(p.input.yaw) * 0.7, at.y, at.z + Math.cos(p.input.yaw) * 0.7);
  const it = w.spawnItem('snow', spot);
  resize(g, it, BALL);
  g.snow.set(it.id, { at: spot, v: v3(), r: BALL, by: p.id, free: w.time });
  w.hold(p, it.id);
  w.emit({ t: 'snow', at: spot, k: 0.3 });
  return undefined;
}

/** A thrown ball bursts: it pushes and chills whoever is hit, and melts on what is hot. */
function burst(g: Game, it: Cargo, b: Ball): void {
  const w = g.world;
  const at = w.itemPos(it.id);
  const kg = weightOf(it);
  const r = sizeOf(it);
  w.removeItem(it.id);
  g.snow.delete(it.id);
  w.emit({ t: 'snow', at, k: 1 });
  for (const p of w.players.values()) {
    if (p.seat || dist(p.body.translation(), at) > r + 0.85 || (p.id === b.by && w.time - b.free < 0.4)) continue;
    p.body.applyImpulse(v3(b.v.x * kg, Math.max(0, b.v.y) * kg + kg * 2, b.v.z * kg), true);
    p.feel = clamp(p.feel - 0.22, -1, 1);
  }
  for (const o of w.items.values()) {
    const { c } = cargoDef(o.kind);
    if (!c || o.fixed?.box || o.temp <= 0 || dist(w.itemPos(o.id), at) > r + sizeOf(o) + 0.25) continue;
    // Only half of the snow stays on it; that takes up a lot of heat while it melts.
    const was = o.temp;
    o.temp = Math.max(0, o.temp - (kg * 0.5 * MELT) / c);
    w.emit({ t: 'steam', at: w.itemPos(o.id) });
    if (was < 40 || g.found.includes('thaw')) continue;
    g.found.push('thaw');
    g.xu += 40;
    g.changed = true;
    g.note(0, 'found', 'Phát hiện mới: Tuyết hút nhiệt', `Một ký tuyết tan nuốt 334 kJ, đủ làm một ký nước sôi nguội đi 80 °C. Món vừa trúng tụt từ ${was.toFixed(0)} xuống ${o.temp.toFixed(0)} °C. Thưởng 40 Xu.`);
  }
}

function part(g: Game, id: number, b: Ball): void {
  if (!b.on) return;
  const w = g.world;
  if (b.on.joint.isValid()) w.phys.removeImpulseJoint(b.on.joint, true);
  for (const i of [id, b.on.id]) w.itemBody(i)?.lockRotations(false, true);
  const it = w.items.get(id);
  if (it) delete it.face;
  b.on = undefined;
}

/** A smaller ball set down on a bigger one freezes to it, and there is somebody new in town. */
function stack(g: Game, it: Cargo, b: Ball): void {
  const w = g.world;
  const at = w.itemPos(it.id);
  const r = sizeOf(it);
  for (const [id, o] of g.snow) {
    const base = w.items.get(id);
    if (id === it.id || !base || base.held || base.fixed || o.on?.id === it.id || [...g.snow.values()].some((x) => x.on?.id === id)) continue;
    const d = sub(at, w.itemPos(id));
    const both = r + sizeOf(base);
    if (sizeOf(base) < r * 0.95 || d.y < both * 0.6 || Math.hypot(d.x, d.z) > sizeOf(base) * 0.75 || len(d) > both + 0.12) continue;
    const [low, top] = [w.itemBody(id)!, w.itemBody(it.id)!];
    const by = w.players.get(b.by);
    const p = low.translation();
    // It looks at whoever made it.
    const me = by?.body.translation() ?? v3(p.x, p.y, p.z + 1);
    const q = qYaw(Math.atan2(me.x - p.x, me.z - p.z));
    const seat = v3(p.x, p.y + both * 0.86, p.z);
    top.setTranslation(seat, true);
    top.setRotation(q, true);
    for (const x of [low, top]) {
      x.setLinvel(v3(), true);
      x.setAngvel(v3(), true);
      x.lockRotations(true, true);
    }
    const turn = qConj(low.rotation());
    const joint = w.phys.createImpulseJoint(w.R.JointData.fixed(rotate(turn, sub(seat, p)), qMul(turn, q), v3(), { x: 0, y: 0, z: 0, w: 1 }), low, top, true);
    joint.setContactsEnabled(false);
    b.on = { id, joint };
    it.face = true;
    delete base.face;
    w.emit({ t: 'snow', at: seat, k: 0.5 });
    if (g.found.includes('snowman')) return;
    g.found.push('snowman');
    g.xu += 40;
    g.changed = true;
    g.note(0, 'found', 'Phát hiện mới: Đậu tuyết', 'Tuyết ép vào nhau thì chỗ chạm tan ra rồi đóng băng lại ngay, nên hai quả dính chặt. Thưởng 40 Xu.');
    return;
  }
}

/** Snowballs grow where they roll, melt where it is warm, burst where they hit. Runs every other tick. */
export function stepSnow(g: Game, dt: number): void {
  const w = g.world;
  for (const [id, b] of g.snow) {
    const it = w.items.get(id);
    const body = w.itemBody(id);
    if (!it || !body) {
      part(g, id, b);
      g.snow.delete(id);
      continue;
    }
    if (b.on && (it.held || !w.items.has(b.on.id) || w.items.get(b.on.id)!.held)) part(g, id, b);
    const at = { ...body.translation() };
    const v = { ...body.linvel() };
    let { r } = b;
    if (it.held) [b.by, b.free] = [it.held, w.time];
    else if (!it.fixed && r < FRAIL && len(b.v) > SPLAT && len(sub(v, b.v)) > SPLAT) {
      burst(g, it, b);
      continue;
    }
    const loose = !it.held && !it.fixed && !b.on;
    const lies = loose && at.y - w.terrain.at(at.x, at.z) < r + 0.1;
    if (lies && !body.isSleeping()) {
      const far = Math.min(0.5, Math.hypot(at.x - b.at.x, at.z - b.at.z));
      if (far > 0.002 && outside(w, at, body)) r += PICKS * far * snowAt(w.sky, w.terrain, at.x, at.z);
      const pace = Math.hypot(v.x, v.z);
      const keep = Math.max(0, 1 - (DRAG * dt) / Math.max(pace, 1e-3));
      const turn = body.angvel();
      if (pace < 6) body.setLinvel(v3(v.x * keep, v.y, v.z * keep), false), body.setAngvel(v3(turn.x * keep, turn.y * keep, turn.z * keep), false);
    }
    // Melting follows the slow clock of everything that warms and cools.
    const box = it.fixed?.box ? w.boxes.get(`${it.fixed.c}:${it.fixed.p}`) : undefined;
    if (box) {
      if (box.temp > 0) {
        // In a box it holds the cold at zero for as long as any of it is left.
        const kg = weightOf(it) - (box.temp * (9000 + (cargoDef('snow').c ?? 0))) / MELT;
        box.temp = it.temp = 0;
        r = Math.cbrt(Math.max(0, kg) / (SNOW_KG * 4.18879));
      }
    } else {
      const t = w.tempAt(at);
      it.temp = Math.min(0, t);
      if (t > 0) r -= ((at.y < r * 0.9 ? WATER : AIR) * t * SLOW_CLOCK * dt) / (MELT * SNOW_KG);
    }
    b.r = r = Math.min(HUGE, r);
    if (r < BALL * 0.5) {
      w.emit({ t: 'smear', at, mat: 'water' });
      w.removeItem(id);
      g.snow.delete(id);
      continue;
    }
    if (Math.abs(r - sizeOf(it)) > 0.0015) resize(g, it, r);
    if (loose && len(v) < 1 && w.time - b.free < 2.5) stack(g, it, b);
    b.at = at;
    b.v = v;
  }
}
