import { LIGHTHOUSE, qYaw, v3, type Lamp, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import { Beam } from '../gfx/beam';
import type { Stage } from '../gfx/stage';
import type { Batches } from './batches';

/** One turn of the lens, s. With two beams everybody is passed twice in that time. It never flashes: it swells and fades. */
const ROUND = 26;
/** The small lamps along its stairs, as in tools/art/islets.py: angle from the side of the sand, and height over the foot. */
const STAIRS = Array.from({ length: 5 }, (_, i) => {
  const a = 0.55 + i * 1.22;
  return v3(LIGHTHOUSE.x + Math.sin(a) * 1.55, LIGHTHOUSE.y + a * (LIGHTHOUSE.floor / 6.25) + 1.68, LIGHTHOUSE.z + Math.cos(a) * 1.55);
});
const FLAME = v3(LIGHTHOUSE.x, LIGHTHOUSE.y + LIGHTHOUSE.lamp, LIGHTHOUSE.z);

/** The lamp of the lighthouse: its lens, its two beams, and the light it throws on the ground around. */
export class LighthouseView {
  private readonly beam: Beam;
  /** How far it has come on, 0..1. */
  private k: number | undefined;

  constructor(stage: Stage) {
    this.beam = new Beam(stage.scene, stage.air);
  }

  draw(b: Batches, lamp: Lamp | undefined, eye: Vec, time: number, dt: number, night: number, haze: number, spots: LampSpot[]): void {
    const want = lamp?.lit ? 1 : 0;
    this.k = this.k === undefined ? want : this.k + Math.max(-dt * 0.8, Math.min(dt * 0.45, want - this.k));
    const { k } = this;
    const turn = ((time / ROUND) % 1) * Math.PI * 2;
    b.lay('t_lighthouse.lens', FLAME, qYaw(turn), 1, 1, 1, 3, 0.05 + k * 1.5);
    const [x, z] = [eye.x - FLAME.x, eye.z - FLAME.z];
    const far = Math.hypot(x, z);
    // It looks brighter from where a beam points at the eye.
    const facing = Math.abs(x * Math.cos(turn) - z * Math.sin(turn)) / Math.max(1, far);
    if (k > 0.01) spots.push({ x: FLAME.x, y: FLAME.y, z: FLAME.z, k: k * (1.7 + 0.9 * facing ** 24), c: [1, 0.72, 0.36], r: 20, halo: k * (2.3 + 1.1 * facing ** 24) });
    this.beam.update(FLAME, turn, k * Math.min(1, night * 1.4) * (0.42 + 0.5 * haze), eye);
    if (night > 0.1 && far < 130) for (const s of STAIRS) spots.push({ x: s.x, y: s.y, z: s.z, k: 0.4 * night, r: 4.5, halo: 0.42 });
  }
}
