import type { PlatformSdk } from './types';

/** Read a JSON value from sdk.storage, falling back to `initial` on a miss or a corrupt value. */
export function readState<T>(sdk: PlatformSdk, key: string, initial: T): T {
  const raw = sdk.storage.get(key);
  if (raw == null) return initial;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return initial;
  }
}

export function writeState<T>(sdk: PlatformSdk, key: string, value: T): void {
  sdk.storage.set(key, JSON.stringify(value));
}
