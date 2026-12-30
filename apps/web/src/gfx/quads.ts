import type { Mesh } from '@babylonjs/core/Meshes/mesh';

/**
 * Shows the first `n` of the squares that a mesh has room for. `lists`: name, numbers and how many of them each corner has. Only what is
 * shown goes to the card, once a picture: most of the room is empty most of the time.
 */
export function showSquares(m: Mesh, n: number, lists: readonly (readonly [kind: string, all: Float32Array, wide: number])[]): void {
  m.setEnabled(n > 0);
  if (!n) return;
  m.subMeshes[0].indexCount = n * 6;
  for (const [kind, all, wide] of lists) m.getVertexBuffer(kind)!.updateDirectly(all.subarray(0, n * 4 * wide), 0);
}
