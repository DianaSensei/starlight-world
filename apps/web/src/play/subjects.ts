import type { Mirror } from '@starlight/net';
import { BUILDINGS, clamp, CRATER, cross, hourAt, isCritter, ISLANDS, norm, sizeOf, sub, v3, type ResourceNode, type Snap, type Terrain, type Vec } from '@starlight/sim';
import { FOLK } from '../view/residents';
import { pick } from './pick';

export interface Shot {
  m: Mirror;
  terrain: Terrain;
  nodes: readonly ResourceNode[];
  /** Copies of a model that are drawn right now. */
  drawn: (model: string) => (Vec & { k: number })[];
  eye: Vec;
  dir: Vec;
  /** Half of the picture's height and width, as slopes. */
  tall: number;
  wide: number;
  /** The bean that holds the camera is in the picture as well. */
  self: boolean;
  /** Towards the sun or the moon, and how dark the night is. */
  light: Vec;
  night: number;
}
/** A subject fills at least this share of half the height. */
const BIG = 0.13;
const HOUSES = BUILDINGS.filter((b) => b.half && Math.hypot(b.x - ISLANDS[1].x, b.z - ISLANDS[1].z) < ISLANDS[1].r);

export interface Seen {
  /** Everything in the picture that the town would like to have a picture of. */
  of: Snap[];
  /** The players in it, by number. */
  who: number[];
}
export function subjects(s: Shot): Seen {
  const right = norm(cross(s.dir, v3(0, 1, 0)));
  const up = cross(right, s.dir);
  /** Where a point lies in the picture, -1..1 both ways, or nothing when it is outside. */
  const at = (p: Vec, edge = 0.98): { d: number; z: number } | null => {
    const r = sub(p, s.eye);
    const z = r.x * s.dir.x + r.y * s.dir.y + r.z * s.dir.z;
    if (z < 0.2) return null;
    const x = (r.x * right.x + r.y * right.y + r.z * right.z) / (z * s.wide);
    const y = (r.x * up.x + r.y * up.y + r.z * up.z) / (z * s.tall);
    return Math.abs(x) < edge && Math.abs(y) < edge ? { d: Math.hypot(r.x, r.y, r.z), z } : null;
  };
  const open = (p: Vec, d: number, short: number): boolean => !pick(s.m, s.terrain, s.nodes, s.eye, norm(sub(p, s.eye)), { max: Math.max(0.1, d - short), things: true, water: false });
  /** Whole, big enough and with nothing in front of it. */
  const good = (p: Vec, r: number, big = BIG): boolean => {
    const f = at(p);
    return !!f && r / (f.z * s.tall) > big && open(p, f.d, r + 0.35);
  };
  const { m } = s;
  const me = m.players.get(m.you);
  const h = hourAt(m.shown);
  const far = norm(s.light);
  const sun = v3(s.eye.x + far.x * 400, s.eye.y + far.y * 400, s.eye.z + far.z * 400);
  const out: Snap[] = [];
  const see = (k: Snap, ok: () => boolean): void => void (ok() && out.push(k));
  const who = [...m.players.values()].filter((p) => (p === me ? s.self && at(p.track.p) : good(p.track.p, 0.45, 0.1))).map((p) => p.id);
  see('pals', () => who.length > 1);
  see('folk', () => FOLK.some((p) => good(v3(p.x, p.y + 0.62, p.z), 0.5, 0.2)));
  see('pet', () => [...m.items.values()].some((i) => !i.boxed && isCritter(i.kind) && good(i.track.p, sizeOf(i), 0.16)));
  see('gull', () => s.drawn('fx_gull').some((p) => good(p, 0.7 * p.k, 0.09)));
  see('turtle', () => s.drawn('r_turtle').some((p) => good(p, 0.6 * p.k)));
  see('clown', () => s.drawn('r_clown').some((p) => good(p, 0.16 * p.k, 0.07)));
  see('jelly', () => s.drawn('r_jelly').some((p) => good(p, 0.5)));
  see('koi', () => s.drawn('r_koi').some((p) => good(p, 0.45 * p.k)));
  see('sunset', () => s.night < 0.5 && ((h > 5.7 && h < 7.2) || (h > 16.8 && h < 18.4)) && m.sky.cloud < 0.85 && !!at(sun, 0.9) && open(sun, 400, 0));
  see('moon', () => s.night > 0.5 && m.sky.cloud < 0.85 && s.tall < 0.24 && !!at(sun, 0.7) && open(sun, 400, 0));
  see('lava', () => {
    const top = v3(CRATER.x, s.terrain.at(CRATER.x + CRATER.r, CRATER.z), CRATER.z);
    const f = s.night > 0.4 && at(top, 0.85);
    return !!f && CRATER.r / (f.z * s.tall) > 0.1 && open(v3(top.x, top.y + 5, top.z), f.d, 25);
  });
  see('town', () => s.eye.y > 23 && HOUSES.filter((b) => at(v3(b.x, b.y + 1, b.z))).length > HOUSES.length * 0.85 && ISLANDS[1].r / (Math.hypot(ISLANDS[1].x - s.eye.x, ISLANDS[1].z - s.eye.z) * s.tall) > 0.3);
  return { of: out, who };
}
export const slope = (fov: number): number => Math.tan(clamp(fov, 0.05, 2) / 2);
