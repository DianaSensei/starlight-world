import type { ItemView, Mirror, PlayerView } from '@starlight/net';
import { v3, type Terrain, type Vec, type WorldEvent } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Ripples } from '../gfx/ripple';
import type { Batches } from './batches';
import { FishView } from './fish';
import type { Fx } from './fx';
import { GaffView } from './gaff';
import type { Pops } from './pops';
import { RodView, type OwnRod } from './rod';
import { ScalesView } from './scales';

/** The hand of a scale has settled after so long, and the money comes, s. */
const SETTLES = 0.9;

/** All that is to be seen of fishing: what swims and what has been caught, the rods with their lines, and the scales. */
export class AnglingView {
  readonly fish: FishView;
  readonly rods: RodView;
  private readonly gaffs = new GaffView();
  private readonly scales = new ScalesView();
  private pays: { at: number; p: Vec; xu: number }[] = [];

  constructor(terrain: Terrain, private readonly pops: Pops) {
    this.fish = new FishView(terrain);
    this.rods = new RodView(terrain);
  }

  /** False for what has nothing to do with fishing. */
  event(e: WorldEvent, m: Mirror, fx: Fx, time: number): boolean {
    switch (e.t) {
      case 'cast':
      case 'strike':
        this.rods.event(e, time);
        return true;
      case 'nib':
        fx.splash(e.at, 0.12 * e.k);
        return true;
      case 'plop':
        fx.splash(e.at, 0.3);
        return true;
      case 'bite':
        // Rings run over the water where the float has gone under.
        fx.wave(v3(e.at.x, 0.33, e.at.z), 16, 1.3, 1, 0.035);
        fx.splash(e.at, 0.4);
        return true;
      case 'hook':
        fx.splash(e.at, 0.7);
        return true;
      case 'missed':
        fx.splash(e.at, 0.2);
        return true;
      case 'snag':
        fx.puff(e.at, 5, 1, 9, 0.05, 0.4);
        return true;
      case 'catch':
        fx.sparks(v3(e.at.x, e.at.y + 0.2, e.at.z), e.best ? 34 : 12, e.best ? 3.4 : 2, 3, 0.8, 3);
        if (e.best || !m.town?.book?.[e.kind]) fx.confetti(v3(e.at.x, e.at.y + 0.4, e.at.z), 40);
        return true;
      case 'weigh':
        this.scales.weigh(e, time);
        this.pays.push({ at: time + SETTLES, p: { ...e.at }, xu: e.xu });
        return true;
      case 'splash':
        if (e.k === undefined) return false;
        fx.splash(e.at, e.k);
        return true;
      case 'flop':
      case 'puffs':
      case 'ink':
      case 'zap':
      case 'gut':
        this.fish.event(e, m, fx);
        return true;
      default:
        return false;
    }
  }

  /** What is there whether somebody fishes or not. */
  sea(b: Batches, fx: Fx, m: Mirror, eye: Vec, wake: Ripples | null, time: number): void {
    this.fish.shoals(b, fx, m, eye, wake);
    this.scales.draw(b, eye, time);
    this.pays = this.pays.filter((x) => {
      if (x.at > time) return true;
      this.pops.burst(x.p, x.xu);
      return false;
    });
  }
  item(b: Batches, fx: Fx, m: Mirror, i: ItemView, holder: PlayerView | undefined, eye: Vec, time: number, dt: number, night: number, spots: LampSpot[], target: boolean, own: boolean): void {
    this.fish.draw(b, fx, m, i, holder, eye, time, dt, night, spots, target, own);
  }
  /** What a bean has in both hands to fish with: a rod, or a gaff. */
  hands(p: PlayerView): ReturnType<RodView['hands']> {
    return this.gaffs.hands(p) ?? this.rods.hands(p);
  }
  /** Rods, lines and gaffs come after all fish and beans: they lead from the ones to the others. */
  lines(b: Batches, fx: Fx, m: Mirror, eye: Vec, own: OwnRod | undefined, yaw: number | undefined, time: number, dt: number, night: number, spots: LampSpot[]): void {
    this.rods.draw(b, m, this.fish, eye, own, yaw, time, dt, night, spots);
    this.gaffs.draw(b, m, this.fish, fx, eye, yaw, time, dt);
    this.fish.end(time);
  }
}
