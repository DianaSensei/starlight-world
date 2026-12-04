import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { mergeState, PLAYER_KEYS, splitState, WORLD_KEYS } from './stateSplit';
import { advance, newVillage } from './village';
import { buildVillage } from './world/world';

const fresh = () => newVillage(CONTENT, [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }], 3, 0, buildVillage().nodes);

describe('WorldState / PlayerState split', () => {
  it('lists are disjoint', () => {
    expect(WORLD_KEYS.filter((k) => (PLAYER_KEYS as readonly string[]).includes(k))).toEqual([]);
  });

  it('every key of a real state is owned by exactly one side', () => {
    const s = advance(fresh(), 3_600_000, CONTENT).state;
    const owned = new Set<string>([...WORLD_KEYS, ...PLAYER_KEYS]);
    expect(Object.keys(s).filter((k) => !owned.has(k))).toEqual([]);
  });

  it('split then merge returns an identical state', () => {
    const s = advance(fresh(), 3_600_000, CONTENT).state;
    const { world, player } = splitState(s);
    expect(mergeState(world, player)).toEqual(s);
    expect(Object.keys(world).some((k) => (PLAYER_KEYS as readonly string[]).includes(k))).toBe(false);
  });

  it('two players share one world: a node taken by player A shows in player B state', () => {
    const base = fresh();
    const { world, player } = splitState(base);
    const nodeId = Object.keys(world.nodes)[0] ?? 'x';
    const world2 = { ...world, nodes: { ...world.nodes, [nodeId]: { ...(world.nodes[nodeId] ?? {}), takenMs: 1 } } } as typeof world;
    const a = mergeState(world2, player);
    const b = mergeState(world2, { ...player, gold: player.gold + 5 });
    expect(a.nodes).toBe(b.nodes);
    expect(b.gold).toBe(base.gold + 5);
    expect(a.gold).toBe(base.gold);
  });
});
