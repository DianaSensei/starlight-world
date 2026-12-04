import { describe, expect, it } from 'vitest';
import { COMMAND_KINDS, encode, MAX_MESSAGE_CHARS, parseClientMessage, PROTOCOL_VERSION } from './index';

const ok = (m: unknown) => parseClientMessage(typeof m === 'string' ? m : JSON.stringify(m));

describe('parseClientMessage', () => {
  it('accepts hello, ping and a farm command', () => {
    expect(ok({ t: 'hello', v: PROTOCOL_VERSION, name: 'Lan Anh' }).ok).toBe(true);
    expect(ok({ t: 'ping', n: 3 }).ok).toBe(true);
    expect(ok({ t: 'cmd', seq: 1, action: { kind: 'plant', x: 1, y: 2, crop: 'turnip' } }).ok).toBe(true);
  });

  it('rejects junk', () => {
    for (const bad of ['', 'not json', '[]', 'null', '{}', { t: 'nope' }, { t: 'hello', v: 'x', name: 'a' }, { t: 'hello', v: 1, name: '<script>' }, { t: 'ping', n: 1.5 }]) {
      expect(ok(bad).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it('rejects oversized messages', () => {
    expect(ok('x'.repeat(MAX_MESSAGE_CHARS + 1)).ok).toBe(false);
  });

  it('rejects commands outside the allow-list and odd action shapes', () => {
    const cmd = (action: unknown) => ok({ t: 'cmd', seq: 0, action });
    expect(cmd({ kind: 'placeNode', node: 'tree-1', x: 1, y: 1 }).ok).toBe(false); // the server chooses where nodes return
    expect(cmd({ kind: 'attack' }).ok).toBe(false);
    expect(cmd({ kind: 'plant', x: 1, y: 2, crop: { nested: true } }).ok).toBe(false);
    expect(cmd({ kind: 'plant', x: Infinity, y: 2, crop: 'a' }).ok).toBe(false);
    expect(cmd({ kind: 'plant', crop: 'x'.repeat(65) }).ok).toBe(false);
    expect(ok('{"t":"cmd","seq":0,"action":{"kind":"till","__proto__":1,"x":1,"y":1}}').ok).toBe(false);
    expect(ok({ t: 'cmd', seq: -1, action: { kind: 'till', x: 1, y: 1 } }).ok).toBe(false);
  });

  it('every allowed command kind passes the kind check', () => {
    for (const kind of COMMAND_KINDS) expect(ok({ t: 'cmd', seq: 0, action: { kind } }).ok, kind).toBe(true);
  });

  it('allows farm commands incl. an auto-farm machine with no seed, but null elsewhere stays refused', () => {
    expect(ok({ t: 'cmd', seq: 0, action: { kind: 'autoSeed', id: 'm1', crop: null } }).ok).toBe(true);
    expect(ok({ t: 'cmd', seq: 0, action: { kind: 'build', what: 'coop', x: 1, y: 2, rot: true } }).ok).toBe(true);
    expect(ok({ t: 'cmd', seq: 0, action: { kind: 'till', x: null, y: 1 } }).ok).toBe(false);
  });

  it('validates move messages', () => {
    expect(ok({ t: 'move', seq: 1, x: 12.5, y: 14 }).ok).toBe(true);
    for (const bad of [{ t: 'move', seq: 1, x: 'a', y: 1 }, { t: 'move', seq: 1, x: 1e9, y: 1 }, { t: 'move', seq: -2, x: 1, y: 1 }, { t: 'move', seq: 1, x: NaN, y: 1 }, { t: 'move', seq: 1, x: 1 }]) {
      expect(ok(bad).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it('encode round-trips', () => {
    expect(JSON.parse(encode({ t: 'pong', n: 2 }))).toEqual({ t: 'pong', n: 2 });
  });

  it('accepts flat number arrays and null, rejects nesting and long arrays', () => {
    const cmd = (action: unknown) => parseClientMessage({ t: 'cmd', seq: 1, action });
    expect(cmd({ kind: 'solve', puzzle: 'p', answer: [1, 2, 3] }).ok).toBe(true);
    expect(cmd({ kind: 'setHotbar', slot: 1, skill: null }).ok).toBe(true);
    expect(cmd({ kind: 'solve', puzzle: 'p', answer: [[1]] }).ok).toBe(false);
    expect(cmd({ kind: 'solve', puzzle: 'p', answer: Array(65).fill(1) }).ok).toBe(false);
    expect(cmd({ kind: 'talk', npc: 'smith' }).ok).toBe(true);
  });

  it('accepts a resume key on hello and rejects a malformed one', () => {
    const hello = (extra: object) => parseClientMessage({ t: 'hello', v: 2, name: 'Mai', ...extra });
    const good = hello({ resume: 'abcDEF123456_-xy' });
    expect(good.ok && good.msg.t === 'hello' && good.msg.resume).toBe('abcDEF123456_-xy');
    expect(hello({}).ok).toBe(true);
    expect(hello({ resume: 'short' }).ok).toBe(false);
    expect(hello({ resume: 'has spaces and !!' }).ok).toBe(false);
    expect(hello({ resume: 5 }).ok).toBe(false);
  });

  it('accepts a few short settings, and refuses odd keys, long values and too many keys', () => {
    expect(ok({ t: 'prefs', values: { 'hud:goals': '{"x":1,"y":2}', zoom: null } }).ok).toBe(true);
    expect(ok({ t: 'prefs', values: {} }).ok).toBe(false);
    expect(ok({ t: 'prefs', values: { 'Bad Key': 'x' } }).ok).toBe(false);
    expect(ok({ t: 'prefs', values: { __proto__x: 'x' } }).ok).toBe(false);
    expect(ok({ t: 'prefs', values: { zoom: 'x'.repeat(513) } }).ok).toBe(false);
    expect(ok({ t: 'prefs', values: { zoom: 3 } }).ok).toBe(false);
    expect(ok({ t: 'prefs', values: Object.fromEntries(Array.from({ length: 7 }, (_, n) => [`k${n}`, 'x'])) }).ok).toBe(false);
  });
});
