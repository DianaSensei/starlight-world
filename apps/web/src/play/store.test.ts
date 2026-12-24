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
