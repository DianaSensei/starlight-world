import { describe, expect, it } from 'vitest';
import { lodLevelOf } from './characterLod';

describe('character LOD identification', () => {
  it('reads the lod extras of the mesh or its gltfpack wrapper parent', () => {
    expect(lodLevelOf('Mesh_0', 0)).toBe(0);
    expect(lodLevelOf('mesh', undefined, 'LOD1', 1)).toBe(1);
    expect(lodLevelOf('', undefined, 'LOD2:hero#3', undefined)).toBe(2);
  });
  it('falls back to mesh names carrying LOD and plain meshes are LOD 0', () => {
    expect(lodLevelOf('LOD1:hero#2', undefined)).toBe(1);
    expect(lodLevelOf('sword', undefined, 'hand', undefined)).toBe(0);
  });
  it('ignores bogus extras', () => {
    expect(lodLevelOf('x', 'far', 'LOD0:hero#1', null)).toBe(0);
    expect(lodLevelOf('x', -3)).toBe(0);
  });
});
