/**
 * Wire protocol between a Starlight client and a server (LAN host or Global).
 * Pure types and functions only: no sockets, no Node, no DOM. The server never
 * trusts a client message; `parseClientMessage` is the single gate.
 */
import type { Action, VillageEvent, VillageState } from '@starlight/sim/village';
import { parseTuning, SKIP_HOURS, type Tuning } from '@starlight/sim/tuning';
import { parseCaps, type ClientCap, type PresenceEntry, type StatePath, type StateSet } from './delta';

export * from './delta';

/** Bumped on any incompatible change. A server refuses a client with a different number. */
export const PROTOCOL_VERSION = 2;

/** Largest raw client message the server will parse, in bytes (UTF-16 units for strings). */
export const MAX_MESSAGE_CHARS = 4096;

/**
 * Commands a client may send: the farm loop plus gathering from shared nodes
 * (the server checks the player is near the node). Combat is added by a later
 * milestone with its own server-side checks. Movement has its own message.
 */
export const COMMAND_KINDS = [
  'till', 'plant', 'water', 'harvest', 'fertilize',
  'buy', 'sell', 'shopBuy', 'barter',
  'queue', 'collect', 'cancelJob', 'upgradeStation', 'upgradeTool', 'eat',
  'rent', 'buyLand', 'payRent',
  'claimTask',
  'gather', 'gatherStart', 'gatherCancel',
  // Social, dialogue and story: a place is checked by the server (sim/anchors).
  'talk', 'gift', 'deliver', 'turnin', 'choose', 'solve', 'visit', 'storySeen',
  // Tools and gear: only your own state.
  'equip', 'unequip', 'dismantle', 'enhance', 'heal', 'learnSkill', 'setHotbar', 'useSkill', 'dodge', 'feedLira',
  'faction', 'factionBuy', 'factionClaim', 'setArea', 'explore',
  // Combat results (the server checks the place and the pace, see sim/anchors and Room). Your own farm: fishing, animal pens, building, auto-farm machines (all checked against your own state by the sim).
  'defeat', 'hurt', 'openChest',
  'fish', 'autoFishStart', 'autoFishCollect', 'autoFishStop',
  'buildPen', 'buyAnimal', 'feedPen', 'petAnimal', 'collectPen',
  'build', 'demolish', 'fillPond', 'drawWater',
  'autoSeed', 'autoLoad', 'autoPower',
] as const;
export type CommandKind = (typeof COMMAND_KINDS)[number];

/** Never sent: the server places returning nodes itself, and trading moves goods only on the account server (`receive` would mint items). */
type ServerOnly = 'placeNode' | 'receive' | 'escrow';
/** Compile-time: fails when a new action is neither a command nor listed as server-only, so it cannot be silently refused in a LAN game. */
type Unlisted = Exclude<Action['kind'], CommandKind | ServerOnly>;
const _everyAction: [Unlisted] extends [never] ? true : { unlisted: Unlisted } = true;
void _everyAction;

export type ClientMessage =
  /**
   * `resume`: a secret the client keeps for this play session; after a dropped connection the server gives the same player back for it.
   * `caps`: what this client understands beyond protocol 2 (`delta`: stateDelta and presenceDelta). A server that does not know one ignores it.
   */
  | { t: 'hello'; v: number; name: string; resume?: string; caps?: ClientCap[] }
  /** The client could not apply a stateDelta (it missed the one before): send the whole state again. */
  | { t: 'resync' }
  | { t: 'cmd'; seq: number; action: Action }
  /** Where the client says it is now. The server checks speed and terrain and may answer with `correct`. */
  | { t: 'move'; seq: number; x: number; y: number }
  /** "I am stuck": the server puts the player back at the village spawn, however far that is. */
  | { t: 'unstuck' }
  | { t: 'ping'; n: number }
  /** The player's own settings (HUD places, zoom, ...), kept by the server with the character. Replaces the whole set. */
  | { t: 'prefs'; prefs: Prefs }
  /** Say something to the other players in the room. The server cleans it, limits the pace and tags the sender. */
  | { t: 'chat'; text: string }
  /** Host only (the server checks where the connection comes from): reset the world, or call a pending reset off. `confirm` must be RESET_CONFIRM_WORD. */
  | { t: 'admin'; op: 'reset'; scope: ResetScope; confirm: string }
  | { t: 'admin'; op: 'cancelReset' }
  /** Host only, for playtesting: how fast the room runs, for everyone, until the server restarts. */
  | { t: 'admin'; op: 'tuning'; tuning: Tuning }
  /** Host only, for playtesting: jump the room's clock ahead by game hours (one of SKIP_HOURS). */
  | { t: 'admin'; op: 'skip'; hours: number };

/**
 * What a reset wipes. `world`: the shared world (resource nodes, market, beacon, built and removed set dressing, game clock);
 * every character keeps its own farm, bag, level and story. `all`: the same, and every character is deleted too (online and saved).
 */
export type ResetScope = 'world' | 'all';
export const RESET_SCOPES: readonly ResetScope[] = ['world', 'all'];
/** The word the host types to confirm a reset. */
export const RESET_CONFIRM_WORD = 'RESET';
/** How long players are warned before a reset happens, in ms. */
export const RESET_WARNING_MS = 15_000;

/** Small string settings of one player, by key. See `parsePrefs` for the limits. */
export type Prefs = Record<string, string>;
export const MAX_PREFS = 40;
export const MAX_PREF_VALUE = 512;
const PREF_KEY = /^[A-Za-z0-9:_.-]{1,64}$/;

/** A valid settings object, or null. Never accepts prototype keys, non-strings, too many or too long values. */
export function parsePrefs(v: unknown): Prefs | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const out: Prefs = Object.create(null) as Prefs;
  const keys = Object.keys(v);
  if (keys.length > MAX_PREFS) return null;
  for (const k of keys) {
    const x = (v as Record<string, unknown>)[k];
    if (!PREF_KEY.test(k) || k === '__proto__' || typeof x !== 'string' || x.length > MAX_PREF_VALUE) return null;
    out[k] = x;
  }
  return { ...out };
}

export type ServerMessage =
  /** `x`,`y`: where the server has this player; `resumed`: the same player as before the connection dropped. */
  | { t: 'welcome'; v: number; playerId: string; tickMs: number; x?: number; y?: number; resumed?: boolean; prefs?: Prefs; /** Set when the host has sped the room up. */ tuning?: Tuning; /** This connection may reset the server (it comes from the host machine). */ host?: boolean }
  /** The whole state. `n`: its number in this connection's run of state messages, sent to delta clients so the next stateDelta can name it as `base`. */
  | { t: 'snapshot'; tick: number; state: VillageState; n?: number }
  /** What changed since state message `base`: set each path to its value, delete each path in `del`. This message is number `n`. Delta clients only. */
  | { t: 'stateDelta'; n: number; base: number; tick: number; set: StateSet[]; del?: StatePath[] }
  | { t: 'result'; seq: number; ok: true; events: VillageEvent[] }
  | { t: 'result'; seq: number; ok: false; reason: string }
  | { t: 'events'; tick: number; events: VillageEvent[] }
  /** Other players near this one. Sent when it changes. */
  | { t: 'presence'; tick: number; others: PlayerView[] }
  /** Delta clients: players near this one who came into view or moved (`upsert`), and those who left the view (`gone`). The first one after welcome lists everyone in view. */
  | { t: 'presenceDelta'; tick: number; upsert: PresenceEntry[]; gone?: string[] }
  /** The server rejected a move: snap to this position. */
  | { t: 'correct'; seq: number; x: number; y: number }
  | { t: 'pong'; n: number }
  /** The host changed the test speeds; sent to everyone. */
  | { t: 'tuning'; tuning: Tuning }
  /** A line somebody said. `id` is the sender's player id, `name` the name they joined with. */
  | { t: 'chat'; id: string; name: string; text: string }
  /** A server reset: `countdown` (happens in `inMs`), `cancelled`, or `done` (`backup`: the folder the old data was copied to, when there was one). */
  | { t: 'reset'; phase: 'countdown'; scope: ResetScope; inMs: number; by: string }
  | { t: 'reset'; phase: 'cancelled' }
  | { t: 'reset'; phase: 'done'; scope: ResetScope; backup?: string }
  | { t: 'error'; code: ProtocolErrorCode; message: string };

export interface PlayerView {
  id: string;
  name: string;
  x: number;
  y: number;
}

/** Longest chat line, in characters. */
export const MAX_CHAT_CHARS = 160;

/** A chat line made safe to show: control characters become spaces, runs of spaces collapse, the ends are trimmed and it is cut at MAX_CHAT_CHARS. Null when nothing is left. */
export function cleanChatText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const t = raw.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return Array.from(t).slice(0, MAX_CHAT_CHARS).join('').trim() || null;
}

export type ProtocolErrorCode = 'bad-message' | 'version' | 'not-joined' | 'room-full' | 'forbidden' | 'internal';

export type Parsed = { ok: true; msg: ClientMessage } | { ok: false; message: string };

const NAME = /^[\p{L}\p{N}_ .-]{1,24}$/u;
/** The player's only credential: at least 22 characters of base64url or 32 of hex is 128 bits. Shorter keys are refused. */
export const RESUME_KEY_MIN = 22;
const RESUME = new RegExp(`^[A-Za-z0-9_-]{${RESUME_KEY_MIN},64}$`);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const COMMANDS = new Set<string>(COMMAND_KINDS);

/** Decode and validate one client message (JSON text, or an already parsed value). */
export function parseClientMessage(raw: unknown): Parsed {
  let v = raw;
  if (typeof raw === 'string') {
    if (raw.length > MAX_MESSAGE_CHARS) return { ok: false, message: 'message too large' };
    try {
      v = JSON.parse(raw);
    } catch {
      return { ok: false, message: 'invalid JSON' };
    }
  }
  if (!isObj(v) || typeof v.t !== 'string') return { ok: false, message: 'missing type' };
  switch (v.t) {
    case 'hello':
      if (!Number.isInteger(v.v)) return { ok: false, message: 'hello.v must be an integer' };
      if (typeof v.name !== 'string' || !NAME.test(v.name)) return { ok: false, message: 'hello.name is invalid' };
      if (v.resume !== undefined && (typeof v.resume !== 'string' || !RESUME.test(v.resume))) return { ok: false, message: 'hello.resume is invalid' };
      const caps = v.caps === undefined ? [] : parseCaps(v.caps);
      if (!caps) return { ok: false, message: 'hello.caps is invalid' };
      return { ok: true, msg: { t: 'hello', v: v.v as number, name: v.name, ...(v.resume !== undefined ? { resume: v.resume as string } : {}), ...(caps.length ? { caps } : {}) } };
    case 'ping':
      if (!Number.isSafeInteger(v.n)) return { ok: false, message: 'ping.n must be an integer' };
      return { ok: true, msg: { t: 'ping', n: v.n as number } };
    case 'prefs': {
      const prefs = parsePrefs(v.prefs);
      if (!prefs) return { ok: false, message: 'prefs is invalid' };
      return { ok: true, msg: { t: 'prefs', prefs } };
    }
    case 'chat': {
      const text = cleanChatText(v.text);
      if (text === null) return { ok: false, message: 'chat.text is empty' };
      if ((v.text as string).length > MAX_CHAT_CHARS * 8) return { ok: false, message: 'chat.text is too long' };
      return { ok: true, msg: { t: 'chat', text } };
    }
    case 'admin': {
      if (v.op === 'cancelReset') return { ok: true, msg: { t: 'admin', op: 'cancelReset' } };
      // parseTuning keeps only the listed values; anything else counts as 1.
      if (v.op === 'tuning') return isObj(v.tuning) ? { ok: true, msg: { t: 'admin', op: 'tuning', tuning: parseTuning(v.tuning) } } : { ok: false, message: 'admin.tuning is invalid' };
      if (v.op === 'skip') return SKIP_HOURS.includes(v.hours as number) ? { ok: true, msg: { t: 'admin', op: 'skip', hours: v.hours as number } } : { ok: false, message: 'admin.hours is invalid' };
      if (v.op !== 'reset') return { ok: false, message: 'admin.op is invalid' };
      if (!(RESET_SCOPES as readonly unknown[]).includes(v.scope)) return { ok: false, message: 'admin.scope is invalid' };
      if (typeof v.confirm !== 'string' || v.confirm.length > 32) return { ok: false, message: 'admin.confirm is invalid' };
      return { ok: true, msg: { t: 'admin', op: 'reset', scope: v.scope as ResetScope, confirm: v.confirm } };
    }
    case 'unstuck':
      return { ok: true, msg: { t: 'unstuck' } };
    case 'resync':
      return { ok: true, msg: { t: 'resync' } };
    case 'move': {
      if (!Number.isSafeInteger(v.seq) || (v.seq as number) < 0) return { ok: false, message: 'move.seq must be a non-negative integer' };
      const { x, y } = v;
      if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 10_000 || Math.abs(y) > 10_000) return { ok: false, message: 'move.x and move.y must be finite numbers' };
      return { ok: true, msg: { t: 'move', seq: v.seq as number, x, y } };
    }
    case 'cmd': {
      if (!Number.isSafeInteger(v.seq) || (v.seq as number) < 0) return { ok: false, message: 'cmd.seq must be a non-negative integer' };
      if (!isObj(v.action) || typeof v.action.kind !== 'string') return { ok: false, message: 'cmd.action is invalid' };
      if (!COMMANDS.has(v.action.kind)) return { ok: false, message: `command "${v.action.kind}" is not allowed` };
      if (!shapeOk(v.action)) return { ok: false, message: 'cmd.action has an invalid field' };
      return { ok: true, msg: { t: 'cmd', seq: v.seq as number, action: v.action as unknown as Action } };
    }
    default:
      return { ok: false, message: `unknown message type "${v.t}"` };
  }
}

/** Fields of an action must be plain short strings, finite numbers flat number arrays, or null for `skill` (an empty hotbar slot) or `crop` (auto-farm with no seed): no nesting, no surprises. */
function shapeOk(a: Record<string, unknown>): boolean {
  const keys = Object.keys(a);
  if (keys.length > 8) return false;
  for (const k of keys) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return false;
    const x = a[k];
    if (typeof x === 'string') {
      // The rules look ids up in plain objects (items, monsters, chest tiers, Lira's food): "constructor" or "toString" would find a built-in there.
      if (x.length > 64 || x in Object.prototype) return false;
    } else if (typeof x === 'number') {
      if (!Number.isFinite(x)) return false;
    } else if (typeof x === 'boolean' || (x === null && (k === 'skill' || k === 'crop'))) {
      continue;
    } else if (Array.isArray(x)) {
      if (x.length > 64 || !x.every((n) => typeof n === 'number' && Number.isFinite(n))) return false;
    } else return false;
  }
  return true;
}

export const encode = (m: ServerMessage | ClientMessage): string => JSON.stringify(m);
