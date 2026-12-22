import { QID, v3, type Vec } from '@starlight/sim';
import type { Batches } from './batches';

interface Bit {
  model: 'fx_puff' | 'fx_spark' | 'fx_bubble';
  p: Vec;
  v: Vec;
  life: number;
  max: number;
  size: number;
  grow: number;
  paint: number;
  lit: number;
  g: number;
  drag: number;
}

/** Small solid puffs and sparks; stylised, cheap and lit by the same lights as everything else. */
export class Fx {
  private bits: Bit[] = [];
  /** Short flashes for the point lights. */
  readonly flashes: { p: Vec; k: number }[] = [];

  add(o: Partial<Bit> & { p: Vec; v: Vec }): void {
    if (this.bits.length > 1400) this.bits.shift();
    const life = o.life ?? 0.8;
    this.bits.push({ model: 'fx_puff', size: 0.12, grow: 0, paint: 9, lit: 1, g: 0, drag: 1.5, max: life, ...o, life });
  }
  puff(at: Vec, n: number, speed: number, paint = 9, size = 0.14, life = 0.7): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const r = 0.4 + Math.random() * 0.6;
      this.add({ p: v3(at.x, at.y, at.z), v: v3(Math.cos(a) * speed * r, speed * (0.2 + Math.random() * 0.6), Math.sin(a) * speed * r), size: size * (0.6 + Math.random() * 0.8), grow: 0.25, paint, life: life * (0.6 + Math.random() * 0.7), drag: 3 });
    }
  }
  sparks(at: Vec, n: number, speed: number, paint: number, life = 0.8, g = 6): void {
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * 6.28;
      const r = Math.sqrt(1 - u * u) * speed * (0.75 + Math.random() * 0.35);
      this.add({ model: 'fx_spark', p: v3(at.x, at.y, at.z), v: v3(Math.cos(a) * r, u * speed, Math.sin(a) * r), size: 0.055 + speed * 0.006, grow: 0, paint, lit: 4, life: life * (0.7 + Math.random() * 0.5), g, drag: 1.2 });
    }
  }
  /** A rising shell that bursts. */
  shell(at: Vec, dir: Vec, paint: number, bang: (p: Vec) => void): void {
    const up = 17 + Math.random() * 4;
    this.shells.push({ p: v3(at.x + dir.x * 0.4, at.y + dir.y * 0.4, at.z + dir.z * 0.4), v: v3(dir.x * up + Math.random() - 0.5, dir.y * up, dir.z * up + Math.random() - 0.5), t: 1.15 + Math.random() * 0.3, paint, bang });
  }
  private shells: { p: Vec; v: Vec; t: number; paint: number; bang: (p: Vec) => void }[] = [];

  step(dt: number, b: Batches): void {
    for (const s of this.shells) {
      s.t -= dt;
      s.v.y -= 9 * dt;
      s.p.x += s.v.x * dt;
      s.p.y += s.v.y * dt;
      s.p.z += s.v.z * dt;
      this.add({ model: 'fx_spark', p: { ...s.p }, v: v3((Math.random() - 0.5) * 0.6, -0.5, (Math.random() - 0.5) * 0.6), size: 0.12, paint: 3, lit: 3, life: 0.45 });
      if (s.t <= 0) {
        this.sparks(s.p, 110, 10.5, s.paint, 1.5, 4.5);
        this.sparks(s.p, 26, 4.5, 3, 1.1, 4);
        this.flashes.push({ p: { ...s.p }, k: 3 });
        s.bang(s.p);
      }
    }
    this.shells = this.shells.filter((s) => s.t > 0);
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].k -= dt * 5;
      if (this.flashes[i].k <= 0) this.flashes.splice(i, 1);
    }
    let n = 0;
    for (const x of this.bits) {
      x.life -= dt;
      if (x.life <= 0) continue;
      this.bits[n++] = x;
      const d = Math.exp(-x.drag * dt);
      x.v.x *= d;
      x.v.y = x.v.y * d - x.g * dt;
      x.v.z *= d;
      x.p.x += x.v.x * dt;
      x.p.y += x.v.y * dt;
      x.p.z += x.v.z * dt;
      const k = x.life / x.max;
      const s = (x.size + x.grow * (1 - k)) * Math.min(1, k * 2.2);
      b.get(x.model).add(x.p, QID, s, s, s, x.paint, x.lit * (x.model === 'fx_spark' ? Math.min(1, k * 1.6) : 1));
    }
    this.bits.length = n;
  }
}
