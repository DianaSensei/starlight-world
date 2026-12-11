/**
 * Online plan, M1c: which parts of a VillageState belong to the shared world
 * and which to one player (docs/online/ONLINE_COOP_PLAN.md, section 4).
 *
 * `VillageState` keeps its shape, so all rules code is untouched. A server
 * holds one `WorldState` and a `PlayerState` per player, and rebuilds the
 * `VillageState` the rules need with `mergeState`, then writes the result back
 * with `splitState`. The two key lists are checked at compile time to cover
 * every field of VillageState exactly once, so a new field cannot be added
 * without deciding who owns it.
 *
 * Ownership today (economy, land and farming balance are deferred, see plan 0.9):
 * - World: seed, schema version, game clock, resource nodes on the map, market prices,
 *   the beacon (server-wide story progress), buildings pulled down and ponds filled on the map.
 * - Player: everything the person owns or has done, including their farm
 *   (plots, pens, stations, structures), story progress, hearts with villagers, and their own wall clock.
 */
import type { VillageState } from './village';

export const WORLD_KEYS = ['v', 'seed', 'gameMs', 'nodes', 'market', 'beacon', 'removedProps', 'filledPonds'] as const;

export const PLAYER_KEYS = [
  'lastRealMs', 'stamina', 'gold', 'items', 'skills', 'stations', 'plots', 'landBought', 'actions', 'shops', 'barter',
  'autoFish', 'autoFarm', 'pens', 'combat', 'story', 'explored', 'structures', 'tasks', 'area', 'toolLevels',
  'climateBuff', 'can', 'seen', 'clues', 'achieved', 'npcs', 'tutorial', 'pages', 'work',
] as const;

export type WorldKey = (typeof WORLD_KEYS)[number];
export type PlayerKey = (typeof PLAYER_KEYS)[number];

export type WorldState = Pick<VillageState, WorldKey>;
export type PlayerState = Pick<VillageState, PlayerKey>;

/** Compile-time: fails if a VillageState field is in neither list, or in both. */
type Missing = Exclude<keyof VillageState, WorldKey | PlayerKey>;
type Overlap = Extract<WorldKey, PlayerKey>;
const _complete: [Missing] extends [never] ? true : { missing: Missing } = true;
const _disjoint: [Overlap] extends [never] ? true : { overlap: Overlap } = true;
void _complete;
void _disjoint;

const pick = <T extends object, K extends keyof T>(o: T, keys: readonly K[]): Pick<T, K> => {
  const out = {} as Pick<T, K>;
  for (const k of keys) if (k in o) out[k] = o[k];
  return out;
};

export function splitState(s: VillageState): { world: WorldState; player: PlayerState } {
  return { world: pick(s, WORLD_KEYS) as WorldState, player: pick(s, PLAYER_KEYS) as PlayerState };
}

export function mergeState(world: WorldState, player: PlayerState): VillageState {
  return { ...world, ...player } as VillageState;
}
