/**
 * The player's own settings (HUD places, zoom, panel switches, …). They are kept in this browser's
 * localStorage so they work at once and offline, and, when the player is online, also on the server,
 * so they follow the player to another device or a cleared browser.
 *
 * Keys are the part of the localStorage key after `starlight-world:` ("hud:goals", "pref:minimap",
 * "zoom"); only those families are synced.
 */
const PREFIX = 'starlight-world:';
const SYNCED = /^(hud:|pref:|zoom$)/;
/** What the server accepts as a value (see net-protocol MAX_PREF_VALUE). */
const MAX_VALUE = 512;
/** What the server keeps in all (net-protocol MAX_PREFS_STORED). */
const MAX_KEYS = 64;

export interface PrefsSink {
  /** True when the values were sent; false when offline (they are sent again on the next sync). */
  send(values: Record<string, string | null>): boolean;
}

let sink: PrefsSink | null = null;
/** Keys changed here that the server has not been told about yet. */
const dirty = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

export function getPref(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function setPref(key: string, value: string | null): void {
  if (getPref(key) === value) return;
  try {
    if (value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, value);
  } catch {
    // storage blocked: the setting lasts for this visit (and the server copy below)
  }
  if (!SYNCED.test(key)) return;
  dirty.add(key);
  if (!sink || timer) return;
  // A drag writes many times: send the last value once things settle.
  timer = setTimeout(flush, 400);
}

function flush(): void {
  timer = null;
  if (!sink || dirty.size === 0) return;
  const values: Record<string, string | null> = {};
  for (const k of dirty) {
    const v = getPref(k);
    if (v === null || v.length <= MAX_VALUE) values[k] = v;
  }
  if (Object.keys(values).length === 0 || sink.send(values)) dirty.clear();
}

function localKeys(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX) && SYNCED.test(k.slice(PREFIX.length))) out.push(k.slice(PREFIX.length));
    }
  } catch {
    // storage blocked
  }
  return out;
}

/**
 * Called when the server tells us what it has kept (on every welcome). The server's copy wins, except
 * for what was changed here since it last heard from us; what only this browser has is sent up once.
 */
export function syncPrefs(remote: Record<string, string>, to: PrefsSink): void {
  sink = to;
  for (const [k, v] of Object.entries(remote)) {
    if (dirty.has(k) || !SYNCED.test(k)) continue;
    try {
      localStorage.setItem(PREFIX + k, v);
    } catch {
      // storage blocked
    }
  }
  const known = new Set(Object.keys(remote));
  let room = MAX_KEYS - known.size;
  for (const k of localKeys()) {
    if (known.has(k)) continue;
    if (room-- <= 0) break;
    dirty.add(k);
  }
  flush();
}

/** Stops sending (the game was left). Local changes keep being collected for the next sync. */
export function detachPrefs(): void {
  sink = null;
  if (timer) clearTimeout(timer);
  timer = null;
}
