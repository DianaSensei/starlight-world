import type { PlayerView } from '@starlight/net';
import { v3, type Vec } from '@starlight/sim';
import type { Fx } from './fx';

/** Frosty breath, sweat, or fire, so friends can see how a bean is doing. */
export function breath(fx: Fx, p: PlayerView, dt: number): void {
  if ((p.soapy || p.sticky) && Math.random() < dt * 9) {
    const o = v3(p.track.p.x + (Math.random() - 0.5) * 0.6, p.track.p.y - 0.4 + Math.random() * 0.7, p.track.p.z + (Math.random() - 0.5) * 0.6);
    if (p.soapy) fx.add({ model: 'fx_bubble', p: o, v: v3((Math.random() - 0.5) * 0.5, 0.3, (Math.random() - 0.5) * 0.5), size: 0.05 + Math.random() * 0.06, paint: 0, life: 1.6, g: -0.2 });
    else fx.add({ p: v3(o.x, p.track.p.y - 0.55, o.z), v: v3(), size: 0.07, paint: 9, life: 1.4, drag: 9 });
  }
  if (p.track.p.y < -0.6 || (!p.freezing && !p.hot && !p.spicy) || Math.random() > dt * (p.spicy ? 22 : 7)) return;
  const at = p.track.p;
  const f = v3(Math.sin(p.faceNow), 0, Math.cos(p.faceNow));
  const mouth = v3(at.x + f.x * 0.3, at.y + 0.12, at.z + f.z * 0.3);
  if (p.spicy) fx.add({ p: mouth, v: v3(f.x * 3 + (Math.random() - 0.5), 0.3 + Math.random() * 0.5, f.z * 3 + (Math.random() - 0.5)), model: 'fx_spark', size: 0.09, grow: 0.1, paint: Math.random() < 0.5 ? 3 : 6, lit: 3, life: 0.35 });
  else if (p.freezing) fx.add({ p: mouth, v: v3(f.x * 0.6, 0.25, f.z * 0.6), size: 0.05, grow: 0.16, paint: 9, life: 1 });
  else fx.add({ p: v3(at.x + (Math.random() - 0.5) * 0.5, at.y + 0.4, at.z + (Math.random() - 0.5) * 0.5), v: v3(0, 0.4, 0), size: 0.035, paint: 7, life: 0.5, g: 5 });
}

/** Air from the mouth of a diver: a few bubbles with every breath, more while it works hard. */
export function bubbles(fx: Fx, p: PlayerView, dt: number, time: number): void {
  const at = p.track.p;
  const puff = (time * 0.42 + p.id * 0.37) % 1 < 0.16;
  if (at.y > -0.4 || Math.random() > dt * (puff ? 26 : 1.2)) return;
  const [x, z] = [Math.sin(p.faceNow), Math.cos(p.faceNow)];
  bubble(fx, v3(at.x + x * 0.36 + (Math.random() - 0.5) * 0.1, at.y + 0.12, at.z + z * 0.36 + (Math.random() - 0.5) * 0.1), 0.35);
}
/** One bubble on its way up; it is gone when it reaches the surface. */
export function bubble(fx: Fx, p: Vec, wild: number): void {
  const up = 1 + Math.random() * 0.7;
  fx.add({ model: 'fx_bubble', p, v: v3((Math.random() - 0.5) * wild, up, (Math.random() - 0.5) * wild), size: 0.022 + Math.random() ** 2 * 0.06, grow: 0.012, paint: 9, life: Math.min(3.2, Math.max(0.1, -p.y / (up + 0.5))), g: -1.1, drag: 0.7 });
}
