import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Socket } from 'node:net';
import { tmpdir, type NetworkInterfaceInfo } from 'node:os';
import path from 'node:path';
import RAPIER from '@dimforge/rapier3d-compat';
import { MENDS, PROTOCOL, type ClientMsg, type ServerMsg, type Snap } from '@starlight/net';
import { idleInput } from '@starlight/sim';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { WebSocket } from 'ws';
import { readConfig } from './config';
import { myNumber, sameMachine } from './near';
import { startServer, type PhoServer } from './server';

const dir = mkdtempSync(path.join(tmpdir(), 'pho-'));
let server: PhoServer | undefined;
beforeAll(() => RAPIER.init());
afterEach(async () => {
  await server?.close();
  server = undefined;
});
const start = async (): Promise<PhoServer> => (server = await startServer(RAPIER, { port: 0, host: '127.0.0.1', origins: ['http://localhost:5188'], maxRooms: 2, data: dir }));

class Client {
  readonly got: ServerMsg[] = [];
  closed = '';
  you = 0;
  readonly ws: WebSocket;
  constructor(port: number, room: string, name: string, origin = 'http://localhost:5188', key = '', tab = '') {
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/?room=${room}`, { origin });
    this.ws.on('open', () => this.send({ t: 'hello', protocol: PROTOCOL, name, color: 1, key, tab }));
    this.ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ServerMsg;
      if (m.t === 'welcome') this.you = m.you;
      this.got.push(m);
    });
    this.ws.on('close', (c, r) => (this.closed = `${c} ${String(r)}`));
    this.ws.on('error', () => (this.closed ||= 'error'));
  }
  send(m: ClientMsg): void {
    this.ws.send(JSON.stringify(m));
  }
  get snap(): Snap | undefined {
    return this.got.filter((m): m is Snap => m.t === 'snap').at(-1);
  }
}
const until = async (ok: () => boolean, what = '', ms = 5000): Promise<void> => {
  const t0 = Date.now();
  while (!ok()) {
    if (Date.now() - t0 > ms) throw new Error(`waited too long: ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
};

test('two players share one town, and it is still there after a restart', async () => {
  let s = await start();
  const a = new Client(s.port, 'PHO1', 'An');
  const b = new Client(s.port, 'pho1', 'Bình');
  await until(() => a.you > 0 && b.you > 0 && !!b.snap, 'both in');
  const x0 = b.snap!.players.find((p) => p[0] === a.you)![1];
  const walk = setInterval(() => a.send({ t: 'input', input: { ...idleInput(), mx: 1, yaw: Math.PI / 2 } }), 30);
  a.send({ t: 'chat', text: 'chào' });
  await until(() => Math.abs(b.snap!.players.find((p) => p[0] === a.you)![1] - x0) > 1.5, 'walk');
  clearInterval(walk);
  expect(b.got.some((m) => m.t === 'chat' && m.text === 'chào')).toBe(true);
  const at = s.rooms.open.get('PHO1')!.host.game.world.players.get(a.you)!.body.translation();
  const cell = (v: number): number => Math.floor(v / 0.5);
  a.send({ t: 'cmd', cmd: { c: 'place', kind: 'foundation', con: 0, x: cell(at.x) + 4, y: 6, z: cell(at.z), dir: 2, yaw: 0, paint: 0 } });
  // A new town comes with the lookout; what was just built is the second thing in it.
  const things = (x: Client): number => new Set(x.got.flatMap((m) => (m.t === 'con' ? [m.con.id] : []))).size;
  await until(() => things(b) === 2, JSON.stringify(a.got.filter((m) => m.t === 'note')));
  await s.close();
  expect(readdirSync(dir)).toContain('PHO1.json');
  s = await start();
  const c = new Client(s.port, 'PHO1', 'Chi');
  await until(() => things(c) === 2, 'saved');
  c.ws.close();
});

test('the first bean keeps the keys of a town, also after a restart, and may show others out', async () => {
  let s = await start();
  const keys = ['a'.repeat(20), 'b'.repeat(20)];
  const deeds = (c: Client): { own: boolean; folk: { name: string }[] } | undefined => c.got.filter((m) => m.t === 'town').at(-1)?.town.deeds;
  let an = new Client(s.port, 'KHOA', 'An', undefined, keys[0]);
  await until(() => an.you > 0);
  let ba = new Client(s.port, 'KHOA', 'Ba', undefined, keys[1]);
  await until(() => ba.you > 0);
  ba.send({ t: 'cmd', cmd: { c: 'law', own: true } });
  await until(() => ba.got.some((m) => m.t === 'note' && m.note.text.includes('Chỉ chủ phố')), 'refused');
  an.send({ t: 'cmd', cmd: { c: 'law', own: true } });
  await until(() => !!deeds(ba)?.own, 'law');
  expect(JSON.stringify(ba.got)).not.toContain(s.rooms.open.get('KHOA')!.host.game.marks[0]);
  await s.close();
  s = await start();
  // This time the other one comes first.
  ba = new Client(s.port, 'KHOA', 'Ba', undefined, keys[1]);
  await until(() => ba.you > 0);
  an = new Client(s.port, 'KHOA', 'An', undefined, keys[0]);
  await until(() => an.you > 0 && deeds(an)?.own === true);
  expect(deeds(an)!.folk.map((f) => f.name)).toEqual(['An', 'Ba']);
  ba.send({ t: 'out', who: an.you });
  an.send({ t: 'out', who: ba.you });
  await until(() => ba.closed.startsWith('4005'), 'shown out');
  expect(an.closed).toBe('');
  const again = new Client(s.port, 'KHOA', 'Ba', undefined, keys[1]);
  await until(() => again.closed.startsWith('4004'), 'barred');
  an.ws.close();
});

test('strangers, bad codes, old versions and a full server are turned away', async () => {
  const s = await start();
  const stranger = new Client(s.port, 'AAA', 'x', 'https://evil.example');
  const code = new Client(s.port, '../../etc', 'x');
  await until(() => !!stranger.closed && !!code.closed);
  expect(code.closed).toContain('4000');
  expect(stranger.you).toBe(0);
  const old = new WebSocket(`ws://127.0.0.1:${s.port}/?room=AAA`, { origin: 'http://localhost:5188' });
  let why = 0;
  old.on('open', () => old.send(JSON.stringify({ t: 'hello', protocol: 0, name: 'x', color: 0 })));
  old.on('close', (c) => (why = c));
  await until(() => why === 4003);
  const one = new Client(s.port, 'AAA', 'x');
  const two = new Client(s.port, 'BBB', 'x');
  await until(() => one.you > 0 && two.you > 0);
  const three = new Client(s.port, 'CCC', 'x');
  await until(() => !!three.closed);
  expect(three.closed).toContain('4004');
});

test('an address that makes no sense, or nonsense on a line that is turned away, does not stop the server', async () => {
  const s = await start();
  const a = new Client(s.port, 'CALM', 'An');
  await until(() => a.you > 0);
  for (const at of ['//', '//?room=CALM', '///', '/?room=%']) {
    const odd = new WebSocket(`ws://127.0.0.1:${s.port}${at}`, { origin: 'http://localhost:5188' });
    let why = 0;
    odd.on('close', (c) => (why = c));
    odd.on('error', () => (why ||= -1));
    await until(() => why !== 0, at);
    expect(why, at).toBe(4000);
  }
  const rude = new WebSocket(`ws://127.0.0.1:${s.port}/?room=x`, { origin: 'http://localhost:5188' });
  let gone = false;
  rude.on('open', () => (rude as unknown as { _socket: Socket })._socket.write(Buffer.alloc(64, 0xff)));
  rude.on('error', () => {});
  rude.on('close', () => (gone = true));
  await until(() => gone, 'the rude one is out');
  const seen = a.got.length;
  await until(() => a.got.length > seen + 10, 'the town goes on');
  expect(a.closed).toBe('');
});

test('a save that cannot be read just now is not taken for no save', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  const file = path.join(dir, 'SHUT.json');
  let s = await start();
  const a = new Client(s.port, 'SHUT', 'An');
  await until(() => a.you > 0);
  s.rooms.open.get('SHUT')!.host.game.xu = 9999;
  await s.close();
  s = await start();
  // A folder in its place stands for a disk that is busy, a file without rights, too many open files.
  const text = readFileSync(file, 'utf8');
  rmSync(file);
  mkdirSync(file);
  const b = new Client(s.port, 'SHUT', 'An');
  await until(() => b.closed.startsWith('4004'), 'not let in');
  expect(s.rooms.open.has('SHUT')).toBe(false);
  rmSync(file, { recursive: true });
  writeFileSync(file, text);
  const c = new Client(s.port, 'SHUT', 'An');
  await until(() => c.got.some((m) => m.t === 'town'), 'back in');
  expect(c.got.flatMap((m) => (m.t === 'town' ? [m.town.xu] : []))[0]).toBe(9999);
  quiet.mockRestore();
});

test('a flood is cut off and a damaged save is put aside', async () => {
  writeFileSync(path.join(dir, 'BAD.json'), '{"v":1,');
  const s = await start();
  const a = new Client(s.port, 'BAD', 'x');
  await until(() => a.you > 0);
  expect(readdirSync(dir).some((f) => f.startsWith('BAD.json.broken'))).toBe(true);
  for (let i = 0; i < 4000; i++) a.send({ t: 'watch', con: 1 });
  await until(() => a.closed.startsWith('4002'));
});

test('a page whose line broke gets its bean back, with what it holds', async () => {
  const s = await start();
  const [key, tab] = ['c'.repeat(20), 'd'.repeat(16)];
  const page = (t = tab): Client => new Client(s.port, 'LINE1', 'An', undefined, key, t);
  const b = new Client(s.port, 'LINE1', 'Bình');
  const a = page();
  await until(() => a.you > 0 && b.you > 0 && !!b.snap, 'both in');
  const { game, peers } = s.rooms.open.get('LINE1')!.host;
  const bean = game.world.players.get(a.you)!;
  const crate = game.world.spawnItem('crate', bean.body.translation());
  game.world.hold(bean, crate.id);
  const told = (c: Client): string[] => c.got.flatMap((m) => (m.t === 'note' ? [m.note.text] : []));
  const seen = (): boolean | undefined => b.got.flatMap((m) => (m.t === 'who' ? [m] : [])).at(-1)!.players.find((p) => p.id === a.you)?.away;
  a.ws.terminate();
  await until(() => !!seen(), 'the others see it');
  expect(told(b)).toContain('An mất mạng, phố đang chờ.');
  // Another page of the same player is somebody else, and the first one finds its bean.
  const other = page('e'.repeat(16));
  await until(() => other.you > 0, 'the other page');
  expect(other.you).not.toBe(a.you);
  const again = page();
  await until(() => !!again.snap, 'back in');
  expect(again.you).toBe(a.you);
  expect(game.world.players.get(a.you)!.carry).toBe(crate.id);
  expect(seen()).toBe(false);
  expect(told(b)).toContain('An đã nối lại.');
  // The old line may still seem to be there. It goes, and does not take the bean along.
  const third = page();
  await until(() => !!third.snap && again.closed !== '', 'a third line');
  expect([third.you, again.closed]).toEqual([a.you, '4007 Phố này vừa mở ở một trang khác.']);
  expect(peers.has(a.you)).toBe(true);
  // A page that tries a new line gives the old one up, and that word may be the first to arrive.
  third.ws.close(MENDS);
  await until(() => !!seen(), 'waited for');
  const fourth = page();
  await until(() => !!fourth.snap, 'a fourth line');
  expect([fourth.you, game.world.players.get(a.you)!.carry]).toEqual([a.you, crate.id]);
  // Whoever goes on purpose is gone at once.
  fourth.ws.close(1000);
  await until(() => !peers.has(a.you), 'gone');
  for (const c of [b, other]) c.ws.close();
});

test('a bean is back where it stood when the server starts again, and soon after its line broke for good', async () => {
  let s = await start();
  const [key, tab] = ['f'.repeat(20), 'a'.repeat(16)];
  const page = (): Client => new Client(s.port, 'SPOT1', 'An', undefined, key, tab);
  const where = (c: Client): number[] => c.snap!.players.find((p) => p[0] === c.you)!.slice(1, 4) as number[];
  const put = (c: Client, x: number, z: number): void => {
    const { world } = s.rooms.open.get('SPOT1')!.host.game;
    world.players.get(c.you)!.body.setTranslation({ x, y: world.terrain.ground(x, 9, z) + 0.7, z }, true);
  };
  const a = page();
  await until(() => !!a.snap, 'in');
  put(a, -60, 38);
  await until(() => Math.abs(where(a)[0] + 60) < 0.2, 'walks');
  await server!.close();
  s = await start();
  const b = page();
  await until(() => !!b.snap, 'in again');
  expect(Math.hypot(where(b)[0] + 60, where(b)[2] - 38)).toBeLessThan(0.5);
  put(b, -50, 36);
  const { host } = s.rooms.open.get('SPOT1')!;
  b.ws.terminate();
  await until(() => host.peers.get(b.you)?.away !== undefined, 'the line is gone');
  host.peers.get(b.you)!.away = 0.05;
  await until(() => !host.peers.size, 'waited for long enough');
  const c = page();
  await until(() => !!c.snap, 'back later');
  expect(Math.hypot(where(c)[0] + 50, where(c)[2] - 36)).toBeLessThan(0.5);
  // On purpose is on purpose: then a visit begins where all of them do.
  c.ws.close();
  await until(() => !host.peers.size, 'gone');
  const d = page();
  await until(() => !!d.snap, 'a new visit');
  expect(Math.hypot(where(d)[0] + 50, where(d)[2] - 36)).toBeGreaterThan(5);
  d.ws.close();
});

test('whoever comes back after half a minute without a signal stays in the town', async () => {
  const s = await start();
  const a = new Client(s.port, 'LINE', 'x');
  await until(() => a.you > 0);
  // All that piled up arrives at once, and what was said last still counts.
  for (let i = 0; i < 900; i++) a.send({ t: 'input', input: { ...idleInput(), mx: 1, yaw: i / 100 } });
  a.send({ t: 'chat', text: 'về rồi' });
  await until(() => a.got.some((m) => m.t === 'chat' && m.text === 'về rồi'), 'heard');
  expect(s.rooms.open.get('LINE')!.host.game.world.players.get(a.you)!.input.yaw).toBeCloseTo(8.99, 5);
  expect(a.closed).toBe('');
});

test('one town in trouble leaves the others alone and comes back as it was saved last', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  writeFileSync(path.join(dir, 'ODD.json'), '{"v":1}');
  const s = await start();
  const odd = new Client(s.port, 'ODD', 'x');
  await until(() => odd.closed.startsWith('4004'), 'a save that cannot be used');
  expect(readFileSync(path.join(dir, 'ODD.json'), 'utf8')).toBe('{"v":1}');
  const a = new Client(s.port, 'SICK', 'An');
  const b = new Client(s.port, 'WELL', 'Bi');
  await until(() => !!a.snap && !!b.snap, 'both in');
  const room = s.rooms.open.get('SICK')!;
  const { game } = room.host;
  game.xu = 77;
  s.rooms.save(room);
  game.xu = 0;
  game.tick = () => {
    throw new Error('stuck');
  };
  // Leaving and arriving go wrong in there, too.
  game.world.removePlayer = () => {
    throw new Error('stuck');
  };
  await until(() => a.closed.startsWith('4006'), 'sent home');
  const seen = b.got.length;
  await until(() => b.got.length > seen + 10, 'the other town goes on');
  expect(b.closed).toBe('');
  const again = new Client(s.port, 'SICK', 'An');
  await until(() => again.got.some((m) => m.t === 'town'), 'back in');
  expect(again.got.flatMap((m) => (m.t === 'town' ? [m.town.xu] : []))[0]).toBe(77);
  // One line for every kind of trouble, not one for every step.
  expect(quiet.mock.calls.length).toBeLessThan(6);
  quiet.mockRestore();
});

test('on a network only pages from this machine get in, and they are told who plays where', async () => {
  const s = (server = await startServer(RAPIER, { port: 0, host: '127.0.0.1', origins: 'near', maxRooms: 3, data: dir }));
  const an = new Client(s.port, 'NHA1', 'An', 'http://127.0.0.1:5189');
  await until(() => an.you > 0, 'a page from here');
  const others = ['http://192.168.1.99:5189', 'http://localhost:5189', 'https://evil.example', 'null'].map((o) => new Client(s.port, 'NHA1', 'x', o));
  await until(() => others.every((c) => !!c.closed), 'pages from elsewhere');
  expect(others.map((c) => c.you)).toEqual([0, 0, 0, 0]);
  const towns = (origin?: string): Promise<Response> => fetch(`http://127.0.0.1:${s.port}/towns`, origin ? { headers: { origin } } : {});
  const told = await towns('http://127.0.0.1:5189');
  expect(told.headers.get('access-control-allow-origin')).toBe('http://127.0.0.1:5189');
  // Nobody else reaches a server that listens to its own machine only, so there is no number to give away.
  expect(await told.json()).toEqual({ at: '', towns: [{ code: 'NHA1', folk: ['An'], full: false }] });
  for (const o of ['https://evil.example', undefined]) expect((await towns(o)).status).toBe(404);
  // Friends are announced, and missed.
  const bi = new Client(s.port, 'NHA1', 'Bi', 'http://127.0.0.1:5189');
  const heard = (text: string): boolean => an.got.some((m) => m.t === 'note' && m.note.text === text);
  await until(() => heard('Bi vừa vào phố.'), 'arrival');
  bi.ws.close();
  await until(() => heard('Bi vừa rời phố.'), 'leaving');
});

test('a server for the whole world does not tell the codes of its towns', async () => {
  const s = (server = await startServer(RAPIER, { port: 0, host: '0.0.0.0', origins: ['http://127.0.0.1:5189'], maxRooms: 2, data: dir }));
  const an = new Client(s.port, 'NHA1', 'An', 'http://127.0.0.1:5189');
  await until(() => an.you > 0);
  expect((await fetch(`http://127.0.0.1:${s.port}/towns`, { headers: { origin: 'http://127.0.0.1:5189' } })).status).toBe(404);
});

test('a page counts as one from this machine by its number or a name that only its own network gives', () => {
  expect(sameMachine('http://192.168.1.74:5189', '192.168.1.74:8791')).toBe(true);
  expect(sameMachine('http://localhost:5189', 'localhost:8791')).toBe(true);
  expect(sameMachine('http://my-mac.local:5189', 'My-Mac.local:8791')).toBe(true);
  expect(sameMachine('http://[::1]:5189', '[::1]:8791')).toBe(true);
  expect(sameMachine('http://192.168.1.75:5189', '192.168.1.74:8791')).toBe(false);
  // A stranger's name that was made to point at this machine.
  expect(sameMachine('http://evil.example', 'evil.example:8791')).toBe(false);
  expect(sameMachine('null', 'localhost:8791')).toBe(false);
  expect(sameMachine('http://localhost', undefined)).toBe(false);
});

test('the number given to friends is the one of a real adapter', () => {
  const card = (address: string, internal = false): NetworkInterfaceInfo => ({ address, internal, family: 'IPv4', netmask: '255.255.255.0', mac: '', cidr: null });
  expect(myNumber({ lo0: [card('127.0.0.1', true)], utun4: [card('10.8.0.2')], bridge100: [card('192.168.64.1')], en0: [card('192.168.1.74')] })).toBe('192.168.1.74');
  expect(myNumber({ 'vEthernet (WSL)': [card('172.20.0.1')], 'Wi-Fi': [card('10.0.0.7')] })).toBe('10.0.0.7');
  expect(myNumber({ en0: [card('169.254.3.4')] })).toBe('');
  expect(myNumber({})).toBe('');
});

test('settings are checked at the start', () => {
  expect(readConfig({}).port).toBe(8790);
  expect([readConfig({}).awake, readConfig({ AWAKE: '1' }).awake]).toEqual([false, true]);
  expect(() => readConfig({ PORT: 'x' })).toThrow('PORT');
  expect(() => readConfig({ HOST: '0.0.0.0' })).toThrow('ALLOWED_ORIGINS');
  expect(readConfig({ HOST: '0.0.0.0', ALLOWED_ORIGINS: 'http://a.b:1/' }).origins).toEqual(['http://a.b:1']);
  expect(readConfig({ HOST: '0.0.0.0', ALLOWED_ORIGINS: 'near' }).origins).toBe('near');
  rmSync(dir, { recursive: true, force: true });
});
