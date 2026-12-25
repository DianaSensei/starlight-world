import { clamp, HOOK_H, qAxis, qMul, qYaw, rotate, SCALES, v3, type FishKind, type Vec } from '@starlight/sim';
import { flaps } from '../gfx/swim';
import type { Batches } from './batches';
import { nosed } from './fish';

const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
/** The ring of the dial above the foot of the post, the middle of its face below that, how far the face stands out, m, and what one round of the hand means, kg. */
const RING = 2.68;
const FACE = -0.32;
const OUT = 0.0572;
const ROUND = 80;
/** A catch hangs there for so long, and then goes to whoever has bought it within so long, s. */
const HANGS = 2.8;
const GOES = 0.5;
/** Nobody sees the dial move from farther away, m. */
const FAR = 90;
/** The bowl of the hook, by where its shank ends. */
const BOWL = v3(0, -0.07, 0.05);

interface Weighed {
  kind: FishKind;
  kg: number;
  long: number;
  at: number;
}

/** The dial scales at the harbours: the hand goes up with what hangs on the hook, and swings until it has settled. */
export class ScalesView {
  private readonly on = new Map<number, Weighed>();

  weigh(e: { at: Vec; kind: FishKind; kg: number; r: number }, time: number): void {
    const no = SCALES.findIndex((s) => Math.hypot(s.x - e.at.x, s.z - e.at.z) < 1);
    if (no >= 0) this.on.set(no, { kind: e.kind, kg: e.kg, long: e.r * 5, at: time });
  }

  draw(b: Batches, eye: Vec, time: number): void {
    SCALES.forEach((s, no) => {
      if (Math.hypot(s.x - eye.x, s.z - eye.z) > FAR) return;
      const w = this.on.get(no);
      const t = w ? time - w.at : 0;
      if (w && t > HANGS + 2) this.on.delete(no);
      // It drops onto the spring and bobs, the harder the heavier it is; and so does the empty hook afterwards.
      const hangs = !!w && t < HANGS;
      const give = w ? Math.min(1, 0.25 + w.kg / 30) : 0;
      const load = !w ? 0 : hangs ? 1 - Math.exp(-t * 2.4) * Math.cos(t * 13) : Math.exp(-(t - HANGS) * 5) * Math.cos((t - HANGS) * 15);
      const sway = 0.02 * Math.sin(time * 0.9 + no) + 0.07 * give * Math.exp(-t * 0.9) * Math.sin(t * 3.4);
      const q = qMul(qYaw(s.yaw), qAxis(Z, sway));
      const top = v3(s.x, s.y + RING, s.z);
      const on = (o: Vec): Vec => {
        const r = rotate(q, o);
        return v3(top.x + r.x, top.y + r.y, top.z + r.z);
      };
      b.lay('f_scale', top, q);
      for (const side of [1, -1]) b.get('f_hand').add(on(v3(0, FACE, side * OUT)), qMul(qMul(q, qYaw(side > 0 ? 0 : Math.PI)), qAxis(Z, (-Math.PI * 2 * load * (w?.kg ?? 0)) / ROUND)));
      const hook = on(v3(0, HOOK_H - RING - 0.05 * give * load, 0));
      b.lay('f_gaff', hook, q);
      const gone = clamp((t - HANGS) / GOES, 0, 1);
      if (!w || gone === 1) return;
      const bowl = rotate(q, BOWL);
      const long = w.long * (1 - gone * gone);
      const at = v3(hook.x + bowl.x, hook.y + bowl.y - 0.45 * w.long + 0.5 * gone, hook.z + bowl.z);
      const turned = nosed(Y, rotate(qYaw(s.yaw + 0.5 * Math.sin(t * 1.3) * Math.exp(-t * 0.5) + 5 * gone * gone), v3(0, 0, -1)));
      const lit = flaps(0.25 * Math.exp(-t * 1.6), t * 3);
      b.lay(`c_${w.kind}`, at, turned, long, long, long, 0, lit);
      if (w.kind === 'fish_chuon') b.lay('f_chuon_shut', at, turned, long, long, long, 0, lit);
    });
  }
}
