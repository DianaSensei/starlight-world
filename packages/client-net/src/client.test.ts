import { describe, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION, type ServerMessage } from '@starlight/net-protocol';
import { CONTENT } from '@starlight/content/content';
import { newVillage } from '@starlight/sim/village';
import { CHAT_KEEP, GameClient, Interpolator, type SocketLike } from './index';

class FakeSocket implements SocketLike {
  sent: any[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  send(d: string) { this.sent.push(JSON.parse(d)); }
  close() { this.onclose?.(); }
  // test helpers
  open() { this.onopen?.(); }
  push(m: ServerMessage | string) { this.onmessage?.({ data: typeof m === 'string' ? m : JSON.stringify(m) }); }
}

const state = () => newVillage(CONTENT, [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }], 1, 0, []);

function setup(pingIntervalMs = 0) {
  const sock = new FakeSocket();
  const clock = { t: 0 };
  const client = new GameClient({ url: 'ws://x/ws', name: 'Mai', createSocket: () => sock, now: () => clock.t, commandTimeoutMs: 1000, pingIntervalMs, reconnect: false });
  return { sock, client, clock };
}

function online(pingIntervalMs = 0) {
  const s = setup(pingIntervalMs);
  s.client.connect();
  s.sock.open();
  s.sock.push({ t: 'welcome', v: PROTOCOL_VERSION, playerId: 'p1', tickMs: 1000 });
  return s;
}

describe('GameClient', () => {
  describe('default resume key', () => {
    const make = () => {
      const socks: FakeSocket[] = [];
      const client = new GameClient({ url: 'ws://x/ws', name: 'Mai', createSocket: () => { const k = new FakeSocket(); socks.push(k); return k; }, pingIntervalMs: 0 });
      client.connect();
      socks[0].open();
      return (socks[0].sent[0] as { resume: string }).resume;
    };

    it('is 128 bits of hex from the secure source, different for every client, and never from Math.random', () => {
      const rnd = vi.spyOn(Math, 'random');
      try {
        const a = make();
        const b = make();
        expect(a).toMatch(/^[0-9a-f]{32}$/);
        expect(b).toMatch(/^[0-9a-f]{32}$/);
        expect(a).not.toBe(b);
        expect(rnd).not.toHaveBeenCalled();
      } finally {
        rnd.mockRestore();
      }
    });

    it('works where randomUUID is missing (a plain-http LAN page) and refuses to run with no secure source at all', () => {
      vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => a.fill(171) });
      try {
        expect(make()).toBe('ab'.repeat(16));
        vi.stubGlobal('crypto', undefined);
        expect(() => make()).toThrow(/secure random/);
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });

  describe('reconnect', () => {
    function rig(opts: Record<string, unknown> = {}) {
      const socks: FakeSocket[] = [];
      const client = new GameClient({ url: 'ws://x/ws', name: 'Mai', createSocket: () => { const k = new FakeSocket(); socks.push(k); return k; }, pingIntervalMs: 0, resumeKey: 'secretkey1234', ...opts });
      const join = (k: FakeSocket, x?: number, y?: number) => {
        k.open();
        k.push({ t: 'welcome', v: PROTOCOL_VERSION, playerId: 'p1', tickMs: 1000, x, y } as ServerMessage);
      };
      return { socks, client, join };
    }

    it('comes back by itself after the server drops us, asking for the same player', () => {
      vi.useFakeTimers();
      try {
        const { socks, client, join } = rig();
        client.connect();
        join(socks[0], 12, 14);
        expect(socks[0].sent[0]).toMatchObject({ t: 'hello', resume: 'secretkey1234' });
        socks[0].close(); // server went away
        expect(client.snapshot.status).toBe('reconnecting');
        vi.advanceTimersByTime(500);
        expect(socks).toHaveLength(2);
        expect(socks[1].sent).toEqual([]);
        join(socks[1], 12, 14);
        expect(socks[1].sent[0]).toMatchObject({ t: 'hello', resume: 'secretkey1234' });
        expect(client.snapshot.status).toBe('online');
        expect(client.teleports).toBe(0);
      } finally {
        vi.useRealTimers();
      }
    });

    it('backs off while the server stays down, and gives up after the limit', () => {
      vi.useFakeTimers();
      try {
        const { socks, client, join } = rig({ reconnectDelaysMs: [100, 200], maxReconnectAttempts: 3 });
        client.connect();
        join(socks[0]);
        socks[0].close();
        vi.advanceTimersByTime(100);
        expect(socks).toHaveLength(2);
        socks[1].close(); // attempt 1 failed
        vi.advanceTimersByTime(199);
        expect(socks).toHaveLength(2);
        vi.advanceTimersByTime(1);
        expect(socks).toHaveLength(3);
        socks[2].close();
        vi.advanceTimersByTime(200);
        expect(socks).toHaveLength(4);
        socks[3].close(); // attempt 3 failed, over the limit on the next close
        vi.advanceTimersByTime(200);
        expect(client.snapshot.status).toBe('error');
        const n = socks.length;
        vi.advanceTimersByTime(10_000);
        expect(socks).toHaveLength(n);
      } finally {
        vi.useRealTimers();
      }
    });

    it('does not reconnect after close(), and counts a teleport when the server puts us elsewhere', () => {
      vi.useFakeTimers();
      try {
        const a = rig();
        a.client.connect();
        a.join(a.socks[0], 12, 14);
        a.client.close();
        vi.advanceTimersByTime(10_000);
        expect(a.socks).toHaveLength(1);
        expect(a.client.snapshot.status).toBe('closed');

        const b = rig();
        b.client.connect();
        b.join(b.socks[0], 12, 14);
        b.client.move(40, 40);
        b.socks[0].close();
        vi.advanceTimersByTime(500);
        b.join(b.socks[1], 12, 14); // a fresh player at the spawn
        expect(b.client.teleports).toBe(1);
        expect(b.client.snapshot.me).toEqual({ x: 12, y: 14 });
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it('measures the round trip from ping and pong, smoothed, and stops when closed', () => {
    vi.useFakeTimers();
    try {
      const { client, sock, clock } = online(2000);
      expect(client.pingMs).toBeNull();
      const ping = sock.sent.find((m) => m.t === 'ping');
      expect(ping).toBeTruthy();
      clock.t = 40;
      sock.push({ t: 'pong', n: ping.n } as ServerMessage);
      expect(client.pingMs).toBe(40);
      vi.advanceTimersByTime(2000);
      const second = sock.sent.filter((m) => m.t === 'ping')[1];
      expect(second).toBeTruthy();
      clock.t = 2040 + 20;
      sock.push({ t: 'pong', n: second.n } as ServerMessage);
      expect(client.pingMs).toBeCloseTo(40 * 0.7 + (clock.t - second.n) * 0.3, 5);
      client.close();
      expect(client.pingMs).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('says hello on open, goes online on welcome and keeps the snapshot', () => {
    const { client, sock } = setup();
    const seen: string[] = [];
    client.subscribe((s) => seen.push(s.status));
    client.connect();
    expect(client.snapshot.status).toBe('connecting');
    sock.open();
    expect(sock.sent[0]).toMatchObject({ t: 'hello', v: PROTOCOL_VERSION, name: 'Mai' });
    sock.push({ t: 'welcome', v: PROTOCOL_VERSION, playerId: 'p1', tickMs: 1000 });
    sock.push({ t: 'snapshot', tick: 0, state: state() });
    expect(client.snapshot).toMatchObject({ status: 'online', playerId: 'p1' });
    expect(client.snapshot.state?.seed).toBe(1);
    expect(seen).toContain('online');
  });

  it('announces that it takes deltas, applies them on top of the numbered snapshot and asks again when one does not fit', () => {
    const { client, sock } = online();
    expect(sock.sent[0]).toMatchObject({ t: 'hello', caps: ['delta'] });
    sock.push({ t: 'snapshot', tick: 0, n: 1, state: state() });
    const before = client.snapshot.state!;
    sock.push({ t: 'stateDelta', n: 2, base: 1, tick: 1, set: [[['gameMs'], 123], [['gold'], 77]] });
    expect(client.snapshot.state).toMatchObject({ gameMs: 123, gold: 77, seed: 1 });
    expect(client.snapshot.state!.items).toBe(before.items);
    // A delta that skips one cannot be trusted: drop it, ask for the whole state once, and drop deltas until it comes.
    const sent = sock.sent.length;
    sock.push({ t: 'stateDelta', n: 4, base: 3, tick: 2, set: [[['gold'], 1]] });
    sock.push({ t: 'stateDelta', n: 5, base: 4, tick: 2, set: [[['gold'], 2]] });
    expect(client.snapshot.state!.gold).toBe(77);
    expect(sock.sent.slice(sent)).toEqual([{ t: 'resync' }]);
    sock.push({ t: 'snapshot', tick: 2, n: 6, state: { ...state(), gold: 9 } });
    sock.push({ t: 'stateDelta', n: 7, base: 6, tick: 3, set: [[['gold'], 10]] });
    expect(client.snapshot.state!.gold).toBe(10);
  });

  it('still takes whole snapshots and presence lists from a server without deltas', () => {
    const { client, sock } = online();
    sock.push({ t: 'snapshot', tick: 0, state: state() });
    sock.push({ t: 'stateDelta', n: 1, base: 0, tick: 1, set: [[['gold'], 3]] });
    expect(sock.sent.at(-1)).toEqual({ t: 'resync' });
    sock.push({ t: 'snapshot', tick: 1, state: { ...state(), gold: 4 } });
    expect(client.snapshot.state!.gold).toBe(4);
    sock.push({ t: 'presence', tick: 1, others: [{ id: 'b', name: 'Bình', x: 1, y: 1 }] });
    expect(client.others.sample(0).map((o) => o.id)).toEqual(['b']);
  });

  it('builds the players in view from presence deltas', () => {
    const { client, sock, clock } = online();
    sock.push({ t: 'presenceDelta', tick: 1, upsert: [['b', 1, 1, 'Bình'], ['c', 5, 5, 'Chi']] });
    clock.t = 100;
    sock.push({ t: 'presenceDelta', tick: 2, upsert: [['b', 2, 1]], gone: ['c'] });
    clock.t = 10_000;
    expect(client.others.sample(clock.t)).toEqual([{ id: 'b', name: 'Bình', x: 2, y: 1 }]);
    // A new connection starts over: nobody from the old one stays.
    sock.close();
    expect(client.others.sample(clock.t)).toEqual([]);
  });

  it('does not send commands the server does not take (placeNode is the server\'s own job)', async () => {
    const { sock, client } = online();
    const before = sock.sent.length;
    await expect(client.command({ kind: 'placeNode', node: 'tree-1', x: 3, y: 4 })).resolves.toMatchObject({ ok: false });
    expect(sock.sent.length).toBe(before);
  });

  it('matches command results to their sequence number, out of order', async () => {
    const { client, sock } = online();
    const a = client.command({ kind: 'till', x: 0, y: 0 });
    const b = client.command({ kind: 'water', x: 0, y: 0 });
    const [ca, cb] = sock.sent.slice(1);
    expect(ca.t).toBe('cmd');
    sock.push({ t: 'result', seq: cb.seq, ok: false, reason: 'no crop' });
    sock.push({ t: 'result', seq: ca.seq, ok: true, events: [] });
    expect(await a).toEqual({ ok: true, events: [] });
    expect(await b).toEqual({ ok: false, reason: 'no crop' });
  });

  it('commands fail fast when offline and time out when the server is silent', async () => {
    const { client } = setup();
    expect(await client.command({ kind: 'till', x: 0, y: 0 })).toEqual({ ok: false, reason: 'Chưa kết nối.' });
    vi.useFakeTimers();
    const on = online();
    const p = on.client.command({ kind: 'till', x: 0, y: 0 });
    vi.advanceTimersByTime(1500);
    expect(await p).toMatchObject({ ok: false });
    vi.useRealTimers();
  });

  it('a dropped connection fails pending commands and closes', async () => {
    const { client, sock } = online();
    const p = client.command({ kind: 'till', x: 0, y: 0 });
    sock.close();
    expect(await p).toEqual({ ok: false, reason: 'Mất kết nối.' });
    expect(client.snapshot.status).toBe('closed');
  });

  it('move updates our position and a server correction snaps it back', () => {
    const { client, sock } = online();
    client.move(13, 14);
    expect(sock.sent.at(-1)).toMatchObject({ t: 'move', x: 13, y: 14 });
    expect(client.snapshot.me).toEqual({ x: 13, y: 14 });
    sock.push({ t: 'correct', seq: 1, x: 12, y: 14 });
    expect(client.snapshot.me).toEqual({ x: 12, y: 14 });
    expect(client.corrections).toBe(1);
  });

  it('skips refusals of moves sent before the last correction, but always takes the server\'s own jump', () => {
    const { client, sock } = online();
    client.move(13, 14);
    const first = (sock.sent.at(-1) as { seq: number }).seq;
    client.move(14, 14);
    const second = (sock.sent.at(-1) as { seq: number }).seq;
    sock.push({ t: 'correct', seq: first, x: 12, y: 14 });
    expect(client.corrections).toBe(1);
    // The second move left from the spot the server refused; its refusal says nothing new.
    sock.push({ t: 'correct', seq: second, x: 12, y: 14 });
    expect(client.corrections).toBe(1);
    client.move(12.5, 14);
    sock.push({ t: 'correct', seq: (sock.sent.at(-1) as { seq: number }).seq, x: 12, y: 14 });
    expect(client.corrections).toBe(2);
    sock.push({ t: 'correct', seq: 0, x: 3, y: 4 });
    expect(client.corrections).toBe(3);
    expect(client.snapshot.me).toEqual({ x: 3, y: 4 });
  });

  it('room full and version errors end in the error state; ignores junk frames', () => {
    const { client, sock } = setup();
    client.connect();
    sock.open();
    sock.push('not json');
    sock.onmessage?.({ data: new ArrayBuffer(4) });
    sock.push({ t: 'error', code: 'room-full', message: 'room is full' });
    expect(client.snapshot).toMatchObject({ status: 'error', error: 'room is full' });
  });

  it('forwards server events and smooths presence', () => {
    const { client, sock, clock } = online();
    const got: unknown[] = [];
    client.onEvents = (e) => got.push(...e);
    sock.push({ t: 'events', tick: 1, events: [{ type: 'newDay', day: 2, season: 0, weather: 'sun' } as never] });
    expect(got).toHaveLength(1);
    clock.t = 0;
    sock.push({ t: 'presence', tick: 1, others: [{ id: 'b', name: 'B', x: 10, y: 10 }] });
    clock.t = 1000;
    sock.push({ t: 'presence', tick: 2, others: [{ id: 'b', name: 'B', x: 14, y: 10 }] });
    clock.t = 1500;
    const [b] = client.others.sample(clock.t);
    expect(b.x).toBeCloseTo(12, 5); // halfway through the 1 s glide
  });
});

describe('Interpolator', () => {
  it('glides to the newest position and drops players that left', () => {
    const it = new Interpolator();
    it.update([{ id: 'a', name: 'A', x: 0, y: 0 }], 0);
    it.update([{ id: 'a', name: 'A', x: 10, y: 0 }], 500);
    expect(it.sample(500)[0].x).toBe(0);
    expect(it.sample(750)[0].x).toBeCloseTo(5, 5);
    expect(it.sample(5000)[0].x).toBe(10);
    it.update([], 6000);
    expect(it.sample(6000)).toEqual([]);
  });

  it('a new update mid-glide continues from where the player was drawn', () => {
    const it = new Interpolator();
    it.update([{ id: 'a', name: 'A', x: 0, y: 0 }], 0);
    it.update([{ id: 'a', name: 'A', x: 10, y: 0 }], 1000);
    it.update([{ id: 'a', name: 'A', x: 10, y: 10 }], 1500); // was at x=5
    const p = it.sample(1500)[0];
    expect(p.x).toBeCloseTo(5, 5);
    expect(p.y).toBe(0);
  });
});

describe('chat', () => {
  it('sends a line only while online, and keeps what arrives, oldest first and capped', () => {
    const { client, sock } = setup();
    client.sendChat('too early');
    client.connect();
    sock.open();
    sock.push({ t: 'welcome', v: PROTOCOL_VERSION, playerId: 'p1', tickMs: 1000 });
    const seen: number[] = [];
    client.subscribeChat((log) => seen.push(log.length));
    client.sendChat('  ');
    client.sendChat('xin chào');
    expect(sock.sent.filter((m) => m.t === 'chat')).toEqual([{ t: 'chat', text: 'xin chào' }]);
    sock.push({ t: 'chat', id: 'p2', name: 'Lan', text: 'chào Mai' });
    expect(client.chatLog).toHaveLength(1);
    expect(client.chatLog[0]).toMatchObject({ id: 'p2', name: 'Lan', text: 'chào Mai' });
    for (let i = 0; i < CHAT_KEEP + 5; i++) sock.push({ t: 'chat', id: 'p2', name: 'Lan', text: `#${i}` });
    expect(client.chatLog).toHaveLength(CHAT_KEEP);
    expect(client.chatLog[CHAT_KEEP - 1].text).toBe(`#${CHAT_KEEP + 4}`);
    expect(seen[0]).toBe(1);
  });

  describe('server reset', () => {
    it('knows it is the host from the welcome, and sends the reset with the confirm word', () => {
      const { sock, client } = setup();
      client.connect();
      sock.open();
      sock.push({ t: 'welcome', v: PROTOCOL_VERSION, playerId: 'p1', tickMs: 1000, host: true });
      expect(client.snapshot.host).toBe(true);
      client.requestReset('all');
      expect(sock.sent.at(-1)).toEqual({ t: 'admin', op: 'reset', scope: 'all', confirm: 'RESET' });
      client.cancelReset();
      expect(sock.sent.at(-1)).toEqual({ t: 'admin', op: 'cancelReset' });
    });

    it('shows the countdown and a system line, then clears it when cancelled or done', () => {
      const { sock, client, clock } = online();
      expect(client.snapshot.host).toBe(false);
      clock.t = 1000;
      sock.push({ t: 'reset', phase: 'countdown', scope: 'world', inMs: 15000, by: 'Mai' });
      expect(client.snapshot.reset).toEqual({ at: 16000, scope: 'world', by: 'Mai' });
      expect(client.chatLog.at(-1)).toMatchObject({ id: '', text: expect.stringContaining('15 giây') });
      sock.push({ t: 'reset', phase: 'cancelled' });
      expect(client.snapshot.reset).toBeNull();
      sock.push({ t: 'reset', phase: 'countdown', scope: 'all', inMs: 15000, by: 'Mai' });
      sock.push({ t: 'reset', phase: 'done', scope: 'all' });
      expect(client.snapshot.reset).toBeNull();
      expect(client.chatLog.at(-1)?.text).toContain('bắt đầu mới');
    });
  });
});
