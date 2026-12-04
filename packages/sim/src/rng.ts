/**
 * Seeded randomness for the rules engine. Anything in `sim` that needs random
 * numbers takes an `Rng` argument instead of reaching for Math.random, so a
 * server (or a replay test) can reproduce a run from its seed alone.
 */
export type Rng = () => number;

/** mulberry32: small, fast, good enough for gameplay. Returns floats in [0, 1). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Non-reproducible randomness for the offline client only (cosmetic or
 * single-player variation). Server code must never pass this.
 */
export const ambientRng: Rng = () => Math.random();
