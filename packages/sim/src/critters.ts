import type RAPIER from '@dimforge/rapier3d-compat';
import { cargoDef, isCritter, sizeOf, type Cargo, type CritterKind } from './cargo';
import type { Game } from './game';
import { GROUPS, type Machine } from './machine';
import { MATS, type MatId } from './materials';
import { clamp, dist, makeRng, v3, type Vec } from './math';
import type { Player } from './players';
import { DAY_SECONDS, hourAt, ISLANDS, PADS, START_HOUR, type Terrain } from './terrain';
import { BUILDINGS } from './town';
import { DT, type World } from './world';

/*
 * Hens, ducks and pigs are goods with a will of their own: carried, clamped and delivered like any crate, but they walk.
 */

/** Where the animals of the islands live. The first one crows at dawn. */
export const HERD: readonly { kind: CritterKind; x: number; z: number }[] = [
  { kind: 'hen', x: -82, z: 50 }, { kind: 'hen', x: -80.5, z: 51.5 }, { kind: 'hen', x: -83.5, z: 48.5 }, { kind: 'hen', x: -81, z: 48 },
  { kind: 'pig', x: -62, z: 30 }, { kind: 'pig', x: -60.5, z: 31.5 },
  { kind: 'duck', x: -30, z: 50 }, { kind: 'duck', x: -30.8, z: 52 }, { kind: 'duck', x: -29.4, z: 53.6 },
  { kind: 'pig', x: -17, z: 52 }, { kind: 'hen', x: 119, z: 80 }, { kind: 'hen', x: 120.5, z: 81 }, { kind: 'pig', x: 133, z: 81 },
];
const ROAM = 4;

type Mood = 'spicy' | 'fizz' | 'gas';
/** What each food does to an animal; plain food only makes a friend. */
const FEED: Partial<Record<MatId, Mood | 'plain'>> = { rice: 'plain', beans: 'plain', riceball: 'plain', candy: 'plain', chili: 'spicy', noodles: 'spicy', pop: 'fizz', stew: 'gas' };
export const eats = (m: MatId): boolean => m in FEED;
const MOOD_SECONDS: Record<Mood, number> = { spicy: 9, fizz: 14, gas: 5 };
/** How long an animal follows whoever fed it, s. */
export const BOND = 150;
/** A pig smells a buried jar from this far, m. */
export const SNOUT = 26;
const DIG_SECONDS = 3;
const EGG_REST = 140;

interface Gait {
  walk: number;
  run: number;
  /** Fastest fall with the wings going, m/s. */
  glide?: number;
  swims: boolean;
}
const GAIT: Record<CritterKind, Gait> = {
  hen: { walk: 1.1, run: 4.6, glide: 2.4, swims: false },
  duck: { walk: 0.9, run: 3.4, glide: 2.8, swims: true },
  pig: { walk: 1, run: 4.2, swims: false },
};

export interface Mind {
  kind: CritterKind;
  /** Number in the herd, -1 for animals of an order. */
  n: number;
  hx: number;
  hz: number;
  goal?: { x: number; z: number };
  wait: number;
  yaw: number;
  fear: number;
  away: number;
  friend: number;
  bond: number;
  mood?: Mood;
  left: number;
  beat: number;
  egg: number;
  nest: number;
  soap: number;
  cry: number;
  stuck: number;
  last: Vec;
  dig: number;
  /** Stands on its own feet; false while it is carried or tumbling. */
  up: boolean;
}

const born = (kind: CritterKind, at: Vec, n: number, r: number): Mind => ({
  kind, n, hx: at.x, hz: at.z, wait: r * 4, yaw: r * 6.28, fear: 0, away: 0, friend: 0, bond: 0, left: 0, beat: 0, egg: 0, nest: 0, soap: 0, cry: 3 + r * 14, stuck: 0, last: at, dig: 0, up: false,
});

function settle(g: Game, n: number, at?: Vec): void {
  const h = HERD[n];
  const w = g.world;
  const p = at ?? v3(h.x, Math.max(0, w.terrain.at(h.x, h.z)) + 0.3, h.z);
  const it = w.spawnItem(h.kind, p);
  g.herd[n] = it.id;
  g.minds.set(it.id, born(h.kind, p, n, g.whim()));
}
/** Puts the animals where they live, or where they were when the town was saved. */
export function settleHerd(g: Game, at?: readonly Vec[]): void {
  for (const id of g.herd) g.world.removeItem(id);
  g.minds.clear();
  HERD.forEach((_, n) => settle(g, n, at?.[n]));
}

/** The day a buried jar belongs to; a new one starts at midnight. */
export const dayOf = (time: number): number => Math.floor(time / DAY_SECONDS + START_HOUR / 24);
/** Three jars are buried each day: one near home, one near the market, one anywhere. */
export function buried(t: Terrain, day: number): Vec[] {
  const r = makeRng(day * 7919 + 131);
  return [0, 1, 2].map((k) => {
    for (let i = 0; i < 200; i++) {
      const s = k < 2 ? ISLANDS[k] : ISLANDS[Math.floor(r() * ISLANDS.length)];
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * s.r;
      const x = s.x + Math.cos(a) * d;
      const z = s.z + Math.sin(a) * d;
      const y = t.at(x, z);
      if (y < 1.7 || t.slope(x, z) > 0.4 || PADS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 1) || BUILDINGS.some((b) => Math.hypot(b.x - x, b.z - z) < 4)) continue;
      return v3(x, y, z);
    }
    return v3(PADS[0].x + 27, t.at(PADS[0].x + 27, PADS[0].z), PADS[0].z);
  });
}

/** Food by hand. An animal that has eaten follows its friend for a while. */
export function feed(g: Game, pl: Player, item: number, mat: MatId): string | void {
  const w = g.world;
  const it = w.items.get(item);
  // One that has only just been handed out has no mind of its own yet.
  if (!g.minds.has(item)) muster(g);
  const m = g.minds.get(item);
  if (!it || !m) return;
  const at = w.itemPos(item);
  if (!g.near(pl, at, 4)) return 'Xa quá, lại gần hơn.';
  const name = cargoDef(it.kind).name;
  if (mat === 'soap' && m.kind === 'duck') {
    if (!g.take({ soap: 1 })) return 'Hết xà phòng rồi.';
    m.soap = 45;
    w.emit({ t: 'smear', at, mat });
    find(g, 'duck', 'Phát hiện mới: Vịt sợ xà phòng', 'Lông vịt phủ một lớp dầu nên nước trôi tuột. Xà phòng cuốn dầu đi, nước ngấm vào giữa các sợi lông, và vịt nặng dần rồi chìm. Để một lúc nó tự rỉa dầu lại.');
    return;
  }
  const what = FEED[mat];
  if (!what) return `${name} không ăn ${MATS[mat].name.toLowerCase()}.`;
  if (!g.take({ [mat]: 1 })) return `Hết ${MATS[mat].name.toLowerCase()} rồi.`;
  m.friend = pl.id;
  m.bond = BOND;
  m.fear = 0;
  w.emit({ t: 'eat', at, drink: mat === 'pop' });
  w.emit({ t: 'cry', at, kind: m.kind, mad: false });
  if (what !== 'plain') {
    m.mood = what;
    m.left = MOOD_SECONDS[what];
    m.beat = 0;
    if (what === 'gas' && m.kind === 'pig') find(g, 'pigfly', 'Phát hiện mới: Heo biết bay', 'Khí phụt xuống dưới thì heo bị đẩy lên trên, y như tên lửa. Lực nào cũng có phản lực.');
  } else if (m.kind === 'hen' && !m.egg && w.time >= m.nest) m.egg = 12 + g.whim() * 10;
}

function find(g: Game, id: string, title: string, why: string): void {
  if (g.found.includes(id)) return;
  g.found.push(id);
  g.changed = true;
  g.note(0, 'found', title, why);
}

/** Loud and fast things frighten animals, so a horn herds them. Runs every tick, because events live no longer. */
export function hear(g: Game): void {
  const w = g.world;
  for (const e of w.events) {
    const r = e.t === 'boom' ? 45 : e.t === 'horn' ? 16 : e.t === 'break' || e.t === 'burst' ? 13 : e.t === 'snow' && e.k === 1 ? 3 : 0;
    if (!r || !('at' in e)) continue;
    for (const [id, m] of g.minds) scare(m, w.itemPos(id), e.at, r, 2.4);
  }
}
/** No animal likes a fan in its face. */
export function blownAt(g: Game, id: number, from: Vec): void {
  const m = g.minds.get(id);
  if (m && m.fear < 0.3) scare(m, g.world.itemPos(id), from, 40, 1);
}
function scare(m: Mind, p: Vec, from: Vec, r: number, s: number): void {
  if (dist(p, from) > r) return;
  m.fear = Math.max(m.fear, s);
  m.away = Math.atan2(p.x - from.x, p.z - from.z);
}

/** Runs every third tick. */
export function stepCritters(g: Game): void {
  const w = g.world;
  const dt = 3 * DT;
  if (w.tick % 120 < 3) muster(g);
  if (!w.players.size) return;
  const fast = [...w.machines.values()].filter((m) => m.con.live && !m.anchored && w.speedOf(m.con.id) > 3.2);
  for (const [id, m] of g.minds) {
    const it = w.items.get(id);
    const b = w.itemBody(id);
    if (it && b) think(g, it, b, m, fast, dt);
    else g.minds.delete(id);
  }
}

/** Animals of new orders wake up, lost ones come home. */
function muster(g: Game): void {
  const w = g.world;
  for (const it of w.items.values()) if (isCritter(it.kind) && !g.minds.has(it.id)) g.minds.set(it.id, born(it.kind, w.itemPos(it.id), -1, g.whim()));
  g.herd.forEach((id, n) => {
    if (!w.items.has(id)) settle(g, n);
  });
}

function think(g: Game, it: Cargo, b: RAPIER.RigidBody, m: Mind, fast: readonly Machine[], dt: number): void {
  const w = g.world;
  const p = b.translation();
  const v = b.linvel();
  const gait = GAIT[m.kind];
  const r = sizeOf(it);
  m.fear = Math.max(0, m.fear - dt);
  m.bond = Math.max(0, m.bond - dt);
  m.soap = Math.max(0, m.soap - dt);
  it.soaked = m.soap > 0;
  if (m.mood && (m.left -= dt) <= 0) m.mood = undefined;
  lay(g, m, p, dt);
  voice(g, m, p, dt);
  if (it.held || it.fixed) {
    if (m.up) stand(b, m, false);
    m.hx = p.x;
    m.hz = p.z;
    const pl = it.held ? w.players.get(it.held) : undefined;
    if (pl && gait.glide && !pl.grounded && !pl.swim) flap(g, pl, gait.glide);
    if (pl && m.mood === 'gas') jet(w, pl.body, m, p, dt, 3.4);
    return;
  }
  const floor = under(w, b, p, r);
  const swim = p.y < r * 0.8 && w.terrain.at(p.x, p.z) < -0.1;
  // Birds right themselves in the air, a pig only once it has stopped tumbling.
  if (!m.up && (gait.glide || floor || swim) && Math.hypot(v.x, v.y, v.z) < 5) stand(b, m, true);
  if (!m.up) return;
  if (m.mood === 'gas') jet(w, b, m, p, dt, 4.4);
  let vy = b.linvel().y;
  if (gait.glide && !floor && vy < -gait.glide) vy = -gait.glide;
  // Feathers full of water: it paddles hard with only its head out.
  if (m.soap > 0 && swim) vy = p.y > -0.3 ? clamp(vy, -0.5, 0) : 0.35;
  for (const f of fast) if (![...f.bodies.values()].some((x) => x === floor?.body)) scare(m, p, f.posOf(f.con.parts[0]), 5.5, 1.2);
  for (const pl of w.players.values()) if (pl.roll && Math.hypot(pl.body.linvel().x, pl.body.linvel().z) > 4) scare(m, p, pl.body.translation(), 3, 1.2);

  const deck = floor?.body?.isDynamic();
  if (deck) {
    // A cart is home for as long as it carries them, so they ride along instead of walking back.
    m.hx = p.x;
    m.hz = p.z;
    m.goal = undefined;
  }
  const goal = aim(g, m, p, swim, dt);
  let speed = goal ? goal.speed : 0;
  if (goal) {
    const d = Math.atan2(Math.sin(goal.yaw - m.yaw), Math.cos(goal.yaw - m.yaw));
    m.yaw += clamp(d, -7 * dt, 7 * dt);
    if (Math.abs(d) > 1.2) speed *= 0.3;
    if (floor && !m.fear && !m.mood && !gait.swims && !safe(w, b, p, m.yaw)) speed = 0;
  }
  const base = floor?.v ?? v3();
  const grip = (floor ? 11 : swim ? 4 : 1.6) * dt;
  const dx = Math.sin(m.yaw) * speed + base.x - v.x;
  const dz = Math.cos(m.yaw) * speed + base.z - v.z;
  const l = Math.hypot(dx, dz);
  const k = l > grip ? grip / l : 1;
  if (floor) {
    if (m.mood === 'fizz') vy = 5.6;
    else if (speed > 0.4 && (m.stuck += Math.hypot(p.x - m.last.x - base.x * dt, p.z - m.last.z - base.z * dt) < speed * dt * 0.35 ? dt : -m.stuck) > 0.35) {
      // Something in the way: jump, which is also how they get onto a cart.
      vy = 4.1;
      m.stuck = 0;
      m.wait = Math.min(m.wait, 1);
    } else if (speed > 2 && m.kind === 'hen') vy = Math.max(vy, base.y + 1);
  }
  m.last = v3(p.x, p.y, p.z);
  b.setLinvel(v3(v.x + dx * k, vy, v.z + dz * k), speed > 0 || !!m.mood || !floor);
  b.setRotation({ x: 0, y: Math.sin(m.yaw / 2), z: 0, w: Math.cos(m.yaw / 2) }, false);
}

/** Where it wants to go now, and how fast. */
function aim(g: Game, m: Mind, p: Vec, swim: boolean, dt: number): { yaw: number; speed: number } | undefined {
  const w = g.world;
  const gait = GAIT[m.kind];
  const to = (x: number, z: number, speed: number): { yaw: number; speed: number } => ({ yaw: Math.atan2(x - p.x, z - p.z), speed: swim && !gait.swims ? Math.min(speed, 1.1) : speed });
  if (m.mood === 'spicy') {
    m.beat -= dt;
    if (m.beat <= 0) {
      m.beat = 0.45;
      m.away = m.yaw + (g.whim() - 0.5) * 1.6;
      w.emit({ t: 'puff', at: v3(p.x, p.y + 0.4, p.z), hot: true });
    }
    return { yaw: m.away, speed: gait.run * 1.7 };
  }
  if (m.fear > 0) return { yaw: m.away, speed: gait.run };
  const pal = m.bond > 0 ? w.players.get(m.friend) : undefined;
  if (pal && m.kind === 'pig') {
    const jar = scent(g, p);
    if (jar) {
      if (Math.hypot(jar.at.x - p.x, jar.at.z - p.z) > 0.7) {
        if (m.dig === 0) {
          m.dig = 0.001;
          w.emit({ t: 'cry', at: p, kind: 'pig', mad: true });
          g.note(m.friend, 'info', 'Heo đánh hơi thấy gì đó. Chạy theo nó!');
        }
        return to(jar.at.x, jar.at.z, gait.run * 0.75);
      }
      const was = Math.floor(m.dig * 3);
      m.dig += dt;
      m.bond = Math.max(m.bond, 5);
      if (Math.floor(m.dig * 3) !== was) w.emit({ t: 'dig', at: p });
      if (m.dig > DIG_SECONDS) {
        m.dig = 0;
        unearth(g, jar.n, p);
      }
      return;
    }
    m.dig = 0;
  }
  if (pal) {
    const a = pal.body.translation();
    m.hx = p.x;
    m.hz = p.z;
    const d = Math.hypot(a.x - p.x, a.z - p.z);
    if (d > 45) m.bond = 0;
    return d < 1.5 ? undefined : to(a.x, a.z, d > 4 ? gait.run : gait.walk * 1.8);
  }
  // Out of the sea by the shortest way home.
  if (swim && !gait.swims) return to(m.hx, m.hz, 1.1);
  const hour = hourAt(w.time);
  if (hour > 21 || hour < 5.4) return;
  m.wait -= dt;
  if (m.wait <= 0) {
    m.wait = 2.5 + g.whim() * 6;
    const a = g.whim() * 6.28;
    const d = Math.sqrt(g.whim()) * (m.n < 0 ? 1.4 : ROAM);
    m.goal = { x: m.hx + Math.sin(a) * d, z: m.hz + Math.cos(a) * d };
  }
  if (!m.goal || Math.hypot(m.goal.x - p.x, m.goal.z - p.z) < 0.4) return;
  return to(m.goal.x, m.goal.z, gait.walk);
}

/** The ground or the deck below, and how it moves. */
function under(w: World, b: RAPIER.RigidBody, p: Vec, r: number): { body: RAPIER.RigidBody | null; v: Vec } | undefined {
  // A ray through a corner of the height field can slip between its triangles.
  const hit = w.phys.castRay(new w.R.Ray(v3(p.x + 0.013, p.y, p.z + 0.017), { x: 0, y: -1, z: 0 }), r + 0.1, true, undefined, GROUPS.look >>> 0, undefined, b);
  if (!hit) return;
  const body = hit.collider.parent();
  return { body, v: body?.isDynamic() ? body.velocityAtPoint(p) : v3() };
}
/** Land animals stop at the edge of a drop or of the water. */
function safe(w: World, b: RAPIER.RigidBody, p: Vec, yaw: number): boolean {
  const q = v3(p.x + Math.sin(yaw) * 0.6, p.y + 0.3, p.z + Math.cos(yaw) * 0.6);
  const hit = w.phys.castRay(new w.R.Ray(q, { x: 0, y: -1, z: 0 }), 2, true, undefined, GROUPS.look >>> 0, undefined, b);
  return !!hit && q.y - hit.timeOfImpact > 0.05;
}
function stand(b: RAPIER.RigidBody, m: Mind, up: boolean): void {
  m.up = up;
  if (up) {
    const q = b.rotation();
    m.yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    b.setAngvel(v3(), true);
  }
  b.setEnabledRotations(!up, true, !up, true);
}
/** A bean that holds a bird falls slowly. */
function flap(g: Game, pl: Player, most: number): void {
  const v = pl.body.linvel();
  if (pl.glide || pl.seat || v.y > -most) return;
  pl.body.setLinvel(v3(v.x, Math.max(-most, v.y), v.z), true);
  find(g, 'flap', 'Phát hiện mới: Ôm gà nhảy dù', 'Cánh gà đẩy không khí xuống, không khí đẩy lại gà lên. Gà không bay nổi, nhưng đủ để cả hai rơi thật chậm.');
}
function jet(w: World, b: RAPIER.RigidBody, m: Mind, p: Vec, dt: number, lift: number): void {
  m.beat -= dt;
  if (m.beat > 0) return;
  m.beat = 0.5;
  const v = b.linvel();
  b.setLinvel(v3(v.x + Math.sin(m.yaw) * 0.8, Math.max(v.y, lift), v.z + Math.cos(m.yaw) * 0.8), true);
  w.emit({ t: 'puff', at: v3(p.x, p.y + 0.3, p.z), hot: false });
}
function lay(g: Game, m: Mind, p: Vec, dt: number): void {
  if (!m.egg || (m.egg -= dt) > 0) return;
  m.egg = 0;
  m.nest = g.world.time + EGG_REST;
  g.give({ egg: 1 });
  g.world.emit({ t: 'egg', at: p });
  g.note(m.friend, 'good', 'Gà đẻ một quả trứng, đã cất vào túi.');
}
function voice(g: Game, m: Mind, p: Vec, dt: number): void {
  const w = g.world;
  const hour = hourAt(w.time);
  if (m.fear > 0) m.cry = Math.min(m.cry, 0.3);
  if ((m.cry -= dt) > 0) return;
  m.cry = m.fear > 0 ? 0.7 : 9 + g.whim() * 18;
  if (m.n === 0 && hour > 5.5 && hour < 6.4) w.emit({ t: 'crow', at: p });
  else if (m.fear > 0 || (hour > 5.4 && hour < 21)) w.emit({ t: 'cry', at: p, kind: m.kind, mad: m.fear > 0 });
}

/** Nearest jar of today that this nose can find. */
function scent(g: Game, p: Vec): { n: number; at: Vec } | undefined {
  const day = dayOf(g.world.time);
  if (g.dug.day !== day) g.dug = { day, got: [], at: buried(g.world.terrain, day) };
  let best: { n: number; at: Vec } | undefined;
  let near = SNOUT;
  g.dug.at.forEach((at, n) => {
    const d = Math.hypot(at.x - p.x, at.z - p.z);
    if (g.dug.got.includes(n) || d > near) return;
    near = d;
    best = { n, at };
  });
  return best;
}
export interface Dug {
  day: number;
  got: number[];
  at: Vec[];
}
function unearth(g: Game, n: number, at: Vec): void {
  g.dug.got.push(n);
  const xu = 40 + Math.floor(g.whim() * 9) * 5;
  g.xu += xu;
  g.stats.earned += xu;
  g.stats.jars = (g.stats.jars ?? 0) + 1;
  g.changed = true;
  g.world.emit({ t: 'jar', at });
  g.note(0, 'good', 'Heo đào được một hũ Xu!', `Nhận ${xu} Xu. Hôm nay còn ${3 - g.dug.got.length} hũ.`);
  find(g, 'snout', 'Phát hiện mới: Mũi heo', 'Heo có hơn một nghìn gen để ngửi mùi, người chỉ có chừng bốn trăm. Vì vậy từ xưa người ta đã dắt heo đi tìm nấm cục dưới đất.');
}
