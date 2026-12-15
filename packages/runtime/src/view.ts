/**
 * Projection contract for everything drawn over the 3D world: labels, health bars, floating text, telegraphs,
 * combat effects and picking. The 2.5D camera uses `isoProjection`; a 3D camera will provide its own
 * implementation backed by the Babylon camera, so no overlay code talks to the iso module's globals directly.
 */
import {
  ELEV_PX,
  TILE_H,
  TILE_W,
  getViewAngle,
  getZoom,
  groundHeight,
  rotateDelta,
  screenToTile,
  sideOf,
  tileToScreen,
  unrotateDelta,
} from '@starlight/sim/world/iso';
import type { Vec2 } from '@starlight/sim/data/model';

export interface ViewProjection {
  readonly tileWidth: number;
  readonly tileHeight: number;
  readonly elevPx: number;
  /**
   * True when `tileToScreen` already returns CSS pixel offsets from the viewport centre for a live 3D camera
   * (the renderer then draws at centre + offset instead of subtracting its own world-pixel camera).
   * False for the camera-free 2.5D isometric space.
   */
  readonly screenSpace: boolean;
  /** Fractional tile → world px / screen offset (ground level). */
  tileToScreen(x: number, y: number): Vec2;
  /** The same point `h` world units above the ground (heads, roofs, bubbles). */
  tileToScreenH(x: number, y: number, h: number): Vec2;
  /** CSS pixels per world unit of height at tile (x, y). */
  heightPx(x: number, y: number): number;
  /** World px → fractional tile. */
  screenToTile(sx: number, sy: number): Vec2;
  rotateDelta(dx: number, dy: number): Vec2;
  unrotateDelta(a: number, b: number): Vec2;
  sideOf(dx: number, dy: number): number;
  viewAngle(): number;
  zoom(): number;
  groundHeight(x: number, y: number): number;
  /** Advance the camera's follow smoothing toward the hero's tile (no-op for the iso projection). */
  follow(x: number, y: number, dt: number): void;
}

/** The 2.5D isometric projection (its state is still driven by the iso module from GameCanvas). */
export const isoProjection: ViewProjection = {
  tileWidth: TILE_W,
  tileHeight: TILE_H,
  elevPx: ELEV_PX,
  screenSpace: false,
  tileToScreen,
  tileToScreenH: (x, y, h) => {
    const s = tileToScreen(x, y);
    return { x: s.x, y: s.y - h * ELEV_PX * getZoom() };
  },
  heightPx: () => ELEV_PX * getZoom(),
  screenToTile,
  rotateDelta,
  unrotateDelta,
  sideOf,
  viewAngle: getViewAngle,
  zoom: getZoom,
  groundHeight,
  follow: () => {},
};
