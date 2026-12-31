import type { ConView, ItemView, Mirror } from '@starlight/net';
import { bedCells, bedRoom, bedSlot, LOB, LOB_FRIEND, norm, PLAYER_RADIUS, PUT_REACH, qYaw, sizeOf, snowAt, sub, throwDir, throwSpeed, v3, weightOf, ZONES, type Part, type Quat, type ResourceNode, type Spot, type Terrain, type Vec } from '@starlight/sim';
import { strong } from './arms';
import { pick, type Hit } from './pick';

/** Where goods in hand come to rest when set down now. */
export interface Landing {
  /** Middle of the goods, and of the face they stand on. */
  at: Vec;
  foot: Vec;
  q: Quat;
  r: number;
  /** Set when they go over the rim of a vehicle, to stand square with it. */
  yaw?: number;
  /** Inside the ring its customer waits at. */
  home: boolean;
}
const DOWN = v3(0, -1, 0);

/** Snow to press a ball from lies underfoot. */
export const snowy = (m: Mirror, t: Terrain, me: Vec): boolean => me.y - t.at(me.x, me.z) < 1.3 && snowAt(m.sky, t, me.x, me.z) >= 0.3;

/** Ring these goods have to be brought to. */
export function ringOf(m: Mirror, item: number): Spot | undefined {
  const o = m.town?.orders.find((x) => x.items.includes(item));
  return o && ZONES[o.to];
}

/** The posts of its propellers: one look for a place asks many times, so they are looked up once for each change of the machine. */
const POSTS = new WeakMap<ConView, { rev: number; posts: ReadonlySet<Part> }>();
function postsOf(c: ConView): ReadonlySet<Part> {
  const known = POSTS.get(c);
  if (known?.rev === c.rev) return known.posts;
  const posts = new Set([...new Set(c.parts.map((p) => p.g))].flatMap((g) => bedCells(c.parts, g).filter((f) => f.post).map((f) => f.p)));
  POSTS.set(c, { rev: c.rev, posts });
  return posts;
}
/** Height of whatever lies under a point, and the goods it belongs to. `post`: that of a propeller, no place for goods, which would stay behind when the boat sails. Whoever means it points right at it. */
function under(m: Mirror, terrain: Terrain, x: number, z: number, top: number, skip: number): { y: number; on?: ItemView; post?: boolean } | null {
  const h = pick(m, terrain, [], v3(x, top, z), DOWN, { max: 3.8, items: true, things: true, water: true, skipItem: skip });
  if (!h) return null;
  const on = h.t === 'item' ? m.items.get(h.id) : undefined;
  return on ? { y: on.track.p.y + sizeOf(on), on } : { y: h.at.y, post: h.t === 'part' && !h.con.anchored && postsOf(h.con).has(h.part) };
}

/** Room on the bed of the vehicle somebody points at, or at whose load they point. */
function onBed(m: Mirror, terrain: Terrain, me: Vec, hit: Hit, it: ItemView, r: number, sure = true): Landing | null {
  const h = hit.t === 'item' ? pick(m, terrain, [], m.items.get(hit.id)?.track.p ?? hit.at, DOWN, { max: 1.6 }) : hit;
  if (h?.t !== 'part' || h.con.anchored) return null;
  const pose = h.con.bodies.get(h.part.g);
  if (!pose) return null;
  const goods = [...m.items.entries()].filter(([id]) => id !== it.id).map(([, i]) => ({ p: i.track.p, r: sizeOf(i) }));
  const s = bedSlot(h.con.parts, h.part.g, pose, goods, hit.at, me, r, sure);
  return s && { at: s.at, foot: v3(s.foot.x, s.foot.y + 0.02, s.foot.z), q: qYaw(s.yaw), r, yaw: s.yaw, home: false };
}

/** Whether another side of the vehicle still has room for it. */
export function roomElsewhere(m: Mirror, hit: Extract<Hit, { t: 'part' }>, it: ItemView): boolean {
  const pose = hit.con.bodies.get(hit.part.g);
  const goods = [...m.items.values()].filter((i) => i !== it).map((i) => ({ p: i.track.p, r: sizeOf(i) }));
  return !!pose && bedRoom(hit.con.parts, hit.part.g, pose, goods, sizeOf(it));
}

/** Looking past everything, somebody with goods in their arms may still mean the vehicle a little to the side, radians. */
const GLANCE = [0, 0.22, -0.22, 0.44, -0.44];
function glance(m: Mirror, terrain: Terrain, me: Vec, yaw: number, it: ItemView, r: number): Landing | null {
  for (const turn of GLANCE)
    for (const down of [0.5, 0.85]) {
      const h = pick(m, terrain, [], v3(me.x, me.y + 0.6, me.z), v3(Math.sin(yaw + turn) * Math.cos(down), -Math.sin(down), Math.cos(yaw + turn) * Math.cos(down)), { max: 2.4 });
      const bed = h && onBed(m, terrain, me, h, it, r, false);
      if (bed) return bed;
    }
  return null;
}
/** How far from the bean goods of this size can stand in a direction, before something at their height stops them. */
function room(m: Mirror, terrain: Terrain, nodes: readonly ResourceNode[], me: Vec, y: number, way: Vec, r: number): number {
  let free = PUT_REACH + r;
  for (const s of [-0.9, 0, 0.9]) {
    const h = pick(m, terrain, nodes, v3(me.x + way.z * r * s, y, me.z - way.x * r * s), way, { max: free, things: true });
    if (h?.t === 'building' || h?.t === 'part' || h?.t === 'node') free = h.d;
  }
  return free - r - 0.02;
}
/** What goods with their middle there would stand on: the ground, a floor, or other goods, which they are put square on top of. */
function footing(m: Mirror, terrain: Terrain, me: Vec, x: number, z: number, r: number, skip: number): { p: Vec; on: boolean } | null {
  const top = me.y + 1.3;
  const mid = under(m, terrain, x, z, top, skip);
  if (!mid || mid.post) return null;
  let { y } = mid;
  const p = mid.on ? v3(mid.on.track.p.x, y, mid.on.track.p.z) : v3(x, y, z);
  if (!mid.on)
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const c = under(m, terrain, x + i * r * 0.8, z + j * r * 0.8, top, skip);
      if (c?.post) return null;
      if (c && c.y > y && c.y < mid.y + 0.3) y = c.y;
    }
  p.y = y;
  return y > me.y + 1.1 || y < me.y - 2 || Math.hypot(p.x - me.x, y + r - me.y, p.z - me.z) > PUT_REACH + 0.4 ? null : { p, on: !!mid.on };
}
/** So far below the middle of the bean nobody sets it down any more, so low over the sea there is but water and floats, and in water up to there it can still stand, m. */
const BELOW = 1.3;
const RIM = 0.6;
const WADE = 0.4;
/** To either side when there is no room ahead, radians. */
const ASIDE = [0, 0.7, -0.7, 1.4, -1.4];

export function landing(m: Mirror, terrain: Terrain, nodes: readonly ResourceNode[], me: Vec, yaw: number, hit: Hit | null, it: ItemView): Landing | null {
  const r = sizeOf(it);
  const bed = hit ? onBed(m, terrain, me, hit, it, r) : glance(m, terrain, me, yaw, it, r);
  if (bed) return bed;
  let x = hit ? hit.at.x - me.x : Math.sin(yaw) * 1.1;
  let z = hit ? hit.at.z - me.z : Math.cos(yaw) * 1.1;
  // Pointing at a wall means the spot in front of it.
  if ((hit?.t === 'part' && hit.face !== 2) || hit?.t === 'building' || hit?.t === 'person' || hit?.t === 'node') {
    const l = Math.hypot(x, z) || 1;
    const k = Math.max(0.1, l - r - 0.06) / l;
    x *= k;
    z *= k;
  }
  let l = Math.hypot(x, z);
  if (l < 0.2) [x, z, l] = [Math.sin(yaw), Math.cos(yaw), 1];
  const near = 0.62 + r * 0.5;
  let px = me.x + (x / l) * Math.min(PUT_REACH - 0.25, Math.max(near, l));
  let pz = me.z + (z / l) * Math.min(PUT_REACH - 0.25, Math.max(near, l));
  const ring = ringOf(m, it.id);
  if (ring) {
    // Just beside the ring counts as meant for the ring.
    const d = Math.hypot(px - ring.x, pz - ring.z);
    if (d > ring.r - 0.2 && d < ring.r + 0.9 && Math.abs(me.y - ring.y) < 1.6) {
      const k = (ring.r - 0.2) / d;
      px = ring.x + (px - ring.x) * k;
      pz = ring.z + (pz - ring.z) * k;
    }
  }
  const meant = Math.atan2(px - me.x, pz - me.z);
  for (const turn of ASIDE) {
    const way = v3(Math.sin(meant + turn), 0, Math.cos(meant + turn));
    let far = turn ? near : Math.hypot(px - me.x, pz - me.z);
    // Closer in, the ground may be another: twice is enough.
    for (let k = 0; k < 3 && far > PLAYER_RADIUS + r * 0.4; k++) {
      const s = footing(m, terrain, me, me.x + way.x * far, me.z + way.z * far, r, it.id);
      const free = !s || s.on ? 9 : room(m, terrain, nodes, me, s.p.y + r, way, r);
      if (!s) break;
      if (far <= free + 0.02) return { at: v3(s.p.x, s.p.y + r + 0.01, s.p.z), foot: v3(s.p.x, s.p.y + 0.02, s.p.z), q: qYaw(yaw), r, home: !!ring && Math.hypot(s.p.x - ring.x, s.p.z - ring.z) < ring.r + 0.2 };
      far = free;
    }
  }
  return null;
}

/** Nowhere to leave what spoils: no place at all, only water, or the rim of a boat with water under it, be it far below or right at the surface. A bed is a place, and so are dry ground and the ring it is brought to. */
export const lostAt = (terrain: Pick<Terrain, 'at'>, me: Vec, l: Landing | null): boolean =>
  !l || (l.yaw === undefined && !l.home && (l.foot.y < me.y - BELOW || l.foot.y < RIM) && terrain.at(l.foot.x, l.foot.z) < l.foot.y - WADE);

/** The path something thrown now would take, up to the first thing in its way. */
export function flight(m: Mirror, terrain: Terrain, from: Vec, own: Vec, yaw: number, pitch: number, what: ItemView | 'friend'): Vec[] {
  const friend = what === 'friend';
  const d = throwDir(yaw, pitch, friend ? LOB_FRIEND : LOB);
  const s = friend ? (strong(m) ? 13 : 9) : throwSpeed(weightOf(what), what.kind);
  let v = v3(own.x + d.x * s, d.y * s, own.z + d.z * s);
  let p = { ...from };
  const out = [p];
  const dt = 0.05;
  for (let i = 0; i < 50; i++) {
    const n = v3(p.x + v.x * dt, p.y + v.y * dt, p.z + v.z * dt);
    const way = sub(n, p);
    const l = Math.hypot(way.x, way.y, way.z);
    const h = i > 1 ? pick(m, terrain, [], p, norm(way), { max: l + 0.05, things: true, water: true }) : null;
    if (h) {
      out.push(h.at);
      break;
    }
    out.push(n);
    p = n;
    v = v3(v.x, v.y - 9.81 * dt, v.z);
  }
  return out;
}
