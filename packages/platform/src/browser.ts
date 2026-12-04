import type { PlatformSdk } from './types';

/**
 * Browser host: localStorage for saves, window.fetch for the online server.
 * NOTE: secrets are kept in localStorage here (no OS keychain in a browser),
 * so only a session token may be stored there, never a password.
 */
export function createBrowserSdk(id = 'starlight-world', store: Storage = globalThis.localStorage): PlatformSdk {
  const ns = (key: string) => `${id}:${key}`;
  return {
    id,
    storage: {
      get: (key) => store.getItem(ns(key)),
      set: (key, value) => store.setItem(ns(key), value),
      remove: (key) => store.removeItem(ns(key)),
      key: ns,
    },
    http: { fetch: (input, init) => globalThis.fetch(input, init) },
    secrets: {
      get: async (key) => store.getItem(ns(`secret:${key}`)),
      set: async (key, value) => store.setItem(ns(`secret:${key}`), value),
      delete: async (key) => store.removeItem(ns(`secret:${key}`)),
    },
  };
}
