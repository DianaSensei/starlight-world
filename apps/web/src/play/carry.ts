import type { ItemView, Mirror } from '@starlight/net';
import { bedSlot, LOB, LOB_FRIEND, norm, PUT_REACH, qYaw, sizeOf, snowAt, sub, throwDir, throwSpeed, v3, weightOf, ZONES, type Quat, type Spot, type Terrain, type Vec } from '@starlight/sim';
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

/** Height of whatever lies under a point, and the goods it belongs to. */
function under(m: Mirror, terrain: Terrain, x: number, z: number, top: number, skip: number): { y: number; on?: ItemView } | null {
  const h = pick(m, terrain, [], v3(x, top, z), DOWN, { max: 3.8, items: true, things: true, water: true, skipItem: skip });
  if (!h) return null;
  const on = h.t === 'item' ? m.items.get(h.id) : undefined;
  return on ? { y: on.track.p.y + sizeOf(on), on } : { y: h.at.y };
}

/** Room on the bed of the vehicle somebody points at, or at whose load they point. */
function onBed(m: Mirror, terrain: Terrain, me: Vec, hit: Hit, it: ItemView, r: number): Landing | null {
  const h = hit.t === 'item' ? pick(m, terrain, [], m.items.get(hit.id)?.track.p ?? hit.at, DOWN, { max: 1.6 }) : hit;
  if (h?.t !== 'part' || h.con.anchored) return null;
  const pose = h.con.bodies.get(h.part.g);
  if (!pose) return null;
  const goods = [...m.items.entries()].filter(([id]) => id !== it.id).map(([, i]) => ({ p: i.track.p, r: sizeOf(i) }));
  const s = bedSlot(h.con.parts, h.part.g, pose, goods, hit.at, me, r);
  return s && { at: s.at, foot: v3(s.foot.x, s.foot.y + 0.02, s.foot.z), q: qYaw(s.yaw), r, yaw: s.yaw, home: false };
}

export function landing(m: Mirror, terrain: Terrain, me: Vec, yaw: number, hit: Hit | null, it: ItemView): Landing | null {
  const r = sizeOf(it);
  const bed = hit && onBed(m, terrain, me, hit, it, r);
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
  const far = Math.min(PUT_REACH - 0.25, Math.max(0.62 + r * 0.5, l));
  let px = me.x + (x / l) * far;
  let pz = me.z + (z / l) * far;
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
  const top = me.y + 1.3;
  const mid = under(m, terrain, px, pz, top, it.id);
  if (!mid) return null;
  let y = mid.y;
  if (mid.on) [px, pz] = [mid.on.track.p.x, mid.on.track.p.z];
  else
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const c = under(m, terrain, px + i * r * 0.8, pz + j * r * 0.8, top, it.id);
      if (c && c.y > y && c.y < mid.y + 0.3) y = c.y;
    }
  if (y > me.y + 1.1 || y < me.y - 2 || Math.hypot(px - me.x, y + r - me.y, pz - me.z) > PUT_REACH + 0.4) return null;
  return { at: v3(px, y + r + 0.01, pz), foot: v3(px, y + 0.02, pz), q: qYaw(yaw), r, home: !!ring && Math.hypot(px - ring.x, pz - ring.z) < ring.r + 0.2 };
}

/** The path something thrown now would take, up to the first thing in its way. */
export function flight(m: Mirror, terrain: Terrain, from: Vec, own: Vec, yaw: number, pitch: number, what: ItemView | 'friend', strong: boolean): Vec[] {
  const friend = what === 'friend';
  const d = throwDir(yaw, pitch, friend ? LOB_FRIEND : LOB);
  const s = friend ? (strong ? 13 : 9) : throwSpeed(weightOf(what), what.kind);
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
