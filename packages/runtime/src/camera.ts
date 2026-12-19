/** Which camera the player wants: the default 2.5D isometric view, or a free 3D perspective orbit. */
export type CameraMode = '2.5d' | '3d';

/** localStorage key for the player's camera choice. */
export const CAMERA_MODE_KEY = 'starlight-world:camera-mode';

let mode: CameraMode = '3d';

export const cameraMode = (): CameraMode => mode;
export const setCameraMode = (m: CameraMode): void => {
  mode = m;
};

export const isCameraMode = (v: unknown): v is CameraMode => v === '2.5d' || v === '3d';

/**
 * Resolve the camera for this page: `?camera=2.5d` (or `?camera=3d`) wins, else the stored preference, else the 3D third-person view.
 * Accepts a few legacy spellings (`2d`, `iso`) for the 2.5D view.
 */
export function cameraModeFrom(search: string, stored: string | null): CameraMode {
  const q = new URLSearchParams(search).get('camera');
  if (q === '3d') return '3d';
  if (q === '2.5d' || q === '2d' || q === 'iso') return '2.5d';
  return isCameraMode(stored) ? stored : '3d';
}

/** localStorage key for the 3D mouse-look sensitivity (a multiplier; 1 = the default speed). */
export const MOUSE_SENS_KEY = 'starlight-world:mouse-sens';
export const MOUSE_SENS_MIN = 0.3;
export const MOUSE_SENS_MAX = 3;

/** Clamp a stored or typed value to the allowed range; anything unreadable is the default 1. */
export function clampMouseSens(v: unknown): number {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? Math.min(MOUSE_SENS_MAX, Math.max(MOUSE_SENS_MIN, n)) : 1;
}

let sens: number | null = null;

/** Current mouse-look multiplier. Read from storage once, then kept in memory; the menu slider updates it live. */
export const mouseSens = (): number => {
  if (sens === null) {
    try {
      sens = clampMouseSens(localStorage.getItem(MOUSE_SENS_KEY));
    } catch {
      sens = 1;
    }
  }
  return sens;
};
export const setMouseSens = (v: number): void => {
  sens = clampMouseSens(v);
  try {
    localStorage.setItem(MOUSE_SENS_KEY, String(sens));
  } catch {
    // storage blocked: the value only lasts for this page
  }
};
