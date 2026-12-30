import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type RAPIER from '@dimforge/rapier3d-compat';
import { MENDS, parseClientMsg, PROTOCOL, type Peer, type ServerMsg } from '@starlight/net';
import { Bringing } from './bring';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import type { Config } from './config';
import { LOOPBACK, myNumber, sameMachine } from './near';
import { Rooms, type Room } from './rooms';

const MAX_MESSAGE = 96 * 1024;
/** Messages a second one player may send; the client sends about 25. */
const RATE = 150;
/** What may come in at once: when a line or this server stood still, two minutes of messages arrive together. */
const BACKLOG = 3000;
const HELLO_WITHIN = 8000;

/** How long the bean of a player whose line ended stays as it is, s: it broke, or the page went away and may be loading again. Whoever left on purpose is gone at once. */
const waits = (code: number): number => (code === 1006 || code === MENDS ? 45 : code === 1001 ? 10 : 0);

/** Room files keep only this trace of a browser's secret. */
const markOf = (key: string): string => createHash('sha256').update(key).digest('hex').slice(0, 24);

/** Nothing that happens around one player may end the server. */
function guard<T>(what: string, run: () => T): T | undefined {
  try {
    return run();
  } catch (e) {
    console.error(`${what} failed`, e);
    return undefined;
  }
}

/** Whether a page from there may connect. */
const lets = ({ origins }: Config, origin: string | undefined, host: string | undefined): boolean => !origins || (!!origin && (origins === 'near' ? sameMachine(origin, host) : origins.includes(origin)));

export interface PhoServer {
  readonly port: number;
  readonly rooms: Rooms;
  close(): Promise<void>;
}

/** The town a page asks for in its address. An address that makes no sense, such as `//`, asks for none. */
const asked = (url = '/'): string | null => (URL.canParse(url, 'http://x') ? Rooms.code(new URL(url, 'http://x').searchParams.get('room')) : null);

export async function startServer(R: typeof RAPIER, config: Config): Promise<PhoServer> {
  const rooms = new Rooms(R, config.data, config.maxRooms);
  const alone = LOOPBACK.has(config.host);
  const bringing = new Bringing(rooms, markOf);
  const http: Server = createServer((req, res) => {
    const { origin, host } = req.headers;
    // Who plays where is for friends in one house. A server for the whole world keeps the codes of its towns to itself.
    if (req.url === '/towns' && origin && (alone || config.origins === 'near') && sameMachine(origin, host)) {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': origin });
      return void res.end(JSON.stringify({ at: alone ? '' : myNumber(), towns: rooms.list() }));
    }
    const code = req.method === 'POST' && /^\/towns\/([A-Za-z0-9]{3,10})$/.exec(req.url ?? '')?.[1];
    if (code && origin && lets(config, origin, host)) return bringing.take(code.toUpperCase(), req, res, origin);
    const ok = req.url === '/health';
    res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json' });
    res.end(ok ? JSON.stringify({ ok, protocol: PROTOCOL, rooms: rooms.open.size, players: [...rooms.open.values()].reduce((n, r) => n + r.host.peers.size, 0) }) : '{}');
  });
  const wss = new WebSocketServer({
    server: http,
    maxPayload: MAX_MESSAGE,
    verifyClient: ({ origin, req }: { origin?: string; req: IncomingMessage }) => lets(config, origin, req.headers.host),
  });
  const alive = new WeakSet<WebSocket>();
  const heard = new Map<WebSocket, number>();
  const seats = new Map<WebSocket, { room: Room; peer: Peer }>();
  rooms.onLost = (room) => {
    for (const [ws, at] of [...seats]) {
      if (at.room !== room) continue;
      seats.delete(ws);
      ws.close(4006, 'Phố vừa trục trặc. Vào lại là chơi tiếp từ lần lưu gần nhất.');
    }
  };

  wss.on('connection', (ws, req) => {
    // First of all: trouble on a line that nobody listens to would end the whole server.
    ws.on('error', () => ws.terminate());
    const code = asked(req.url);
    if (!code) return ws.close(4000, 'Mã phố gồm 3 tới 10 chữ hoặc số.');
    let budget = BACKLOG;
    let filled = performance.now();
    const hello = setTimeout(() => ws.close(4001, 'Chờ lâu quá.'), HELLO_WITHIN);
    alive.add(ws);
    ws.on('pong', () => alive.add(ws));
    ws.on('close', (code) => {
      clearTimeout(hello);
      heard.delete(ws);
      const at = seats.get(ws);
      seats.delete(ws);
      if (at) guard(`room ${at.room.code}: leaving`, () => at.room.host.lost(at.peer.id, waits(code)));
    });
    const send = (m: ServerMsg): void => {
      if (ws.readyState !== ws.OPEN) return;
      // A slow line skips pictures of the past; everything else must arrive.
      if (m.t === 'snap' && ws.bufferedAmount > 400_000) return;
      if (ws.bufferedAmount > 12_000_000) return ws.terminate();
      ws.send(JSON.stringify(m));
    };
    ws.on('message', (data: RawData) => {
      const now = performance.now();
      const text = String(data);
      budget = Math.min(BACKLOG, budget + ((now - filled) / 1000) * RATE) - 1 - text.length / 4096;
      filled = now;
      if (budget < 0) return ws.close(4002, 'Gửi nhanh quá.');
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        return;
      }
      const m = parseClientMsg(raw);
      if (!m) return;
      heard.set(ws, now);
      const at = seats.get(ws);
      if (at) {
        guard(`room ${at.room.code}: ${m.t}`, () => at.room.host.receive(at.peer.id, m));
        return;
      }
      if (m.t !== 'hello') return;
      clearTimeout(hello);
      if (m.protocol !== PROTOCOL) return ws.close(4003, 'Bản game đã cũ, tải lại trang nhé.');
      const got = guard(`room ${code}: joining`, () => rooms.join(code, send, m.name, m.color, m.key && markOf(m.key), m.tab)) ?? 'Chưa vào được phố này. Thử lại sau nhé.';
      if (typeof got === 'string') return ws.close(4004, got);
      // The page has a new line; what is left of the old one must not take the bean along when it ends.
      for (const [s, at] of [...seats]) {
        if (at.peer !== got.peer) continue;
        seats.delete(s);
        s.close(4007, 'Phố này vừa mở ở một trang khác.');
      }
      seats.set(ws, got);
      got.room.host.onOut = (id) => {
        for (const [s, at] of seats) if (at.room === got.room && at.peer.id === id) s.close(4005, 'Chủ phố đã mời bạn ra.');
      };
    });
  });

  let last = performance.now();
  const loop = setInterval(() => {
    const now = performance.now();
    rooms.advance(Math.min(0.25, (now - last) / 1000));
    last = now;
    // Nobody keeps walking after their page froze.
    for (const [ws, at] of seats) if (now - (heard.get(ws) ?? now) > 1500) at.room.host.idle(at.peer.id);
  }, 8);
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) ws.terminate();
      else {
        alive.delete(ws);
        ws.ping();
      }
    }
  }, 15_000);

  await new Promise<void>((done, fail) => {
    http.once('error', fail);
    http.listen(config.port, config.host, done);
  });
  return {
    port: (http.address() as AddressInfo).port,
    rooms,
    close: async () => {
      clearInterval(loop);
      clearInterval(beat);
      for (const ws of wss.clients) ws.close(1001, 'Máy chủ đang khởi động lại.');
      rooms.closeAll();
      await new Promise<void>((done) => {
        wss.close(() => http.close(() => done()));
        setTimeout(() => {
          for (const ws of wss.clients) ws.terminate();
        }, 500).unref();
      });
    },
  };
}
