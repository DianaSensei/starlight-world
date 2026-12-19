import { createRound, DT, stepRound, type Input, type Round, type RoundEvent } from '@starlight/party-sim';
import { FixedStep } from './fixedStep';

export type GamePhase = 'countdown' | 'playing' | 'over';

/** Seconds of "3, 2, 1" before a round starts. */
export const COUNTDOWN_SECONDS = 3;

/** Where a body was drawn-relevant at the start of a tick; the view blends this with the current state. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  facing: number;
}

const posesOf = (r: Round): Pose[] => r.bodies.map((b) => ({ x: b.x, y: b.y, z: b.z, facing: b.facing }));

/** One round on this machine, with the local player and the countdown, restart and tick clock around it. */
export class LocalGame {
  readonly you = 'you';
  round: Round;
  phase: GamePhase = 'countdown';
  countdown = COUNTDOWN_SECONDS;
  /** Grows with every new round, so the view knows to rebuild. */
  generation = 0;
  /** Bodies at the start of the latest tick. */
  prev: Pose[];
  private events: RoundEvent[] = [];
  private readonly clock = new FixedStep(DT);

  constructor(private readonly newSeed: () => number, readonly ids: readonly string[] = ['you']) {
    this.round = createRound(this.newSeed(), this.ids);
    this.prev = posesOf(this.round);
  }

  restart(): void {
    this.round = createRound(this.newSeed(), this.ids);
    this.prev = posesOf(this.round);
    this.phase = 'countdown';
    this.countdown = COUNTDOWN_SECONDS;
    this.events = [];
    this.clock.reset();
    this.generation++;
  }

  /** Advances by a frame. `read` gives the local player's keys for a tick (called once per tick that runs). */
  update(frameSec: number, read: () => Input): void {
    if (this.phase === 'countdown') {
      this.countdown -= Math.max(0, frameSec);
      if (this.countdown <= 0) {
        this.phase = 'playing';
        this.clock.reset();
      }
      return;
    }
    if (this.phase !== 'playing') return;
    const ticks = this.clock.advance(frameSec);
    for (let t = 0; t < ticks; t++) {
      this.prev = posesOf(this.round);
      this.events.push(...stepRound(this.round, { [this.you]: read() }));
      if (this.round.phase === 'over') {
        this.phase = 'over';
        break;
      }
    }
  }

  /** How far toward the next tick the clock is, for blending `prev` with the current state. */
  get alpha(): number {
    return this.phase === 'playing' ? this.clock.alpha : 1;
  }

  /** What happened since the last call, for sound and effects. */
  takeEvents(): RoundEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}
