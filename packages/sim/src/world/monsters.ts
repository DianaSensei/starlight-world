/**
 * Monsters in the wilds: spawning, wandering, chasing and attacking.
 * Client-side motion only; damage, rewards and health live in the engine
 * (sim/combat.ts), reached through the callbacks.
 *
 * Every monster has a list of attacks (content/combat.json `attacks`). It
 * picks one by distance and weight, telegraphs it for `windup` seconds (the
 * danger shape shows on the ground), then it lands if you are still inside —
 * stepping or rolling out dodges. A pack takes turns (at most two ordinary
 * monsters attack at once). Hits build up poise; enough of it staggers them
 * (bosses are heavy and rarely budge).
 */
import type { Vec2 } from '../data/model';
import type { Rng } from '../rng';
import type { MonsterAttackDef, MonsterDef, MonsterStageDef, SpawnZoneDef } from '@starlight/content/content';
import { sideOf } from './iso';
import { findPath, walkable, type World } from './world';

export interface Monster {
  id: number;
  kind: string;
  zone: number;
  /** Id of the monster that summoned this one (0: spawned by a zone). */
  owner: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  state: 'idle' | 'chase' | 'windup' | 'act' | 'recover' | 'stagger' | 'dead';
  /** Seconds left in the current state (windup, act, recover, stagger, dead) or until the next wander. */
  t: number;
  goal: Vec2 | null;
  facing: 1 | -1;
  /** Seconds of white flash after being hit. */
  hitT: number;
  phase: number;
  /** Seconds stunned (a skill): it does nothing. */
  stun: number;
  /** Seconds it flinches after a hit (it stops moving and attacking). */
  recoil: number;
  /** Burning / bleeding: damage per second, seconds left. */
  burn: number;
  burnT: number;
  bleed: number;
  bleedT: number;
  /** Knockback velocity (tiles/s), decaying. */
  kx: number;
  ky: number;
  /** Circles the player to one side (+1 / -1) while closing in. */
  strafe: 1 | -1;
  /** Aim of the current windup (where a leap, dash or bolt goes). */
  ax: number;
  ay: number;
  /** The attack being wound up or performed. */
  atk: MonsterAttackDef | null;
  /** Total windup of the current attack (for the telegraph). */
  wt: number;
  /** Seconds until each attack may be used again. */
  cds: Record<string, number>;
  /** Poise damage taken lately; at the threshold it staggers. */
  poise: number;
  enraged: boolean;
  /** Fight stage: 0 normal, 1 the first `enrage`, 2 its `then`, and so on. */
  stage: number;
  /** Straight runs (leaps, dashes) still to come in the current attack. */
  rep: number;
  /** It has already roared at the player this aggro. */
  roared: boolean;
  /** Direction and speed of the current leap/dash. */
  dx: number;
  dy: number;
  v: number;
  /** The dash already hit the player. */
  hitDone: boolean;
  /** Seconds it has been stuck against a wall (then it plans a route). */
  stuck: number;
  path: Vec2[] | null;
  pathT: number;
  clock: number;
}

/** A bolt in flight. */
export interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  mult: number;
  from: Monster;
  atk?: MonsterAttackDef;
}

/**
 * Something a boss leaves on the ground: a marker that bursts after its fuse (`blast`), a ring spreading outward
 * (`ring`, hits once as it passes) or ground that keeps hurting (`pool`).
 */
export interface Hazard {
  kind: 'blast' | 'ring' | 'pool';
  x: number;
  y: number;
  /** Radius of the blast or pool; for a ring the current radius. */
  r: number;
  /** Seconds to burst (blast), life left (pool), or the ring's furthest radius minus the current one is `max - r`. */
  t: number;
  /** The fuse it started with, for drawing how close it is. */
  fuse: number;
  max: number;
  thick: number;
  speed: number;
  /** Damage multiplier of the burst, and of each tick of a pool. */
  mult: number;
  tick: number;
  hit: boolean;
  from: Monster;
  atk: MonsterAttackDef;
}

/** A zone's `when`: a story flag set (to a value), or the player in / out of a faction (the flags carry the faction id). */
export function zoneWhen(w: { flag?: string; is?: string; notFlag?: string; faction?: string; notFaction?: string } | undefined, flags: Record<string, string> | undefined): boolean {
  if (!w) return true;
  if (w.flag !== undefined && (flags?.[w.flag] === undefined || (w.is !== undefined && flags[w.flag] !== w.is))) return false;
  if (w.notFlag !== undefined && flags?.[w.notFlag] !== undefined) return false;
  if (w.faction !== undefined && flags?.faction !== w.faction) return false;
  if (w.notFaction !== undefined && flags?.faction === w.notFaction) return false;
  return true;
}

export type MonsterEvent = 'fire' | 'slam' | 'swing' | 'leap' | 'dash' | 'summon' | 'enrage' | 'stagger' | 'roar' | 'blast' | 'nova' | 'cone';

export interface MonsterEnv {
  night: boolean;
  /** Whether this boss is around today. */
  bossAvailable(kind: string): boolean;
  /**
   * An attack landed on the player (`mult`: its damage multiplier; `tick`: one beat of damage from standing in a pool;
   * `ranged`: it came from a bolt or a ground marker, not the monster's own body, so nothing can strike back along it).
   */
  onHit(m: Monster, mult: number, atk?: MonsterAttackDef, tick?: boolean, ranged?: boolean): void;
  /** A monster died of burns or bleeding. */
  onBurnKill(m: Monster): void;
  /** Something visible happened (for effects and sound). */
  onEvent?(kind: MonsterEvent, m: Monster, atk?: MonsterAttackDef, at?: Vec2): void;
}

const ACTIVE_RANGE = 45;
const FORGET_RANGE = 70;
/**
 * Tiles past the wilds edge (toward the village) that a monster already fighting keeps after the player.
 * It cannot cross the edge itself, but it still swings or shoots at a player on the bridge or the bank,
 * so the river is not a free spot to hit from. About the bridge's length plus a long reach.
 */
const LEASH_EDGE = 5.5;
/** Poise needed to stagger a monster of weight 1. */
const POISE_BASE = 18;
/** How many ordinary monsters may be in the middle of an attack at once; the rest circle and wait their turn. */
const MAX_ATTACKERS = 2;

export class MonsterField {
  list: Monster[] = [];
  bolts: Bolt[] = [];
  hazards: Hazard[] = [];
  private nextId = 1;
  /** Per zone: seconds until it may spawn again. */
  private cooldown: number[];
  private alive: number[];
  private time = 0;

  constructor(
    private world: World,
    private defs: Record<string, MonsterDef>,
    private zones: SpawnZoneDef[],
    private seed: Rng,
  ) {
    this.cooldown = zones.map(() => 0);
    this.alive = zones.map(() => 0);
  }

  /** Monsters may roam only in the wilds, never across a closed gate or into the village. */
  private free(x: number, y: number): boolean {
    const tx = Math.round(x);
    const ty = Math.round(y);
    return tx >= this.world.wildsX && walkable(this.world, tx, ty);
  }

  /** A body is a circle: its centre and four points on the rim must be free. */
  private freeR(x: number, y: number, r: number): boolean {
    return this.free(x, y) && this.free(x + r, y) && this.free(x - r, y) && this.free(x, y + r) && this.free(x, y - r);
  }

  private radius(m: Monster): number {
    // A big body is drawn big but collides small, so a boss still fits between trees and rocks.
    return Math.min(0.42, 0.28 * (this.defs[m.kind].scale ?? 1));
  }

  private blank(kind: string, zone: number, x: number, y: number, state: Monster['state'], owner = 0): Monster {
    const def = this.defs[kind];
    return {
      id: this.nextId++, kind, zone, owner, x, y, hp: def.hp, maxHp: def.hp, state, t: state === 'idle' ? 1 + this.seed() * 2 : 0, goal: null, facing: 1,
      hitT: 0, phase: this.seed() * 4, stun: 0, recoil: 0, burn: 0, burnT: 0, bleed: 0, bleedT: 0, kx: 0, ky: 0, strafe: this.seed() < 0.5 ? 1 : -1, ax: 0, ay: 0,
      atk: null, wt: 0, cds: {}, poise: 0, enraged: false, stage: 0, rep: 0, roared: false, dx: 0, dy: 0, v: 0, hitDone: false, stuck: 0, path: null, pathT: 0, clock: this.seed() * 6,
    };
  }

  /** Puts a monster of `kind` at a spot (for testing and scripted fights). */
  spawnAt(kind: string, x: number, y: number): Monster | null {
    if (!this.defs[kind]) return null;
    const zone = this.zones.findIndex((z) => z.monster === kind);
    const m = this.blank(kind, Math.max(0, zone), x, y, 'chase');
    this.list.push(m);
    return m;
  }

  private spawn(zone: number, player: Vec2): void {
    const z = this.zones[zone];
    const [zx0, zy0, zx1, zy1] = z.area;
    for (let tries = 0; tries < 12; tries++) {
      const x = zx0 + Math.floor(this.seed() * (zx1 - zx0 + 1));
      const y = zy0 + Math.floor(this.seed() * (zy1 - zy0 + 1));
      if (!this.freeR(x, y, 0.3) || Math.hypot(x - player.x, y - player.y) < 6) continue;
      this.list.push(this.blank(z.monster, zone, x, y, 'idle'));
      return;
    }
  }

  /** The stages of a boss fight in order (the first is `enrage`, then its `then` chain). */
  private stages(m: Monster): MonsterStageDef[] {
    const out: MonsterStageDef[] = [];
    for (let s = this.defs[m.kind].enrage; s; s = s.then) out.push(s);
    return out;
  }

  /** The stage the monster is in now, or undefined in the first, calm one. */
  private stageOf(m: Monster): MonsterStageDef | undefined {
    return m.stage > 0 ? this.stages(m)[m.stage - 1] : undefined;
  }

  /** The attacks this monster can use now: its own, plus each stage's, minus what a stage drops. */
  private attacksOf(m: Monster): MonsterAttackDef[] {
    const def = this.defs[m.kind];
    if (m.stage === 0) return def.attacks;
    const st = this.stages(m).slice(0, m.stage);
    const dropped = new Set(st.flatMap((x) => x.drop ?? []));
    return [...def.attacks, ...st.flatMap((x) => x.attacks)].filter((a) => !dropped.has(a.id));
  }

  /** Clear straight line between two points (sampled), for deciding to walk direct or plan a route. */
  private clear(x0: number, y0: number, x1: number, y1: number, r: number): boolean {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.ceil(d / 0.4);
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      if (!this.freeR(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r)) return false;
    }
    return true;
  }

  /**
   * Walks toward (tx, ty): straight when the line is clear, else along a
   * planned route (A*), else feeling around corners. Returns the distance left.
   */
  private moveToward(m: Monster, tx: number, ty: number, speed: number, dt: number, erratic = false): number {
    const r = this.radius(m);
    let gx = tx;
    let gy = ty;
    const total = Math.hypot(tx - m.x, ty - m.y);
    if (total < 0.05) return 0;
    if (!this.clear(m.x, m.y, tx, ty, r)) {
      m.pathT -= dt;
      if ((!m.path || !m.path.length) && m.pathT <= 0 && total < 30) {
        m.pathT = 0.8;
        const p = findPath(this.world, { x: Math.round(m.x), y: Math.round(m.y) }, { x: Math.round(tx), y: Math.round(ty) }, 2500);
        m.path = p && p.length > 1 ? p.slice(1) : null;
      }
      while (m.path && m.path.length && Math.hypot(m.path[0].x - m.x, m.path[0].y - m.y) < 0.3) m.path.shift();
      if (m.path && m.path.length) (gx = m.path[0].x), (gy = m.path[0].y);
    } else m.path = null;
    let ux = gx - m.x;
    let uy = gy - m.y;
    const l = Math.hypot(ux, uy) || 1;
    ux /= l;
    uy /= l;
    if (erratic) {
      const a = Math.sin(m.clock * 7) * 0.9;
      const c = Math.cos(a);
      const s = Math.sin(a);
      [ux, uy] = [ux * c - uy * s, ux * s + uy * c];
    }
    const step = Math.min(total, speed * dt);
    // Try straight, then bend around what is in the way.
    let moved = false;
    for (const a of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const vx = ux * c - uy * s;
      const vy = ux * s + uy * c;
      const nx = m.x + vx * step;
      const ny = m.y + vy * step;
      // Blocked head-on: slide along the wall on whichever axis is free, so a corner or a trunk never pins it.
      const ok = this.freeR(nx, ny, r);
      const sx = !ok && this.freeR(nx, m.y, r) && Math.abs(vx) > 0.15;
      const sy = !ok && !sx && this.freeR(m.x, ny, r) && Math.abs(vy) > 0.15;
      if (ok || sx || sy) {
        if (ok || sx) m.x = nx;
        if (ok || sy) m.y = ny;
        moved = true;
        if (Math.abs(sideOf(vx, vy)) > 0.1) m.facing = sideOf(vx, vy) > 0 ? 1 : -1;
        break;
      }
    }
    m.stuck = moved ? Math.max(0, m.stuck - dt) : m.stuck + dt;
    if (m.stuck > 0.5) (m.path = null), (m.pathT = 0), (m.stuck = 0.2);
    if (moved) m.phase = (m.phase + step * 3) % 4; // legs only move when the body does
    return total - (moved ? step : 0);
  }

  /** Moves along a fixed direction (a leap or a dash); stops at a wall. Returns false when blocked. */
  private slide(m: Monster, dx: number, dy: number, dist: number): boolean {
    const r = this.radius(m);
    const nx = m.x + dx * dist;
    const ny = m.y + dy * dist;
    if (this.freeR(nx, ny, r)) {
      m.x = nx;
      m.y = ny;
      return true;
    }
    if (this.freeR(nx, m.y, r)) m.x = nx;
    else if (this.freeR(m.x, ny, r)) m.y = ny;
    return false;
  }

  private die(m: Monster): void {
    m.state = 'dead';
    m.t = 0.6;
    m.atk = null;
    if (!m.owner) this.cooldown[m.zone] = Math.max(this.cooldown[m.zone], this.zones[m.zone].every * (this.defs[m.kind].boss ? 30 : 1.5));
  }

  /**
   * The lowest health one blow (or a tick of burning) may leave a boss at: just above the stage after the
   * next one, or 1 before its last stage. So a big hit enters one stage at a time and never kills
   * before the final stage. Ordinary monsters have no floor.
   */
  private stageFloor(m: Monster): number {
    const st = this.stages(m);
    if (!this.defs[m.kind].boss || !st[m.stage]) return -Infinity;
    return (st[m.stage + 1]?.at ?? 0) * m.maxHp + 1;
  }

  /** Takes `dmg` from a monster's health, stopping at its stage floor. */
  private wound(m: Monster, dmg: number): void {
    const before = m.hp;
    m.hp -= dmg;
    const floor = this.stageFloor(m);
    if (m.hp < floor) m.hp = Math.min(before, floor);
  }

  private checkEnrage(m: Monster, env?: MonsterEnv): void {
    if (m.state === 'dead') return;
    const next = this.stages(m)[m.stage];
    if (next && m.hp / m.maxHp <= next.at) {
      m.stage++;
      m.enraged = true;
      // A stage shift cuts the move in progress and clears the markers it left: a clean breath before the harder phase.
      if (m.stage > 1) {
        m.state = 'recover';
        m.t = 1;
        m.atk = null;
        this.hazards = this.hazards.filter((h) => h.from !== m);
      }
      env?.onEvent?.('enrage', m);
      this.checkEnrage(m, env);
    }
  }

  /** Chooses an attack for the distance `d`, by weight, among those off cooldown. */
  private pick(m: Monster, d: number): MonsterAttackDef | null {
    const def = this.defs[m.kind];
    let total = 0;
    const ok: MonsterAttackDef[] = [];
    for (const a of this.attacksOf(m)) {
      if ((m.cds[a.id] ?? 0) > 0) continue;
      const lo = a.min ?? 0;
      const hi = a.max ?? Math.max(def.range, (a.radius ?? def.range) + 0.2);
      if (d < lo || d > hi) continue;
      ok.push(a);
      total += a.weight ?? 1;
    }
    if (!ok.length) return null;
    let r = this.seed() * total;
    for (const a of ok) {
      r -= a.weight ?? 1;
      if (r <= 0) return a;
    }
    return ok[ok.length - 1];
  }

  /** A pack takes turns, so each blow can be read and dodged; a boss never waits. */
  private mayAttack(m: Monster): boolean {
    if (this.defs[m.kind].boss) return true;
    let busy = 0;
    for (const o of this.list) if (o !== m && (o.state === 'windup' || o.state === 'act') && !this.defs[o.kind].boss) busy++;
    return busy < MAX_ATTACKERS;
  }

  private begin(m: Monster, a: MonsterAttackDef, player: Vec2): void {
    const def = this.defs[m.kind];
    m.atk = a;
    m.state = 'windup';
    m.wt = m.t = a.windup * (this.stageOf(m)?.windup ?? 1);
    m.rep = a.repeat ?? 0;
    m.ax = player.x;
    m.ay = player.y;
    m.cds[a.id] = a.cd ?? 0;
    m.hitDone = false;
    { const sd = sideOf(player.x - m.x, player.y - m.y); if (Math.abs(sd) > 0.1) m.facing = sd > 0 ? 1 : -1; }
  }

  private addBlast(m: Monster, a: MonsterAttackDef, x: number, y: number, fuse: number): void {
    this.hazards.push({ kind: 'blast', x, y, r: a.radius ?? 1.4, t: fuse, fuse, max: 0, thick: 0, speed: 0, mult: a.mult ?? 1, tick: 0, hit: false, from: m, atk: a });
  }

  /** The windup ends: the attack happens. */
  private release(m: Monster, a: MonsterAttackDef, _player: Vec2, d: number, env: MonsterEnv): void {
    const def = this.defs[m.kind];
    const mult = a.mult ?? 1;
    const aim = () => {
      const dx = m.ax - m.x;
      const dy = m.ay - m.y;
      const l = Math.hypot(dx, dy) || 1;
      return { dx: dx / l, dy: dy / l, l };
    };
    const recover = () => {
      m.state = 'recover';
      m.t = a.recover;
    };
    switch (a.type) {
      case 'swing':
      case 'slam': {
        env.onEvent?.(a.type === 'slam' ? 'slam' : 'swing', m, a);
        if (d <= (a.radius ?? def.range) + 0.35) env.onHit(m, mult, a);
        recover();
        break;
      }
      case 'pounce': {
        const g = aim();
        const go = Math.min(a.dist ?? 2, g.l);
        m.dx = g.dx;
        m.dy = g.dy;
        m.v = go / 0.18;
        m.state = 'act';
        m.t = 0.18;
        env.onEvent?.('leap', m, a);
        break;
      }
      case 'charge': {
        const g = aim();
        m.dx = g.dx;
        m.dy = g.dy;
        m.v = a.speed ?? 10;
        m.state = 'act';
        m.t = (a.len ?? 4) / m.v;
        env.onEvent?.('dash', m, a);
        break;
      }
      case 'bolt':
      case 'volley': {
        const g = aim();
        const n = a.type === 'volley' ? Math.max(2, a.count ?? 3) : 1;
        const spread = a.spread ?? 0.5;
        const base = Math.atan2(g.dy, g.dx);
        for (let i = 0; i < n; i++) {
          const ang = n === 1 ? base : base - spread / 2 + (spread * i) / (n - 1);
          const sp = a.speed ?? 6;
          this.bolts.push({ x: m.x, y: m.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 1.7, mult, from: m, atk: a });
        }
        env.onEvent?.('fire', m, a);
        recover();
        break;
      }
      case 'rain': {
        // Markers drop around you (the first right on you), each bursting after its own fuse, one after another.
        const n = Math.max(1, Math.round(a.count ?? 3));
        for (let i = 0; i < n; i++) {
          const ang = this.seed() * Math.PI * 2;
          const rad = i === 0 ? 0 : (0.4 + this.seed() * 0.6) * (a.scatter ?? 3);
          this.addBlast(m, a, _player.x + Math.cos(ang) * rad, _player.y + Math.sin(ang) * rad, (a.fuse ?? 1) + i * (a.gap ?? 0.25));
        }
        env.onEvent?.('roar', m, a);
        recover();
        break;
      }
      case 'line': {
        // A row of bursts marching from the boss toward where you stood.
        const g = aim();
        const n = Math.max(1, Math.round(a.count ?? 5));
        const step = a.dist ?? 1.6;
        for (let i = 0; i < n; i++) this.addBlast(m, a, m.x + g.dx * step * (i + 1), m.y + g.dy * step * (i + 1), (a.fuse ?? 0.7) + i * (a.gap ?? 0.14));
        env.onEvent?.('roar', m, a);
        recover();
        break;
      }
      case 'nova': {
        this.hazards.push({ kind: 'ring', x: m.x, y: m.y, r: 0.5, t: 0, fuse: 0, max: a.radius ?? 5, thick: a.thick ?? 0.9, speed: a.speed ?? 6, mult, tick: 0, hit: false, from: m, atk: a });
        env.onEvent?.('nova', m, a);
        recover();
        break;
      }
      case 'cone': {
        const g = aim();
        const reach = (a.radius ?? 4) + 0.35;
        const px = _player.x - m.x;
        const py = _player.y - m.y;
        const dist = Math.hypot(px, py);
        let diff = Math.abs(Math.atan2(py, px) - Math.atan2(g.dy, g.dx));
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        env.onEvent?.('cone', m, a);
        if (dist <= reach && (dist < 0.8 || diff <= (a.arc ?? 1) / 2)) env.onHit(m, mult, a);
        recover();
        break;
      }
      case 'summon': {
        const mine = this.list.filter((o) => o.owner === m.id && o.state !== 'dead').length;
        const n = Math.min(a.count ?? 2, Math.max(0, (a.limit ?? 4) - mine));
        for (let i = 0; i < n; i++) {
          for (let tries = 0; tries < 8; tries++) {
            const ang = this.seed() * Math.PI * 2;
            const rad = 1.4 + this.seed();
            const x = m.x + Math.cos(ang) * rad;
            const y = m.y + Math.sin(ang) * rad;
            if (!this.freeR(x, y, 0.3) || !a.minion || !this.defs[a.minion]) continue;
            this.list.push(this.blank(a.minion, m.zone, x, y, 'chase', m.id));
            break;
          }
        }
        env.onEvent?.('summon', m, a);
        recover();
        break;
      }
    }
  }

  update(dt: number, player: Vec2, env: MonsterEnv): void {
    this.time += dt;
    // Spawning: each zone keeps up to `max` alive (night monsters only at night, bosses once a day).
    /** Zones only run when the player is near; far monsters are forgotten. */
    const near = (a: [number, number, number, number], r: number) => Math.max(a[0] - player.x, 0, player.x - a[2]) ** 2 + Math.max(a[1] - player.y, 0, player.y - a[3]) ** 2 < r * r;
    const aliveBy = this.alive;
    aliveBy.fill(0);
    const ids = new Set<number>();
    for (const m of this.list) {
      if (m.state === 'dead') continue;
      ids.add(m.id);
      if (!m.owner) aliveBy[m.zone]++;
    }
    this.zones.forEach((z, i) => {
      const def = this.defs[z.monster];
      if (!def) return;
      this.cooldown[i] = Math.max(0, this.cooldown[i] - dt);
      const alive = aliveBy[i];
      const allowed = (!def.night || env.night) && (!def.boss || env.bossAvailable(z.monster)) && this.world.openStage >= z.stage && zoneWhen(z.when, this.world.flags);
      if (allowed && alive < z.max && this.cooldown[i] === 0 && near(z.area, ACTIVE_RANGE)) {
        this.spawn(i, player);
        this.cooldown[i] = z.every;
      }
    });
    const inWilds = player.x >= this.world.wildsX - 0.5;
    const leashed = player.x >= this.world.wildsX - 0.5 - LEASH_EDGE;
    for (const m of this.list) {
      const def = this.defs[m.kind];
      m.hitT = Math.max(0, m.hitT - dt);
      m.recoil = Math.max(0, m.recoil - dt);
      m.poise = Math.max(0, m.poise - dt * 8);
      m.clock += dt;
      for (const k in m.cds) if (m.cds[k] > 0) m.cds[k] -= dt;
      if (m.kx || m.ky) {
        const r = this.radius(m);
        const nx = m.x + m.kx * dt;
        const ny = m.y + m.ky * dt;
        if (this.freeR(nx, ny, r)) (m.x = nx), (m.y = ny);
        else if (this.freeR(nx, m.y, r)) (m.x = nx), (m.ky = 0);
        else if (this.freeR(m.x, ny, r)) (m.y = ny), (m.kx = 0);
        else (m.kx = 0), (m.ky = 0);
        const decay = Math.exp(-dt * 8);
        m.kx *= decay;
        m.ky *= decay;
        if (Math.abs(m.kx) + Math.abs(m.ky) < 0.05) m.kx = m.ky = 0;
      }
      if (m.state !== 'dead') {
        let dot = 0;
        if (m.burnT > 0) (m.burnT -= dt), (dot += m.burn);
        if (m.bleedT > 0) (m.bleedT -= dt), (dot += m.bleed);
        if (dot) {
          this.wound(m, dot * dt);
          if (m.hp <= 0) {
            this.die(m);
            env.onBurnKill(m);
            continue;
          }
          this.checkEnrage(m, env);
        }
      }
      if (m.state === 'dead') {
        m.t -= dt;
        continue;
      }
      // Minions fall with the one who called them.
      if (m.owner && !ids.has(m.owner)) {
        this.die(m);
        continue;
      }
      if (m.stun > 0) {
        m.stun -= dt;
        if (m.state === 'windup' || m.state === 'act') (m.state = 'chase'), (m.atk = null);
        continue;
      }
      // Night monsters fade at dawn.
      if (def.night && !env.night) {
        this.die(m);
        continue;
      }
      const d = Math.hypot(player.x - m.x, player.y - m.y);
      m.phase = (m.phase + dt * 2.5) % 4;
      const spd = def.speed * (this.stageOf(m)?.speed ?? 1);
      switch (m.state) {
        case 'idle': {
          if (inWilds && d < def.aggro) {
            m.state = 'chase';
            if (def.boss && !m.roared) (m.roared = true), env.onEvent?.('roar', m);
            break;
          }
          m.t -= dt;
          if (m.goal) {
            // While walking, `t` is the deadline: a goal it cannot reach is given up instead of walked at forever.
            if (this.moveToward(m, m.goal.x, m.goal.y, spd * 0.35, dt) < 0.1 || m.t <= 0) (m.goal = null), (m.t = 2 + this.seed() * 3);
          } else if (m.t <= 0) {
            const [ax0, ay0, ax1, ay1] = this.zones[m.zone].area;
            const gx = Math.max(ax0, Math.min(ax1, m.x + (this.seed() - 0.5) * 4));
            const gy = Math.max(ay0, Math.min(ay1, m.y + (this.seed() - 0.5) * 4));
            if (this.freeR(gx, gy, this.radius(m))) {
              m.goal = { x: gx, y: gy };
              // Twice the time a straight walk would take, so a detour round a rock still arrives.
              m.t = 1 + (2 * Math.hypot(gx - m.x, gy - m.y)) / Math.max(0.1, spd * 0.35);
            } else m.t = 0.5 + this.seed();
          }
          break;
        }
        case 'chase': {
          if (!leashed || d > def.aggro * 2.2) {
            if (!m.owner || !leashed) (m.state = 'idle'), (m.goal = null);
            break;
          }
          if (m.recoil > 0) break;
          const a = this.mayAttack(m) ? this.pick(m, d) : null;
          if (a) {
            this.begin(m, a, player);
            break;
          }
          // Positioning: archers keep their distance, others close in and circle before the blow.
          const kite = def.kite;
          if (kite && d < kite - 0.7) {
            this.moveToward(m, m.x + (m.x - player.x), m.y + (m.y - player.y), spd * 0.9, dt);
          } else if (kite && d <= kite + 0.8) {
            const px = -(player.y - m.y) / (d || 1);
            const py = (player.x - m.x) / (d || 1);
            this.moveToward(m, m.x + px * m.strafe * 2, m.y + py * m.strafe * 2, spd * 0.5, dt);
          } else if (d < def.range + 2.2 && d > Math.max(0.7, def.range * 0.75)) {
            const px = -(player.y - m.y) / (d || 1);
            const py = (player.x - m.x) / (d || 1);
            this.moveToward(m, m.x + px * m.strafe * 2 + (player.x - m.x) * 0.5, m.y + py * m.strafe * 2 + (player.y - m.y) * 0.5, spd * 0.85, dt, def.erratic);
          } else if (d > Math.max(0.7, def.range * 0.75)) this.moveToward(m, player.x, player.y, spd, dt, def.erratic);
          break;
        }
        case 'windup': {
          const a = m.atk;
          if (!a) {
            m.state = 'chase';
            break;
          }
          m.t -= dt;
          // It keeps tracking you until the last moments, then commits.
          if (m.t > m.wt * 0.4 && (a.type === 'pounce' || a.type === 'charge' || a.type === 'bolt' || a.type === 'volley')) {
            m.ax = player.x;
            m.ay = player.y;
          }
          if (Math.abs(sideOf(m.ax - m.x, m.ay - m.y)) > 0.1) m.facing = sideOf(m.ax - m.x, m.ay - m.y) > 0 ? 1 : -1;
          if (m.t <= 0) this.release(m, a, player, d, env);
          break;
        }
        case 'act': {
          const a = m.atk;
          if (!a) {
            m.state = 'chase';
            break;
          }
          const step = Math.min(m.t, dt);
          m.t -= dt;
          const ok = this.slide(m, m.dx, m.dy, m.v * step);
          if (Math.abs(sideOf(m.dx, m.dy)) > 0.1) m.facing = sideOf(m.dx, m.dy) > 0 ? 1 : -1;
          m.phase = (m.phase + dt * 14) % 4;
          if (a.type === 'charge' && !m.hitDone && d <= (a.width ?? 1) / 2 + 0.45 + (this.defs[m.kind].scale ?? 1) * 0.15) {
            m.hitDone = true;
            env.onHit(m, a.mult ?? 1, a);
          }
          if (m.t <= 0 || !ok) {
            if (a.type === 'pounce') {
              env.onEvent?.('slam', m, a);
              if (d <= (a.radius ?? def.range + 0.45) + 0.2) env.onHit(m, a.mult ?? 1, a);
            }
            if ((a.type === 'pounce' || a.type === 'charge') && m.rep > 0 && ok) {
              // A run of leaps or dashes: it turns on you and goes again after a short beat, fast enough to read as a combo.
              m.rep--;
              m.state = 'windup';
              m.wt = m.t = Math.max(0.15, (a.chain ?? 0.35) * (this.stageOf(m)?.windup ?? 1));
              m.ax = player.x;
              m.ay = player.y;
              m.hitDone = false;
              break;
            }
            m.state = 'recover';
            m.t = a.recover;
          }
          break;
        }
        case 'recover': {
          m.t -= dt;
          // Back off a little after a swing.
          if (d < def.range * 0.8) this.moveToward(m, m.x + (m.x - player.x), m.y + (m.y - player.y), spd * 0.4, dt);
          if (m.t <= 0) (m.state = 'chase'), (m.atk = null);
          break;
        }
        case 'stagger': {
          m.t -= dt;
          if (m.t <= 0) (m.state = 'chase'), (m.atk = null);
          break;
        }
      }
    }
    // Ground the bosses leave: markers burst, rings sweep outward, pools keep hurting.
    for (const h of this.hazards) {
      if (h.from.state === 'dead') {
        h.t = 0;
        h.kind = 'pool';
        h.max = -1; // marks it gone
        continue;
      }
      const dp = Math.hypot(player.x - h.x, player.y - h.y);
      if (h.kind === 'blast') {
        h.t -= dt;
        if (h.t <= 0) {
          env.onEvent?.('blast', h.from, h.atk, { x: h.x, y: h.y });
          if (dp <= h.r + 0.3) env.onHit(h.from, h.mult, h.atk, false, true);
          if (h.atk.linger) (h.kind = 'pool'), (h.t = h.atk.linger), (h.tick = 0.5);
          else h.max = -1;
        }
      } else if (h.kind === 'ring') {
        h.r += h.speed * dt;
        if (!h.hit && Math.abs(dp - h.r) <= h.thick / 2 + 0.3) {
          h.hit = true;
          env.onHit(h.from, h.mult, h.atk, false, true);
        }
        if (h.r >= h.max) h.max = -1;
      } else {
        h.t -= dt;
        h.tick -= dt;
        if (h.tick <= 0) {
          h.tick = 0.5;
          if (dp <= h.r + 0.1) env.onHit(h.from, h.atk.dot ?? 0.4, h.atk, true, true);
        }
        if (h.t <= 0) h.max = -1;
      }
    }
    this.hazards = this.hazards.filter((h) => h.max !== -1 && Math.abs(h.x - player.x) < FORGET_RANGE && Math.abs(h.y - player.y) < FORGET_RANGE);
    // Bolts fly straight, hit the player once, and die on walls.
    for (const b of this.bolts) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (!walkable(this.world, Math.round(b.x), Math.round(b.y))) b.life = 0;
      else if (Math.hypot(b.x - player.x, b.y - player.y) < 0.6) {
        env.onHit(b.from, b.mult, b.atk, false, true);
        b.life = 0;
      }
    }
    this.bolts = this.bolts.filter((b) => b.life > 0);
    // Bodies are circles: push overlapping ones apart.
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const a = L[i];
      if (a.state === 'dead' || a.state === 'idle') continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j];
        if (b.state === 'dead') continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = (this.radius(a) + this.radius(b)) * 1.9;
        if (d2 > 0.0001 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = ((min - d) / 2) * Math.min(1, dt * 8);
          const px = (dx / d) * push;
          const py = (dy / d) * push;
          if (this.freeR(b.x + px, b.y + py, this.radius(b))) (b.x += px), (b.y += py);
          if (this.freeR(a.x - px, a.y - py, this.radius(a))) (a.x -= px), (a.y -= py);
        }
      }
    }
    // Nobody stands inside the player either (except while hitting).
    for (const m of L) {
      if (m.state === 'dead' || m.state === 'idle' || m.state === 'act') continue;
      const dx = m.x - player.x;
      const dy = m.y - player.y;
      const d = Math.hypot(dx, dy);
      const min = 0.45 + this.radius(m);
      if (d > 0.001 && d < min) {
        const push = (min - d) * Math.min(1, dt * 10);
        if (this.freeR(m.x + (dx / d) * push, m.y + (dy / d) * push, this.radius(m))) (m.x += (dx / d) * push), (m.y += (dy / d) * push);
      }
    }
    this.list = this.list.filter((m) => (m.state !== 'dead' || m.t > 0) && (Math.abs(m.x - player.x) < FORGET_RANGE && Math.abs(m.y - player.y) < FORGET_RANGE));
  }

  /** The closest living monster within `range` of `p` (big ones count from their edge), or null. */
  nearest(p: Vec2, range: number): Monster | null {
    let best: Monster | null = null;
    let bd = range;
    for (const m of this.list) {
      if (m.state === 'dead') continue;
      const d = Math.hypot(m.x - p.x, m.y - p.y) - ((this.defs[m.kind].scale ?? 1) - 1) * 0.6;
      if (d <= bd) (best = m), (bd = d);
    }
    return best;
  }

  /** The monster drawn over tile `t` (generous, they are small and moving). */
  at(t: Vec2): Monster | null {
    return this.nearest(t, 0.9);
  }

  /**
   * Applies a hit; returns true if it killed the monster. `force` is the shove
   * (about 0.28 tiles per point for a light monster, less for heavy ones) and
   * also builds poise: enough staggers it, interrupting what it was doing.
   */
  hit(m: Monster, dmg: number, from: Vec2, force = 4.5, opts: { bleed?: number; env?: MonsterEnv } = {}): boolean {
    const def = this.defs[m.kind];
    const w = def.weight ?? 1;
    this.wound(m, dmg);
    m.hitT = 0.22;
    const d = Math.hypot(m.x - from.x, m.y - from.y) || 1;
    const dist = (force * 0.28) / Math.pow(w, 0.8);
    // No knockback: a hit builds poise (and can stagger) but never pushes the monster.
    void dist;
    void d;
    m.kx = 0;
    m.ky = 0;
    m.recoil = Math.max(m.recoil, def.boss ? 0 : 0.18);
    if (opts.bleed && opts.bleed > 0) (m.bleed = Math.max(m.bleed, opts.bleed)), (m.bleedT = 4);
    if (m.state === 'idle') m.state = 'chase';
    m.poise += force;
    const super_ = def.boss && (m.state === 'windup' || m.state === 'act');
    if (!super_ && m.state !== 'dead' && m.poise >= POISE_BASE * w) {
      m.poise = 0;
      if (m.state === 'windup' || m.state === 'act' || m.state === 'chase' || m.state === 'recover') {
        m.state = 'stagger';
        m.t = def.boss ? 0.35 : 0.4;
        m.atk = null;
        opts.env?.onEvent?.('stagger', m);
      }
    } else if (m.state === 'windup' && !def.boss && force > 5) {
      (m.state = 'chase'), (m.atk = null); // a heavy blow breaks the wind-up
    }
    if (m.hp <= 0) {
      this.die(m);
      return true;
    }
    this.checkEnrage(m, opts.env);
    return false;
  }

  /** All monsters go home (after the player faints). */
  calm(): void {
    this.hazards = [];
    this.bolts = [];
    for (const m of this.list) if (m.state !== 'dead') (m.state = 'idle'), (m.goal = null), (m.atk = null);
  }
}
