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
  /** Fractional tile → world px in the camera-free 2:1 isometric space. */
  tileToScreen(x: number, y: number): Vec2;
  /** World px → fractional tile. */
  screenToTile(sx: number, sy: number): Vec2;
  rotateDelta(dx: number, dy: number): Vec2;
  unrotateDelta(a: number, b: number): Vec2;
  sideOf(dx: number, dy: number): number;
  viewAngle(): number;
  zoom(): number;
  groundHeight(x: number, y: number): number;
}

/** The 2.5D isometric projection (its state is still driven by the iso module from GameCanvas). */
export const isoProjection: ViewProjection = {
  tileWidth: TILE_W,
  tileHeight: TILE_H,
  elevPx: ELEV_PX,
  tileToScreen,
  screenToTile,
  rotateDelta,
  unrotateDelta,
  sideOf,
  viewAngle: getViewAngle,
  zoom: getZoom,
  groundHeight,
};
