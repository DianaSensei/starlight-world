/**
 * Client side of the Starlight protocol: connects, keeps the latest server
 * state, queues commands until the server answers, and smooths other
 * players. Transport-agnostic (a socket factory is injected) so it is tested
 * without a network and can run in a browser or Node.
 *
 * Reconnects with backoff after a dropped connection and asks the server for
 * the same player back (a resume key). Not yet: client-side prediction of movement.
 */
import { applyPresenceDelta, applyStateDelta, COMMAND_KINDS, encode, PROTOCOL_VERSION, RESET_CONFIRM_WORD, type ClientMessage, type PlayerView, type Prefs, type ResetScope, type ServerMessage } from '@starlight/net-protocol';
import { DEFAULT_TUNING, type Tuning } from '@starlight/sim/tuning';
import type { Action, VillageEvent, VillageState } from '@starlight/sim/village';
import { Interpolator } from './interpolate';

/** The slice of the browser WebSocket this client needs. */
export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
}

export type SocketFactory = (url: string) => SocketLike;
export type ClientStatus = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'closed' | 'error';
export type CommandResult = { ok: true; events: VillageEvent[] } | { ok: false; reason: string };

export interface GameClientOptions {
  url: string;
  name: string;
  createSocket: SocketFactory;
  /** Client clock in ms (injected for tests). */
  now?: () => number;
  /** Give up on a command the server never answers after this long. */
  commandTimeoutMs?: number;
  /** How often to measure the round trip to the server (0: never). */
  pingIntervalMs?: number;
  /** Come back by itself after a dropped connection (default true). */
  reconnect?: boolean;
  /** Waits between reconnect attempts, in ms; the last one repeats. Default 0.5 s up to 5 s. */
  reconnectDelaysMs?: number[];
  /** Give up after this many failed attempts in a row (default 40, about three minutes). */
  maxReconnectAttempts?: number;
  /** Called on each welcome with the settings the server keeps for this player (undefined: it has none yet). */
  onPrefs?: (prefs: Prefs | undefined) => void;
  /** The secret that identifies this play session to the server. Default: a random one. */
  resumeKey?: string;
}

export interface ClientSnapshot {
  status: ClientStatus;
  error: string | null;
  playerId: string | null;
  state: VillageState | null;
  /** Server position of this player after the last `correct`, or the last sent move. */
  me: { x: number; y: number } | null;
  /** The server says this connection is the host's: it may reset the server. */
  host: boolean;
  /** The room's playtest speeds (all 1 in a normal game). */
  tuning: Tuning;
  /** A reset is coming: when (client clock, ms) and what it wipes. Null when none is pending. */
  reset: { at: number; scope: ResetScope; by: string } | null;
}

type Listener = (s: ClientSnapshot) => void;

/** One line in the chat log. `id` is the sender's player id; "" is the game itself (a notice). */
export interface ChatLine {
  n: number;
  id: string;
  name: string;
  text: string;
  /** Client time the line arrived (ms). */
  at: number;
}
/** Most chat lines the client keeps. */
export const CHAT_KEEP = 60;

/** A 128-bit secret from the platform's secure random source. `getRandomValues` exists in every browser even on plain http (a LAN page), unlike `randomUUID`; there is no weaker fallback because this key is the player's only credential. */
function randomKey(): string {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (!c?.getRandomValues) throw new Error('no secure random source: cannot create a resume key');
  return Array.from(c.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
}

export class GameClient {
  private ws: SocketLike | null = null;
  private seq = 0;
  private pending = new Map<number, { res: (r: CommandResult) => void; timer: ReturnType<typeof setTimeout> }>();
  private listeners = new Set<Listener>();
  private chatListeners = new Set<(log: readonly ChatLine[]) => void>();
  private chatN = 0;
  /** The last CHAT_KEEP chat lines, oldest first. A new array on every line, so it can go straight into React state. */
  chatLog: readonly ChatLine[] = [];
  private readonly now: () => number;
  private readonly timeoutMs: number;
  readonly others = new Interpolator();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private rtt: number | null = null;
  private readonly resumeKey: string;
  private wanted = false;
  private attempts = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private wasOnline = false;
  /** Counts how many times the server put us somewhere else than we were (after a reconnect), so the game can move the hero. */
  teleports = 0;
  /** Counts the server's corrections of our position (a refused move, or its own jump such as a reset), so the game can put the hero back. */
  corrections = 0;
  /** Moves up to this seq were sent before the last correction we applied, from a spot the server never accepted. */
  private correctedSeq = 0;
  /** Number of the last state message applied (snapshot or stateDelta), or null before the first numbered one. */
  private stateN: number | null = null;
  /** A resync is on its way: deltas are dropped until the whole state arrives. */
  private resyncAsked = false;
  /** Other players in view as the server last described them, for applying presence deltas. */
  private presenceSeen = new Map<string, PlayerView>();
  private snap: ClientSnapshot = { status: 'idle', error: null, playerId: null, state: null, me: null, host: false, reset: null, tuning: DEFAULT_TUNING };
  /** Events the server produced by itself while time passed (new day, crop ready). Events from your own commands come back in the command's result instead. */
  onEvents: ((events: VillageEvent[]) => void) | null = null;

  constructor(private opts: GameClientOptions) {
    this.now = opts.now ?? (() => Date.now());
    this.timeoutMs = opts.commandTimeoutMs ?? 10_000;
    this.resumeKey = opts.resumeKey ?? randomKey();
  }

  get snapshot(): ClientSnapshot {
    return this.snap;
  }

  /** Round trip to the server in ms (smoothed), or null before the first answer. Not part of the snapshot, so it does not cause redraws. */
  get pingMs(): number | null {
    return this.rtt;
  }

  private startPing(): void {
    const every = this.opts.pingIntervalMs ?? 2000;
    if (every <= 0 || this.pingTimer) return;
    const send = () => this.raw({ t: 'ping', n: this.now() });
    send();
    this.pingTimer = setInterval(send, every);
  }

  private stopPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.rtt = null;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  connect(): void {
    if (this.ws) return;
    this.wanted = true;
    this.attempts = 0;
    this.set({ status: 'connecting', error: null });
    this.open();
  }

  private open(): void {
    let ws: SocketLike;
    try {
      ws = this.opts.createSocket(this.opts.url);
    } catch (e) {
      if (this.wasOnline && this.canRetry()) return this.scheduleRetry();
      this.set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
      return;
    }
    this.ws = ws;
    ws.onopen = () => this.raw({ t: 'hello', v: PROTOCOL_VERSION, name: this.opts.name, resume: this.resumeKey, caps: ['delta'] });
    ws.onmessage = (ev) => this.receive(ev.data);
    ws.onerror = () => {
      // While reconnecting the close that follows decides what happens next.
      if (!(this.wasOnline && this.canRetry())) this.set({ status: 'error', error: 'Không kết nối được tới máy chủ.' });
    };
    ws.onclose = () => {
      this.ws = null;
      this.stopPing();
      this.failPending('Mất kết nối.');
      this.others.clear();
      this.forgetStream();
      this.set({ reset: null, host: false, tuning: DEFAULT_TUNING });
      if (this.wasOnline && this.canRetry()) return this.scheduleRetry();
      if (this.snap.status !== 'error') this.set({ status: 'closed' });
    };
  }

  private canRetry(): boolean {
    return this.wanted && this.opts.reconnect !== false;
  }

  private scheduleRetry(): void {
    this.attempts++;
    if (this.attempts > (this.opts.maxReconnectAttempts ?? 40)) {
      this.wanted = false;
      this.set({ status: 'error', error: 'Không kết nối lại được tới máy chủ.' });
      return;
    }
    this.set({ status: 'reconnecting', error: null });
    const delays = this.opts.reconnectDelaysMs ?? [500, 1000, 2000, 4000, 5000];
    const wait = delays[Math.min(this.attempts - 1, delays.length - 1)];
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.wanted && !this.ws) this.open();
    }, wait);
  }

  /** Close for good (the player left): no reconnect. */
  /** Send the player's settings (they replace what the server kept). Dropped when offline: the sync sends them again on the next welcome. */
  sendPrefs(prefs: Prefs): void {
    if (this.snap.status === 'online') this.raw({ t: 'prefs', prefs });
  }

  /** Host only: ask the server to reset after a warning. The server refuses when this connection is not the host's. */
  requestReset(scope: ResetScope): void {
    if (this.snap.status === 'online') this.raw({ t: 'admin', op: 'reset', scope, confirm: RESET_CONFIRM_WORD });
  }

  /** Host only: call a pending reset off. */
  cancelReset(): void {
    if (this.snap.status === 'online') this.raw({ t: 'admin', op: 'cancelReset' });
  }

  /** Host only: playtest speeds for the whole room. */
  setTuning(tuning: Tuning): void {
    if (this.snap.status === 'online') this.raw({ t: 'admin', op: 'tuning', tuning });
  }

  /** Host only: jump the room's clock ahead by game hours. */
  skip(hours: number): void {
    if (this.snap.status === 'online') this.raw({ t: 'admin', op: 'skip', hours });
  }

  private notice(text: string): void {
    const line: ChatLine = { n: ++this.chatN, id: '', name: '', text, at: this.now() };
    this.chatLog = [...this.chatLog, line].slice(-CHAT_KEEP);
    for (const l of this.chatListeners) l(this.chatLog);
  }

  /** Say something to the room. Dropped when offline. */
  sendChat(text: string): void {
    if (this.snap.status === 'online' && text.trim()) this.raw({ t: 'chat', text });
  }

  /** Called with the whole log each time a line arrives. Returns the way to stop. */
  subscribeChat(fn: (log: readonly ChatLine[]) => void): () => void {
    this.chatListeners.add(fn);
    return () => this.chatListeners.delete(fn);
  }

  /** Run `fn` once when `close()` is called (for helpers that watch this client). */
  onClose(fn: () => void): void {
    this.closers.push(fn);
  }
  private closers: Array<() => void> = [];

  close(): void {
    for (const f of this.closers.splice(0)) f();
    this.wanted = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (this.ws) this.ws.close();
    else if (this.snap.status === 'reconnecting') this.set({ status: 'closed' });
  }

  /** Send a game command; resolves when the server answers. */
  command(action: Action): Promise<CommandResult> {
    if (this.snap.status !== 'online') return Promise.resolve({ ok: false, reason: 'Chưa kết nối.' });
    // Things the server does by itself (such as placing a node that is due back) are never sent: it would answer with an error.
    if (!(COMMAND_KINDS as readonly string[]).includes(action.kind)) return Promise.resolve({ ok: false, reason: 'Máy chủ tự làm việc này.' });
    const seq = ++this.seq;
    return new Promise((res) => {
      const timer = setTimeout(() => {
        this.pending.delete(seq);
        res({ ok: false, reason: 'Máy chủ không trả lời.' });
      }, this.timeoutMs);
      this.pending.set(seq, { res, timer });
      this.raw({ t: 'cmd', seq, action });
    });
  }

  /** Tell the server where this player is now. */
  move(x: number, y: number): void {
    if (this.snap.status !== 'online') return;
    this.raw({ t: 'move', seq: ++this.seq, x, y });
    this.set({ me: { x, y } });
  }

  /** Ask to be put back at the village spawn. Send this before moving the hero there. */
  unstuck(): void {
    if (this.snap.status === 'online') this.raw({ t: 'unstuck' });
  }

  private raw(m: ClientMessage): void {
    this.ws?.send(encode(m));
  }

  private receive(data: unknown): void {
    if (typeof data !== 'string') return;
    let m: ServerMessage;
    try {
      m = JSON.parse(data) as ServerMessage;
    } catch {
      return;
    }
    switch (m.t) {
      case 'welcome': {
        const here = this.snap.me;
        const moved = here && typeof m.x === 'number' && typeof m.y === 'number' && Math.hypot(m.x - here.x, m.y - here.y) > 1.5;
        if (moved) this.teleports++;
        this.forgetStream();
        this.wasOnline = true;
        this.attempts = 0;
        this.set({ status: 'online', playerId: m.playerId, error: null, host: m.host === true, tuning: m.tuning ?? DEFAULT_TUNING, ...(typeof m.x === 'number' && typeof m.y === 'number' ? { me: { x: m.x, y: m.y } } : {}) });
        this.startPing();
        this.opts.onPrefs?.(m.prefs);
        break;
      }
      case 'tuning':
        this.set({ tuning: m.tuning });
        break;
      case 'snapshot':
        this.stateN = typeof m.n === 'number' ? m.n : null;
        this.resyncAsked = false;
        this.set({ state: m.state });
        break;
      case 'stateDelta': {
        if (this.resyncAsked) break;
        const base = this.snap.state;
        const next = base && this.stateN === m.base ? applyStateDelta(base, m.set, m.del) : null;
        if (!next) {
          // A delta that does not follow the state we hold cannot be applied: ask for the whole state once.
          this.resyncAsked = true;
          this.raw({ t: 'resync' });
          break;
        }
        this.stateN = m.n;
        this.set({ state: next });
        break;
      }
      case 'presence':
        this.presenceSeen.clear();
        for (const o of m.others) this.presenceSeen.set(o.id, o);
        this.others.update(m.others, this.now());
        this.emit();
        break;
      case 'presenceDelta':
        this.others.update(applyPresenceDelta(this.presenceSeen, m.upsert, m.gone), this.now());
        this.emit();
        break;
      case 'chat': {
        const line: ChatLine = { n: ++this.chatN, id: String(m.id), name: String(m.name), text: String(m.text).slice(0, 400), at: this.now() };
        this.chatLog = [...this.chatLog, line].slice(-CHAT_KEEP);
        for (const l of this.chatListeners) l(this.chatLog);
        break;
      }
      case 'reset': {
        if (m.phase === 'countdown') {
          this.set({ reset: { at: this.now() + m.inMs, scope: m.scope, by: m.by } });
          this.notice(`${m.by || 'Chủ phòng'} sẽ đặt lại ${m.scope === 'all' ? 'cả thế giới và mọi nhân vật' : 'thế giới chung'} sau ${Math.round(m.inMs / 1000)} giây.`);
        } else if (m.phase === 'cancelled') {
          this.set({ reset: null });
          this.notice('Đã huỷ việc đặt lại máy chủ.');
        } else {
          this.set({ reset: null });
          this.notice(m.scope === 'all' ? 'Máy chủ đã được đặt lại: thế giới và mọi nhân vật bắt đầu mới.' : 'Máy chủ đã đặt lại thế giới chung. Nhân vật của bạn vẫn còn.');
        }
        break;
      }
      case 'correct':
        // A refusal of a move sent before the last correction only repeats it (the server stayed put), so it is skipped.
        // Seq 0 is the server's own jump (a reset) and always counts.
        if (m.seq !== 0 && m.seq <= this.correctedSeq) break;
        this.correctedSeq = this.seq;
        this.corrections++;
        this.set({ me: { x: m.x, y: m.y } });
        break;
      case 'events':
        this.onEvents?.(m.events);
        break;
      case 'result': {
        const p = this.pending.get(m.seq);
        if (!p) break;
        clearTimeout(p.timer);
        this.pending.delete(m.seq);
        p.res(m.ok ? { ok: true, events: m.events } : { ok: false, reason: m.reason });
        break;
      }
      case 'error':
        if (m.code === 'room-full' || m.code === 'version') this.wanted = false;
        this.set({ error: m.message, status: m.code === 'room-full' || m.code === 'version' ? 'error' : this.snap.status });
        break;
      case 'pong': {
        const sample = Math.max(0, this.now() - m.n);
        this.rtt = this.rtt === null ? sample : this.rtt * 0.7 + sample * 0.3;
        break;
      }
    }
  }

  /** A new connection starts a new run of state and presence messages. */
  private forgetStream(): void {
    this.stateN = null;
    this.resyncAsked = false;
    this.presenceSeen.clear();
  }

  private failPending(reason: string): void {
    for (const [seq, p] of this.pending) {
      clearTimeout(p.timer);
      p.res({ ok: false, reason });
      this.pending.delete(seq);
    }
  }

  private set(patch: Partial<ClientSnapshot>): void {
    this.snap = { ...this.snap, ...patch };
    this.emit();
  }

  private emit(): void {
    for (const l of this.listeners) l(this.snap);
  }
}
