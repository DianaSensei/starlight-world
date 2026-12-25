import type { ItemView, Mirror, PlayerView } from '@starlight/net';
import { clamp, cross, dist, isFish, lengthOf, lerp, norm, qYaw, rotate, smoothstep, v3, type Vec } from '@starlight/sim';
import type { Batches } from './batches';
import { nosed, type FishView } from './fish';
import type { Fx } from './fx';

const Y = v3(0, 1, 0);
/** Whoever takes hold of a fish from further away than this has a gaff in the hands, m, until the fish is that near and no further down. */
const AFAR = 1.3;
const NEAR = 1.02;
const LOW = 0.5;
/** The hook needs so long to get there, s, and starts so far ahead of the hands, m. */
const STRIKES = 0.22;
const FROM = 0.9;
/** Water runs off it for so long, s. */
const DRIPS = 2.6;
/** Where along the fish each hook sits, by its length from the middle: the first behind the gills. */
const SPOTS = [0.3, -0.12, 0.12, -0.28] as const;

interface Reach {
  fish: number;
  since: number;
  seen: number;
  /** The fish is in the hands, and the pole is put away. */
  done: boolean;
  up: number;
  pull: number;
}

/** Long poles with a hook, by which beans on the shore take a fish out of the water that is too heavy for a line. */
export class GaffView {
  private readonly out = new Map<number, Reach>();
  /** When each fish that is taken out came above the water. */
  private readonly rose = new Map<number, number>();

  /** How the hands of a bean are on its pole: which way that goes, and how hard it pulls, 0..1; nothing without one. */
  hands(p: PlayerView): { up: number; pull: number; crank: number; winds: boolean } | undefined {
    const r = this.out.get(p.id);
    return r && !r.done && r.fish === p.haul ? { up: r.up, pull: r.pull, crank: 0, winds: false } : undefined;
  }
  /** `yaw`: where the player at this screen looks, if through the own eyes. */
  draw(b: Batches, m: Mirror, fish: FishView, fx: Fx, eye: Vec, yaw: number | undefined, time: number, dt: number): void {
    fish.gaffed.clear();
    for (const p of m.players.values()) {
      const it = p.haul ? m.items.get(p.haul) : undefined;
      if (!it || !isFish(it.kind)) continue;
      const [me, at] = [p.track.p, it.track.p];
      const far = Math.hypot(at.x - me.x, at.z - me.z);
      let r = this.out.get(p.id);
      if (r?.fish !== it.id) this.out.set(p.id, (r = { fish: it.id, since: time, seen: time, done: dist(at, me) < AFAR, up: 0, pull: 0 }));
      r.seen = time;
      r.done ||= far < NEAR && me.y - at.y < LOW;
      if (!r.done) this.pole(b, m, p, it, r, fish, eye, p.id === m.you ? yaw : undefined, time, dt);
      this.drips(fx, it, time, dt);
    }
    for (const [id, r] of this.out) if (r.seen !== time) this.out.delete(id);
    for (const [id, t] of this.rose) if (time - t > DRIPS) this.rose.delete(id);
  }
  private pole(b: Batches, m: Mirror, p: PlayerView, it: ItemView, r: Reach, fish: FishView, eye: Vec, yaw: number | undefined, time: number, dt: number): void {
    const flat = qYaw(yaw ?? p.faceNow);
    const me = p.track.p;
    const at = it.track.p;
    // Friends hook it side by side, not all in the same place.
    const no = [...m.players.values()].filter((q) => q.haul === it.id && q.id < p.id).length;
    const end = fish.on(it, SPOTS[no % SPOTS.length]);
    const o = yaw === undefined ? rotate(flat, v3(-0.03, -0.09, 0.36)) : below(norm(v3(end.x - eye.x, end.y - eye.y, end.z - eye.z)), v3(-Math.cos(yaw), 0, Math.sin(yaw)));
    const from = yaw === undefined ? me : eye;
    const hold = v3(from.x + o.x, from.y + o.y, from.z + o.z);
    const way = norm(v3(end.x - hold.x, end.y - hold.y, end.z - hold.z));
    const long = dist(end, hold);
    const k = smoothstep(0, STRIKES, time - r.since);
    const d = lerp(Math.min(FROM, long), long, k);
    r.up = Math.asin(clamp(way.y, -1, 1));
    // The hands feel its weight once it leaves the water.
    r.pull += ((at.y > 0 ? 0.85 : 0.35) * k - r.pull) * Math.min(1, dt * 8);
    b.lay('f_gaffpole', v3(hold.x + way.x * d, hold.y + way.y * d, hold.z + way.z * d), nosed(way, Y));
    // It hangs from the hook by its head, the tail down.
    if (k > 0.9 && !no) fish.gaffed.add(it.id);
    if (k > 0.9 && !no) fish.leads.set(it.id, v3(end.x - way.x * 0.4, end.y + 1, end.z - way.z * 0.4));
  }
  /** What comes out of the water takes some of it along. */
  private drips(fx: Fx, it: ItemView, time: number, dt: number): void {
    const p = it.track.p;
    const long = lengthOf(it);
    if (p.y < -0.12) this.rose.delete(it.id);
    if (p.y < 0.05) return;
    let t = this.rose.get(it.id);
    if (t === undefined) this.rose.set(it.id, (t = p.y < 0.6 ? time : -99));
    const left = 1 - (time - t) / DRIPS;
    if (left <= 0 || Math.random() > dt * 60 * left) return;
    fx.drop(v3(p.x + (Math.random() - 0.5) * 0.3, p.y - 0.35 * long * Math.random(), p.z + (Math.random() - 0.5) * 0.3), v3((Math.random() - 0.5) * 0.3, -0.3, (Math.random() - 0.5) * 0.3), 0.008 + 0.012 * Math.random(), 0, 1.1);
  }
}
/** Where one sees the own hands: under the line of sight to the hook and a little to the right, so that the pole never crosses the view from above. */
function below(to: Vec, right: Vec): Vec {
  const up = cross(right, to);
  return v3(to.x * 0.42 + right.x * 0.22 - up.x * 0.32, to.y * 0.42 + right.y * 0.22 - up.y * 0.32, to.z * 0.42 + right.z * 0.22 - up.z * 0.32);
}
