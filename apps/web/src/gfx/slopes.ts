import { coldness, fireness, MAP, MAP_D, MAP_W, noise2, qAxis, qMul, qYaw, v3, type Quat, type Terrain, type Vec } from '@starlight/sim';

/** What lives where it is too steep for grass and trees. */
export type SlopeKind = 'fern' | 'vine' | 'scree' | 'screedark' | 'rocksnow' | 'grass';
const X = v3(1, 0, 0);

/** Ferns, hanging vines, tufts of grass and broken stone on every steep side above the water, the same way every time. */
export function slopes(t: Terrain, density: number, free: (x: number, z: number, m?: number) => boolean, put: (kind: SlopeKind, at: Vec, q: Quat, size: number, yaw: number) => void): void {
  // Numbers of its own, so that nothing on the meadows moves when something changes here.
  let s = 4711;
  const r = (): number => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let i = 0, n = Math.floor(42000 * density); i < n; i++) {
    const [x, z, k, size, turn] = [MAP.x0 + 3 + r() * (MAP_W - 6), MAP.z0 + 3 + r() * (MAP_D - 6), r(), r(), r() - 0.5];
    const y = t.at(x, z);
    if (y < 0.7) continue;
    const gx = (t.at(x + 0.7, z) - t.at(x - 0.7, z)) / 1.4;
    const gz = (t.at(x, z + 0.7) - t.at(x, z - 0.7)) / 1.4;
    const steep = Math.hypot(gx, gz);
    if (steep < 0.62 || !free(x, z, 0.4)) continue;
    const lean = Math.atan(steep);
    const yaw = Math.atan2(-gx, -gz) + turn * 0.7;
    /** Lies on the slope as if it were level ground, or leans only part of the way. */
    const lie = (part: number): Quat => qMul(qYaw(yaw), qAxis(X, lean * part));
    const at = (d: number): Vec => v3(x, y + d, z);
    if (fireness(x, z) > 0.45) {
      if (k < 0.2) put('screedark', at(-0.03), lie(1), 0.7 + size * 1.1, yaw);
      continue;
    }
    if (coldness(x, z) > 0.5) {
      if (k < 0.045) put('rocksnow', at(-0.1), lie(0.5), 0.35 + size * 0.4, yaw);
      continue;
    }
    // Plants keep together in damp corners; stone comes to rest everywhere.
    const damp = noise2(x * 0.11 + 7, z * 0.11, 3);
    if (k < 0.06) put('scree', at(-0.03), lie(1), 0.6 + size * 0.9, yaw);
    else if (steep < 1 && k < 0.5) put('grass', at(-0.06), lie(0.35), 0.55 + size * 0.5, yaw);
    else if (damp > -0.12 && k < 0.66) put('fern', at(-0.02), lie(0.55), 0.95 + size * 0.95, yaw);
    else if (damp > 0 && steep > 0.85 && k < 0.78) put('vine', at(0.04), qMul(qYaw(yaw), qAxis(X, lean - Math.PI / 2)), 1 + size * 0.8, yaw);
  }
}
