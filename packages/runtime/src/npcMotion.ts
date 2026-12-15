import type { Vec2 } from '@starlight/sim/data/model';
import type { Content, ResidentDef } from '@starlight/content/content';
import { dayMs, timeOf } from '@starlight/sim/clock';
import { storyReached } from '@starlight/sim/story';
import { residentGone } from '@starlight/sim/social';
import type { VillageState } from '@starlight/sim/village';
import { findPath, pushOut, walkable, type Npc, type World } from '@starlight/sim/world/world';
import { advancePhase, settlePhase } from './anim/motion';
import { isoProjection, type ViewProjection } from './view';

/** Residents stroll, slower than the player. */
const NPC_SPEED = 1.7;
/** A resident waits while the player stands this close, so they can be caught for a chat. A little past the talking distance (2.2 in GameCanvas), so whoever is in reach to talk has them wait. */
export const PAUSE_RANGE = 2.4;
/** They do not wait for ever: after this many seconds they go on with their day. */
const WAIT_MAX = 4;
/** How fast a resident gets up to speed, tiles/s². */
const NPC_ACCEL = 6;
/** A clock jump larger than this many game hours puts residents straight at their place: a skip, a night's sleep or a tab left in the background is not walked out across the map. */
const JUMP_GAME_HOURS = 1;
/** The clock each world was last stepped at, to notice a jump. */
const lastClock = new WeakMap<World, number>();

/** Place name for a game hour from a resident's schedule; ranges may wrap midnight. */
export function placeAt(r: ResidentDef, hour: number): keyof ResidentDef["places"] {
  for (const [from, to, place] of r.schedule) {
    if (from <= to ? hour >= from && hour < to : hour >= from || hour < to) return place;
  }
  return r.schedule[0][2];
}

/**
 * Moves NPCs along their daily schedule. Called every frame; on the first
 * call (and after a long jump of the clock) residents appear at their current
 * place instead of walking across the map. `talkingTo` is the resident the
 * player is in a conversation with: they stay put, facing the player, until it ends.
 */
export function stepNpcs(world: World, content: Content, gameMs: number, player: Vec2, dt: number, story?: VillageState, talkingTo?: string | null, view: ViewProjection = isoProjection): void {
  const hour = timeOf(gameMs, content.rules).hour;
  const before = lastClock.get(world);
  lastClock.set(world, gameMs);
  const jumped = before !== undefined && (gameMs < before || gameMs - before > (dayMs(content.rules) / 24) * JUMP_GAME_HOURS);
  for (const n of world.npcs) {
    const r = content.residentById.get(n.id);
    if (!r) continue;
    n.hidden = !!(story && ((r.appears && !storyReached(story, content, r.appears)) || residentGone(story, r.id)));
    if (n.hidden) continue;
    const place = placeAt(r, hour);
    const [gx, gy] = r.places[place];
    if (n.goal === undefined || (jumped && n.goal !== place)) {
      // First frame, or the clock jumped past a change of place: stand where the schedule says.
      n.goal = place;
      n.x = gx;
      n.y = gy;
      n.path = [];
      continue;
    }
    if (n.goal !== place) {
      n.goal = place;
      n.path = findPath(world, { x: Math.round(n.x), y: Math.round(n.y) }, { x: gx, y: gy }) ?? [];
      if (!n.path.length) (n.x = gx), (n.y = gy);
    }
    const startX = n.x;
    const startY = n.y;
    const near = Math.hypot(player.x - n.x, player.y - n.y) < PAUSE_RANGE;
    n.waited = near ? (n.waited ?? 0) + dt : 0;
    // Nobody walks off in the middle of a conversation; WAIT_MAX only lets them go on when the player merely stands by.
    const talking = n.id === talkingTo;
    const wait = talking || (near && n.waited < WAIT_MAX);
    if (talking) {
      const side = view.sideOf(player.x - n.x, player.y - n.y);
      if (Math.abs(side) > 0.05) n.facing = side > 0 ? 1 : -1;
    }
    n.pace = wait || !n.path?.length ? 0 : Math.min(NPC_SPEED, (n.pace ?? 0) + NPC_ACCEL * dt);
    let move = n.pace * dt;
    const wanted = move;
    while (move > 0 && n.path?.length) {
      const next = n.path[0];
      const dx = next.x - n.x;
      const dy = next.y - n.y;
      const dist = Math.hypot(dx, dy);
      const side = view.sideOf(dx, dy);
      if (Math.abs(side) > 0.15 * dist) n.facing = side > 0 ? 1 : -1;
      if (dist <= move) {
        n.x = next.x;
        n.y = next.y;
        n.path.shift();
        move -= dist;
      } else {
        n.x += (dx / dist) * move;
        n.y += (dy / dist) * move;
        move = 0;
      }
    }
    // Residents give each other room instead of walking through one another.
    if (n.moving !== false) giveRoom(world, n, world.npcs.filter((o) => o !== n && !o.hidden));
    pushOut(world, n);
    const moved = Math.hypot(n.x - startX, n.y - startY);
    // Pushed off the line and now walking into something: find the way again from here.
    n.stuck = wanted > 0 && moved < wanted * 0.25 ? (n.stuck ?? 0) + dt : 0;
    if (n.stuck > 0.6) {
      n.stuck = 0;
      n.path = findPath(world, { x: Math.round(n.x), y: Math.round(n.y) }, { x: gx, y: gy }) ?? n.path;
    }
    n.phase = moved > 0 ? advancePhase(n.phase ?? 0, moved) : settlePhase(n.phase ?? 0, dt);
    n.moving = moved > 0;
  }
}

/** How close two figures' middles may come, in tiles: closer and their bodies are drawn through each other. */
export const BODY_GAP = 0.7;

/**
 * Keeps `body` at least BODY_GAP from every one of `others`, stepping it out (and a little to its right, so two that meet
 * head on get past each other). A step that would leave the walkable ground is not taken. Returns whether it moved.
 */
export function giveRoom(world: World, body: Vec2, others: readonly Vec2[]): boolean {
  let moved = false;
  for (const o of others) {
    let dx = body.x - o.x;
    let dy = body.y - o.y;
    let d = Math.hypot(dx, dy);
    if (d >= BODY_GAP - 1e-3) continue;
    if (d < 1e-4) (dx = 1), (dy = 0), (d = 1);
    const ux = dx / d;
    const uy = dy / d;
    const slide = (BODY_GAP - d) * 0.5;
    for (const [nx, ny] of [
      [o.x + ux * BODY_GAP - uy * slide, o.y + uy * BODY_GAP + ux * slide],
      [o.x + ux * BODY_GAP, o.y + uy * BODY_GAP],
      [o.x - uy * BODY_GAP, o.y + ux * BODY_GAP],
      [o.x + uy * BODY_GAP, o.y - ux * BODY_GAP],
    ]) {
      if (!walkable(world, Math.round(nx), Math.round(ny))) continue;
      body.x = nx;
      body.y = ny;
      moved = true;
      break;
    }
  }
  return moved;
}

/** The NPC standing on or nearest to a clicked tile (within ~0.8 tile), if any. */
export function npcAtTile(world: World, t: Vec2): Npc | null {
  let best: Npc | null = null;
  let bestD = 0.8;
  for (const n of world.npcs) {
    if (n.hidden) continue;
    const d = Math.hypot(n.x - t.x, n.y - t.y);
    if (d < bestD) (best = n), (bestD = d);
  }
  return best;
}
