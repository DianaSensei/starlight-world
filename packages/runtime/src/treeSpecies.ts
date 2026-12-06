/** Which species a tree tile shows (the same pick for the 3D model and the hover label): oak, pine or fruit tree. */
import { hash2 } from './sprites';

export type TreeSpecies = 'oak' | 'pine' | 'fruit';

export const TREE_NAME: Record<TreeSpecies | 'dead', string> = { oak: 'cây sồi', pine: 'cây thông', fruit: 'cây ăn quả', dead: 'cây khô' };

export function treeSpecies(x: number, y: number): TreeSpecies {
  const r = hash2(x * 5 + 3, y * 11 + 1);
  return r < 0.4 ? 'oak' : r < 0.82 ? 'pine' : 'fruit';
}
