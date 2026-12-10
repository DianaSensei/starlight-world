/** The kit of the scene being built. The builders of figures are plain functions called by the game, so they reach it here. */
import type { Kit } from './kit';

let kit: Kit | null = null;
export const setKit = (k: Kit | null): void => {
  kit = k;
};
export const K = (): Kit => {
  if (!kit) throw new Error('3D scene not created yet');
  return kit;
};
