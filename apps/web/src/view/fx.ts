import { qAxis, QID, qMul, qYaw, rotate, v3, type Vec } from '@starlight/sim';
import { PAINT_RGB } from '../gfx/kit';
import type { Smoke } from '../gfx/smoke';
import type { Batches } from './batches';

const X = v3(1, 0, 0);

const SPRAY = [1.25, 1.27, 1.3] as const;
const FLOUR = [1.62, 1.6, 1.54] as const;

interface Bit {
  model: 'fx_puff' | 'fx_spark' | 'fx_bubble' | 'fx_petal' | 'fx_egg' | 'fx_jar' | 'c_snow';
  p: Vec;
  v: Vec;
  life: number;
  max: number;
  size: number;
  grow: number;
  paint: number;
  /** Brightness; a puff at 0 is spray or mist, and flour below that. */
  lit: number;
  g: number;
  drag: number;
  id: number;
}

/** Dust and steam as soft clouds, sparks and paper scraps as small models. */
export class Fx {
  private bits: Bit[] = [];
  private no = 0;
  /** Short flashes for the point lights. */
  readonly flashes: { p: Vec; k: number }[] = [];

  add(o: Partial<Bit> & { p: Vec; v: Vec }): void {
    if (this.bits.length > 2200) this.bits.shift();
    const life = o.life ?? 0.8;
    this.bits.push({ model: 'fx_puff', size: 0.12, grow: 0, paint: 9, lit: 1, g: 0, drag: 1.5, max: life, id: (this.no = (this.no + 1) % 997), ...o, life });
  }
  puff(at: Vec, n: number, speed: number, paint = 9, size = 0.14, life = 0.7, lit = 1): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const r = 0.4 + Math.random() * 0.6;
      this.add({ p: v3(at.x, at.y, at.z), v: v3(Math.cos(a) * speed * r, speed * (0.2 + Math.random() * 0.6), Math.sin(a) * speed * r), size: size * (0.6 + Math.random() * 0.8), grow: 0.25, paint, lit, life: life * (0.6 + Math.random() * 0.7), drag: 3 });
    }
  }
  sparks(at: Vec, n: number, speed: number, paint: number, life = 0.8, g = 6, size = 0.055 + speed * 0.006): void {
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * 6.28;
      const r = Math.sqrt(1 - u * u) * speed * (0.75 + Math.random() * 0.35);
      this.add({ model: 'fx_spark', p: v3(at.x, at.y, at.z), v: v3(Math.cos(a) * r, u * speed, Math.sin(a) * r), size, grow: 0, paint, lit: 4, life: life * (0.7 + Math.random() * 0.5), g, drag: 1.2 });
    }
  }
  /** A ring of dots that runs outwards, level with the ground. */
  wave(at: Vec, n: number, speed: number, paint: number, size: number): void {
    for (let i = 0; i < n; i++) {
      const [x, z] = [Math.cos((i / n) * 6.283), Math.sin((i / n) * 6.283)];
      this.add({ model: 'fx_spark', p: v3(at.x + x * 0.25, at.y - 0.3, at.z + z * 0.25), v: v3(x * speed, 0, z * speed), size, paint, lit: 2.6, life: 0.6, drag: 1.6 });
    }
  }
  /** Paper scraps thrown up, which then flutter down. */
  confetti(at: Vec, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const r = 1 + Math.random() * 4.5;
      this.add({ model: 'fx_petal', p: v3(at.x + Math.cos(a) * 0.4, at.y, at.z + Math.sin(a) * 0.4), v: v3(Math.cos(a) * r, 5 + Math.random() * 6, Math.sin(a) * r), size: 1.1 + Math.random() * 0.9, paint: 1 + Math.floor(Math.random() * 8), life: 2.6 + Math.random() * 1.6, g: 3.4, drag: 1.7 });
    }
  }
  /** A rising shell that bursts. */
  shell(at: Vec, dir: Vec, paint: number, bang: (p: Vec) => void, show = false): void {
    const up = (show ? 24 : 17) + Math.random() * 4;
    this.shells.push({ p: v3(at.x + dir.x * 0.4, at.y + dir.y * 0.4, at.z + dir.z * 0.4), v: v3(dir.x * up + Math.random() - 0.5, dir.y * up, dir.z * up + Math.random() - 0.5), t: (show ? 1.5 : 1.15) + Math.random() * 0.3, paint, show, bang });
  }
  private shells: { p: Vec; v: Vec; t: number; paint: number; show: boolean; bang: (p: Vec) => void }[] = [];
  /** A large burst for the evening show: a flower with a heart, a tilted ring, or a willow that hangs in the air. */
  private bloom(at: Vec, paint: number): void {
    const kind = Math.floor(Math.random() * 3);
    const other = 1 + ((paint + 2) % 8);
    if (kind === 1) {
      const q = qMul(qYaw(Math.random() * 6.28), qAxis(X, Math.random() * 1.2));
      for (let i = 0; i < 90; i++) {
        const a = (i / 90) * Math.PI * 2;
        const v = rotate(q, v3(Math.cos(a) * 19, 0, Math.sin(a) * 19));
        this.add({ model: 'fx_spark', p: { ...at }, v, size: 0.34, paint, lit: 5, life: 1.7 + Math.random() * 0.3, g: 2.4, drag: 1.5 });
      }
      this.sparks(at, 60, 9, other, 1.4, 2.4, 0.3);
    } else if (kind === 2) this.sparks(at, 190, 17, 3, 3, 3.4, 0.27);
    else {
      this.sparks(at, 170, 24, paint, 1.9, 3, 0.36);
      this.sparks(at, 70, 12, other, 1.6, 3, 0.3);
    }
  }

  step(dt: number, b: Batches, soft: Smoke): void {
    for (const s of this.shells) {
      s.t -= dt;
      s.v.y -= 9 * dt;
      s.p.x += s.v.x * dt;
      s.p.y += s.v.y * dt;
      s.p.z += s.v.z * dt;
      this.add({ model: 'fx_spark', p: { ...s.p }, v: v3((Math.random() - 0.5) * 0.6, -0.5, (Math.random() - 0.5) * 0.6), size: s.show ? 0.2 : 0.12, paint: 3, lit: 3, life: 0.45 });
      if (s.t <= 0) {
        if (s.show) this.bloom(s.p, s.paint);
        else {
          this.sparks(s.p, 110, 10.5, s.paint, 1.5, 4.5);
          this.sparks(s.p, 26, 4.5, 3, 1.1, 4);
        }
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
      if (x.model === 'fx_puff' && x.lit <= 1) {
        const c = PAINT_RGB[x.paint] ?? PAINT_RGB[9];
        // Never quite white or black, so that light and shade still show on it; spray lets the light through.
        soft.add(x.p, s * 2.3, x.lit < 0 ? FLOUR : x.lit === 0 ? SPRAY : [0.08 + c[0] * 0.78, 0.08 + c[1] * 0.78, 0.08 + c[2] * 0.78], 0.72 * Math.min(1, k * 1.7), x.id);
        continue;
      }
      const q = x.model === 'fx_petal' ? qMul(qYaw(x.life * 5 + x.max * 40), qAxis(X, x.life * 9 + x.max * 70)) : QID;
      b.get(x.model).add(x.p, q, s, s, s, x.paint, x.lit * (x.model === 'fx_spark' ? Math.min(1, k * 1.6) : 1));
    }
    this.bits.length = n;
  }
}
