import type { ItemView } from '@starlight/net';
import { clamp, dist, QID, v3, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Batches } from './batches';
import type { Fx } from './fx';
import { rod } from './town';

/** The falling star: a burning streak seen from every island, then a hot rock under a column of light. */
export class StarView {
  private last: Vec | null = null;
  private id = 0;

  draw(b: Batches, fx: Fx, i: ItemView, held: boolean, eye: Vec, dt: number, time: number, spots: LampSpot[]): void {
    const p = i.track.p;
    if (this.id !== i.id) {
      this.id = i.id;
      this.last = null;
    }
    const v = this.last && dt > 0 ? dist(p, this.last) / dt : 0;
    const from = this.last ?? p;
    this.last = { ...p };
    const far = dist(eye, p);
    const hot = clamp((i.temp - 60) / 700, 0, 1);
    const falls = v > 14 && v < 200;
    // Far off it is drawn larger, or nobody on the next island would see it come down.
    const s = falls ? Math.max(1.4, far / 24) : 1;
    b.get('c_star').add(p, i.track.q, s, s, s, 0, falls ? 3 : 0.22 + hot * (2 + 0.35 * Math.sin(time * 5)));
    if (far < 90 || falls) spots.push({ x: p.x, y: p.y + 0.3, z: p.z, k: falls ? 5 : 0.3 + hot * 2.6, r: falls ? 40 : 9, halo: falls ? 9 : 1 + hot * 1.6 });
    if (falls) {
      for (let k = 0; k < 7; k++) {
        const u = Math.random();
        const w = s * 0.2;
        fx.add({ model: 'fx_spark', p: v3(from.x + (p.x - from.x) * u + (Math.random() - 0.5) * w, from.y + (p.y - from.y) * u + (Math.random() - 0.5) * w, from.z + (p.z - from.z) * u + (Math.random() - 0.5) * w), v: v3((Math.random() - 0.5) * s, Math.random() * s * 0.6, (Math.random() - 0.5) * s), size: s * (0.1 + Math.random() * 0.16), paint: k % 3 ? 6 : 3, lit: 4, life: 0.7 + Math.random() * 1.1, drag: 1.4 });
      }
      return;
    }
    if (hot > 0.05 && Math.random() < dt * 14 * hot) fx.add({ model: 'fx_spark', p: v3(p.x + (Math.random() - 0.5) * 0.4, p.y + 0.15, p.z + (Math.random() - 0.5) * 0.4), v: v3((Math.random() - 0.5) * 0.7, 1.1 + Math.random(), (Math.random() - 0.5) * 0.7), size: 0.05, paint: Math.random() < 0.5 ? 6 : 3, lit: 4, life: 0.9, g: -0.4 });
    if (p.y > -0.3 && i.temp > 60 && i.temp < 250 && Math.random() < dt * 5) fx.add({ p: v3(p.x, p.y + 0.25, p.z), v: v3(0.1, 0.6, 0.05), size: 0.07, grow: 0.25, paint: 9, life: 1.3, drag: 0.6 });
    if (held || v > 1.5) return;
    // A thread of light stands over it, thinner towards the top, and wide enough to be found from the next island.
    const paint = hot > 0.3 ? 3 : 7;
    const wide = 0.02 + far * 0.0011;
    const steps = [0.3, 9, 20, 33, 48, 64];
    for (let k = 0; k + 1 < steps.length; k++) rod(b, v3(p.x, p.y + steps[k], p.z), v3(p.x, p.y + steps[k + 1], p.z), wide * (1 - k * 0.17), paint, (1.9 + 0.3 * Math.sin(time * 4 - k)) * (1 - k * 0.15));
    const spark = b.get('fx_spark');
    for (let k = 0; k < 26; k++) {
      const u = (k / 26 + time * 0.045) % 1;
      const a = u * 16 + k * 2.4;
      const r = 0.55 * (1 - u) + 0.1;
      const g = (0.07 + far * 0.0028) * (1 - u * 0.85);
      spark.add(v3(p.x + Math.cos(a) * r, p.y + 0.3 + u * u * 46, p.z + Math.sin(a) * r), QID, g, g * 1.6, g, hot > 0.3 ? (k % 3 ? 3 : 6) : k % 3 ? 7 : 9, 2.4 * (1 - u));
    }
  }
}
