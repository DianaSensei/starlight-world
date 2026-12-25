import type { Mirror } from '@starlight/net';
import { CELL, coldness, fireness, inFair, onIce, partDef, roadX, rotate, sub, v3, type PartKind, type Terrain, type Vec } from '@starlight/sim';
import { onWalk } from '../gfx/hamlet';
import type { Voice } from './reel';

export type Ground = 'grass' | 'stone' | 'snow' | 'sand' | 'ash' | 'wood' | 'water' | 'ice' | 'iron';
/** A foot that has just come down. `at`: middle of the bean. */
export interface Step {
  at: Vec;
  speed: number;
  /** The one whose ears these are. */
  own: boolean;
  /** The part of a building or a machine under it. */
  on?: PartKind;
}
/** Steps of others are heard this far, m. */
const REACH = 15;
/** How high the middle of a bean is above its soles, m. */
const MIDDLE = 0.56;

/** A floor that people have built sounds like what it is made of. */
function floorOf(on: PartKind): Ground {
  const made: Partial<Record<string, number>> = partDef(on).cost;
  return made.stone || made.glass ? 'stone' : made.ice ? 'ice' : made.iron ? 'iron' : 'wood';
}
/** Where a foot looks for a floor, m from the soles: right under it, then lower for one that is stepping down, then around it for one at an edge. */
const FEEL = [[0, -0.2, 0], [0, -0.45, 0], [0.27, -0.2, 0], [-0.27, -0.2, 0], [0, -0.2, 0.27], [0, -0.2, -0.27]];
/** The part somebody at `at` stands on. */
export function partUnder(m: Mirror, at: Vec): PartKind | undefined {
  for (const [x, y, z] of FEEL)
    for (const c of m.cons.values())
      for (const [g, b] of c.bodies) {
        const l = rotate({ x: -b.q.x, y: -b.q.y, z: -b.q.z, w: b.q.w }, sub(v3(at.x + x, at.y - MIDDLE + y, at.z + z), b.p));
        const part = c.cells.get(Math.round(l.x / CELL), Math.round(l.y / CELL), Math.round(l.z / CELL));
        if (part?.g === g) return part.kind;
      }
  return undefined;
}

/** What lies under a foot. `cover`: snow on the ground, 0..1. */
export function groundAt(t: Terrain, p: Vec, cover: number, on?: PartKind): Ground {
  if (on) return floorOf(on);
  const y = t.at(p.x, p.z);
  const [sx, sz] = [t.at(p.x + 0.4, p.z) - t.at(p.x - 0.4, p.z), t.at(p.x, p.z + 0.4) - t.at(p.x, p.z - 0.4)];
  const lift = p.y - MIDDLE - y;
  // The kerb round the banyan, then boards of a dock, a floor somebody has built, a deck. A round body rides higher on a slope.
  if (lift < 0.7 && Math.hypot(p.x - 14, p.z - 38) < 4) return 'stone';
  if (lift > 0.16 + 0.35 * Math.hypot(sx, sz)) return 'wood';
  if (y < 0.12) return 'water';
  if (coldness(p.x, p.z) > 0.4) return onIce(p.x, p.z) ? 'ice' : 'snow';
  if (fireness(p.x, p.z) > 0.5) return 'ash';
  const [hx, hz] = [Math.abs(p.x + 72), Math.abs(p.z - 40)];
  const home = Math.hypot(hx, hz);
  const road = (Math.abs(p.x - roadX(p.z)) < 1.9 && p.z > -60 && p.z < 16) || (Math.abs(p.z - 40) < 1.8 && p.x > -54 && p.x < -9);
  if (road || Math.hypot(p.x - 14, p.z - 38) < 25.5 || home < 8.6 || (home < 20.4 && (home > 17.6 || Math.min(hx, hz) < 1.5)) || (Math.hypot(p.x - 24, p.z + 62) < 13.5 && y > 23)) return 'stone';
  if (cover > 0.3) return 'snow';
  if (onWalk(p.x, p.z)) return 'wood';
  if (y < 1.45 || Math.hypot(p.x - 128, p.z - 72) < 38 || inFair(p.x, p.z)) return 'sand';
  return 'grass';
}

/** Steps on whatever lies there: grass swishes, snow crunches grain by grain, stone and boards knock. */
export class StepSound {
  constructor(private readonly voice: Voice) {}

  step(s: Step, ground: Ground, wet: number, ear: Vec, right: { x: number; z: number }): void {
    const [dx, dz] = [s.at.x - ear.x, s.at.z - ear.z];
    const d = Math.hypot(dx, s.at.y - ear.y, dz);
    const near = s.own ? 1 : 0.75 * Math.max(0, 1 - d / REACH) ** 1.5;
    if (near < 0.03) return;
    // Whoever runs comes down harder; no two steps are alike.
    const v = near * (0.55 + 0.45 * Math.min(1, s.speed / 6)) * (0.85 + 0.3 * Math.random());
    const f = 0.9 + 0.2 * Math.random();
    const side = s.own ? 0 : (0.7 * (dx * right.x + dz * right.z)) / Math.max(3, d);
    this.voice.from(side, () => this.play(ground, v, f, wet));
  }

  private play(ground: Ground, v: number, f: number, wet: number): void {
    const { voice } = this;
    // The weight of the body, a soft thud below all of them.
    voice.tone(92 * f, 0.055, 0.05 * v, 'sine', 58 * f);
    switch (ground) {
      case 'grass':
        voice.hiss(2500 * f, 0.075, 0.05 * v, 'bandpass', 1300 * f);
        voice.hiss(4200 * f, 0.04, 0.018 * v, 'bandpass', 3000 * f, 0.03);
        break;
      case 'snow':
        for (let i = 0; i < 4; i++) voice.hiss((1500 + 1700 * Math.random()) * f, 0.022, (0.1 - 0.016 * i) * v, 'bandpass', 1100 * f, i * (0.014 + 0.008 * Math.random()));
        voice.hiss(620 * f, 0.07, 0.07 * v, 'lowpass', 300);
        break;
      case 'sand':
        voice.hiss(1150 * f, 0.1, 0.075 * v, 'lowpass', 480);
        voice.hiss(3300 * f, 0.05, 0.014 * v, 'bandpass', 2200, 0.012);
        break;
      case 'ash':
        voice.hiss(1500 * f, 0.045, 0.07 * v, 'bandpass', 800);
        voice.hiss(2300 * f, 0.02, 0.05 * v, 'bandpass', 1700, 0.028);
        break;
      case 'stone':
        voice.tone(235 * f, 0.03, 0.05 * v, 'triangle', 150 * f);
        voice.hiss(3000 * f, 0.022, 0.045 * v, 'bandpass', 1900);
        break;
      case 'ice':
        voice.tone(1650 * f, 0.035, 0.022 * v, 'sine', 1250 * f);
        voice.hiss(4600 * f, 0.09, 0.03 * v, 'bandpass', 3100 * f, 0.004);
        break;
      case 'iron':
        voice.tone(610 * f, 0.13, 0.026 * v, 'triangle', 590 * f);
        voice.tone(1580 * f, 0.07, 0.012 * v, 'sine', 1540 * f);
        voice.hiss(2600 * f, 0.02, 0.05 * v, 'bandpass', 1700);
        break;
      case 'wood':
        voice.tone(172 * f, 0.075, 0.09 * v, 'triangle', 112 * f);
        voice.hiss(900 * f, 0.03, 0.05 * v, 'bandpass', 520);
        break;
      case 'water':
        voice.hiss(1500 * f, 0.13, 0.1 * v, 'bandpass', 620);
        voice.tone(420 * f, 0.07, 0.02 * v, 'sine', 760 * f, 0.03);
    }
    // Wet stone and wet grass smack.
    if (wet > 0.25 && (ground === 'stone' || ground === 'grass' || ground === 'wood')) voice.hiss(2100 * f, 0.06, 0.07 * wet * v, 'bandpass', 900, 0.008);
  }
}
