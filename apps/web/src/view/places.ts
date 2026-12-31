import type { Mirror } from '@starlight/net';
import { addScaled, dueNow, FIELDS, gameDay, len, QID, qYaw, sub, v3, wind, ZONES, type Spot, type Terrain, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Veils } from '../gfx/veil';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Landing } from '../play/carry';
import type { Below } from '../play/pilot';
import type { Batches } from './batches';

/** A sign somebody put up: `left` is the share of its time still to go. */
export interface Pinged {
  at: Vec;
  left: number;
  paint: number;
}

/** Places over water have no floor all the way round. */
const paved = (t: Terrain, x: number, y: number, z: number): boolean => Math.abs(t.ground(x, y + 0.6, z) - y) < 0.12;
const PLANK = 0.8;

/** The rims and mats that mark every place goods can be brought to. They never move. */
export function layPlaces(b: Batches, t: Terrain): void {
  Object.values(ZONES).forEach((z, k) => {
    const n = Math.round((z.r * 2 * Math.PI) / PLANK);
    const s = (z.r * 2 * Math.PI) / n / PLANK;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const at = v3(z.x + Math.sin(a) * z.r, z.y, z.z + Math.cos(a) * z.r);
      if (paved(t, at.x, z.y, at.z)) b.lay('t_curb', at, qYaw(a), s, 1, 1, i % 2 ? 1 : 3);
    }
    if (paved(t, z.x, z.y, z.z)) b.lay('t_mat', v3(z.x, z.y, z.z), qYaw(0.4 + k), 1, 1, 1, [9, 3, 7, 2, 7, 6, 3, 9][k % 8]);
  });
}

/** So many sparks tell that a whole field counts, not a ring in it. They rise where the ground is level. */
const SOWN = 70;
const fields = new Map<string, Vec[]>();
function sown(t: Terrain, id: keyof typeof FIELDS): Vec[] {
  let l = fields.get(id);
  if (l) return l;
  const { x, z, r, low } = FIELDS[id];
  fields.set(id, (l = []));
  for (let i = 0; i < SOWN; i++) {
    const [a, d] = [i * 2.4, r * Math.sqrt((i + 0.5) / SOWN)];
    const at = v3(x + Math.sin(a) * d, 0, z + Math.cos(a) * d);
    at.y = t.ground(at.x, 60, at.z);
    if (at.y >= low && [0.6, -0.6].every((s) => Math.abs(t.ground(at.x + s, 60, at.z + s) - at.y) < 0.25)) l.push(at);
  }
  return l;
}

/** Rings where goods are awaited light up, with a few sparks rising out of them. Orders without goods have no ring to stand in. */
export function drawPlaces(b: Batches, veils: Veils, t: Terrain, m: Mirror, eye: Vector3, time: number, night: number, spots: LampSpot[]): void {
  const orders = m.town?.orders ?? [];
  const open = new Set<Spot>([...orders.filter((o) => !(o.id in FIELDS)).map((o) => o.to), ...dueNow(m.town?.regulars ?? {}, gameDay(m.shown)).map((d) => d.place)].map((k) => ZONES[k]));
  const blow = wind(FIELDS.wind.x, 26, FIELDS.wind.z, m.shown, m.sky);
  for (const o of orders) {
    if (!(o.id in FIELDS)) continue;
    for (const [i, p] of sown(t, o.id as keyof typeof FIELDS).entries()) {
      if (Math.hypot(p.x - eye.x, p.z - eye.z) > 70) continue;
      const u = (i * 0.618 + time * (o.id === 'wind' ? 0.45 : 0.13)) % 1;
      const s = 0.06 * Math.sin(u * Math.PI);
      if (o.id === 'wind') {
        // Threads of light run with the wind, wherever a mast would catch it.
        const l = 0.8 + 0.12 * blow.speed;
        b.get('fx_spark').add(v3(p.x + (blow.x / blow.speed) * (u - 0.5) * 4, p.y + 0.35 + 0.5 * (i % 4) + 0.12 * Math.sin(u * 7 + i), p.z + (blow.z / blow.speed) * (u - 0.5) * 4), qYaw(Math.atan2(blow.x, blow.z)), s * 0.5, s * 0.5, s * 16 * l, 3, 2.2);
      } else b.get('fx_spark').add(v3(p.x + Math.sin(i + time * 0.6) * 0.15, p.y + 0.1 + u * 1.6, p.z), QID, s, s, s, 3, 2.4);
    }
  }
  veils.update([...open], eye, night, time);
  for (const z of open) {
    if (Math.hypot(z.x - eye.x, z.z - eye.z) > 120) continue;
    spots.push({ x: z.x, y: z.y + 0.9, z: z.z, k: 0.5 + 0.7 * night, r: z.r * 2 });
    for (let i = 0; i < 9; i++) {
      const u = (i / 9 + time * 0.09) % 1;
      const a = i * 2.4 + u * 1.5;
      const r = z.r * (0.96 - u * 0.25);
      const s = 0.055 * Math.sin(u * Math.PI);
      b.get('fx_spark').add(v3(z.x + Math.cos(a) * r, z.y + 0.1 + u * 1.9, z.z + Math.sin(a) * r), QID, s, s, s, 3, 2.4);
    }
  }
}

/** Dots this far from the lens are in front of everything else, metres. */
const NEAR = 1.7;
/** Shows through whatever is in the way: the same dot, drawn small and close to the lens. */
export function dotAhead(b: Batches, eye: Vec, p: Vec, size: number, paint: number, lit: number): void {
  const v = sub(p, eye);
  const k = NEAR / Math.max(NEAR, len(v));
  const s = Math.max(size * k, 0.0085);
  b.get('fx_spark').add(addScaled(eye, v, k), QID, s, s, s, paint, lit);
}

/** A plumb line under a flying machine, and a ring where it would come down. The machine itself hides neither. */
export function drawBelow(b: Batches, d: Below, eye: Vec, time: number): void {
  const h = d.from.y - d.foot.y;
  const paint = d.ok ? 7 : 3;
  const gap = Math.max(0.5, h / 24);
  for (let y = (time * 1.4) % gap; y < h; y += gap) dotAhead(b, eye, v3(d.foot.x, d.from.y - y, d.foot.z), 0.03, paint, 1.3);
  const r = d.r * (1 + 0.05 * Math.sin(time * 7)) * Math.max(1, h / 14);
  for (let i = 0; i < RING; i++) {
    const a = (i / RING) * Math.PI * 2 + time * 0.5;
    dotAhead(b, eye, v3(d.foot.x + Math.cos(a) * r, d.foot.y, d.foot.z + Math.sin(a) * r), 0.06, paint, d.ok ? 2.4 : 1.6);
  }
}
const RING = 20;

/** What friends point at: rings running outwards on the spot and a thread of light above it, in the colour of whoever points. */
export function drawPings(b: Batches, pings: readonly Pinged[], eye: Vec, time: number): void {
  for (const { at, left, paint } of pings) {
    const fade = Math.min(1, left * 5);
    // About the same size on the screen, near or far.
    const k = Math.max(1, len(sub(at, eye)) / 9);
    for (const o of [0, 0.5]) {
      const u = (time * 0.9 + o) % 1;
      const s = (0.18 + u * 0.75) * k;
      b.get('fx_mark').add(v3(at.x, at.y + 0.05, at.z), QID, s, 0.35 * k, s, paint, 2.6 * (1 - u) * fade);
    }
    for (let i = 0; i < 16; i++) {
      const u = (i / 16 + time * 0.22) % 1;
      const s = 0.075 * k * (1 - 0.75 * u) * fade;
      b.get('fx_spark').add(v3(at.x, at.y + (0.15 + u * 4.2) * k, at.z), QID, s, s * 1.6, s, paint, 2.8);
    }
  }
}

/** Where goods will be set down, and the path of a throw. */
export function drawAim(b: Batches, land: Landing | null, arc: readonly Vec[], time: number): void {
  const ring = (p: Vec, r: number, paint: number): void => {
    const s = r * (1 + 0.05 * Math.sin(time * 7));
    b.get('fx_mark').add(p, QID, s, 0.35, s, paint, 1.9);
  };
  if (land) ring(land.foot, land.r * 1.5, land.home ? 3 : 9);
  if (arc.length < 2) return;
  let walked = -((time * 1.6) % 0.42);
  for (let i = 1; i < arc.length; i++) {
    const [p, q] = [arc[i - 1], arc[i]];
    const l = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    while (walked + 0.42 < l) {
      walked += 0.42;
      const u = Math.max(0, walked / l);
      const s = 0.075 * (1 - (0.45 * i) / arc.length);
      if (i > 1) b.get('fx_spark').add(v3(p.x + (q.x - p.x) * u, p.y + (q.y - p.y) * u, p.z + (q.z - p.z) * u), QID, s, s, s, 3, 2);
    }
    walked -= l;
  }
  const end = arc[arc.length - 1];
  ring(v3(end.x, end.y + 0.03, end.z), 0.34, 3);
}
