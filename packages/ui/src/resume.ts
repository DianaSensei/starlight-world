/**
 * Which way this browser played last, so a reload goes straight back into that character instead of the mode menu.
 * Kept per device in localStorage; leaving the game on purpose shows the menu once (sessionStorage flag).
 */
export type LastPlay = { mode: 'offline' | 'online' | 'lan'; url?: string; name?: string };

const LAST = 'starlight-world:last-play';
const SKIP = 'starlight-world:skip-resume';

export function readLastPlay(): LastPlay | null {
  try {
    const v = JSON.parse(localStorage.getItem(LAST) ?? 'null') as LastPlay | null;
    return v && (v.mode === 'offline' || v.mode === 'online' || v.mode === 'lan') ? v : null;
  } catch {
    return null;
  }
}

export function rememberPlay(p: LastPlay): void {
  try {
    localStorage.setItem(LAST, JSON.stringify(p));
    sessionStorage.removeItem(SKIP); // playing again: the next reload resumes
  } catch {
    /* storage blocked: the menu shows each visit */
  }
}

export function skipResumeOnce(): void {
  try {
    sessionStorage.setItem(SKIP, '1');
  } catch {
    /* ignore */
  }
}

/** True once after the player left a game on purpose; the flag is cleared by asking. */
export function takeSkipResume(): boolean {
  try {
    const v = sessionStorage.getItem(SKIP) === '1';
    sessionStorage.removeItem(SKIP);
    return v;
  } catch {
    return false;
  }
}
