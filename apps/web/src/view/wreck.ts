import type { Mirror } from '@starlight/net';
import { BELL, noise2, onWreck, qAxis, qConj, qMul, QID, qYaw, rotate, v3, wind, WRECK, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Ripples } from '../gfx/ripple';
import { gull } from './ambient';
import type { Batches } from './batches';
import type { Fx } from './fx';

const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);
/** Lanterns of the lost load, in the frame of the boat. Two still have air in them and bump against the deck. */
const LAMPS: readonly { x: number; y: number; z: number; paint: number; s: number; up?: boolean }[] = [
  { x: 0.55, y: 0.36, z: 0.9, paint: 1, s: 1 }, { x: -0.65, y: 0.36, z: 1.35, paint: 3, s: 0.85 }, { x: 0.35, y: 0.36, z: -0.9, paint: 6, s: 0.9 },
  { x: -0.7, y: 1.72, z: -2.9, paint: 1, s: 1, up: true }, { x: 0.45, y: 1.7, z: 3.0, paint: 3, s: 1.05, up: true }, { x: -0.4, y: 2.25, z: 4.3, paint: 6, s: 0.8 },
  { x: 2.9, y: 0.15, z: 0.4, paint: 1, s: 0.95 }, { x: 3.7, y: 0.05, z: -1.1, paint: 6, s: 0.8 },
];
const TINT: Record<number, [number, number, number]> = { 1: [1, 0.36, 0.22], 3: [1, 0.72, 0.3], 6: [1, 0.5, 0.2] };

/** The sunken boat, its bell, and what shows where today's chest lies. */
export class WreckView {
  /** How hard the bell still swings, and since when. */
  private swing = 0;
  private rung = 0;

  still(b: Batches): void {
    b.get('w_wreck').add(WRECK.at, WRECK.q, 1);
    b.get('w_mast').add(WRECK.at, WRECK.q, 1);
  }
  ring(time: number): void {
    this.swing = 1;
    this.rung = time;
  }

  draw(b: Batches, fx: Fx, m: Mirror, eye: Vec, time: number, dt: number, night: number, calm: boolean, spots: LampSpot[], wake: Ripples | null): void {
    const top = onWreck(0, WRECK.mast - 0.1, 1.1);
    const air = wind(top.x, 3, top.z, m.shown, m.sky);
    b.get('w_rag').add(v3(top.x, top.y - 3.5 * 1.35, top.z), qYaw(Math.atan2(-air.z, air.x)), 1.35);
    if (Math.hypot(WRECK.at.x - eye.x, WRECK.at.z - eye.z) < (eye.y < 0.3 ? 56 : 34)) this.aboard(b, time, dt, night, spots);
    for (const i of m.items.values()) if (i.kind === 'chest') this.chest(b, fx, i.track.p, [...m.players.values()].some((p) => p.carry === i.id), eye, time, dt, night, calm, spots, wake);
  }
  private aboard(b: Batches, time: number, dt: number, night: number, spots: LampSpot[]): void {
    this.swing *= Math.exp(-0.5 * dt);
    const a = 0.05 * Math.sin(time * 0.8) + 0.55 * this.swing * Math.sin((time - this.rung) * 4.2);
    // It hangs straight down whatever the boat does.
    b.get('w_bell').add(v3(BELL.x, BELL.y + 0.42, BELL.z), qMul(qYaw(0.5), qAxis(X, a)), 1);
    for (const [i, l] of LAMPS.entries()) {
      const sway = l.up ? 0.16 : 0;
      const p = onWreck(l.x + sway * Math.sin(time * 0.31 + i), l.y + (l.up ? 0.04 * Math.sin(time * 0.9 + i) : 0), l.z + sway * Math.cos(time * 0.27 + i * 2));
      const q = l.up ? qMul(qConj(QID), qMul(qAxis(X, 0.2 * Math.sin(time * 0.5 + i)), qAxis(Z, 0.2 * Math.cos(time * 0.43 + i)))) : qMul(WRECK.q, qMul(qAxis(X, 1.1 + i), qAxis(Z, 0.5)));
      // The lights of the deep have moved in: they breathe, and shine at night.
      const k = (0.35 + 0.65 * night) * (0.75 + 0.25 * Math.sin(time * 0.7 + i * 1.9));
      b.get('w_lamp').add(p, q, l.s, l.s, l.s, l.paint, 0.4 + 2.2 * k);
      spots.push({ x: p.x, y: p.y + 0.2, z: p.z, k: 2.6 * k, c: TINT[l.paint], r: 8, halo: 2 * k });
    }
  }
  /** Nobody is told where a chest lies: gulls circle over it by day, the sea glimmers there at night, and a few bubbles rise. */
  private chest(b: Batches, fx: Fx, p: Vec, held: boolean, eye: Vec, time: number, dt: number, night: number, calm: boolean, spots: LampSpot[], wake: Ripples | null): void {
    if (p.y > -0.6) return;
    const far = Math.hypot(p.x - eye.x, p.z - eye.z);
    if (night < 0.6 && calm) for (let i = 0; i < 4; i++) {
      const way = i % 2 ? 1 : -1;
      const r = 3.2 + i * 1.3;
      const a = time * (0.42 - i * 0.045) * -way + i * 1.9;
      const at = v3(p.x + Math.cos(a) * r, 6.5 + i * 1.5 + 0.7 * Math.sin(time * 0.5 + i * 2), p.z + Math.sin(a) * r);
      // Larger from afar, or the next island would see nothing but specks.
      gull(b, at, Math.atan2(Math.sin(a) * way, -Math.cos(a) * way), -way, time, i, 0.95 * Math.max(1, Math.min(2.6, far / 45)));
    }
    if (night > 0.35 && far < 160) {
      // Sea sparkle: a pale patch that breathes, with grains that catch the eye.
      const k = night * (0.8 + 0.2 * Math.sin(time * 0.9));
      spots.push({ x: p.x, y: 0.25, z: p.z, k: 1.5 * k, c: [0.3, 1, 0.85], r: 7, halo: 0.9 * k });
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4 + time * 0.05;
        const r = 0.4 + 3.4 * Math.sqrt((i + 0.5) / 40);
        const s = 0.09 * night * Math.max(0, noise2(i * 3.1, time * 0.5, 5) + 0.35) * Math.max(1, far / 22);
        if (s > 0.004) b.get('fx_spark').add(v3(p.x + Math.cos(a) * r, 0.06, p.z + Math.sin(a) * r), QID, s, s * 0.35, s, 7, 4);
      }
    }
    if (held || far > 60) return;
    const tall = -p.y;
    for (let k = 0; k < 9; k++) {
      const u = (time * (1.1 / tall) + k / 9 + ((k * 0.37) % 1) * 0.1) % 1;
      const s = 0.03 + 0.03 * ((k * 0.61) % 1);
      b.get('fx_bubble').add(v3(p.x + 0.12 * Math.sin(time * 2 + k * 2) * (0.4 + u * 2), p.y + 0.2 + u * (tall - 0.2), p.z + 0.12 * Math.cos(time * 1.7 + k) * (0.4 + u * 2)), QID, s, s, s, 9, 1);
    }
    if (eye.y > 0 && Math.random() < dt * 5) wake?.box(v3(p.x + (Math.random() - 0.5) * 0.7, -0.02, p.z + (Math.random() - 0.5) * 0.7), QID, 0.13, 0.1, 0.13, 0.35);
    if (Math.random() < dt * 1.5) {
      const o = rotate(qYaw(Math.random() * 6.28), v3(0.3, 0.25, 0));
      fx.add({ model: 'fx_spark', p: v3(p.x + o.x, p.y + o.y, p.z + o.z), v: v3(0, 0.25, 0), size: 0.028, paint: 3, lit: 4, life: 1.1, drag: 0.3 });
    }
  }
}
