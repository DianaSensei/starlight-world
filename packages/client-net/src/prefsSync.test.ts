import { describe, expect, it, vi } from 'vitest';
import { parseClientMessage } from '@starlight/net-protocol';
import { applyPrefs, collectPrefs, createPrefsSync } from './prefsSync';

function mem(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  } as Storage;
}

describe('prefs protocol', () => {
  it('accepts string settings and rejects the rest', () => {
    expect(parseClientMessage({ t: 'prefs', prefs: { 'a:b': '1' } }).ok).toBe(true);
    for (const bad of [null, [], { a: 1 }, { 'bad key!': 'x' }, { a: 'x'.repeat(513) }, Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`k${i}`, '1']))]) {
      expect(parseClientMessage({ t: 'prefs', prefs: bad }).ok).toBe(false);
    }
    expect(parseClientMessage('{"t":"prefs","prefs":{"__proto__":"x"}}').ok).toBe(false);
  });
});

describe('prefs sync', () => {
  it('collects only the player settings, not device ones', () => {
    const s = mem({ 'starlight-world:hud:goals': '{"x":1,"y":2}', 'starlight-world:pref:3d': '"off"', 'starlight-world:zoom': '2', 'starlight-world:save': 'big', other: '1' });
    expect(collectPrefs(s)).toEqual({ 'starlight-world:hud:goals': '{"x":1,"y":2}', 'starlight-world:zoom': '2' });
  });
  it("applies the server's set and drops local keys it lacks", () => {
    const s = mem({ 'starlight-world:hud:status': '{"x":9,"y":9}', 'starlight-world:pref:3d': '"off"' });
    applyPrefs(s, { 'starlight-world:hud:goals': '{"x":5,"y":5}' });
    expect(s.getItem('starlight-world:hud:goals')).toBe('{"x":5,"y":5}');
    expect(s.getItem('starlight-world:hud:status')).toBeNull();
    expect(s.getItem('starlight-world:pref:3d')).toBe('"off"');
  });
  it('sends this browser\'s settings to a server that has none, then only changes', () => {
    vi.useFakeTimers();
    const s = mem({ 'starlight-world:hud:goals': '{"x":1,"y":1}' });
    const sent: unknown[] = [];
    const sync = createPrefsSync(s, 100);
    sync.attach({ sendPrefs: (p: unknown) => sent.push(p), onClose: () => {} } as never);
    sync.onPrefs(undefined);
    expect(sent).toEqual([{ 'starlight-world:hud:goals': '{"x":1,"y":1}' }]);
    vi.advanceTimersByTime(300);
    expect(sent.length).toBe(1);
    s.setItem('starlight-world:hud:goals', '{"x":2,"y":2}');
    vi.advanceTimersByTime(150);
    expect(sent.length).toBe(2);
    sync.stop();
    vi.useRealTimers();
  });
  it('keeps what was changed while offline when the server answers again', () => {
    const s = mem({ 'starlight-world:hud:goals': '{"x":1,"y":1}' });
    const sent: unknown[] = [];
    const sync = createPrefsSync(s, 100000);
    sync.attach({ sendPrefs: (p: unknown) => sent.push(p), onClose: () => {} } as never);
    sync.onPrefs({ 'starlight-world:hud:goals': '{"x":1,"y":1}' });
    s.setItem('starlight-world:hud:goals', '{"x":7,"y":7}'); // dragged while the link was down
    sync.onPrefs({ 'starlight-world:hud:goals': '{"x":1,"y":1}' }); // welcome after reconnect
    expect(s.getItem('starlight-world:hud:goals')).toBe('{"x":7,"y":7}');
    expect(sent).toEqual([{ 'starlight-world:hud:goals': '{"x":7,"y":7}' }]);
    sync.stop();
  });
});
