import { qYaw, v3, type Vec } from '@starlight/sim';
import type { Air, LampSpot } from '../gfx/air';
import type { Fire } from '../gfx/fire';
import type { Smoke } from '../gfx/smoke';
import type { Batches } from './batches';
import { derived } from './standing';

/** Fires that never go out: the middle of their embers, how big they are, and how much they smoke. */
const FIRES = derived((list) => list.flatMap((b) =>
  b.kind === 'brazier' ? [{ x: b.x, y: b.y + 1, z: b.z, s: 0.95, smoke: 0.5 }]
  : b.kind === 'campfire' ? [{ x: b.x, y: b.y + 0.14, z: b.z, s: 0.72, smoke: 1 }]
  : b.kind === 'smithy' ? [{ x: b.x - 0.62 * Math.sin(b.yaw), y: b.y + 0.56, z: b.z - 0.62 * Math.cos(b.yaw), s: 0.55, smoke: 0 }] : [],
));

/** Every open fire of the town: flames, the light they throw, sparks, and a thread of smoke. */
export function drawHearths(b: Batches, stage: { fire: Fire; smoke: Smoke; air: Air }, time: number, night: number, eye: Vec, spots: LampSpot[]): void {
  const spark = b.get('fx_spark');
  const gale = stage.air.wear[2];
  FIRES().forEach((f, k) => {
    const far = Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z);
    if (far > 130) return;
    const flick = 1 + 0.16 * Math.sin(time * 11 + k * 5) * Math.sin(time * 7.3 + k);
    spots.push({ x: f.x, y: f.y + 0.5, z: f.z, k: 1.5 * f.s * flick, c: [1, 0.42, 0.12], r: 10, halo: 1.5 * f.s * flick * (0.4 + 0.6 * night), up: 0.35 });
    // It leans with the wind and gets up again.
    const blow = (0.1 + 0.55 * gale) * (0.6 + 0.4 * Math.sin(time * 1.3 + k * 2)) * f.s;
    const lean = { x: blow + 0.07 * Math.sin(time * 2.9 + k), z: blow * 0.37 + 0.07 * Math.cos(time * 2.3 + k) };
    stage.fire.add(v3(f.x, f.y - 0.06, f.z), 0.62 * f.s, (1.32 + (flick - 1)) * f.s * (1 - 0.25 * gale), lean, k * 3 + 1);
    if (far > 70) return;
    for (let i = 0; i < 7; i++) {
      const u = (time * (0.38 + i * 0.045) + i * 0.37 + k * 0.21) % 1;
      const s = 0.017 * f.s * (1 - u * u);
      const out = 0.1 + u * 0.22;
      const h = 0.5 + u * 2.1 * f.s;
      spark.add(v3(f.x + Math.sin(u * 5 + i * 2) * out + lean.x * h * h * 0.6, f.y + h, f.z + Math.cos(u * 4 + i * 3) * out + lean.z * h * h * 0.6), qYaw(0), s, s * 2.4, s, i % 2 ? 6 : 3, 3);
    }
    for (let i = 0; i < (f.smoke && far < 55 ? 6 : 0); i++) {
      const u = (time * 0.16 + i / 6 + k * 0.31) % 1;
      const up = 1.1 + u * 2.6;
      const c = 0.36 + 0.3 * u;
      stage.smoke.add(v3(f.x + lean.x * up * 1.5 + Math.sin(i * 2.4 + u * 3) * 0.12, f.y + up * f.s, f.z + lean.z * up * 1.5 + Math.cos(i * 1.9 + u * 3) * 0.12), (0.22 + u * 0.6) * f.s, [c + 0.25 * (1 - u) ** 3, c, c], 0.2 * f.smoke * Math.sin(Math.min(1, u * 1.15) * Math.PI), i * 7 + k * 3);
    }
  });
}
