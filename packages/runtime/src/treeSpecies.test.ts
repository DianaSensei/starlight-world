import { describe, expect, it } from 'vitest';
import { treeSpecies } from './treeSpecies';

describe('treeSpecies', () => {
  it('is stable per tile and shows all three species across the map', () => {
    const seen = new Set<string>();
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) seen.add(treeSpecies(x, y));
    expect([...seen].sort()).toEqual(['fruit', 'oak', 'pine']);
    expect(treeSpecies(7, 9)).toBe(treeSpecies(7, 9));
  });
});
