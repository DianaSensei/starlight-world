/** What a player wants this tick. Values from outside are untrusted: `sanitizeInput` makes them safe. */
export interface Input {
  /** Wanted move along x, -1..1. */
  mx: number;
  /** Wanted move along z, -1..1. */
  mz: number;
  shove: boolean;
}

export const NO_INPUT: Readonly<Input> = { mx: 0, mz: 0, shove: false };

/** The games a room can play. All share the arena, the beans and the shove. */
export type GameId = 'collapse' | 'stars' | 'sweep';
export const GAME_IDS: readonly GameId[] = ['collapse', 'stars', 'sweep'];

export interface Body {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Direction the body faces, rad, 0 = +z, grows toward +x. */
  facing: number;
  alive: boolean;
  /** Standing on a floor tile (not falling). */
  grounded: boolean;
  /** Ticks until the next shove is allowed. */
  shoveCooldown: number;
  /** Tick it went out, or -1 while alive. */
  outTick: number;
  /** Stars held (the star game); 0 elsewhere. */
  score: number;
}

/** A star lying on the floor. */
export interface Star {
  x: number;
  z: number;
}

export type TileState = 'solid' | 'shaking' | 'gone';

export interface Tile {
  /** Grid column, 0..ARENA_TILES-1 (x grows with it). */
  i: number;
  /** Grid row, 0..ARENA_TILES-1 (z grows with it). */
  j: number;
  state: TileState;
  /** Ticks left before a shaking tile falls. */
  timer: number;
  /** Ticks someone has been standing on a solid tile (wears off while empty). */
  dwell: number;
}

export type Phase = 'running' | 'over';

export interface Placement {
  id: string;
  /** 1 = winner. Bodies that went out on the same tick share a place. */
  place: number;
}

export interface Round {
  game: GameId;
  seed: number;
  /** Random generator state (see rng.ts). */
  rngState: number;
  /** Ticks simulated so far. */
  tick: number;
  phase: Phase;
  /** Bodies in a fixed order: the order players were given at the start. */
  bodies: Body[];
  tiles: Tile[];
  /** Stars on the floor (the star game). */
  stars: Star[];
  /** Filled when the round is over. */
  placements: Placement[];
  /** How many bodies the round started with. */
  startCount: number;
}

export type RoundEvent =
  | { t: 'shove'; id: string; hit: string[] }
  | { t: 'tileShake'; i: number; j: number }
  | { t: 'tileFall'; i: number; j: number }
  | { t: 'out'; id: string }
  | { t: 'star'; id: string; x: number; z: number }
  | { t: 'respawn'; id: string }
  | { t: 'end' };
