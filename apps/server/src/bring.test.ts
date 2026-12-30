import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import RAPIER from '@dimforge/rapier3d-compat';
import { checkTown, Host, PROTOCOL, townOf, type ServerMsg, type TownSave } from '@starlight/net';
import { KEEPER, type SaveData } from '@starlight/sim';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { WebSocket } from 'ws';
import { Rooms } from './rooms';
import { startServer, type PhoServer } from './server';

const HOME = 'http://localhost:5188';
const KEY = 'a1b2c3d4e5f6a7b8c9d0';
let dir = '';
let server: PhoServer | undefined;
beforeAll(() => RAPIER.init());
afterEach(async () => {
  await server?.close();
  server = undefined;
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = '';
  vi.restoreAllMocks();
});
const start = async (): Promise<PhoServer> => {
  dir = mkdtempSync(path.join(tmpdir(), 'pho-bring-'));
  return (server = await startServer(RAPIER, { port: 0, host: '127.0.0.1', origins: [HOME], maxRooms: 3, data: dir }));
};

/** A town of one's own with something built in it, some money and an order being carried. */
function mine(): SaveData {
  const host = new Host(RAPIER, 3, false);
  const { game } = host;
  host.join(() => {}, 'An', 1);
  game.sandbox = true;
  const at = game.world.players.get(1)!.body.translation();
  game.command(1, { c: 'place', kind: 'foundation', con: 0, x: Math.floor(at.x / 0.5) + 4, y: 6, z: Math.floor(at.z / 0.5), dir: 2, yaw: 0, paint: 0 });
  game.sandbox = false;
  game.xu = 777;
  for (let i = 0; i < 30; i++) host.step();
  const save = JSON.parse(JSON.stringify(host.save())) as SaveData;
  game.world.dispose();
  return save;
}
interface Answer {
  status: number;
  body: { code?: string; why?: string };
  open?: string;
}
const post = (port: number, code: string, body: unknown, origin = HOME): Promise<Answer> =>
  new Promise((ok, no) => {
    const req = request({ port, host: '127.0.0.1', path: `/towns/${code}`, method: 'POST', headers: { ...(origin && { origin }), 'content-type': 'text/plain' } }, (res) => {
      let text = '';
      res.on('data', (d) => (text += String(d)));
      res.on('end', () => ok({ status: res.statusCode ?? 0, body: JSON.parse(text) as Answer['body'], open: res.headers['access-control-allow-origin'] }));
    });
    req.on('error', no);
    req.end(typeof body === 'string' ? body : JSON.stringify(body));
  });
const enter = (port: number, room: string, name: string, key: string): Promise<ServerMsg[]> =>
  new Promise((ok, no) => {
    const got: ServerMsg[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/?room=${room}`, { origin: HOME });
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', protocol: PROTOCOL, name, color: 1, key, tab: '' })));
    ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ServerMsg;
      got.push(m);
      if (m.t === 'snap') ok(got);
    });
    ws.on('close', (c) => no(new Error(`closed ${c}`)));
  });
const town = (got: ServerMsg[]): Extract<ServerMsg, { t: 'town' }>['town'] => got.filter((m) => m.t === 'town').at(-1)!.town;

test('a town from home goes on together with friends, and whoever brought it keeps its keys', async () => {
  const s = await start();
  const save = mine();
  const a = await post(s.port, 'nha7', { key: KEY, name: 'An', save });
  expect(a).toEqual({ status: 200, body: { code: 'NHA7' }, open: HOME });
  // It is on the disk before anybody comes, without the key itself.
  expect(readdirSync(dir)).toEqual(['NHA7.json']);
  const file = readFileSync(path.join(dir, 'NHA7.json'), 'utf8');
  expect(file).not.toContain(KEY);
  expect((JSON.parse(file) as TownSave).constructs.every((c) => c.owner === KEEPER)).toBe(true);
  // A friend is there first and is still not the keeper.
  const b = await enter(s.port, 'NHA7', 'Bình', 'ffffffffffffffffffff');
  expect(town(b).xu).toBe(777);
  expect(b.filter((m) => m.t === 'con')).toHaveLength(save.constructs.length);
  await enter(s.port, 'NHA7', 'An', KEY);
  const { game } = s.rooms.open.get('NHA7')!.host;
  expect([...game.world.players.values()].map((p) => [p.name, p.folk])).toEqual([['Bình', 2], ['An', KEEPER]]);
});

test('a code that is taken stays with the town that has it, open or only on the disk', async () => {
  const s = await start();
  const save = mine();
  await enter(s.port, 'CHUNG', 'Bình', 'ffffffffffffffffffff');
  const open = await post(s.port, 'CHUNG', { key: KEY, name: 'An', save });
  expect(open.status).toBe(409);
  expect(open.body.why).toContain('đã có phố');
  await s.close();
  server = await startServer(RAPIER, { port: 0, host: '127.0.0.1', origins: [HOME], maxRooms: 3, data: dir });
  const before = readFileSync(path.join(dir, 'CHUNG.json'), 'utf8');
  expect((await post(server.port, 'CHUNG', { key: KEY, name: 'An', save })).status).toBe(409);
  expect(readFileSync(path.join(dir, 'CHUNG.json'), 'utf8')).toBe(before);
});

test('only pages of the game bring towns, one after the other, and nonsense opens nothing', async () => {
  const s = await start();
  const save = mine();
  expect((await post(s.port, 'NHA8', { key: KEY, name: 'An', save }, 'http://evil.example')).status).toBe(404);
  expect((await post(s.port, 'NHA8', { key: KEY, name: 'An', save }, '')).status).toBe(404);
  const both = await Promise.all([post(s.port, 'NHA8', 'not a town at all'), post(s.port, 'NHA9', { key: KEY, name: 'An', save })]);
  expect(both.map((x) => x.status).sort()).toEqual([409, 429]);
  expect(both.every((x) => x.body.why && x.open === HOME)).toBe(true);
  expect(readdirSync(dir)).toEqual([]);
  expect(s.rooms.open.size).toBe(0);
});

test('a town with something wrong in it is not taken', () => {
  const save = mine();
  const con = save.constructs[0]!;
  const with_ = (o: object): unknown => JSON.parse(JSON.stringify({ ...save, ...o }));
  expect(checkTown(with_({}))).not.toBeNull();
  const bad: unknown[] = [
    null, 'x', [], {}, with_({ v: 2 }), with_({ constructs: 'none' }), with_({ bag: null }), with_({ xu: -5 }), with_({ xu: 1e300 }), with_({ stats: 3 }),
    with_({ constructs: [{ ...con, parts: [{ ...con.parts[0], kind: 'toString' }] }] }),
    with_({ constructs: [{ ...con, parts: [{ ...con.parts[0], x: 0.5 }] }] }),
    with_({ constructs: [{ ...con, pos: { x: 1e9, y: 0, z: 0 } }] }),
    with_({ constructs: [{ ...con, rot: { x: 9, y: 0, z: 0, w: 0 } }] }),
    with_({ constructs: [{ ...con, poses: { 1: { p: { x: 0, y: 0, z: 0 }, q: 4 } } }] }),
    with_({ sunk: { at: 0 } }),
    with_({ found: Array.from({ length: 3000 }, () => 'x') }),
    JSON.parse(`{"v":1,"__proto__":{"a":1}}`),
  ];
  for (const b of bad) expect(checkTown(b), JSON.stringify(b)?.slice(0, 60)).toBeNull();
});

test('a town that breaks while it is opened is turned away, and the server goes on', async () => {
  const said = vi.spyOn(console, 'error').mockImplementation(() => {});
  const s = await start();
  const save = mine();
  const odd = { ...save, offers: [{ id: null }] } as unknown as SaveData;
  expect(s.rooms.bring('LOI1', townOf(odd, 'An', 'f'.repeat(24)))).toContain('chưa mở được');
  expect(said).toHaveBeenCalled();
  expect(s.rooms.open.size).toBe(0);
  expect(readdirSync(dir)).toEqual([]);
  expect(s.rooms.bring('TOT1', townOf(save, 'An', 'f'.repeat(24)))).toBeUndefined();
  expect(Rooms.code('TOT1')).toBe('TOT1');
});
