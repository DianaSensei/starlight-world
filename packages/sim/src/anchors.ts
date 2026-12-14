import type { Content } from '@starlight/content/content';
import type { Action } from './village';
import { buildVillage, findPath, type World } from './world/world';

/**
 * Where a player must stand to take an action, for a server that cannot trust
 * the client's own "I am next to them". Pure: it only reads content.
 *
 * Draft rules: a resident counts as present at any of their three places
 * (home / work / market) and anywhere on the walk between them, because the
 * server does not simulate where on their day they are.
 * Actions that do not need a place (eating, equipping, reading a dialogue)
 * return null.
 */
export interface Anchor {
  spots: [number, number][];
  /** How close, in tiles, a player must be to any of the spots. */
  range: number;
  /** Areas [x0, y0, x1, y1] (tiles) the player may also be inside or within `range` of. */
  rects?: [number, number, number, number][];
}

export const NPC_RANGE = 6;
/** How far outside a monster zone or chest area a fight may drift (monsters chase, the hero dodges). */
export const FIGHT_MARGIN = 14;
/** Who runs the market (Mira, buys the harvest), the seed stall (Pell) and the forge: the actions that need them anchor to their places. */
const SHOPKEEPER = 'merchant';
const SEED_SELLER = 'farmer';
const SMITH = 'smith';

let village: World | undefined;
const spotsCache = new WeakMap<Content, Map<string, [number, number][]>>();

/** A resident's places and the walked ways between them, a spot about every tile. Worked out once per resident. */
const npcSpots = (content: Content, id: string): [number, number][] => {
  let cache = spotsCache.get(content);
  if (!cache) spotsCache.set(content, (cache = new Map()));
  const known = cache.get(id);
  if (known) return known;
  const r = content.residents.find((x) => x.id === id);
  if (!r) return [];
  // Every gate open: where a resident walks does not depend on how far this player's story is.
  village ??= { ...buildVillage(), openStage: Infinity };
  const places = [r.places.home, r.places.work, r.places.market];
  const spots: [number, number][] = [...places];
  for (const [ax, ay] of places) {
    for (const [bx, by] of places) {
      if (ax === bx && ay === by) continue;
      let x = ax;
      let y = ay;
      for (const next of findPath(village, { x: ax, y: ay }, { x: bx, y: by }) ?? []) {
        const steps = Math.ceil(Math.hypot(next.x - x, next.y - y));
        for (let i = 1; i <= steps; i++) spots.push([x + ((next.x - x) * i) / steps, y + ((next.y - y) * i) / steps]);
        x = next.x;
        y = next.y;
      }
    }
  }
  cache.set(id, spots);
  return spots;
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
      // The seed stall is Pell's; Mira's market counts too (the old rule), so nobody who could buy before is turned away.
      return { spots: [...npcSpots(content, SEED_SELLER), ...npcSpots(content, SHOPKEEPER)], range: NPC_RANGE };
    case 'sell':
      // Spare gear is sold from the character sheet, wherever you are; the harvest goes to Mira.
      return content.goods.get(action.key)?.gear ? null : at(SHOPKEEPER);
    case 'shopBuy':
      return at(content.shopById.get(action.shop)?.npc ?? '');
    case 'barter':
      return at(content.barterById.get(action.offer)?.npc ?? '');
    case 'upgradeTool':
      return at(SMITH);
    case 'defeat':
    case 'hurt': {
      // Summoned minions have no zone of their own: any zone counts for them.
      const own = content.combat.zones.filter((z) => z.monster === action.monster);
      const zones = own.length ? own : content.combat.zones;
      return { spots: [], range: FIGHT_MARGIN, rects: zones.map((z) => z.area) };
    }
    case 'openChest':
      return { spots: [], range: FIGHT_MARGIN, rects: content.combat.chests.areas.map((a) => a.area) };
    default:
      return null;
  }
}

/** True when the player is close enough (or the action needs no place). */
export function isInReach(a: Anchor | null, x: number, y: number): boolean {
  if (!a) return true;
  if (a.spots.some(([sx, sy]) => Math.hypot(sx - x, sy - y) <= a.range)) return true;
  return (a.rects ?? []).some(([x0, y0, x1, y1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)) <= a.range);
}
