import { describe, expect, it } from 'vitest';
import { DECOR, DECOR_FOOTPRINT, NATURE_DECOR, decorTiles } from './decorData';
import { buildVillage, walkable } from './world';

describe('set dressing is solid', () => {
  it('every decor model has a footprint entry (0 = walkable on purpose)', () => {
    const names = new Set([...DECOR.map((d) => d[1]), ...NATURE_DECOR.map((d) => d[0])]);
    const missing = [...names].filter((n) => !(n in DECOR_FOOTPRINT));
    expect(missing).toEqual([]);
  });
  it('every solid decor tile is blocked in the shared walkability map, and the spawn and doorways stay free', () => {
    const W = buildVillage();
    const open = decorTiles().filter((t) => walkable(W, t.x, t.y));
    expect(open.map((t) => `${t.name}@${t.x},${t.y}`)).toEqual([]);
    expect(walkable(W, Math.round(W.spawn.x), Math.round(W.spawn.y))).toBe(true);
  });
  it('a piece only closes a neighbouring tile it reaches well into, never a sliver', () => {
    const W = buildVillage();
    const own = new Set<string>();
    for (const [name, cx, cz] of [...DECOR.map((d) => [d[1], d[2], d[3]] as const), ...NATURE_DECOR.map((d) => [d[0], d[1], d[2]] as const)]) if ((DECOR_FOOTPRINT[name] ?? 0) > 0) own.add(`${Math.floor(cx)},${Math.floor(cz)}`);
    const solid = decorTiles().filter((t) => !own.has(`${t.x},${t.y}`));
    for (const t of solid) expect(walkable(W, t.x, t.y), `${t.name}@${t.x},${t.y}`).toBe(false);
    // 279 tiles were closed before, 98 of them by less than 0.3 of a tile.
    expect(new Set(decorTiles().map((t) => `${t.x},${t.y}`)).size).toBeLessThan(200);
  });
  it('a bale, a log pile and a barrel cannot be walked into', () => {
    const W = buildVillage();
    for (const [x, y] of [[8, 26], [10, 21], [9, 21], [24, 15]]) expect(walkable(W, x, y), `${x},${y}`).toBe(false);
  });
  it('the carpenter\'s yard leaves the footpath from the home door to the road and a lane south of the stock open', () => {
    const W = buildVillage();
    for (const [x, y] of [[6, 18], [7, 18], [8, 18], [9, 18], [10, 18], [8, 20], [9, 20], [10, 22], [10, 23], [10, 24]]) expect(walkable(W, x, y), `${x},${y}`).toBe(true);
  });
});
