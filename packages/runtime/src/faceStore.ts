/** Portraits (data URLs) as the UI reads them; kept apart from faceShot so the UI does not pull in the models. */
export type Mood = 'normal' | 'smile' | 'angry' | 'sad';
let url: string | null = null;
const npcFaces = new Map<string, string>();
const listeners = new Set<() => void>();
let requester: ((id: string) => void) | null = null;

export const currentFace = (): string | null => url;
export function onFaceChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
const emit = () => {
  for (const fn of listeners) fn();
};
export function setFace(u: string): void {
  url = u;
  emit();
}

/** A resident's portrait, or null until it has been taken (the drawn bust shows meanwhile). Asks for it the first time. */
export function npcFace(id: string): string | null {
  const u = npcFaces.get(id) ?? null;
  if (!u && requester) requester(id);
  return u;
}
export function setNpcFace(id: string, u: string): void {
  npcFaces.set(id, u);
  emit();
}
/** The game registers how portraits are taken (needs the 3D models). */
export function setNpcFaceRequester(fn: ((id: string) => void) | null): void {
  requester = fn;
}
