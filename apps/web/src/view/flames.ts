import { CRATER, FLAMES, qAxis, qMul, qYaw, v3, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Fire } from '../gfx/fire';
import type { Batches } from './batches';
import type { Fx } from './fx';

const X = v3(1, 0, 0);
/** Flames further away than this are only a glint, m. */
const GLINT = 150;

/** The flames still out there: a light in brass rings that bobs in the wind and can be seen from far off. */
export class FlameView {
  private taken = new Set<number>();
  private list: readonly number[] | undefined;

  draw(b: Batches, taken: readonly number[] | undefined, eye: Vec, time: number, night: number, spots: LampSpot[], fire: Fire): void {
    if (taken !== this.list) {
      this.list = taken;
      this.taken = new Set(taken);
    }
    const flame = b.get('fx_flame');
    const spark = b.get('fx_spark');
    for (let i = 0; i < FLAMES.length; i++) {
      if (this.taken.has(i)) continue;
      const f = FLAMES[i];
      const d = Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z);
      if (d > 330) continue;
      const p = v3(f.x, f.y + Math.sin(time * 1.7 + i) * 0.09, f.z);
      if (d < GLINT) {
        // It grows with the distance, or it would be lost against the sky.
        const s = (1.25 + 0.06 * Math.sin(time * 11 + i * 3)) * Math.max(1, d / 55);
        flame.add(p, qMul(qYaw(time * 1.1 + i), qAxis(X, Math.sin(time * 1.3 + i) * 0.14)), s, s * (1 + 0.05 * Math.sin(time * 17 + i)), s, i % 3 ? 3 : 6, 1.5);
        fire.add(v3(p.x, p.y - 0.2 * s, p.z), 0.25 * s, 0.64 * s, { x: 0.05 * Math.sin(time * 1.9 + i), z: 0.05 * Math.cos(time * 1.6 + i) }, i * 5 + 2);
        for (let k = 0; k < (d < 60 ? 4 : 0); k++) {
          const u = (time * 0.5 + k / 4 + i * 0.37) % 1;
          const a = u * 5 + k * 1.9 + i;
          const r = 0.42 * (1 - u * 0.6);
          const g = 0.055 * Math.sin(u * Math.PI);
          spark.add(v3(p.x + Math.cos(a) * r, p.y - 0.25 + u * 1.1, p.z + Math.sin(a) * r), qYaw(0), g, g, g, 3, 2.4);
        }
        if (d < 40) spots.push({ x: p.x, y: p.y, z: p.z, k: 0.8 + 1.6 * night, r: 6, halo: 1.3 });
      } else {
        // Far off it keeps about the same size on the screen.
        const s = 0.4 + (d - GLINT) * 0.0024 + 0.05 * Math.sin(time * 2.3 + i * 1.7);
        spark.add(p, qYaw(0), s, s * 1.5, s, i % 3 ? 3 : 6, 1.5);
      }
    }
  }
}

/** Specks carried by hot air over the crater, so the rising column can be seen before it is felt. */
export function drawColumn(b: Batches, eye: Vec, time: number): void {
  if (Math.hypot(eye.x - CRATER.x, eye.z - CRATER.z) > 170) return;
  const spark = b.get('fx_spark');
  for (let i = 0; i < 96; i++) {
    const u = (time * (0.06 + (i % 7) * 0.004) + i * 0.618) % 1;
    const y = 34 + u * (CRATER.top - 38);
    const r = (0.25 + ((i * 0.37) % 1) * 0.75) * (CRATER.r * 0.7 + (y - 30) * 0.08);
    const a = i * 2.4 + u * 7;
    const s = 0.13 * Math.sin(u * Math.PI);
    spark.add(v3(CRATER.x + Math.cos(a) * r, y, CRATER.z + Math.sin(a) * r), qYaw(0), s, s * 2.2, s, i % 2 ? 6 : 3, 1.8);
  }
}

/** Wind torn off a fast bean: thin streaks under a lantern, dust behind a ball. */
export function trail(fx: Fx, at: Vec, v: Vec, roll: boolean, grounded: boolean, color: number, dt: number): void {
  const s = Math.hypot(v.x, v.y, v.z);
  if (roll) {
    if (grounded && s > 5 && Math.random() < dt * s * 2.2) fx.puff(v3(at.x - v.x * 0.03, at.y - 0.34, at.z - v.z * 0.03), 1, 0.9, 9, 0.09, 0.55);
    return;
  }
  if (Math.random() > dt * (6 + s * 2)) return;
  const side = Math.random() < 0.5 ? -1 : 1;
  const l = Math.hypot(v.x, v.z) || 1;
  fx.add({ model: 'fx_spark', p: v3(at.x + (v.z / l) * 0.6 * side, at.y + 1, at.z - (v.x / l) * 0.6 * side), v: v3(v.x * 0.25, -0.2, v.z * 0.25), size: 0.05, paint: color, lit: 1.8, life: 0.9, drag: 1 });
}
