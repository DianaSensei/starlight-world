import { Mirror } from '@starlight/net';
import { PADS, REEFS, v3, type Part } from '@starlight/sim';
import { expect, test } from 'vitest';
import { farOf, flagTag, kindOf, legible, marksOf, onChart, turnOf, whereabouts, type Flag, type MarkKind } from './marks';

const track = (x: number, y: number, z: number): { p: { x: number; y: number; z: number }; q: { x: number; y: number; z: number; w: number } } => ({ p: { x, y, z }, q: { x: 0, y: 0, z: 0, w: 1 } });
const parts = (...kinds: Part['kind'][]): Part[] => kinds.map((kind, id) => ({ id, kind, x: id, y: 0, z: 0, dir: 0, yaw: 0, g: 0, paint: 0, cfg: 0 }));
const con = (id: number, kinds: Part['kind'][], at: [number, number, number], more = {}): [number, unknown] => [id, { id, parts: parts(...kinds), bodies: new Map([[0, track(...at)]]), anchored: false, owner: 0, rev: 0, ...more }];
const bean = (id: number, name: string, at: [number, number, number], more = {}): [number, unknown] => [id, { id, name, color: id, folk: id, away: false, track: track(...at), ...more }];
const world = (more = {}): Mirror => ({ you: 1, players: new Map([bean(1, 'Mai', [-60, 3, 40])]), cons: new Map(), items: new Map(), town: { found: [], best: {}, offers: [], orders: [], regulars: {}, grown: [], deeds: { folk: [{ name: 'Mai', pals: [] }, { name: 'Bin', pals: [] }] } }, ...more }) as unknown as Mirror;

test('the map has its north at the top, and the arrow turns with whoever looks', () => {
  expect(onChart({ x: -170, z: -180 })).toEqual([0, 0]);
  expect(onChart({ x: 190, z: 130 })).toEqual([1, 1]);
  // Straight ahead is (sin yaw, cos yaw): towards -z is up, towards +x is to the right.
  expect(Math.abs(turnOf(Math.PI))).toBeCloseTo(0);
  expect(turnOf(Math.PI / 2)).toBeCloseTo(Math.PI / 2);
  expect(turnOf(-Math.PI / 2)).toBeCloseTo(-Math.PI / 2);
});

test('every island tells how to get there and what grows on it', () => {
  const places = marksOf(world(), 0, null).filter((k) => k.kind === 'place');
  expect(places.map((k) => k.name)).toEqual([...PADS.map((p) => p.name), 'Đảo Mây', 'Hòn Hải Đăng', 'Cồn Rùa']);
  for (const k of places) expect(k.line.length, k.name).toBeGreaterThan(30);
  expect(places.find((k) => k.name === 'Đảo Lửa')!.mats).toContain('ironore');
  expect(places.find((k) => k.name === 'Bến Xưởng')!.mats).toEqual(expect.arrayContaining(['bamboo', 'wood']));
  // No stuff is on two islands because they lie close together.
  expect(places.every((k) => new Set(k.mats).size === k.mats!.length)).toBe(true);
});

test('friends, machines, goods that wait and where they go are on the map', () => {
  const m = world({
    players: new Map([bean(1, 'Mai', [-60, 3, 40]), bean(2, 'Bin', [20, 3, 40])]),
    cons: new Map([con(5, ['wood', 'seat', 'motor'], [10, 3, 20], { owner: 1 }), con(6, ['float', 'seat', 'prop'], [60, 0, 50], { owner: 2, name: 'Cá Ngừ' }), con(7, ['wood', 'wood', 'wood', 'wood'], [0, 3, 0], { anchored: true }), con(8, ['wood', 'wheel', 'wood'], [0, 3, 0])]),
    items: new Map([[9, { track: track(-77, 3, 30) }]]),
  });
  Object.assign(m.town!, { orders: [{ id: 'first', title: 'Giao thùng', from: 'home', to: 'bench', items: [9], done: 0, total: 3, text: '' }] });
  const all = marksOf(m, 0, null);
  const names = (k: MarkKind): string[] => all.filter((x) => x.kind === k).map((x) => x.name);
  expect(names('mate')).toEqual(['Bin']);
  expect(names('ride')).toEqual(['Xe', 'Cá Ngừ']);
  expect(all.find((x) => x.id === 'con-5')!.line).toBe('Đồ của bạn.');
  expect(all.find((x) => x.id === 'con-6')!.line).toBe('Đồ của Bin.');
  expect(names('goal')).toEqual(['Giao thùng']);
  expect(names('from')).toEqual(['Lấy hàng: Giao thùng']);
  expect(all.at(-1)!.kind).toBe('me');
  // Once the goods are on their way there is nothing left to fetch.
  m.items.clear();
  expect(marksOf(m, 0, null).some((x) => x.kind === 'from')).toBe(false);
  // A customer is there as long as something is owed today.
  Object.assign(m, { shown: 0 });
  m.town!.regulars.village = { on: true, grade: 0, days: 0, got: 0, day: 0 };
  expect(marksOf(m, 0, null).find((x) => x.id === 'regular-village')!.name).toBe('Ông Năm đợi hàng');
  m.town!.regulars.village.got = 1;
  expect(marksOf(m, 0, null).some((x) => x.id === 'regular-village')).toBe(false);
});

test('what lies under water keeps its name until somebody has been down there', () => {
  const reefs = (found: string[]): string[] => {
    const m = world();
    m.town!.found = found;
    return marksOf(m, 0, null).filter((k) => k.kind === 'reef').map((k) => k.name);
  };
  expect(new Set(reefs([]))).toEqual(new Set(['Vùng nước lạ']));
  expect(reefs(['dive'])).toEqual(REEFS.map((r) => r.name));
});

test('a machine is called what it is', () => {
  expect(kindOf(parts('float', 'sail', 'seat')).name).toBe('Thuyền');
  expect(kindOf(parts('fan', 'gyro', 'seat')).name).toBe('Máy bay');
  expect(kindOf(parts('motor', 'seat')).name).toBe('Xe');
});

test('in words: where somebody is', () => {
  expect(whereabouts(v3(14, 3, 38))).toBe('Chợ Đêm');
  expect(whereabouts(v3(-20, 47, -128))).toBe('Đảo Mây');
  expect(whereabouts(v3(-20, 0, -128))).toMatch(/^biển gần /);
  PADS.forEach((p) => expect(whereabouts(v3(p.x, p.h, p.z))).toBe(p.name));
  expect(whereabouts(v3(82, 0, -30))).toBe('vùng nước lạ');
});

test('the flag leads there, follows a boat that drifts, and is taken down on arrival', () => {
  const m = world({ cons: new Map([con(6, ['float', 'seat', 'prop'], [60, 0, 50])]) });
  const spot: Flag = { name: 'Chợ Đêm', at: v3(14, 3, 38), r: 14 };
  expect(flagTag(m, spot, v3(-60, 3, 38))).toMatchObject({ cls: 'flag', text: 'Chợ Đêm 74 m', edge: true });
  expect(flagTag(m, spot, v3(5, 3, 38))).toBe('there');
  // Straight below the island in the clouds nobody has arrived.
  expect(flagTag(m, { name: 'Đảo Mây', at: v3(-20, 46, -128), r: 14 }, v3(-20, 0, -128))).toMatchObject({ cls: 'flag' });
  const boat: Flag = { name: 'Thuyền', at: v3(), con: 6, r: 4.5 };
  expect(flagTag(m, boat, v3(0, 0, 50))).toMatchObject({ text: expect.stringMatching(/^Thuyền 6\d m$/) });
  m.cons.get(6)!.bodies.get(0)!.p.x = 100;
  expect(flagTag(m, boat, v3(0, 0, 50))).toMatchObject({ text: expect.stringMatching(/^Thuyền 10\d m$/) });
  m.cons.clear();
  expect(flagTag(m, boat, v3(0, 0, 50))).toBeNull();
});

test('the way by boat is told where a lane of lanterns goes', () => {
  const at = (name: string): Parameters<typeof farOf>[0] => marksOf(world(), 0, null).find((k) => k.name === name)!;
  expect(farOf(at('Đảo Băng'), v3(60, 1, 48))).toMatch(/đường thuyền \d+ m$/);
  expect(farOf(at('Chợ Đêm'), v3(60, 1, 48))).toMatch(/^cách \d+ m$/);
  expect(farOf(at('Chợ Đêm'), v3(14, 3, 38))).toBe('ngay đây');
});

test('signs that lie on each other: what matters more stays, and small things have names only from close by', () => {
  const s = (kind: MarkKind, x: number, y = 0, more = {}): Parameters<typeof legible>[0][number] => ({ kind, x, y, wide: 60, first: false, named: false, ...more });
  expect(legible([s('ride', 0), s('goal', 4)])).toEqual(['none', 'all']);
  expect(legible([s('ride', 0), s('goal', 200)])).toEqual(['sign', 'all']);
  expect(legible([s('ride', 0, 0, { named: true })])).toEqual(['all']);
  // Names side by side, signs clear of each other: the lesser one keeps its sign.
  expect(legible([s('goal', 0), s('mate', 40)])).toEqual(['all', 'sign']);
  // Whoever is chosen is always named, and I am always there.
  expect(legible([s('ride', 0, 0, { first: true }), s('goal', 4), s('me', 2)])).toEqual(['all', 'none', 'sign']);
});

test('the lighthouse is a place of its own on the map, and says what it gets', () => {
  const m = world({ town: { found: [], best: {}, offers: [], orders: [], regulars: {}, grown: [], deeds: { folk: [] }, lamp: { w: 60, wh: 0, lit: false } } });
  const k = marksOf(m, 0, null).find((x) => x.id === 'place-light')!;
  expect(k.name).toBe('Hòn Hải Đăng');
  expect(k.line).toContain('đang có 60 W.');
  expect(whereabouts(v3(k.at.x, k.at.y, k.at.z))).toBe('Hòn Hải Đăng');
});
