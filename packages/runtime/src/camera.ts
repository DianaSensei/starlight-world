/** Which camera the player wants: the default 2.5D isometric view, or a free 3D perspective orbit. */
export type CameraMode = '2.5d' | '3d';

/** localStorage key for the player's camera choice. */
export const CAMERA_MODE_KEY = 'starlight-world:camera-mode';

let mode: CameraMode = '2.5d';

export const cameraMode = (): CameraMode => mode;
export const setCameraMode = (m: CameraMode): void => {
  mode = m;
};

export const isCameraMode = (v: unknown): v is CameraMode => v === '2.5d' || v === '3d';

/**
 * Resolve the camera for this page: `?camera=3d` (or `?camera=2.5d`) wins, else the stored preference, else 2.5D.
 * Accepts a few legacy spellings (`2d`, `iso`) for the 2.5D view.
 */
export function cameraModeFrom(search: string, stored: string | null): CameraMode {
  const q = new URLSearchParams(search).get('camera');
  if (q === '3d') return '3d';
  if (q === '2.5d' || q === '2d' || q === 'iso') return '2.5d';
  return isCameraMode(stored) ? stored : '2.5d';
}
