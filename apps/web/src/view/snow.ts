import type { ItemView } from '@starlight/net';
import { sizeOf, v3, type Vec } from '@starlight/sim';
import type { Batches } from './batches';
import type { Fx } from './fx';

/** A snowball of any size, and the face, nose and scarf it gets when it stands on another. `glow` is the time while somebody points at it, or less than 0. */
export function drawBall(b: Batches, i: ItemView, glow: number): void {
  const r = sizeOf(i);
  const shine = glow < 0 ? 0 : -0.4 - 0.12 * Math.sin(glow * 5);
  b.get('c_snow').add(i.track.p, i.track.q, r, r, r, 0, 1, 0, shine);
  if (i.face) b.get('c_snowface').add(i.track.p, i.track.q, r, r, r, 1 + (i.id % 9), 1, 0, 0);
}

/** Snow flies: a pinch of it when a ball is pressed, a whole cloud when one bursts. */
export function flakes(fx: Fx, at: Vec, k: number): void {
  fx.puff(at, Math.round(3 + 9 * k), 0.8 + 1.5 * k, 9, 0.06 + 0.07 * k, 0.5);
  for (let i = 0; i < 16 * k; i++) fx.add({ model: 'c_snow', p: v3(at.x, at.y, at.z), v: v3((Math.random() - 0.5) * 5, 0.8 + Math.random() * 3, (Math.random() - 0.5) * 5), size: 0.018 + Math.random() * 0.035, paint: 0, life: 0.6 + Math.random() * 0.4, g: 9 });
}
