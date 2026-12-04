/**
 * One game room: the authoritative owner of a world and its players.
 * Transport-agnostic: callers feed it parsed messages and a clock, and send
 * whatever it returns. No sockets, timers or Node APIs in here, so the same
 * code runs under a WebSocket server, inside a test, or embedded elsewhere.
 *
 * M2 scope: one player per room. Several players share one `WorldState`
 * (M3), which needs per-player clocks and conflict rules first.
 */
import type { Content } from '@starlight/content/content';
import { COMMAND_KINDS, PROTOCOL_VERSION, parseClientMessage, type ClientMessage, type ServerMessage } from '@starlight/net-protocol';
import { mergeState, splitState, type PlayerState, type WorldState } from '@starlight/sim/stateSplit';
import { act, advance, type VillageState } from '@starlight/sim/village';

export interface RoomOptions {
  content: Content;
  /** A fresh state for a new player (the caller owns seed, parcels and nodes). */
  newState: () => VillageState;
  /** Real time in ms (injected so tests and replays control it). */
  now: () => number;
  /** How often `tick` is meant to be called, reported to clients. */
  tickMs?: number;
  /** Players allowed in the room. */
  maxPlayers?: number;
}

export type Outbound = { to: string; msg: ServerMessage };

interface Player {
  id: string;
  name: string;
  state: PlayerState;
  /** JSON of the last state sent, to skip identical snapshots. */
  lastSent: string;
}

export class Room {
  private world: WorldState;
  private players = new Map<string, Player>();
  /** Connections that said hello correctly are players; others get errors only. */
  private lastTickMs: number;
  private tickNo = 0;
  readonly tickMs: number;
  private readonly maxPlayers: number;
  private readonly seedState: { world: WorldState; player: PlayerState };

  constructor(private opts: RoomOptions) {
    this.tickMs = opts.tickMs ?? 1000;
    this.maxPlayers = opts.maxPlayers ?? 1;
    this.seedState = splitState(opts.newState());
    this.world = this.seedState.world;
    this.lastTickMs = opts.now();
  }

  get playerCount(): number {
    return this.players.size;
  }

  get tickCount(): number {
    return this.tickNo;
  }

  /** The player's current full state (for saving and tests). */
  stateOf(id: string): VillageState | null {
    const p = this.players.get(id);
    return p ? mergeState(this.world, p.state) : null;
  }

  /** A connection id is gone: drop the player. (Persistence hooks in here later.) */
  leave(id: string): void {
    this.players.delete(id);
  }

  /** Handle one raw message from connection `id`. */
  receive(id: string, raw: unknown): Outbound[] {
    const parsed = parseClientMessage(raw);
    if (!parsed.ok) return [this.err(id, 'bad-message', parsed.message)];
    return this.handle(id, parsed.msg);
  }

  private handle(id: string, msg: ClientMessage): Outbound[] {
    if (msg.t === 'ping') return [{ to: id, msg: { t: 'pong', n: msg.n } }];
    if (msg.t === 'hello') return this.join(id, msg.v, msg.name);
    const p = this.players.get(id);
    if (!p) return [this.err(id, 'not-joined', 'send hello first')];
    return this.command(p, msg.seq, msg.action);
  }

  private join(id: string, v: number, name: string): Outbound[] {
    if (this.players.has(id)) return [this.err(id, 'bad-message', 'already joined')];
    if (v !== PROTOCOL_VERSION) return [this.err(id, 'version', `server speaks protocol ${PROTOCOL_VERSION}, client sent ${v}`)];
    if (this.players.size >= this.maxPlayers) return [this.err(id, 'room-full', 'room is full')];
    // First player inherits the seeded player state; later players get a fresh one (M3).
    const player: Player = { id, name, state: this.players.size === 0 ? this.seedState.player : splitState(this.opts.newState()).player, lastSent: '' };
    this.players.set(id, player);
    this.lastTickMs = this.opts.now();
    return [{ to: id, msg: { t: 'welcome', v: PROTOCOL_VERSION, playerId: id, tickMs: this.tickMs } }, this.snapshot(player)];
  }

  private command(p: Player, seq: number, action: Parameters<typeof act>[1]): Outbound[] {
    if (!(COMMAND_KINDS as readonly string[]).includes(action.kind)) return [this.err(p.id, 'forbidden', 'command not allowed')];
    // Bring time up to date first so the command sees today's crops and prices.
    const out = this.catchUp(p);
    let r: ReturnType<typeof act>;
    try {
      r = act(mergeState(this.world, p.state), action, this.opts.content);
    } catch (e) {
      // A malformed action must never take the room down.
      return [...out, { to: p.id, msg: { t: 'result', seq, ok: false, reason: 'invalid action' } }];
    }
    if (!r.ok) return [...out, { to: p.id, msg: { t: 'result', seq, ok: false, reason: r.reason } }];
    this.store(p, r.state);
    return [...out, { to: p.id, msg: { t: 'result', seq, ok: true, events: r.events } }, this.snapshot(p)];
  }

  /** Advance time for every player to `now`. Call from a timer every `tickMs`. */
  tick(): Outbound[] {
    this.tickNo++;
    const out: Outbound[] = [];
    for (const p of this.players.values()) out.push(...this.catchUp(p, true));
    return out;
  }

  private catchUp(p: Player, announce = false): Outbound[] {
    const now = this.opts.now();
    const dt = now - this.lastTickMs;
    if (dt <= 0) return [];
    this.lastTickMs = now;
    const r = advance(mergeState(this.world, p.state), dt, this.opts.content);
    this.store(p, r.state);
    const out: Outbound[] = [];
    if (r.events.length) out.push({ to: p.id, msg: { t: 'events', tick: this.tickNo, events: r.events } });
    if (announce) {
      const snap = this.snapshot(p, true);
      if (snap) out.push(snap);
    }
    return out;
  }

  private store(p: Player, s: VillageState): void {
    const { world, player } = splitState(s);
    this.world = world;
    p.state = player;
  }

  private snapshot(p: Player): Outbound;
  private snapshot(p: Player, onlyIfChanged: true): Outbound | null;
  private snapshot(p: Player, onlyIfChanged = false): Outbound | null {
    const state = mergeState(this.world, p.state);
    const json = JSON.stringify(state);
    if (onlyIfChanged && json === p.lastSent) return null;
    p.lastSent = json;
    return { to: p.id, msg: { t: 'snapshot', tick: this.tickNo, state } };
  }

  private err(to: string, code: Extract<ServerMessage, { t: 'error' }>['code'], message: string): Outbound {
    return { to, msg: { t: 'error', code, message } };
  }
}
