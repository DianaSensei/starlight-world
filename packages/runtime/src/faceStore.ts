/** The character's portrait (a data URL) as the HUD reads it; kept apart from faceShot so the HUD does not pull in the models. */
let url: string | null = null;
const listeners = new Set<() => void>();

export const currentFace = (): string | null => url;
export function onFaceChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
export function setFace(u: string): void {
  url = u;
  for (const fn of listeners) fn();
}
