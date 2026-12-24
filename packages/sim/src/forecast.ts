import { hasFoundation, localRot, type Construct, type Part } from './construct';
import { CELL, DIRS } from './grid';
import { rotate, type Vec } from './math';
import { isRigging, isWheel, kgOf, partDef, volOf, WHEEL_RADIUS } from './parts';

const G = 9.81;
/** Push of one driven wheel at low speed, N. */
const SHOVE = 170 / WHEEL_RADIUS;
/** Tyres on the ground. */
const GRIP = 1;
/** Steepest stretch of the road up to Đồi Gió: metres up for each metre on. */
export const HILL = 0.46;
/** A boat whose weight lies this far from the middle of its floats, as a share of half its size, has one side under water. */
const LEAN = 0.25;
/** Goods stand this much higher than the middle of the frame, metres. */
const PILE = 0.5;

export type Side = 'front' | 'back' | 'left' | 'right';

/** What a machine without a foundation will do once it is let go, worked out from its parts alone. */
export interface Forecast {
  kg: number;
  driver: boolean;
  /** Wheels that stand on the ground, those with a motor, and working parts nobody steers. */
  wheels: number;
  driven: number;
  loose: number;
  /** Energy on board, Wh, and minutes at full throttle. */
  wh: number;
  minutes: number;
  /** Share of the power it asks for at full throttle that it can get, 0..1. */
  served: number;
  /** The side it falls to on its wheels, or leans to on its floats. */
  tips: Side | null;
  /** The driver looks across the way the machine moves, so the keys for forward do nothing. */
  sideways: boolean;
  /** Part of the frame hangs lower than the wheels. */
  drags: boolean;
  /** Steepest slope it can climb, degrees. */
  climb: number;
  /** Load it can take up to Đồi Gió, kg. */
  carry: number;
  /** Load until the water reaches the top of its floats, kg; undefined when it is no boat. */
  floats?: number;
  /** Load it can lift into the air, kg; undefined when nothing lifts. */
  lifts?: number;
  /** Lifting fans without a gyro turn the machine over. */
  tumbles: boolean;
}

/** How far a point is inside the polygon round some points, and which edge it is nearest to. Negative outside. */
function inside(pts: readonly { x: number; z: number }[], c: { x: number; z: number }): { d: number; n: { x: number; z: number } } {
  const s = [...pts].sort((a, b) => a.x - b.x || a.z - b.z);
  const turn = (o: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }): number => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const half = (l: typeof s): typeof s => {
    const h: typeof s = [];
    for (const p of l) {
      while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  const hull = [...half(s), ...half([...s].reverse())];
  let best = { d: Infinity, n: { x: 1, z: 0 } };
  hull.forEach((a, i) => {
    const b = hull[(i + 1) % hull.length];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    // Outward normal of a hull that runs counter-clockwise in x, z.
    const n = { x: (b.z - a.z) / l, z: -(b.x - a.x) / l };
    const d = -((c.x - a.x) * n.x + (c.z - a.z) * n.z);
    if (d < best.d) best = { d, n };
  });
  return best;
}

export function forecast(con: Pick<Construct, 'parts' | 'wires'>): Forecast | null {
  const { parts, wires } = con;
  if (hasFoundation(con as Construct)) return null;
  let kg = 0;
  let water = 0;
  const hull = parts.filter((p) => p.kind === 'float');
  const rim = hull.length ? Math.max(...hull.map((p) => p.y)) : Infinity;
  const c = { x: 0, y: 0, z: 0 };
  for (const p of parts) {
    const own = kgOf(p);
    kg += own;
    if (p.y <= rim) water += volOf(p) * 1025;
    c.x += p.x * CELL * own;
    c.y += p.y * CELL * own;
    c.z += p.z * CELL * own;
  }
  for (const k of ['x', 'y', 'z'] as const) c[k] /= kg || 1;
  const wired = new Set(wires.map((w) => w.b));
  const driver = parts.find((p) => p.kind === 'seat' || p.kind === 'autopilot');
  const f: Vec = driver ? rotate(localRot(driver), { x: 0, y: 0, z: 1 }) : { x: 0, y: 0, z: 1 };
  const upright = parts.filter((p) => isWheel(p.kind) && p.dir !== 2 && p.dir !== 3);
  const low = Math.min(...upright.map((p) => p.y));
  const stand = upright.filter((p) => p.y === low);
  const driven = stand.filter((p) => p.kind === 'motor');
  const up = parts.filter((p) => p.kind === 'fan' && DIRS[p.dir].y > 0.5);
  const props = parts.filter((p) => p.kind === 'prop');
  const loose = parts.filter((p) => (p.kind === 'motor' || p.kind === 'fan' || p.kind === 'prop' || isRigging(p.kind)) && !wired.has(p.id)).length;

  // A wheel pushes across its axle, a propeller and a fan along their own axis.
  const ahead = parts.filter((p) => (p.kind === 'motor' || p.kind === 'prop' || p.kind === 'fan') && Math.abs(DIRS[p.dir].y) < 0.5);
  const sideways = !!driver && ahead.length > 0 && ahead.every((p) => {
    const n = DIRS[p.dir];
    return Math.abs(p.kind === 'motor' ? n.x * f.z - n.z * f.x : n.x * f.x + n.z * f.z) < 0.5;
  });
  let wh = 0;
  let supply = 0;
  for (const p of parts) {
    const d = partDef(p.kind);
    if (p.kind === 'generator') supply += (p.wh ?? 0) > 0 ? 2500 : 0;
    else if (d.store) supply += (p.wh ?? 0) > 0 ? d.supply! : 0;
    if (d.store || p.kind === 'generator') wh += p.wh ?? 0;
  }
  const work = parts.filter((p) => p.kind === 'motor' || p.kind === 'fan' || p.kind === 'prop');
  const need = work.reduce((n, p) => n + partDef(p.kind).use!, 0);
  const served = need ? Math.min(1, supply / need) : 1;

  const side = (n: { x: number; z: number }): Side => {
    const on = n.x * f.x + n.z * f.z;
    // Right of the way it faces: forward turned about the upright axis.
    const over = n.x * -f.z + n.z * f.x;
    return Math.abs(on) >= Math.abs(over) ? (on > 0 ? 'front' : 'back') : over > 0 ? 'right' : 'left';
  };
  let tips: Side | null = null;
  if (stand.length) {
    const pts = stand.map((p) => ({ x: p.x * CELL, z: p.z * CELL }));
    const flat = stand.length < 3 || pts.every((q) => Math.abs((pts[1].x - pts[0].x) * (q.z - pts[0].z) - (pts[1].z - pts[0].z) * (q.x - pts[0].x)) < 1e-6) && Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z) > 0;
    const { d, n } = flat ? { d: -1, n: { x: c.x - pts[0].x, z: c.z - pts[0].z } } : inside(pts, c);
    if (d < 0.04) tips = side(n);
  } else if (hull.length) {
    // Floats push up evenly: whatever sits off their middle leans the boat, most of all across its narrow side.
    const n = { x: 0, z: 0 };
    for (const k of ['x', 'z'] as const) {
      const at = hull.map((p) => p[k] * CELL);
      const half = (Math.max(...at) - Math.min(...at) + CELL) / 2;
      n[k] = (c[k] - at.reduce((a, b) => a + b, 0) / at.length) / half;
    }
    if (Math.hypot(n.x, n.z) > LEAN) tips = side(n);
  }
  const drags = stand.length > 0 && parts.some((p) => !isWheel(p.kind) && p.y < low);

  // On a slope the weight leans on the lower wheels; those that carry little slip, however strong their motors are.
  const along = (p: { x: number; z: number }): number => (p.x * f.x + p.z * f.z) * CELL;
  const spots = stand.map(along);
  const mean = spots.reduce((a, b) => a + b, 0) / (spots.length || 1);
  const wide = spots.reduce((a, b) => a + (b - mean) ** 2, 0);
  const climbs = (rise: number, load: number): boolean => {
    const m = kg + load;
    const flat = Math.cos(Math.atan(rise));
    const tall = (c.y * kg + (c.y + PILE) * load) / m - (low * CELL - WHEEL_RADIUS);
    const mid = ((c.x * f.x + c.z * f.z) * kg + mean * load) / m - rise * tall;
    let push = 0;
    stand.forEach((p, i) => {
      const n = m * G * flat * Math.max(0, 1 / stand.length + (wide > 1e-6 ? ((mid - mean) * (spots[i] - mean)) / wide : 0));
      if (p.kind === 'motor') push += Math.min(SHOVE * served, GRIP * n);
    });
    return push > m * G * Math.sin(Math.atan(rise)) * 1.08;
  };
  const most = (ok: (v: number) => boolean, top: number): number => {
    if (!ok(0)) return 0;
    let [a, b] = [0, top];
    for (let i = 0; i < 12; i++) ok((a + b) / 2) ? (a = (a + b) / 2) : (b = (a + b) / 2);
    return a;
  };
  const able = !!driven.length && !tips && !drags && !sideways;
  const climb = able ? most((r) => climbs(r, 0), 1.2) : 0;
  const carry = able ? most((l) => climbs(HILL, l), 1500) : 0;

  let hold = 0;
  for (const p of parts) hold += p.kind === 'balloon' ? 46.4 : p.kind === 'hydro' ? 50.5 : 0;
  hold += (up.length * 125 * Math.pow(served, 2 / 3)) / G;
  const boat = props.length > 0 || hull.length > 0;
  return {
    kg, driver: !!driver, wheels: stand.length, driven: driven.length, loose, wh, served, tips, sideways, drags, carry,
    minutes: need ? (wh / (need * served || 1)) * 60 : 0,
    climb: (Math.atan(climb) * 180) / Math.PI,
    floats: boat ? water - kg : undefined,
    lifts: hold > 0 ? hold - kg : undefined,
    tumbles: up.length > 0 && !parts.some((p) => p.kind === 'gyro'),
  };
}
/** Whether there is enough of a machine to say anything about. */
export const isMachine = (parts: readonly Part[]): boolean => parts.some((p) => isWheel(p.kind) || p.kind === 'fan' || p.kind === 'prop' || p.kind === 'float' || isRigging(p.kind) || p.kind === 'balloon' || p.kind === 'hydro' || p.kind === 'seat' || p.kind === 'autopilot');
