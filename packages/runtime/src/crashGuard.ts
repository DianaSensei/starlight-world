/**
 * Crash-loop guard for the 3D world. A browser that runs out of memory (Safari: "This webpage was reloaded
 * because it was using significant memory") kills the page without telling it, then reloads it, and the game
 * builds the same heavy scene again. While 3D is up a marker is kept; a normal exit clears it. Finding the
 * marker at the next start means the last page died. Two such deaths within a quarter of an hour put this start
 * in the light 2D mode instead, so the player is not stuck in a reload loop.
 */
export interface GuardStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const LIVE = 'starlight-world:3d-live';
const DEATHS = 'starlight-world:3d-deaths';
/** Deaths older than this are forgotten (ms). */
export const DEATH_WINDOW_MS = 15 * 60_000;
/** Deaths in the window that switch 3D off for this start. */
export const DEATH_LIMIT = 2;

function readDeaths(store: GuardStore, now: number): number[] {
  try {
    const list = JSON.parse(store.getItem(DEATHS) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((t): t is number => typeof t === 'number' && now - t < DEATH_WINDOW_MS) : [];
  } catch {
    return [];
  }
}

/** Call once before building the 3D world. True when 3D should stay off this time. Never throws. */
export function startGuard(store: GuardStore, now: number): { safe: boolean; deaths: number } {
  try {
    let deaths = readDeaths(store, now);
    if (store.getItem(LIVE) !== null) {
      deaths = [...deaths, now];
      store.removeItem(LIVE);
    }
    store.setItem(DEATHS, JSON.stringify(deaths));
    return { safe: deaths.length >= DEATH_LIMIT, deaths: deaths.length };
  } catch {
    return { safe: false, deaths: 0 };
  }
}

/** When the 2D fallback ends by itself: the moment the second-newest death leaves the window (ms from `now`), or null when nothing is waiting. */
export function retryDelayMs(store: GuardStore, now: number): number | null {
  try {
    const deaths = readDeaths(store, now).sort((a, b) => a - b);
    if (deaths.length < DEATH_LIMIT) return null;
    return Math.max(0, deaths[deaths.length - DEATH_LIMIT] + DEATH_WINDOW_MS - now) + 1000;
  } catch {
    return null;
  }
}

/** Forget every recorded death and the live marker (the player asked for 3D again). */
export function resetGuard(store: GuardStore): void {
  try {
    store.removeItem(LIVE);
    store.removeItem(DEATHS);
  } catch {
    // ignore
  }
}

/** The 3D world is up: from now on, finding this marker at the next start means the page died. */
export function markLive(store: GuardStore, now: number): void {
  try {
    store.setItem(LIVE, String(now));
  } catch {
    // storage blocked: the guard just does nothing
  }
}

/** A normal exit (page hidden, game closed): not a crash. */
export function markClean(store: GuardStore): void {
  try {
    store.removeItem(LIVE);
  } catch {
    // ignore
  }
}
