import type { GameId, Input, RoundEvent, Star, Tile } from '@starlight/party-sim';

/** A body ready to draw: positions already blended for this frame. */
export interface DrawBody {
  id: string;
  x: number;
  y: number;
  z: number;
  facing: number;
  vx: number;
  vz: number;
  alive: boolean;
  grounded: boolean;
  /** Ticks until the next shove. */
  shoveCooldown: number;
  /** The body of the player at this keyboard. */
  mine: boolean;
  name: string;
  /** Stars held (the star game). */
  score: number;
}

/** What the HUD shows. Both the local game and the online one fill this in. */
export interface HudState {
  game: GameId;
  /** Seconds left in the round, when it has a clock. */
  timeLeftSec: number | null;
  /** The star game's table, most stars first. */
  board: { name: string; score: number; mine: boolean }[];
  /** In the lobby: who may choose the game, and what is chosen. Null elsewhere. */
  lobby: { selected: GameId; canPick: boolean } | null;
  phase: 'lobby' | 'countdown' | 'playing' | 'over';
  /** Seconds left in the countdown. */
  countdown: number;
  alive: number;
  startCount: number;
  /** Seconds into the round, or null when unknown. */
  roundSec: number | null;
  /** The local player is out. */
  meOut: boolean;
  /** Seconds the local player lasted, solo only. */
  meLastedSec: number | null;
  /** The local player's place once the round is over. */
  place: number | null;
  /** 0..1, how recharged the shove is. */
  shoveReady: number;
  /** Extra lines, e.g. connection state and who is in the lobby. */
  notes: string[];
  /** Bottom hint. */
  hint: string;
}

/** What `main` drives and the view and HUD read: a game on this machine or one on a server. */
export interface Playable {
  /** Grows when the set of things to draw is rebuilt (a new round). */
  readonly generation: number;
  readonly game: GameId;
  readonly stars: readonly Star[];
  /** Round tick for drawing the sweeper bars (fractional). */
  readonly roundTick: number;
  readonly tiles: readonly Tile[];
  readonly bodies: readonly DrawBody[];
  /** Advances by a frame. `read` gives the local player's keys for each tick that runs. */
  update(frameSec: number, read: () => Input): void;
  takeEvents(): RoundEvent[];
  hud(): HudState;
  /** R or Enter: restart (local) or toggle ready (online). */
  primary(): void;
  /** Choose the game (the host, in an online lobby; anyone, locally). */
  pick(game: GameId): void;
}
