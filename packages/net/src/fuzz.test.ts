import RAPIER from '@dimforge/rapier3d-compat';
import { briefsFor, buildPreset, calendarDay, HATS, STORY, toBlueprint } from '@starlight/sim';
import { expect, test } from 'vitest';
import { Host, type Peer } from './host';
import { parseClientMsg, type ServerMsg } from './protocol';

const COMMANDS = ['place', 'row', 'remove', 'undo', 'wire', 'live', 'cfg', 'paint', 'smear', 'use', 'pack', 'grab', 'drop', 'throw', 'lift', 'treat', 'feed', 'haul', 'tie', 'rope', 'taut', 'pass', 'kite', 'line', 'reel', 'untie', 'ping', 'visit', 'snow', 'stand', 'mine', 'scoop', 'buy', 'shop', 'sell', 'stock', 'crate', 'unpack', 'mix', 'eat', 'accept', 'abandon', 'resend', 'stamp', 'scrap', 'sleep', 'emote', 'photo', 'beat', 'hat', 'sandbox', 'unstick', 'cloth', 'whack', 'call', 'rattle', 'lion', 'snap', 'spring', 'rod', 'cast', 'strike', 'weigh'];
const FIELDS = ['who', 'con', 'part', 'kind', 'x', 'y', 'z', 'dir', 'yaw', 'paint', 'on', 'a', 'b', 'v', 'mat', 'n', 'node', 'item', 'id', 'plan', 'to', 'e', 'heat', 'mix', 'bag', 'amount', 'power', 'hat', 's', 'by', 'w', 'i', 'k', 't', 'bait'];

/** Nothing a client can send may crash the town, poison it with NaN, or make free goods. */
test('random commands never break the world', async () => {
  await RAPIER.init();
  let seed = 7;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const plan = toBlueprint(buildPreset('cart'), 'x');
  const pick = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)];
  const spot = (): unknown => ({ x: pick([0, 0.2, -60, 1e9]), y: pick([0.2, 3.1, -2]), z: pick([0, 0.1, 40, null]) });
  const end = (): unknown => ({ k: pick(['still', 'item', 'bean', 'part', 'x']), c: 1 + Math.floor(rnd() * 5), id: 1 + Math.floor(rnd() * 12), at: spot() });
  const junk = (): unknown => rnd() < 0.15 ? end() : pick<unknown>(['kite_ca', 0, 1, -1, 2.5, 1e308, -1e9, 7, 40, 'wood', 'motor', 'seat', 'iron', '__proto__', 'constructor', 'toString', '', null, true, false, [], {}, [1, 'a'], { iron: 3 }, { iron: -5 }, { __proto__: 1 }, plan, { ...plan, parts: [[1]] }, { ...plan, wires: 'x' }, 'first', 'day', 'cat', 'crown', undefined]);
  const h = new Host(RAPIER, 3, true);
  let sent = 0;
  const p = h.join((m: ServerMsg) => void (sent += m.t.length), 'Thử', 1) as Peer;
  h.receive(p.id, { t: 'cmd', cmd: { c: 'place', kind: 'foundation', con: 0, x: -150, y: 6, z: 92, dir: 2, yaw: 0, paint: 0 } });
  const start = h.game.xu;
  const worth = Object.values(h.game.bag).reduce((s, n) => s + n, 0);
  let taken = 0;
  for (let i = 0; i < 40000; i++) {
    const cmd: Record<string, unknown> = { c: pick(COMMANDS.filter((c) => c !== 'sandbox')) };
    for (const f of FIELDS) if (rnd() < 0.8) cmd[f] = rnd() < 0.6 ? 1 + Math.floor(rnd() * 12) : junk();
    const m = parseClientMsg(JSON.parse(JSON.stringify({ t: 'cmd', cmd })));
    if (!m) continue;
    taken++;
    try {
      h.receive(p.id, m);
    } catch (e) {
      throw new Error(`${JSON.stringify(cmd).slice(0, 400)}: ${(e as Error).stack}`);
    }
    if (taken % 40 === 0) h.step();
  }
  for (let i = 0; i < 60; i++) h.step();
  const at = h.game.world.players.get(p.id)!.body.translation();
  expect(Number.isFinite(at.x + at.y + at.z)).toBe(true);
  for (const m of h.game.world.machines.values()) for (const b of m.bodies.values()) expect(Number.isFinite(b.translation().x + b.translation().y)).toBe(true);
  expect(Number.isFinite(h.game.xu)).toBe(true);
  expect(h.game.xu).toBeLessThanOrEqual(start + 4000);
  for (const [k, n] of Object.entries(h.game.bag)) expect([k, Number.isInteger(n) && n >= 0]).toEqual([k, true]);
  expect(Object.values(h.game.bag).reduce((s, n) => s + n, 0)).toBeLessThan(worth + 4000);
  // What is saved loads again.
  const again = new Host(RAPIER, 3, true, JSON.parse(JSON.stringify(h.game.save())));
  again.step();
  expect(again.game.world.constructs.size).toBe(h.game.world.constructs.size);
  expect(sent).toBeGreaterThan(0);
  expect(taken).toBeGreaterThan(4000);
});

test('junk messages are refused', () => {
  for (const m of [null, 1, 'x', [], {}, { t: 'cmd' }, { t: 'cmd', cmd: { c: 'format' } }, { t: 'input' }, { t: 'chat', text: '   ' }]) expect(parseClientMsg(m)).toBeNull();
  const i = parseClientMsg({ t: 'input', input: { mx: 9, mz: 9, yaw: 'a', drive: { fwd: 1e9 } } });
  expect(i?.t === 'input' && Math.hypot(i.input.mx, i.input.mz)).toBeCloseTo(1);
  expect(i?.t === 'input' && i.input.drive.fwd).toBe(1);
});

/** The rules and the filter of the wire must agree on what an id looks like, or a town online cannot take an order that works alone. */
test('every order, brief and hat can be named over the wire', () => {
  const today = calendarDay(Date.UTC(2026, 11, 23));
  const briefs = Array.from({ length: 30 }, (_, i) => briefsFor(today + i)).flat();
  for (const { id } of [...STORY, ...briefs]) for (const c of ['accept', 'abandon', 'resend']) expect(parseClientMsg({ t: 'cmd', cmd: { c, id } }), `${c} ${id}`).toBeTruthy();
  for (const { id: hat } of HATS) expect(parseClientMsg({ t: 'cmd', cmd: { c: 'hat', hat } }), hat).toBeTruthy();
});
