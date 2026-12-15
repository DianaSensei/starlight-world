import { describe, expect, it } from 'vitest';
import { cleanChatText, COMMAND_KINDS, encode, MAX_CHAT_CHARS, MAX_MESSAGE_CHARS, parseClientMessage, PROTOCOL_VERSION, RESUME_KEY_MIN } from './index';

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
    expect(cmd({ kind: 'fillPond', pond: 'pond-1' }).ok).toBe(true); // own gold and stone only
    expect(cmd({ kind: 'placeNode', node: 'tree-1', x: 1, y: 1 }).ok).toBe(false); // the server chooses where nodes return
    expect(cmd({ kind: 'attack' }).ok).toBe(false);
    expect(cmd({ kind: 'plant', x: 1, y: 2, crop: { nested: true } }).ok).toBe(false);
    expect(cmd({ kind: 'plant', x: Infinity, y: 2, crop: 'a' }).ok).toBe(false);
    expect(cmd({ kind: 'plant', crop: 'x'.repeat(65) }).ok).toBe(false);
    expect(ok('{"t":"cmd","seq":0,"action":{"kind":"till","__proto__":1,"x":1,"y":1}}').ok).toBe(false);
    expect(ok({ t: 'cmd', seq: -1, action: { kind: 'till', x: 1, y: 1 } }).ok).toBe(false);
  });

  it('refuses ids that name a built-in object property', () => {
    const cmd = (action: unknown) => ok({ t: 'cmd', seq: 0, action });
    // Each of these once got past a lookup: a free gift, a vein of NaN, a crash in the chest roll.
    expect(cmd({ kind: 'gift', npc: 'farmer', key: 'constructor' }).ok).toBe(false);
    expect(cmd({ kind: 'feedLira', item: 'toString' }).ok).toBe(false);
    expect(cmd({ kind: 'openChest', tier: '__proto__' }).ok).toBe(false);
    expect(cmd({ kind: 'gift', npc: 'farmer', key: 'crop:wheat:1' }).ok).toBe(true);
  });

  it('every allowed command kind passes the kind check', () => {
    for (const kind of COMMAND_KINDS) expect(ok({ t: 'cmd', seq: 0, action: { kind } }).ok, kind).toBe(true);
  });

  it('allows farm commands incl. an auto-farm machine with no seed, but null elsewhere stays refused', () => {
    expect(ok({ t: 'cmd', seq: 0, action: { kind: 'autoSeed', id: 'm1', crop: null } }).ok).toBe(true);
    expect(ok({ t: 'cmd', seq: 0, action: { kind: 'build', what: 'coop', x: 1, y: 2, rot: true } }).ok).toBe(true);
    expect(ok({ t: 'cmd', seq: 0, action: { kind: 'till', x: null, y: 1 } }).ok).toBe(false);
  });

  it('takes an unstuck request, and nothing more from it', () => {
    expect(ok({ t: 'unstuck', x: 99 })).toEqual({ ok: true, msg: { t: 'unstuck' } });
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
    const good = hello({ resume: 'abcDEF123456_-xyABCDEF' });
    expect(good.ok && good.msg.t === 'hello' && good.msg.resume).toBe('abcDEF123456_-xyABCDEF');
    expect(hello({}).ok).toBe(true);
    expect(hello({ resume: 'short' }).ok).toBe(false);
    expect(hello({ resume: 'a'.repeat(RESUME_KEY_MIN - 1) }).ok).toBe(false); // too weak to be a credential
    expect(hello({ resume: 'a'.repeat(RESUME_KEY_MIN) }).ok).toBe(true);
    expect(hello({ resume: 'has spaces and !!' }).ok).toBe(false);
    expect(hello({ resume: 5 }).ok).toBe(false);
  });

  it('keeps the capabilities it knows from hello, ignores newer ones and refuses a malformed list', () => {
    const hello = (extra: object) => parseClientMessage({ t: 'hello', v: 2, name: 'Mai', ...extra });
    const d = hello({ caps: ['delta', 'later-thing'] });
    expect(d.ok && d.msg.t === 'hello' && d.msg.caps).toEqual(['delta']);
    const none = hello({ caps: ['later-thing'] });
    expect(none.ok && none.msg.t === 'hello' && 'caps' in none.msg).toBe(false);
    expect(hello({ caps: 'delta' }).ok).toBe(false);
  });

  it('accepts a resync request', () => {
    expect(parseClientMessage({ t: 'resync' })).toEqual({ ok: true, msg: { t: 'resync' } });
  });
});

describe('chat', () => {
  it('cleans a line: control characters, repeated spaces, ends, length', () => {
    expect(cleanChatText('  xin   chào\n\tbạn\u0000 ')).toBe('xin chào bạn');
    expect(cleanChatText('\u202eevil')).toBe('evil');
    expect(cleanChatText('   ')).toBeNull();
    expect(cleanChatText(5)).toBeNull();
    expect(Array.from(cleanChatText('a'.repeat(1000))!)).toHaveLength(MAX_CHAT_CHARS);
  });

  it('parses a chat message with the cleaned text and refuses empty or huge ones', () => {
    const r = ok({ t: 'chat', text: '  hello  there ' });
    expect(r.ok && r.msg).toEqual({ t: 'chat', text: 'hello there' });
    expect(ok({ t: 'chat', text: '  ' }).ok).toBe(false);
    expect(ok({ t: 'chat' }).ok).toBe(false);
    expect(ok({ t: 'chat', text: 'x'.repeat(MAX_CHAT_CHARS * 8 + 1) }).ok).toBe(false);
  });
});

describe('admin reset', () => {
  it('parses a reset with a known scope and refuses the rest', () => {
    const r = ok({ t: 'admin', op: 'reset', scope: 'world', confirm: 'RESET' });
    expect(r.ok && r.msg).toEqual({ t: 'admin', op: 'reset', scope: 'world', confirm: 'RESET' });
    expect(ok({ t: 'admin', op: 'cancelReset' }).ok).toBe(true);
    expect(ok({ t: 'admin', op: 'reset', scope: 'everything', confirm: 'RESET' }).ok).toBe(false);
    expect(ok({ t: 'admin', op: 'reset', scope: 'all' }).ok).toBe(false);
    expect(ok({ t: 'admin', op: 'drop' }).ok).toBe(false);
  });
});

describe('playtest admin messages', () => {
  it('keeps only listed tuning values and jump lengths', () => {
    const t = parseClientMessage({ t: 'admin', op: 'tuning', tuning: { timeScale: 10, grow: 999, gather: 5 } });
    expect(t).toEqual({ ok: true, msg: { t: 'admin', op: 'tuning', tuning: { timeScale: 10, grow: 1, craft: 1, regen: 1, gather: 5 } } });
    expect(parseClientMessage({ t: 'admin', op: 'tuning' }).ok).toBe(false);
    expect(parseClientMessage({ t: 'admin', op: 'skip', hours: 6 }).ok).toBe(true);
    expect(parseClientMessage({ t: 'admin', op: 'skip', hours: 1e9 }).ok).toBe(false);
  });
});

describe('village shops', () => {
  it('are commands a LAN client may send; goods that would mint items are not', () => {
    expect(ok({ t: 'cmd', seq: 1, action: { kind: 'shopBuy', shop: 'mira', item: 'food:bread', qty: 1 } }).ok).toBe(true);
    expect(ok({ t: 'cmd', seq: 2, action: { kind: 'barter', offer: 'merchant-log' } }).ok).toBe(true);
    expect(ok({ t: 'cmd', seq: 3, action: { kind: 'receive', goods: { gold: 999 } } }).ok).toBe(false);
  });
});
