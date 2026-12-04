/**
 * Client side of the Starlight protocol: connects, keeps the latest server
 * state, queues commands until the server answers, and smooths other
 * players. Transport-agnostic (a socket factory is injected) so it is tested
 * without a network and can run in a browser, the DevTool plugin or Node.
 *
 * Reconnects with backoff after a dropped connection (opt-in). Not yet:
 * client-side prediction of movement.
 */
import { encode, PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '@starlight/net-protocol';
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
  /** Reconnect (with growing waits) after an established connection drops. Off by default. */
  autoReconnect?: boolean;
  /** First wait before a reconnect attempt, doubled each time up to `reconnectMaxMs`. */
  reconnectBaseMs?: number;
  reconnectMaxMs?: number;
}

export interface ClientSnapshot {
  status: ClientStatus;
  error: string | null;
  playerId: string | null;
  state: VillageState | null;
  /** Server position of this player after the last `correct`, or the last sent move. */
  me: { x: number; y: number } | null;
}

type Listener = (s: ClientSnapshot) => void;

export class GameClient {
  private ws: SocketLike | null = null;
  private seq = 0;
  private pending = new Map<number, { res: (r: CommandResult) => void; timer: ReturnType<typeof setTimeout> }>();
  private listeners = new Set<Listener>();
  private readonly now: () => number;
  private readonly timeoutMs: number;
  readonly others = new Interpolator();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private rtt: number | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retries = 0;
  /** We were online at least once: only then is a drop worth retrying. */
  private wasOnline = false;
  /** close() was called on purpose, or the server refused us for good. */
  private halted = false;
  private snap: ClientSnapshot = { status: 'idle', error: null, playerId: null, state: null, me: null };
  /** Events the server produced by itself while time passed (new day, crop ready). Events from your own commands come back in the command's result instead. */
  onEvents: ((events: VillageEvent[]) => void) | null = null;

  constructor(private opts: GameClientOptions) {
    this.now = opts.now ?? (() => Date.now());
    this.timeoutMs = opts.commandTimeoutMs ?? 10_000;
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
    this.halted = false;
    this.set({ status: this.wasOnline && this.canRetryNow() ? 'reconnecting' : 'connecting', error: null });
    let ws: SocketLike;
    try {
      ws = this.opts.createSocket(this.opts.url);
    } catch (e) {
      this.set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
      return;
    }
    this.ws = ws;
    ws.onopen = () => this.raw({ t: 'hello', v: PROTOCOL_VERSION, name: this.opts.name });
    ws.onmessage = (ev) => this.receive(ev.data);
    ws.onerror = () => {
      if (this.canRetry()) return; // the close that follows schedules the next try
      this.set({ status: 'error', error: 'Không kết nối được tới máy chủ.' });
    };
    ws.onclose = () => {
      this.ws = null;
      this.stopPing();
      this.failPending('Mất kết nối.');
      this.others.clear();
      if (this.canRetry()) {
        this.scheduleRetry();
        return;
      }
      if (this.snap.status !== 'error') this.set({ status: 'closed' });
    };
  }

  private canRetryNow(): boolean {
    return !!this.opts.autoReconnect;
  }

  private canRetry(): boolean {
    return !!this.opts.autoReconnect && this.wasOnline && !this.halted;
  }

  private scheduleRetry(): void {
    const base = this.opts.reconnectBaseMs ?? 1000;
    const max = this.opts.reconnectMaxMs ?? 8000;
    const wait = Math.min(max, base * 2 ** this.retries);
    this.retries++;
    this.set({ status: 'reconnecting', error: null });
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.halted) this.connect();
    }, wait);
  }

  /** Close the connection on purpose; no reconnect follows. */
  close(): void {
    this.halted = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (this.ws) this.ws.close();
    else if (this.snap.status === 'reconnecting') this.set({ status: 'closed' });
  }

  /** Send a game command; resolves when the server answers. */
  command(action: Action): Promise<CommandResult> {
    if (this.snap.status !== 'online') return Promise.resolve({ ok: false, reason: 'Chưa kết nối.' });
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
      case 'welcome':
        this.wasOnline = true;
        this.retries = 0;
        this.set({ status: 'online', playerId: m.playerId, error: null });
        this.startPing();
        break;
      case 'snapshot':
        this.set({ state: m.state });
        break;
      case 'presence':
        this.others.update(m.others, this.now());
        this.emit();
        break;
      case 'correct':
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
        if (m.code === 'room-full' || m.code === 'version') this.halted = true; // retrying cannot help
        this.set({ error: m.message, status: m.code === 'room-full' || m.code === 'version' ? 'error' : this.snap.status });
        break;
      case 'pong': {
        const sample = Math.max(0, this.now() - m.n);
        this.rtt = this.rtt === null ? sample : this.rtt * 0.7 + sample * 0.3;
        break;
      }
    }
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
