/**
 * Delta messages: the parts of a player's state, and the moves of the players
 * near them, that changed since the last message. A client that says
 * `caps: ['delta']` in its hello gets these instead of a whole snapshot every
 * tick and a whole presence list every time anyone nearby moves.
 *
 * A state path is one key of `VillageState`, or a key and one key inside an
 * object-valued field (`['npcs', 'mira']`). The server never goes deeper, so a
 * client applies a delta with two shallow copies at most per field.
 */
import type { VillageState } from '@starlight/sim/village';

/** A top-level field of the state, or one entry inside an object-valued field. */
export type StatePath = [string] | [string, string];
/** A path and the new value found there. */
export type StateSet = [StatePath, unknown];

/** Another player in view: `[id, x, y]`, with the name added the first time this viewer sees them (or when it changes). */
export type PresenceEntry = [string, number, number] | [string, number, number, string];

/** Capabilities a client can announce in its hello. Unknown ones are dropped, so an older server or client simply ignores a newer one. */
export const CLIENT_CAPS = ['delta'] as const;
export type ClientCap = (typeof CLIENT_CAPS)[number];

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * `state` with a delta applied, as a new object: changed fields and the
 * object fields that hold a changed entry are copied, everything else is
 * shared with `state`. Null when the delta does not fit the state (a path
 * into a field that is not an object, or a key that could reach a prototype):
 * the client then asks for a whole snapshot again.
 */
export function applyStateDelta(state: VillageState, set: readonly StateSet[], del: readonly StatePath[] = []): VillageState | null {
  const next: Record<string, unknown> = { ...(state as unknown as Record<string, unknown>) };
  const copied = new Set<string>();
  const inner = (key: string): Record<string, unknown> | null => {
    const v = next[key];
    if (!isPlainObject(v)) return null;
    if (copied.has(key)) return v;
    const c = { ...v };
    next[key] = c;
    copied.add(key);
    return c;
  };
  for (const [path, value] of set) {
    if (path.some((k) => FORBIDDEN.has(k))) return null;
    if (path.length === 1) {
      next[path[0]] = value;
      copied.delete(path[0]);
      continue;
    }
    // An entry in a field the client does not have yet starts that field.
    if (next[path[0]] === undefined) {
      next[path[0]] = {};
      copied.add(path[0]);
    }
    const o = inner(path[0]);
    if (!o) return null;
    o[path[1]] = value;
  }
  for (const path of del) {
    if (path.some((k) => FORBIDDEN.has(k))) return null;
    if (path.length === 1) {
      delete next[path[0]];
      continue;
    }
    const o = inner(path[0]);
    if (!o) return null;
    delete o[path[1]];
  }
  return next as unknown as VillageState;
}

/** A presence delta applied to the players this client sees, in place. Returns the full list to hand to the interpolator. */
export function applyPresenceDelta(seen: Map<string, { id: string; name: string; x: number; y: number }>, upsert: readonly PresenceEntry[], gone: readonly string[] = []): { id: string; name: string; x: number; y: number }[] {
  for (const id of gone) seen.delete(id);
  for (const e of upsert) {
    const [id, x, y] = e;
    const name = e.length === 4 ? e[3] : seen.get(id)?.name ?? '';
    seen.set(id, { id, name, x, y });
  }
  return [...seen.values()];
}

/** The announced capabilities this side knows, or null when `v` is not a short list of short strings. */
export function parseCaps(v: unknown): ClientCap[] | null {
  if (!Array.isArray(v) || v.length > 8) return null;
  const out: ClientCap[] = [];
  for (const c of v) {
    if (typeof c !== 'string' || c.length > 24) return null;
    if ((CLIENT_CAPS as readonly string[]).includes(c) && !out.includes(c as ClientCap)) out.push(c as ClientCap);
  }
  return out;
}
