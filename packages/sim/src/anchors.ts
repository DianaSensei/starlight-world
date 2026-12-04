import type { Content } from '@starlight/content/content';
import type { Action } from './village';

/**
 * Where a player must stand to take an action, for a server that cannot trust
 * the client's own "I am next to them". Pure: it only reads content.
 *
 * Draft rules: a resident counts as present at any of their three places
 * (home / work / market), because the server does not simulate the daily walk.
 * Actions that do not need a place (eating, equipping, reading a dialogue)
 * return null.
 */
export interface Anchor {
  spots: [number, number][];
  /** How close, in tiles, a player must be to any of the spots. */
  range: number;
}

export const NPC_RANGE = 6;
/** Who runs the shop and the forge: the actions that need them anchor to their places. */
const SHOPKEEPER = 'merchant';
const SMITH = 'smith';

const npcSpots = (content: Content, id: string): [number, number][] => {
  const r = content.residents.find((x) => x.id === id);
  return r ? [r.places.home, r.places.work, r.places.market] : [];
};

export function anchorFor(action: Action, content: Content): Anchor | null {
  const at = (npc: string): Anchor => ({ spots: npcSpots(content, npc), range: NPC_RANGE });
  switch (action.kind) {
    case 'talk':
    case 'gift':
    case 'deliver':
    case 'turnin':
      return at(action.npc);
    case 'buy':
    case 'sell':
      return at(SHOPKEEPER);
    case 'upgradeTool':
      return at(SMITH);
    default:
      return null;
  }
}

/** True when the player is close enough (or the action needs no place). */
export function isInReach(a: Anchor | null, x: number, y: number): boolean {
  if (!a) return true;
  return a.spots.some(([sx, sy]) => Math.hypot(sx - x, sy - y) <= a.range);
}
