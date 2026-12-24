import { bellSize, dangle, dropIn, GAP, v3, wind, type Climate, type Part, type Quat, type Vec } from '@starlight/sim';

/** How closely a drawn bell follows the news of how far it has swung, 1/s. */
const FOLLOWS = 17;
/** A stroke throws the clapper at the wall this fast, rad/s, and it keeps this much of its speed. */
const THROWN = 9;
const BOUNCE = 0.3;
/** A bell that sounds shivers this far, radians, so fast, rad/s, and calms down again, 1/s. */
const SHIVER = 0.03;
const SHAKES = 62;
const CALMS = 5;
const STILL = 1e-3;

interface Swing {
  a: number;
  va: number;
  c: number;
  vc: number;
  shiver: number;
}

/**
 * Bells as they are drawn. The rules tell how far a bell has swung, in steps. Its clapper swings by itself, by the same laws and
 * in the same wind, and is thrown against the wall when the bell sounds.
 */
export class BellView {
  private readonly all = new Map<number, Swing>();

  private of(id: number): Swing {
    let s = this.all.get(id);
    if (!s) this.all.set(id, (s = { a: 0, va: 0, c: 0, vc: 0, shiver: 0 }));
    return s;
  }
  /** It sounds, so loud. `hum`: by itself, without its clapper. */
  strike(id: number, k: number, hum: boolean): void {
    const s = this.of(id);
    s.shiver = Math.max(s.shiver, SHIVER * (hum ? 0.35 + k : k));
    if (!hum && Math.abs(s.c - s.a) < GAP * 0.8) s.vc = s.va + (s.vc < s.va ? -1 : 1) * THROWN;
  }
  /** Angles of a bell and of its clapper in the cot, radians. `told`: the latest news. */
  pose(p: Part, told: number, at: Vec, q: Quat, now: number, sky: Climate, dt: number): { a: number; c: number } {
    const s = this.of(p.id);
    const size = bellSize(p.cfg);
    s.va += ((told - s.a) * FOLLOWS * FOLLOWS - 2 * FOLLOWS * s.va) * dt;
    s.a += s.va * dt;
    dangle(s, dropIn(q, v3(0, -9.81, 0)), wind(at.x, at.y, at.z, now, sky).speed, size, now, p.id, dt);
    const off = s.c - s.a;
    if (Math.abs(off) > GAP) {
      const way = Math.sign(off);
      s.c = s.a + way * GAP;
      if ((s.vc - s.va) * way > 0) s.vc = s.va - (s.vc - s.va) * BOUNCE;
    }
    s.shiver = s.shiver < STILL ? 0 : s.shiver * Math.exp(-CALMS * dt);
    return { a: s.a + s.shiver * Math.sin((now * SHAKES) / Math.sqrt(size)), c: s.c };
  }
  /** Forgets bells that are gone. */
  keep(has: (id: number) => boolean): void {
    for (const id of this.all.keys()) if (!has(id)) this.all.delete(id);
  }
}
