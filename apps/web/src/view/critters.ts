import type { ItemView } from '@starlight/net';
import { add, cargoDef, qAxis, qMul, rotate, v3, type CritterKind, type Quat, type Vec } from '@starlight/sim';
import type { Batches } from './batches';

interface Gait {
  last: Vec;
  speed: number;
  vy: number;
  phase: number;
  /** How hard the wings beat, 0..1. */
  flap: number;
  /** Seconds until the next peck, and how deep the head is now. */
  peck: number;
  bow: number;
}
const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
/** Paper of each bird, by its number. */
const COATS: Record<CritterKind, readonly number[]> = { hen: [9, 6, 9, 3, 1], duck: [3, 9, 3, 7], pig: [0], turtle: [4, 7, 3, 4, 8, 7] };

/** Hens, ducks, pigs and turtles: legs, wings and heads move with what the body does. */
export class CritterView {
  private readonly gaits = new Map<number, Gait>();

  draw(b: Batches, i: ItemView, held: boolean, dt: number, time: number): void {
    const kind = i.kind as CritterKind;
    const p = i.track.p;
    const r = cargoDef(kind).r;
    let g = this.gaits.get(i.id);
    if (!g) this.gaits.set(i.id, (g = { last: { ...p }, speed: 0, vy: 0, phase: i.id, flap: 0, peck: 2 + (i.id % 5), bow: 0 }));
    if (dt > 0) {
      const k = Math.min(1, dt * 9);
      const far = Math.hypot(p.x - g.last.x, p.z - g.last.z);
      g.speed += (Math.min(9, far / dt) - g.speed) * k;
      g.vy += ((p.y - g.last.y) / dt - g.vy) * k;
      g.last = { ...p };
      g.phase += Math.min(26, g.speed * (kind === 'pig' ? 8 : 13)) * dt;
      const air = Math.abs(g.vy) > 1.1 || (held && Math.abs(g.vy) > 0.6);
      g.flap += ((air ? 1 : g.speed > 2.4 ? 0.55 : 0) - g.flap) * Math.min(1, dt * 12);
      g.peck -= dt;
      if (g.peck < 0) g.peck = 3 + ((i.id * 7 + time) % 5);
      const down = !held && g.speed < 0.25 && g.peck < 0.9 && p.y > 0.3 ? Math.abs(Math.sin(g.peck * 7)) : 0;
      g.bow += (down - g.bow) * Math.min(1, dt * 14);
    }
    const wet = p.y < 0.12 && !held;
    const walk = Math.min(1, g.speed / 1.4);
    const bob = wet ? 0.018 * Math.sin(time * 2.1 + i.id) : Math.abs(Math.sin(g.phase)) * 0.028 * walk;
    const roll = wet ? 0.07 * Math.sin(time * 1.7 + i.id) : Math.sin(g.phase) * (kind === 'pig' ? 0.05 : 0.11) * walk;
    const pitch = g.bow * (kind === 'pig' ? 0.24 : 0.62) - Math.max(-0.4, Math.min(0.4, g.vy * 0.05));
    const q = qMul(i.track.q, qMul(qAxis(X, pitch), qAxis(Z, roll)));
    const at = (o: Vec, spin: Quat = q): Vec => {
      const d = rotate(spin, o);
      return v3(p.x + d.x, p.y + bob + d.y, p.z + d.z);
    };
    if (kind === 'turtle') return this.crawl(b, i, g, held, wet, time);
    const coats = COATS[kind];
    const paint = coats[i.id % coats.length];
    const breath = 1 + 0.014 * Math.sin(time * 2.6 + i.id);
    // The feet stand on the floor, whatever the body does above them.
    b.lay(`c_${kind}`, at(v3(0, kind === 'pig' ? 0.035 : 0.045, 0)), q, 1 / breath, breath, 1 / breath, paint, 0.5);
    if (kind === 'pig') {
      for (const [k, [x, z]] of ([[-0.12, 0.13], [0.12, 0.13], [-0.12, -0.13], [0.12, -0.13]] as const).entries()) {
        const s = Math.sin(g.phase + (k === 0 || k === 3 ? 0 : Math.PI)) * walk;
        b.get('c_hoof').add(at(v3(x, -r + 0.02 + Math.max(0, s) * 0.035, z + s * 0.045), i.track.q), qMul(i.track.q, qAxis(X, -s * 0.5)));
      }
      return;
    }
    for (const x of [-1, 1]) {
      const beat = g.flap * (0.75 + 0.75 * Math.sin(time * 34));
      b.get('c_wing').add(at(v3(x * 0.125, 0.055, -0.01)), qMul(q, qAxis(Z, x * (0.12 + beat))), x, 1, 1, paint, 0.5);
      if (wet) continue;
      const s = Math.sin(g.phase + (x > 0 ? 0 : Math.PI)) * walk;
      const hang = held || g.flap > 0.8 ? 0.02 : 0;
      b.get('c_foot').add(at(v3(x * 0.052, -r - hang + Math.max(0, s) * 0.04, 0.02 + s * 0.06), i.track.q), qMul(i.track.q, qAxis(X, hang ? 0.7 : -s * 0.6)));
    }
  }

  /** Hatchlings row over the sand, one front flipper with the hind one across, and beat both together in the water or in the arms. */
  private crawl(b: Batches, i: ItemView, g: Gait, held: boolean, wet: boolean, time: number): void {
    const p = i.track.p;
    const paint = COATS.turtle[i.id % COATS.turtle.length];
    const swims = held || wet;
    const beat = swims ? time * (held ? 11 : 6) + i.id : g.phase * 1.6;
    const go = swims ? 1 : Math.min(1, g.speed / 0.3);
    const q = qMul(i.track.q, qMul(qAxis(Z, swims ? 0.05 * Math.sin(beat) : 0.13 * go * Math.sin(beat)), qAxis(Y, swims ? 0 : 0.12 * go * Math.sin(beat))));
    const at = (o: Vec): Vec => add(p, rotate(q, o));
    // The shell glows a little, as every paper lantern of this town does.
    b.lay('c_turtle', add(p, v3(0, swims ? 0.012 * Math.sin(time * 2.2 + i.id) : 0.012 * go * Math.abs(Math.sin(beat)), 0)), q, 1, 1, 1, paint, 0.55);
    for (const x of [-1, 1])
      for (const front of [true, false]) {
        const s = Math.sin(beat + (swims ? 0 : (x > 0) === front ? 0 : Math.PI)) * go;
        const turn = qMul(qAxis(Y, x * (front ? 0.15 - 0.5 * s : 0.75 - 0.3 * s)), qAxis(Z, x * (swims ? 0.45 * Math.cos(beat) : 0.18 * Math.max(0, s))));
        const k = front ? 1 : 0.62;
        b.get('c_flipper').add(at(v3(x * 0.1, -0.075, front ? 0.095 : -0.105)), qMul(q, turn), x * k, k, k);
      }
  }

  keep(has: (id: number) => boolean): void {
    for (const id of this.gaits.keys()) if (!has(id)) this.gaits.delete(id);
  }
}
