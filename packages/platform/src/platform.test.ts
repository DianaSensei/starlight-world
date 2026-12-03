import { describe, expect, it } from 'vitest';
import { createBrowserSdk, readState, writeState } from './index';

function memoryStore(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe('browser platform', () => {
  it('namespaces storage per plugin id', () => {
    const store = memoryStore();
    const a = createBrowserSdk('a', store);
    const b = createBrowserSdk('b', store);
    a.storage.set('x', '1');
    expect(b.storage.get('x')).toBeNull();
    expect(a.storage.key('x')).toBe('a:x');
  });

  it('round-trips state and survives corrupt JSON', () => {
    const sdk = createBrowserSdk('t', memoryStore());
    expect(readState(sdk, 'k', 5)).toBe(5);
    writeState(sdk, 'k', { n: 2 });
    expect(readState(sdk, 'k', null)).toEqual({ n: 2 });
    sdk.storage.set('bad', '{nope');
    expect(readState(sdk, 'bad', 'fallback')).toBe('fallback');
  });

  it('keeps secrets apart from saves and supports delete', async () => {
    const sdk = createBrowserSdk('t', memoryStore());
    await sdk.secrets.set('s', 'tok');
    expect(await sdk.secrets.get('s')).toBe('tok');
    expect(sdk.storage.get('s')).toBeNull();
    await sdk.secrets.delete('s');
    expect(await sdk.secrets.get('s')).toBeNull();
  });
});
