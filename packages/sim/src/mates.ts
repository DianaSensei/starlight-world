import { isCritter } from './cargo';
import type { Game } from './game';
import { clamp, dist, len, scale, sub, v3, type Vec } from './math';
import { PLAYER_STAND, type Player } from './players';
import type { World } from './world';

/** Beans this close keep each other warm, metres, and what each of them is worth, °C. */
const CUDDLE = 1.35;
const WARMTH = 5;
/** Pause between two pings, and between two trips to a friend, s. */
const PING_REST = 0.35;
const TRIP_REST = 10;

/** Warmth of friends and animals right beside a bean, °C. */
export function cuddle(w: World, p: Player): number {
  const at = p.body.translation();
  let n = 0;
  for (const o of w.players.values()) if (o !== p && !o.swim && dist(o.body.translation(), at) < CUDDLE) n++;
  const held = p.carry ? w.items.get(p.carry) : undefined;
  return WARMTH * (Math.min(3, n) + (held && isCritter(held.kind) ? 0.8 : 0));
}

/** Shows everybody a spot; `what` says what lies there. */
export function ping(g: Game, p: Player, at: Vec, what = 'here'): void {
  const w = g.world;
  if (w.time - (g.pinged.get(p.id) ?? -9) < PING_REST) return;
  g.pinged.set(p.id, w.time);
  w.emit({ t: 'ping', at, who: p.id, what });
}

/** Lands a bean beside a friend, wherever that is: on the ground, on a deck or on the machine the friend drives. */
export function visit(g: Game, p: Player, who: number): string | undefined {
  const w = g.world;
  const f = w.players.get(who);
  if (!f || f === p) return undefined;
  if (p.by) return 'Đang bị nhấc thì không đi được.';
  if (p.carry || p.haul || p.lift) return 'Đặt đồ trên tay xuống đã.';
  if (g.runs.has(p.id)) return 'Đang đua mà.';
  const wait = TRIP_REST - (w.time - (g.trips.get(p.id) ?? -99));
  if (wait > 0) return `Đèn lồng cần nghỉ ${Math.ceil(wait)} giây nữa.`;
  const spot = beside(w, f);
  if (!spot) return `Quanh ${f.name} không còn chỗ đứng.`;
  g.trips.set(p.id, w.time);
  w.standUp(p);
  w.emit({ t: 'warp', at: { ...p.body.translation() } });
  p.body.setTranslation(spot, true);
  p.body.setLinvel(f.seat ? { ...f.body.linvel() } : v3(), true);
  p.flown = undefined;
  p.jumpLock = 0.15;
  w.emit({ t: 'warp', at: spot });
  g.note(f.id, 'info', `${p.name} vừa tới chỗ bạn.`);
  return undefined;
}
/** Free room to stand near a friend, never over a drop. */
function beside(w: World, f: Player): Vec | undefined {
  const { R, phys } = w;
  const c = f.body.translation();
  const shape = new R.Ball(0.3);
  const solid = (h: { isSensor(): boolean }): boolean => !h.isSensor();
  for (const r of [1.1, 1.7, 2.4])
    for (let i = 0; i < 8; i++) {
      const a = f.face + Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 4);
      const at = v3(c.x + Math.sin(a) * r, c.y + 0.5, c.z + Math.cos(a) * r);
      const down = phys.castRay(new R.Ray(at, { x: 0, y: -1, z: 0 }), 2.4, true, undefined, undefined, undefined, f.body, solid);
      const wet = !down && f.swim;
      if (!down && !wet) continue;
      const spot = v3(at.x, down ? at.y - down.timeOfImpact + PLAYER_STAND + 0.05 : 0.1, at.z);
      if (phys.intersectionWithShape(spot, { x: 0, y: 0, z: 0, w: 1 }, shape, undefined, undefined, undefined, f.body, solid)) continue;
      // Not through a wall.
      const way = sub(spot, c);
      if (phys.castRay(new R.Ray(c, scale(way, 1 / len(way))), len(way), true, undefined, undefined, undefined, f.body, solid)) continue;
      return spot;
    }
  return undefined;
}

/** Warm company in the cold is worth finding out about. */
export function stepMates(g: Game, dt: number): void {
  const w = g.world;
  if (g.found.includes('cuddle') || w.players.size < 2) return;
  let cosy = false;
  for (const p of w.players.values()) if (!p.swim && w.tempAt(p.body.translation()) < 4 && [...w.players.values()].some((o) => o !== p && dist(o.body.translation(), p.body.translation()) < CUDDLE)) cosy = true;
  g.cosy = clamp(g.cosy + (cosy ? dt : -dt), 0, 5);
  if (g.cosy < 5) return;
  g.discover('cuddle', 'Đứng sát cho ấm', 'Mỗi đậu toả nhiệt như một cái lò nhỏ. Đứng sát nhau, hay ôm một con gà, thì bớt lạnh chừng 5 °C mỗi bạn.', 40);
}
