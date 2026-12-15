/**
 * The rings under people's feet (your own, other players', the rally aura), painted on the 3D ground layer so they lie
 * flat in either camera and pass under the figures instead of being drawn over their legs.
 *
 * Sizes are in tiles, matched to the screen ellipses they replace at zoom 1: the iso view draws a circle of radius r
 * tiles about 45 px across per tile of radius (32 * sqrt 2), so the old 17 px ring is r = 0.38 and a 2 px line is
 * 0.044 tiles wide. Being on the ground, they now grow with the zoom like the figures.
 */
import type { GroundShapes, Rgb } from './world3d/groundFx';

const HERO: Rgb = [141, 245, 141];
const RALLY: Rgb = [255, 179, 71];

/** The green ring under the hero: a soft halo and a bright core line. */
export function heroRing(g: GroundShapes, x: number, y: number): void {
  g.ring(x, y, 0.332, 0.42, HERO, 0.35);
  g.ring(x, y, 0.354, 0.398, HERO, 1);
}

/** Another player's ring in their tunic colour, which tells players apart. */
export function playerRing(g: GroundShapes, x: number, y: number, color: Rgb): void {
  g.ring(x, y, 0.376, 0.42, color, 0.8);
}

/** The rally buff's warm aura, pulsing (`time` in seconds). */
export function rallyRing(g: GroundShapes, x: number, y: number, time: number): void {
  g.ring(x, y, 0.418, 0.467, RALLY, 0.35 + 0.15 * Math.sin(time * 7));
}

const parsed = new Map<string, Rgb>();
/** '#rrggbb' as 0..255 channels, parsed once per colour. */
export function hexRgb(hex: string): Rgb {
  let c = parsed.get(hex);
  if (!c) {
    const n = Number.parseInt(hex.slice(1, 7), 16);
    c = Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [255, 255, 255];
    parsed.set(hex, c);
  }
  return c;
}
