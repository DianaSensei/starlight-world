import { beforeEach, expect, test, vi } from 'vitest';

/** Storage of a browser with room for so many characters. */
class Shelf {
  readonly all = new Map<string, string>();
  constructor(public room: number) {}
  getItem(k: string): string | null {
    return this.all.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    const others = [...this.all].reduce((n, [a, b]) => n + (a === k ? 0 : a.length + b.length), 0);
    if (others + k.length + v.length > this.room) throw new DOMException('full', 'QuotaExceededError');
    this.all.set(k, v);
  }
  removeItem(k: string): void {
    this.all.delete(k);
  }
}
const SAVE = 'phodau.save';
const town = JSON.stringify({ v: 1, xu: 777, constructs: [], much: 'x'.repeat(500) });
let shelf: Shelf;
let store: typeof import('./store');
beforeEach(async () => {
  shelf = new Shelf(5000);
  vi.stubGlobal('localStorage', shelf);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  store = await import('./store');
});

test('a save that is of no use any more is put away as it is, and none of them is lost', () => {
  for (const text of [town, '{"v":1,']) {
    shelf.setItem(SAVE, text);
    expect(store.setAside()).toBe(true);
    expect(shelf.getItem(SAVE)).toBeNull();
  }
  expect([...shelf.all.values()]).toEqual([town, '{"v":1,']);
  // With nothing there, nothing is in the way.
  expect(store.setAside()).toBe(true);
  expect(shelf.all.size).toBe(2);
});

test('it finds room where there is not enough for two, and stays where it is when there is none at all', () => {
  shelf.setItem(SAVE, town);
  shelf.room = town.length + SAVE.length + 20;
  expect(store.setAside()).toBe(true);
  expect([...shelf.all.values()]).toEqual([town]);
  shelf.all.clear();
  shelf.setItem(SAVE, town);
  // Not even the longer name fits.
  shelf.room = town.length + SAVE.length;
  expect(store.setAside()).toBe(false);
  expect(shelf.getItem(SAVE)).toBe(town);
});

test('after five of them the next one is not put away over an old one', () => {
  for (let i = 0; i < 5; i++) {
    shelf.setItem(SAVE, `town ${i}`);
    expect(store.setAside()).toBe(true);
  }
  shelf.setItem(SAVE, town);
  expect(store.setAside()).toBe(false);
  expect(shelf.getItem(SAVE)).toBe(town);
  expect([...shelf.all.values()]).toContain('town 0');
});

test('one speed for everything, as it was set once, is the speed of each now', () => {
  const load = (s: object): Record<string, unknown> => {
    shelf.setItem('phodau.settings', JSON.stringify(s));
    return store.loadSettings() as unknown as Record<string, unknown>;
  };
  expect(load({})).toMatchObject(store.FEEL);
  expect(load({ mouse: 1.6 })).toMatchObject({ mouse: 1.6, pad: 1.6, turn: 1.6, tall: 1, zoom: 1, soft: 0 });
  expect(load({ mouse: 1.6, pad: 0.7, turn: 2, tall: 0.8, zoom: 3, soft: 0.4 })).toMatchObject({ mouse: 1.6, pad: 0.7, turn: 2, tall: 0.8, zoom: 3, soft: 0.4 });
  // What cannot be is not.
  expect(load({ mouse: 'x', pad: 99, turn: 0, zoom: null, soft: -1 })).toMatchObject({ mouse: 1, pad: 5, turn: 0.2, zoom: 1, soft: 0 });
});

test('the pace of pictures is that of the looks until somebody chooses, and each pace has its own size', () => {
  vi.stubGlobal('screen', { width: 1512, height: 982 });
  expect(store.loadSettings().fast).toBeUndefined();
  store.saveSettings({ ...store.loadSettings(), fast: false });
  expect(store.loadSettings().fast).toBe(false);
  store.saveSize('mid', 1.7);
  expect(store.loadSize('mid', true)).toBeUndefined();
  store.saveSize('mid', 1.12, true);
  expect([store.loadSize('mid'), store.loadSize('mid', true)]).toEqual([1.7, 1.12]);
});
test('a size that was too heavy is remembered for two days, and no longer', () => {
  vi.stubGlobal('screen', { width: 1512, height: 982 });
  vi.useFakeTimers({ now: 1e12 });
  expect(store.loadTop('high')).toBeUndefined();
  store.saveTop('high', 1.782);
  store.saveTop('high', 1.4, true);
  expect([store.loadTop('high'), store.loadTop('high', true), store.loadTop('mid')]).toEqual([1.78, 1.4, undefined]);
  // To hear of it again does not make it newer, to run into it again does.
  vi.setSystemTime(1e12 + 1.5 * 86400000);
  store.saveTop('high', 1.782);
  store.saveTop('high', 1.33, true);
  vi.setSystemTime(1e12 + 2.1 * 86400000);
  expect([store.loadTop('high'), store.loadTop('high', true)]).toEqual([undefined, 1.33]);
  store.saveTop('high', undefined, true);
  expect(store.loadTop('high', true)).toBeUndefined();
  vi.useRealTimers();
});

test('a page that lost its card loads itself anew once, and not again and again', async () => {
  vi.stubGlobal('sessionStorage', new Shelf(5000));
  vi.useFakeTimers({ now: 1e12 });
  expect(store.startsOver()).toBe(true);
  vi.advanceTimersByTime(20_000);
  expect(store.startsOver()).toBe(false);
  vi.advanceTimersByTime(60_000);
  expect(store.startsOver()).toBe(true);
  // A browser that keeps nothing cannot tell whether it did.
  vi.stubGlobal('sessionStorage', new Shelf(0));
  expect(store.startsOver()).toBe(false);
  vi.useRealTimers();
});
