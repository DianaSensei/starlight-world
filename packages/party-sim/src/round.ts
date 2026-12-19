import { buildTiles, tileIndex, tileIndexAt } from './arena';
import { sanitizeInput, steerBody, wrapAngle } from './body';
import {
  BODY_RADIUS,
  BODY_RESTITUTION,
  DT,
  ELIMINATION_Y,
  FORCE_INTERVAL_TICKS,
  FORCE_START_TICKS,
  GRAVITY,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROUND_LIMIT_TICKS,
  SHOVE_COOLDOWN_TICKS,
  SHOVE_HALF_ANGLE,
  SHOVE_IMPULSE,
  SHOVE_RANGE,
  SPAWN_RADIUS,
  TILE_DWELL_TICKS,
  TILE_SHAKE_TICKS,
} from './constants';
import { nextRandom } from './rng';
import { NO_INPUT, type Body, type Input, type Placement, type Round, type RoundEvent, type Tile } from './types';

export interface StepOptions {
  /** Where `shooter` saw `target` when it shoved (lag compensation). Undefined: use where the target is. */
  targetPose?: (shooter: string, target: string) => { x: number; z: number } | undefined;
}

/** A new round: bodies on a ring, facing the middle, in the order of `ids`. `seed` is the only randomness. */
export function createRound(seed: number, ids: readonly string[]): Round {
  if (ids.length < MIN_PLAYERS || ids.length > MAX_PLAYERS) throw new Error(`a round needs ${MIN_PLAYERS}..${MAX_PLAYERS} players`);
  if (new Set(ids).size !== ids.length) throw new Error('player ids must be unique');
  const n = ids.length;
  const bodies: Body[] = ids.map((id, k) => {
    const a = (Math.PI * 2 * k) / n;
    const x = SPAWN_RADIUS * Math.sin(a);
    const z = SPAWN_RADIUS * Math.cos(a);
    return { id, x, y: 0, z, vx: 0, vy: 0, vz: 0, facing: Math.atan2(-x, -z), alive: true, grounded: true, shoveCooldown: 0, outTick: -1 };
  });
  return { seed: seed >>> 0, rngState: seed >>> 0, tick: 0, phase: 'running', bodies, tiles: buildTiles(), placements: [], startCount: n };
}

/** A copy that shares nothing with `r`. */
export function cloneRound(r: Round): Round {
  return {
    ...r,
    bodies: r.bodies.map((b) => ({ ...b })),
    tiles: r.tiles.map((t) => ({ ...t })),
    placements: r.placements.map((p) => ({ ...p })),
  };
}

/** The body with this id, or undefined. */
export function bodyById(r: Round, id: string): Body | undefined {
  return r.bodies.find((b) => b.id === id);
}

/** Number of bodies still in the round. */
export function aliveCount(r: Round): number {
  let n = 0;
  for (const b of r.bodies) if (b.alive) n++;
  return n;
}

function random(r: Round): number {
  const { state, value } = nextRandom(r.rngState);
  r.rngState = state;
  return value;
}

function startShake(r: Round, k: number, events: RoundEvent[]): void {
  const t = r.tiles[k];
  t.state = 'shaking';
  t.timer = TILE_SHAKE_TICKS;
  events.push({ t: 'tileShake', i: t.i, j: t.j });
}

/** A solid tile with an open side (outside the arena or already fallen) is an edge. */
function isEdge(r: Round, k: number): boolean {
  const { i, j } = r.tiles[k];
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const o = tileIndex(i + di, j + dj);
    if (o < 0 || r.tiles[o].state === 'gone') return true;
  }
  return false;
}

function forceCollapse(r: Round, events: RoundEvent[]): void {
  const solid: number[] = [];
  for (let k = 0; k < r.tiles.length; k++) if (r.tiles[k].state === 'solid') solid.push(k);
  if (solid.length === 0) return;
  const edge = solid.filter((k) => isEdge(r, k));
  const pool = edge.length > 0 ? edge : solid;
  startShake(r, pool[Math.floor(random(r) * pool.length)], events);
}

/** Shoves: who each shover hits is decided from where everyone stands at the start of the tick. */
function resolveShoves(r: Round, inputs: Input[], events: RoundEvent[], opts: StepOptions): void {
  const pushes: { k: number; ix: number; iz: number }[] = [];
  r.bodies.forEach((s, si) => {
    const inp = inputs[si];
    if (!s.alive || !s.grounded || !inp.shove || s.shoveCooldown > 0) return;
    s.shoveCooldown = SHOVE_COOLDOWN_TICKS;
    // The way the key points wins over the way the body still faces, so a shove goes where you aim.
    const aim = inp.mx !== 0 || inp.mz !== 0 ? Math.atan2(inp.mx, inp.mz) : s.facing;
    const hit: string[] = [];
    r.bodies.forEach((t, ti) => {
      if (ti === si || !t.alive || !t.grounded) return;
      // Lag compensation: the hit is judged where the shover saw the target, the push lands on where it is now.
      const seen = opts.targetPose?.(s.id, t.id);
      const dx = (seen?.x ?? t.x) - s.x;
      const dz = (seen?.z ?? t.z) - s.z;
      const d = Math.hypot(dx, dz);
      if (d > SHOVE_RANGE) return;
      if (d > 1e-6 && Math.abs(wrapAngle(Math.atan2(dx, dz) - aim)) > SHOVE_HALF_ANGLE) return;
      const ux = d > 1e-6 ? dx / d : Math.sin(aim);
      const uz = d > 1e-6 ? dz / d : Math.cos(aim);
      pushes.push({ k: ti, ix: ux * SHOVE_IMPULSE, iz: uz * SHOVE_IMPULSE });
      hit.push(t.id);
    });
    events.push({ t: 'shove', id: s.id, hit });
  });
  for (const p of pushes) {
    r.bodies[p.k].vx += p.ix;
    r.bodies[p.k].vz += p.iz;
  }
}

function collideBodies(r: Round): void {
  const min = BODY_RADIUS * 2;
  for (let a = 0; a < r.bodies.length; a++) {
    for (let c = a + 1; c < r.bodies.length; c++) {
      const p = r.bodies[a];
      const q = r.bodies[c];
      if (!p.alive || !q.alive || !p.grounded || !q.grounded) continue;
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d >= min) continue;
      // Exactly on top of each other: split along x, the same way on every machine.
      const nx = d < 1e-6 ? 1 : dx / d;
      const nz = d < 1e-6 ? 0 : dz / d;
      const half = (min - d) / 2;
      p.x -= nx * half;
      p.z -= nz * half;
      q.x += nx * half;
      q.z += nz * half;
      const vn = (q.vx - p.vx) * nx + (q.vz - p.vz) * nz;
      if (vn < 0) {
        const imp = (-(1 + BODY_RESTITUTION) * vn) / 2;
        p.vx -= imp * nx;
        p.vz -= imp * nz;
        q.vx += imp * nx;
        q.vz += imp * nz;
      }
    }
  }
}

/** Index of the tile a body stands on, or -1 (off the arena, over a fallen tile, or already below the floor). */
export function standingOn(tiles: readonly Tile[], b: Pick<Body, 'x' | 'y' | 'z'>): number {
  if (b.y < 0) return -1;
  const k = tileIndexAt(b.x, b.z);
  return k >= 0 && tiles[k].state !== 'gone' ? k : -1;
}

/**
 * One tick of a body's own motion: steering on the floor, gravity off it, then the move. `b.grounded` must already say
 * whether it stands on a tile. Shoves and collisions with other bodies are the round's job; a client uses this alone to
 * predict its own body.
 */
export function moveBody(b: Body, input: Input): void {
  if (b.grounded) steerBody(b, input);
  else {
    b.vy -= GRAVITY * DT;
    b.y += b.vy * DT;
  }
  b.x += b.vx * DT;
  b.z += b.vz * DT;
}

function finish(r: Round, events: RoundEvent[]): void {
  r.phase = 'over';
  const key = (b: Body) => (b.alive ? Number.POSITIVE_INFINITY : b.outTick);
  r.placements = r.bodies.map((b): Placement => ({ id: b.id, place: 1 + r.bodies.filter((o) => key(o) > key(b)).length }));
  r.placements.sort((a, b) => a.place - b.place);
  events.push({ t: 'end' });
}

/**
 * Runs one tick. `inputs` is what each player wants, by id; a missing or broken input counts as no keys held.
 * Changes `r` in place and returns what happened, for sound and effects. Does nothing once the round is over.
 * Same seed, same ids and same inputs give the same round, tick for tick.
 */
export function stepRound(r: Round, inputs: Readonly<Record<string, Partial<Input> | undefined>>, opts: StepOptions = {}): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (r.phase === 'over') return events;

  const ins = r.bodies.map((b) => (b.alive ? sanitizeInput(inputs[b.id]) : { ...NO_INPUT }));

  // Which tile each body stands on, as the tick starts.
  for (const b of r.bodies) if (b.alive) b.grounded = standingOn(r.tiles, b) >= 0;

  for (const b of r.bodies) if (b.shoveCooldown > 0) b.shoveCooldown--;
  resolveShoves(r, ins, events, opts);

  r.bodies.forEach((b, k) => {
    if (b.alive) moveBody(b, ins[k]);
  });
  collideBodies(r);

  // Shaking tiles count down; then whoever stands on a solid one starts it shaking.
  for (const t of r.tiles) {
    if (t.state !== 'shaking') continue;
    t.timer--;
    if (t.timer <= 0) {
      t.state = 'gone';
      events.push({ t: 'tileFall', i: t.i, j: t.j });
    }
  }
  const occupied = new Set<number>();
  for (const b of r.bodies) {
    if (!b.alive || !b.grounded) continue;
    const k = tileIndexAt(b.x, b.z);
    if (k >= 0) occupied.add(k);
  }
  r.tiles.forEach((t, k) => {
    if (t.state !== 'solid') return;
    if (occupied.has(k)) {
      t.dwell++;
      if (t.dwell >= TILE_DWELL_TICKS) startShake(r, k, events);
    } else if (t.dwell > 0) t.dwell--;
  });
  if (r.tick >= FORCE_START_TICKS && (r.tick - FORCE_START_TICKS) % FORCE_INTERVAL_TICKS === 0) forceCollapse(r, events);

  for (const b of r.bodies) {
    if (b.alive && b.y < ELIMINATION_Y) {
      b.alive = false;
      b.grounded = false;
      b.outTick = r.tick;
      events.push({ t: 'out', id: b.id });
    }
  }

  r.tick++;
  const alive = aliveCount(r);
  if ((r.startCount > 1 ? alive <= 1 : alive === 0) || r.tick >= ROUND_LIMIT_TICKS) finish(r, events);
  return events;
}
