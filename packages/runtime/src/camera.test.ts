import { describe, expect, it } from 'vitest';
import { CAMERA_MODE_KEY, cameraModeFrom, isCameraMode } from './camera';

describe('camera mode preference', () => {
  it('defaults to the 2.5D isometric view', () => {
    expect(cameraModeFrom('', null)).toBe('2.5d');
    expect(cameraModeFrom('', 'nonsense')).toBe('2.5d');
  });
  it('restores a stored 3D choice', () => {
    expect(cameraModeFrom('', '3d')).toBe('3d');
    expect(cameraModeFrom('?foo=1', '2.5d')).toBe('2.5d');
  });
  it('lets the address override the stored choice', () => {
    expect(cameraModeFrom('?camera=3d', '2.5d')).toBe('3d');
    expect(cameraModeFrom('?camera=2.5d', '3d')).toBe('2.5d');
    expect(cameraModeFrom('?camera=2d', '3d')).toBe('2.5d');
    expect(cameraModeFrom('?camera=3d', null)).toBe('3d');
  });
  it('recognises the two values and names its storage key', () => {
    expect(isCameraMode('3d')).toBe(true);
    expect(isCameraMode('2.5d')).toBe(true);
    expect(isCameraMode('orbit')).toBe(false);
    expect(CAMERA_MODE_KEY).toBe('starlight-world:camera-mode');
  });
});
