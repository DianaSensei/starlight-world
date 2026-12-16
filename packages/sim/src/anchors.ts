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
/** How close to a plot tile, a pond or a workshop a player must be: the client works things from ~1.5 tiles; the rest is the lag between the hero and the last position the server accepted. */
export const WORK_RANGE = 4;
/** How far outside a monster zone or chest area a fight may drift (monsters chase, the hero dodges). */
export const FIGHT_MARGIN = 14;
/** Who runs the market (Mira, buys the harvest), the seed stall (Pell) and the forge: the actions that need them anchor to their places. */
const SHOPKEEPER = 'merchant';
const SEED_SELLER = 'farmer';
const SMITH = 'smith';

let village: World | undefined;
const spotsCache = new WeakMap<Content, Map<string, [number, number][]>>();

/** A resident's places and the walked ways between them on `world`, a spot about every tile. */
const routeSpots = (world: World, content: Content, id: string): [number, number][] => {
  const r = content.residents.find((x) => x.id === id);
  if (!r) return [];
  const places = [r.places.home, r.places.work, r.places.market];
  const spots: [number, number][] = [...places];
  for (const [ax, ay] of places) {
    for (const [bx, by] of places) {
      if (ax === bx && ay === by) continue;
      let x = ax;
      let y = ay;
      for (const next of findPath(world, { x: ax, y: ay }, { x: bx, y: by }) ?? []) {
        const steps = Math.ceil(Math.hypot(next.x - x, next.y - y));
        for (let i = 1; i <= steps; i++) spots.push([x + ((next.x - x) * i) / steps, y + ((next.y - y) * i) / steps]);
        x = next.x;
        y = next.y;
      }
    }
  }
  return spots;
};

/** The village with every gate open, worked out once: where a resident walks does not depend on how far this player's story is. */
const openVillage = (): World => (village ??= { ...buildVillage(), openStage: Infinity });

/** A resident's spots on the shared map. Worked out once per resident. */
const npcSpots = (content: Content, id: string): [number, number][] => {
  let cache = spotsCache.get(content);
  if (!cache) spotsCache.set(content, (cache = new Map()));
  const known = cache.get(id);
  if (known) return known;
  const spots = routeSpots(openVillage(), content, id);
  cache.set(id, spots);
  return spots;
};

/** The village as one player's terrain check sees it (their buildings, pens, bridges and gates), for routing residents the way their game does. */
const villageOn = (walk: (tx: number, ty: number) => boolean): World => {
  const base = openVillage();
  const blocked = base.blocked.map((row, y) => row.map((_, x) => !walk(x, y)));
  return { ...base, blocked, gates: [], openStage: Infinity };
};

/**
 * Where a player must stand for `action`. With `walk`, this player's own terrain check, a resident also counts as
 * present on the ways they walk round what this player built: their game routes residents on that map, so a house
 * across a road sends the resident several tiles off the shared route. It costs a few path searches, so a server
 * asks for it only after the shared-map anchor said no.
 */
export function anchorFor(action: Action, content: Content, walk?: (tx: number, ty: number) => boolean): Anchor | null {
  let own: World | undefined;
  const spotsOf = (npc: string): [number, number][] => (walk ? [...npcSpots(content, npc), ...routeSpots((own ??= villageOn(walk)), content, npc)] : npcSpots(content, npc));
  const at = (npc: string): Anchor => ({ spots: spotsOf(npc), range: NPC_RANGE });
  switch (action.kind) {
    case 'talk':
    case 'gift':
    case 'turnin':
      return at(action.npc);
    case 'deliver':
      // Handed in from the village notice board, wherever you are.
      return null;
    case 'buy':
      // The seed stall is Pell's; Mira's market counts too (the old rule), so nobody who could buy before is turned away.
      return { spots: [...spotsOf(SEED_SELLER), ...spotsOf(SHOPKEEPER)], range: NPC_RANGE };
    case 'sell':
      // Spare gear is sold from the character sheet, wherever you are; the harvest goes to Mira.
      return content.goods.get(action.key)?.gear ? null : at(SHOPKEEPER);
    case 'shopBuy':
      return at(content.shopById.get(action.shop)?.npc ?? '');
    case 'barter':
      return at(content.barterById.get(action.offer)?.npc ?? '');
    case 'upgradeTool':
      return at(SMITH);
    case 'till':
    case 'plant':
    case 'fertilize':
    case 'water':
    case 'harvest':
      return { spots: [[action.x, action.y]], range: WORK_RANGE };
    case 'fish':
    case 'autoFishStart': {
      const pond = openVillage().ponds.find((p) => p.id === action.pond);
      return pond ? { spots: [], range: WORK_RANGE, rects: [[pond.x0, pond.y0, pond.x0 + pond.w - 1, pond.y0 + pond.h - 1]] } : null; // a pond the player dug is not on the shared map
    }
    case 'queue':
    case 'collect':
    case 'upgradeStation': {
      const st = openVillage().stations.find((x) => x.id === action.station);
      return st ? { spots: [[st.x, st.y]], range: WORK_RANGE } : null; // a workshop the player built stands on their own plot
    }
    case 'defeat':
    case 'hurt': {
      // Summoned minions have no zone of their own: any zone counts for them.
      const own = content.combat.zones.filter((z) => z.monster === action.monster);
      const zones = own.length ? own : content.combat.zones;
      return { spots: [], range: FIGHT_MARGIN, rects: zones.map((z) => z.area) };
    }
    case 'openChest':
      // Only areas that can hold this tier: a gold chest is never found in the meadow.
      return { spots: [], range: FIGHT_MARGIN, rects: content.combat.chests.areas.filter((a) => (a.weights[action.tier] ?? 0) > 0).map((a) => a.area) };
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
