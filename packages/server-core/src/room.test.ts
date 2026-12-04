import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { PROTOCOL_VERSION, type ServerMessage } from '@starlight/net-protocol';
import { act, advance, newVillage, type Action } from '@starlight/sim/village';
import { buildVillage } from '@starlight/sim/world/world';
import { Room, type Outbound } from './index';

const NODES = buildVillage().nodes;
const PARCELS = [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }];
const fresh = () => newVillage(CONTENT, PARCELS, 11, 0, NODES);

function setup(maxPlayers?: number) {
  const clock = { t: 0 };
  const room = new Room({ content: CONTENT, newState: fresh, now: () => clock.t, maxPlayers });
  const send = (id: string, m: unknown) => room.receive(id, JSON.stringify(m));
  const of = <T extends ServerMessage['t']>(out: Outbound[], t: T) => out.filter((o) => o.msg.t === t).map((o) => o.msg as Extract<ServerMessage, { t: T }>);
  const hello = (id = 'c1') => send(id, { t: 'hello', v: PROTOCOL_VERSION, name: 'Tester' });
  return { room, clock, send, of, hello };
}

describe('Room', () => {
  it('welcomes a player with a full snapshot', () => {
    const { hello, of } = setup();
    const out = hello();
    expect(of(out, 'welcome')[0].playerId).toBe('c1');
    expect(of(out, 'snapshot')[0].state.seed).toBe(11);
  });

  it('refuses commands before hello, wrong protocol version, junk and a second player', () => {
    const { send, hello, of } = setup();
    expect(of(send('c1', { t: 'cmd', seq: 1, action: { kind: 'till', x: 0, y: 0 } }), 'error')[0].code).toBe('not-joined');
    expect(of(send('c1', { t: 'hello', v: 999, name: 'A' }), 'error')[0].code).toBe('version');
    expect(of(send('c1', { t: 'bogus' }), 'error')[0].code).toBe('bad-message');
    hello('c1');
    expect(of(hello('c2'), 'error')[0].code).toBe('room-full');
    expect(of(hello('c1'), 'error')[0].code).toBe('bad-message');
  });

  it('answers ping', () => {
    const { send, of } = setup();
    expect(of(send('x', { t: 'ping', n: 7 }), 'pong')[0].n).toBe(7);
  });

  it('a bad action fails the command, not the room', () => {
    const { send, hello, of } = setup();
    hello();
    const r = of(send('c1', { t: 'cmd', seq: 5, action: { kind: 'plant', x: 999, y: 999, crop: 'nope' } }), 'result')[0];
    expect(r.ok).toBe(false);
    expect(r.seq).toBe(5);
    expect(of(send('c1', { t: 'ping', n: 1 }), 'pong')).toHaveLength(1);
  });

  it('plays a farm loop over the protocol and ends in the same state as the offline engine', () => {
    const { room, clock, send, hello, of } = setup();
    hello();
    // Offline reference: same actions at the same times through act/advance.
    let ref = fresh();
    const steps: [number, Action][] = [
      [1_000, { kind: 'till', x: 0, y: 0 }],
      [2_000, { kind: 'buy', crop: 'turnip', qty: 1 }],
      [3_000, { kind: 'plant', x: 0, y: 0, crop: 'turnip' }],
      [4_000, { kind: 'water', x: 0, y: 0 }],
    ];
    let last = 0;
    let seq = 0;
    for (const [at, action] of steps) {
      clock.t = at;
      const out = send('c1', { t: 'cmd', seq: ++seq, action });
      ref = advance(ref, at - last, CONTENT).state;
      last = at;
      const r = act(ref, action, CONTENT);
      expect(of(out, 'result')[0].ok, action.kind).toBe(r.ok);
      if (r.ok) ref = r.state;
    }
    // An hour passes with only ticks, then harvest.
    for (let t = 5_000; t <= 3_600_000; t += 60_000) {
      clock.t = t;
      room.tick();
      ref = advance(ref, t - last, CONTENT).state;
      last = t;
    }
    expect(room.stateOf('c1')).toEqual(ref);
    expect(room.tickCount).toBeGreaterThan(50);
  });

  it('tick sends a snapshot only when state changed', () => {
    const { room, clock, hello, of } = setup();
    hello();
    clock.t = 5_000;
    expect(of(room.tick(), 'snapshot').length).toBeLessThanOrEqual(1);
    const again = room.tick(); // no time passed
    expect(of(again, 'snapshot')).toHaveLength(0);
  });

  it('leave frees the seat', () => {
    const { room, hello, of } = setup();
    hello('c1');
    room.leave('c1');
    expect(of(hello('c2'), 'welcome')).toHaveLength(1);
  });
});
