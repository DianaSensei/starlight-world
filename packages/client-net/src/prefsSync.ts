import type { Prefs } from '@starlight/net-protocol';
import type { GameClient } from './client';

/** Browser keys that belong to the player and follow the character to the server. (`pref:3d` is about this device, so it stays here.) */
const SYNCED = /^starlight-world:(hud:|pref:(?!3d$)|zoom$)/;
const MAX_VALUE = 512;
const MAX_KEYS = 40;

/** The player's settings as they are in this browser. */
export function collectPrefs(storage: Pick<Storage, 'length' | 'key' | 'getItem'>): Prefs {
  const out: Prefs = {};
  try {
    for (let i = 0; i < storage.length && Object.keys(out).length < MAX_KEYS; i++) {
      const k = storage.key(i);
      if (!k || !SYNCED.test(k)) continue;
      const v = storage.getItem(k);
      if (v !== null && v.length <= MAX_VALUE) out[k] = v;
    }
  } catch {
    // storage blocked: nothing to send
  }
  return out;
}

/** Make this browser's settings equal to the server's (what the server has wins, keys it lacks are removed). */
export function applyPrefs(storage: Pick<Storage, 'length' | 'key' | 'setItem' | 'removeItem' | 'getItem'>, prefs: Prefs): void {
  try {
    for (const k of Object.keys(collectPrefs(storage))) if (!(k in prefs)) storage.removeItem(k);
    for (const [k, v] of Object.entries(prefs)) if (SYNCED.test(k)) storage.setItem(k, v);
  } catch {
    // storage blocked: the settings apply to this visit only
  }
}

const same = (a: Prefs, b: Prefs): boolean => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

export interface PrefsSync {
  /** Pass as `onPrefs` of the client options. */
  onPrefs(server: Prefs | undefined): void;
  /** Look at the browser now and send if it changed. Called on a timer and when the game wants a sure save. */
  flush(): void;
  stop(): void;
}

/**
 * Keeps the player's settings on the server. On each welcome the server's set is applied to this browser
 * (a server with none yet receives this browser's, so nothing dragged before is lost); after that, changes
 * made here are sent within `everyMs`.
 */
export function createPrefsSync(storage: Storage, everyMs = 1500): PrefsSync & { attach(client: GameClient): void } {
  let client: GameClient | null = null;
  let last: Prefs | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  const flush = (): void => {
    if (!client || last === null) return;
    const now = collectPrefs(storage);
    if (same(now, last)) return;
    last = now;
    client.sendPrefs(now);
  };
  return {
    onPrefs(server) {
      // Changed here while the connection was down: those are newer than what the server kept, so they win.
      if (last !== null && !same(collectPrefs(storage), last)) {
        flush();
        return;
      }
      if (server && Object.keys(server).length > 0) {
        applyPrefs(storage, server);
        last = server;
      } else {
        last = {};
        flush();
      }
    },
    flush,
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    attach(c) {
      client = c;
      timer = setInterval(flush, everyMs);
      c.onClose(() => {
        flush();
        if (timer) clearInterval(timer);
        timer = null;
      });
    },
  };
}
