import { addScaled, BUILDINGS, findOf, qAxis, qMul, qYaw, SNAPS, v3, type Building, type Snap, type TownState, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Batches } from './batches';
import type { Fx } from './fx';

/** The wall of pictures in the night market: one place for each thing worth a picture, filled once the town has it. */
const WALL = BUILDINGS.find((b) => b.kind === 'photowall')!;
/** From the left, the upper row first. */
const ORDER: readonly Snap[] = ['sunset', 'moon', 'lava', 'town', 'gull', 'pals', 'folk', 'pet', 'turtle', 'clown', 'jelly', 'koi'];
const SIZE = 0.62;
const COLS = 6;
const STEP = 1.13;
const Z = v3(0, 0, 1);
const [C, S] = [Math.cos(WALL.yaw), Math.sin(WALL.yaw)];
/** A point of the wall: to the right, up, and out of it. */
const at = (x: number, y: number, z: number): Vec => v3(WALL.x + C * x + S * z, WALL.y + y, WALL.z - S * x + C * z);
const place = (i: number): { x: number; y: number } => ({ x: ((i % COLS) - (COLS - 1) / 2) * STEP, y: i < COLS ? 2.1 : 1.06 });
/** Colour of what is painted in a picture. */
const PAINT: Partial<Record<Snap, number>> = { clown: 6, koi: 6, jelly: 8 };

export const SNAPS_ALL = Object.keys(SNAPS).length;
export const snapsOf = (t: TownState): number => ORDER.filter((k) => t.found.includes(`snap_${k}`)).length;

/** How far from the wall its labels can still be read, metres. */
const READ = 7;
/** The point of the front that somebody at `me` looks at, from further off than hands reach. */
export function wallSeen(o: Vec, d: Vec, me: Vec): { t: 'building'; d: number; at: Vec; b: Building } | null {
  const front = WALL.half![2];
  const out = (p: Vec): number => S * (p.x - WALL.x) + C * (p.z - WALL.z);
  const into = S * d.x + C * d.z;
  if (into > -0.05 || out(me) < front) return null;
  const t = (front - out(o)) / into;
  const p = addScaled(o, d, t);
  const x = C * (p.x - WALL.x) - S * (p.z - WALL.z);
  if (t < 0 || Math.abs(x) > WALL.half![0] || p.y < WALL.y + 0.5 || p.y > WALL.y + 2.75 || Math.hypot(p.x - me.x, p.z - me.z) > READ) return null;
  return { t: 'building', d: t, at: p, b: WALL };
}

/** What the label says about the picture nearest to a point on the wall. The back has nothing to read. */
export function wallTip(t: TownState | undefined, p: Vec): { title: string; lines: string[] } {
  const [dx, dz] = [p.x - WALL.x, p.z - WALL.z];
  const x = C * dx - S * dz;
  const title = `Tường ảnh ${t ? snapsOf(t) : 0}/${SNAPS_ALL}`;
  if (S * dx + C * dz < 0) return { title, lines: ['Ảnh treo ở mặt bên kia.'] };
  const col = Math.min(COLS - 1, Math.max(0, Math.round(x / STEP + (COLS - 1) / 2)));
  const k = ORDER[(p.y - WALL.y > 1.58 ? 0 : COLS) + col];
  const id = `snap_${k}`;
  const f = findOf(id)!;
  const by = t?.taken[id];
  return { title, lines: t?.found.includes(id) ? [`${f.name}${by ? `, ${by} chụp` : ''}.`] : ['Khung này còn trống.', f.hint] };
}

export class WallView {
  /** How far each picture is up, 0..1; unset until the wall has been seen once. */
  private readonly up: (number | undefined)[] = [];

  draw(b: Batches, fx: Fx, t: TownState | undefined, eye: Vec, dt: number, time: number, night: number, spots: LampSpot[]): void {
    const far = Math.hypot(eye.x - WALL.x, eye.z - WALL.z);
    for (const x of [-2.3, 0, 2.3]) {
      const p = at(x, 2.7, 0.75);
      spots.push({ x: p.x, y: p.y, z: p.z, k: 0.75, c: [1, 0.72, 0.4], r: 5.5, halo: 0.22 * night });
    }
    if (far > 62 || !t) return;
    ORDER.forEach((k, i) => {
      const have = t.found.includes(`snap_${k}`);
      const was = this.up[i];
      let u = was ?? Number(have);
      if (have && u < 1) u = Math.min(1, u + dt * 1.6);
      if (!have) u = 0;
      const { x, y } = place(i);
      if (was === 0 && u > 0) {
        const p = at(x, y, 0.5);
        fx.puff(p, 10, 0.5, 9, 0.07, 0.6);
      }
      this.up[i] = u;
      // Pegged at the top, so it swings about its upper edge; a new one drops in and settles.
      const settle = u > 0 && u < 1 ? Math.sin(u * 16) * 0.35 * (1 - u) : 0;
      const a = 0.05 * Math.sin(i * 2.7) + 0.012 * Math.sin(time * 0.9 + i * 1.9) + settle;
      const hang = 0.36;
      const c = at(x + Math.sin(a) * hang, y + hang - Math.cos(a) * hang, 0.3);
      const s = SIZE * (u > 0 && u < 1 ? 0.7 + 0.3 * Math.min(1, u * 3) : 1);
      b.get(have ? `q_${k}` : 'q_none').add(c, qMul(qYaw(WALL.yaw), qAxis(Z, a)), s, s, s, PAINT[k] ?? 0, 1);
      const peg = at(x, y + 0.36, 0.13);
      b.get('fx_spark').add(peg, qYaw(0), 0.05, 0.075, 0.05, 1, 0.15);
    });
  }
}
