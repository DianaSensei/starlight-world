import type { Snap } from '@starlight/sim';

export interface Photo {
  id: number;
  /** When it was taken, on the clock of this computer. */
  at: number;
  /** Where, and at what hour of the town. */
  where: string;
  who: string[];
  of: Snap[];
  blob: Blob;
}
/** The oldest picture makes room once there are this many. */
export const ROOM = 80;

/** Pictures stay in this browser: they are too big for the save, and nobody else's business. */
let db: Promise<IDBDatabase> | undefined;
const open = (): Promise<IDBDatabase> => (db ??= new Promise((ok, no) => {
  const r = indexedDB.open('phodau', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error ?? new Error('indexedDB'));
}));
async function ask<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await open();
  return new Promise((ok, no) => {
    const t = d.transaction('photos', mode);
    const r = f(t.objectStore('photos'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => no(t.error ?? new Error('indexedDB'));
  });
}

/** Newest first. */
export const photos = async (): Promise<Photo[]> => ((await ask('readonly', (s) => s.getAll())) as Photo[]).reverse();
/** How many pictures there are, as far as is known without asking again. */
export let kept = 0;
export async function forget(id: number): Promise<void> {
  await ask('readwrite', (s) => s.delete(id));
  kept = Math.max(0, kept - 1);
}
export async function keep(p: Omit<Photo, 'id'>): Promise<void> {
  await ask('readwrite', (s) => s.add(p));
  const keys = (await ask('readonly', (s) => s.getAllKeys())) as number[];
  for (const k of keys.slice(0, Math.max(0, keys.length - ROOM))) await forget(k);
  kept = Math.min(ROOM, keys.length);
}
export async function count(): Promise<number> {
  return (kept = await ask('readonly', (s) => s.count()));
}
