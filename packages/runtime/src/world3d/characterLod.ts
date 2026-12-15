/**
 * Which LOD level a loaded mesh belongs to. The character export puts the chain in one GLB with `lod` extras on the
 * mesh wrapper nodes (gltfpack keeps those on a parent node above the mesh); a plain model without a chain is LOD 0.
 */
export function lodLevelOf(
  name: string,
  extrasLod?: unknown,
  parentName?: string | null,
  parentExtrasLod?: unknown,
): number {
  for (const [nm, ex] of [
    [name, extrasLod],
    [parentName ?? '', parentExtrasLod],
  ] as const) {
    if (typeof ex === 'number' && Number.isFinite(ex)) return Math.max(0, Math.trunc(ex));
    const m = /LOD(\d+)(?::|$)/.exec(nm);
    if (m) return Number(m[1]);
  }
  return 0;
}
