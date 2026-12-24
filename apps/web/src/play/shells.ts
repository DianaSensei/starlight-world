import { v3, type Vec } from '@starlight/sim';
import type { Fx } from '../view/fx';

/** Each evening the night market opens with fireworks from rafts out in the strait. */
export class Shells {
  private next = 0;

  frame(h: number, eye: Vec, fx: Fx, bang: (p: Vec) => void, dt: number): void {
    if (h < 20 || h > 20.75) return;
    this.next -= dt;
    if (this.next > 0 || Math.hypot(eye.x - 98, eye.z - 4) > 330) return;
    this.next = 0.45 + Math.random() * 1.2;
    const lean = (Math.random() - 0.5) * 0.5;
    fx.shell(v3(92 + Math.random() * 12, 0.8, Math.random() * 14 - 3), v3(lean, 1.25, (Math.random() - 0.5) * 0.4), 1 + Math.floor(Math.random() * 8), bang, true);
  }
}
