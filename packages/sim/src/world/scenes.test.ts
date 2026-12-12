import { describe, expect, it } from 'vitest';
import { DECOR_FOOTPRINT } from './decorData';
import { SCENE_DECOR, SCENE_NATURE, SCENES } from './scenes';
import { adjacentWalkable, buildVillage, findPath, walkable } from './world';

describe('the regions\' set pieces', () => {
  const world = buildVillage();
  const pieces = [...SCENE_DECOR.map(([, name, x, z]) => [name, x, z] as const), ...SCENE_NATURE.map(([name, x, z]) => [name, x, z] as const)];

  it('every piece stands on dry ground, off the trails and inside the map', () => {
    const wrong = pieces.filter(([, x, z]) => {
      const g = world.ground[Math.floor(z)]?.[Math.floor(x)];
      return g === undefined || g === 'water' || g === 'bridge';
    });
    expect(wrong).toEqual([]);
  });

  it('no two solid pieces share a tile centre', () => {
    const solid = pieces.filter(([n]) => (DECOR_FOOTPRINT[n] ?? 0) > 0).map(([, x, z]) => `${Math.floor(x)},${Math.floor(z)}`);
    expect(solid.filter((k, i) => solid.indexOf(k) !== i)).toEqual([]);
  });

  it('the planted trees stand on dry ground', () => {
    const wet = world.props.filter((p) => p.id?.startsWith('scene-tree') && world.ground[p.y][p.x] === 'water');
    expect(wet).toEqual([]);
  });

  it('each one can be walked up to', () => {
    const open = { ...world, openStage: 99, flags: new Proxy({}, { get: () => '1' }) as Record<string, string> };
    const lost = SCENES.filter((s) => {
      for (let r = 0; r <= s.clear; r++) {
        const t = walkable(open, s.x, s.y + r) ? { x: s.x, y: s.y + r } : adjacentWalkable(open, { x: s.x, y: s.y + r }, world.spawn);
        if (t && findPath(open, world.spawn, t, 200000)) return false;
      }
      return true;
    }).map((s) => s.id);
    expect(lost).toEqual([]);
  });
});
