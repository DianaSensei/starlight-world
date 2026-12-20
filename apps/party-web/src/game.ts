import { aliveCount, createBot, createRound, DT, MAX_PLAYERS, SHOVE_COOLDOWN_TICKS, STARS_ROUND_TICKS, stepRound, wrapAngle, type Bot, type GameId, type Input, type Round, type RoundEvent } from '@starlight/party-sim';
import { FixedStep } from './fixedStep';
import { gameInfo } from './games';
import type { DrawBody, HudState, Playable } from './playable';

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
export class LocalGame implements Playable {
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

  readonly ids: readonly string[];
  private bots = new Map<string, Bot>();

  /** `botCount` computer players join the local one (at most MAX_PLAYERS - 1). */
  constructor(private readonly newSeed: () => number, botCount = 0, public game: GameId = 'collapse') {
    const n = Math.max(0, Math.min(MAX_PLAYERS - 1, Math.floor(botCount) || 0));
    this.ids = ['you', ...Array.from({ length: n }, (_, k) => `bot${k + 1}`)];
    this.round = createRound(this.newSeed(), this.ids, this.game);
    this.prev = posesOf(this.round);
    this.makeBots();
  }

  private makeBots(): void {
    this.bots = new Map(this.ids.filter((id) => id !== this.you).map((id, k) => [id, createBot(id, this.round.seed * 31 + k)]));
  }

  restart(): void {
    this.round = createRound(this.newSeed(), this.ids, this.game);
    this.makeBots();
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
      const inputs: Record<string, Partial<Input>> = { [this.you]: read() };
      for (const [id, bot] of this.bots) inputs[id] = bot.think(this.round);
      this.events.push(...stepRound(this.round, inputs));
      if (this.round.phase === 'over') {
        this.phase = 'over';
        break;
      }
    }
  }

  get tiles(): Round['tiles'] {
    return this.round.tiles;
  }

  /** Bodies blended between the last two ticks, for drawing. */
  get bodies(): DrawBody[] {
    const a = this.alpha;
    return this.round.bodies.map((b, k) => {
      const p = this.prev[k];
      return {
        id: b.id,
        x: p.x + (b.x - p.x) * a,
        y: p.y + (b.y - p.y) * a,
        z: p.z + (b.z - p.z) * a,
        facing: wrapAngle(p.facing + wrapAngle(b.facing - p.facing) * a),
        vx: b.vx,
        vz: b.vz,
        alive: b.alive,
        grounded: b.grounded,
        shoveCooldown: b.shoveCooldown,
        mine: b.id === this.you,
        name: b.id === this.you ? 'Bạn' : b.id.replace('bot', 'Bot '),
        score: b.score,
      };
    });
  }

  primary(): void {
    this.restart();
  }

  pick(game: GameId): void {
    this.game = game;
    this.restart();
  }

  get stars(): Round['stars'] {
    return this.round.stars;
  }

  get roundTick(): number {
    return this.round.tick + (this.phase === 'playing' ? this.alpha : 0);
  }

  hud(): HudState {
    const r = this.round;
    const me = r.bodies.find((b) => b.id === this.you);
    const mine = r.placements.find((p) => p.id === this.you);
    const stars = this.game === 'stars';
    return {
      game: this.game,
      timeLeftSec: stars ? Math.max(0, (STARS_ROUND_TICKS - r.tick) * DT) : null,
      board: stars ? this.bodies.map((b) => ({ name: b.name, score: b.score, mine: b.mine })).sort((a, c) => c.score - a.score) : [],
      lobby: this.phase === 'over' ? { selected: this.game, canPick: true } : null,
      phase: this.phase === 'over' ? 'over' : this.phase,
      countdown: this.countdown,
      alive: aliveCount(r),
      startCount: r.startCount,
      roundSec: r.tick * DT,
      meOut: !stars && !!me && !me.alive,
      meLastedSec: me && me.outTick >= 0 ? me.outTick * DT : r.tick * DT,
      place: mine?.place ?? null,
      shoveReady: me ? 1 - me.shoveCooldown / SHOVE_COOLDOWN_TICKS : 1,
      notes: [],
      hint: `WASD hoặc mũi tên: chạy   ·   Space: đẩy   ·   R: chơi lại   ·   ${gameInfo(this.game).hint}`,
    };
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
