import RAPIER from '@dimforge/rapier3d-compat';
import type { SaveData } from '@starlight/sim';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { SoloLink } from './link';

const SAVE = 'phodau.save';
const shelf = new Map<string, string>();
let full = false;
vi.stubGlobal('localStorage', {
  getItem: (k: string) => shelf.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (full) throw new DOMException('full', 'QuotaExceededError');
    shelf.set(k, v);
  },
  removeItem: (k: string) => void shelf.delete(k),
});
vi.stubGlobal('matchMedia', () => ({ matches: false }));

interface Tab {
  link: SoloLink;
  taken: number;
  unsaved: number;
}
/** What the page does: a tab opens at its menu with the town as it was saved last. */
let open: (fresh?: boolean) => Tab;
beforeAll(async () => {
  await RAPIER.init();
  const { SoloLink } = await import('./link');
  open = (fresh = false) => {
    if (fresh) shelf.delete(SAVE);
    const t = { taken: 0, unsaved: 0 } as Tab;
    t.link = new SoloLink(RAPIER, () => {}, 'Đậu', 1, fresh, true, { stuck: () => {}, unsaved: () => t.unsaved++, taken: () => t.taken++ });
    return t;
  };
});
beforeEach(() => {
  shelf.clear();
  full = false;
});
const kept = (): SaveData => JSON.parse(shelf.get(SAVE)!) as SaveData;
const run = (t: Tab, seconds: number): void => {
  for (let i = 0; i < seconds * 20; i++) t.link.advance(0.05);
};

test('a tab that stands at its menu never writes over what is played in another one', () => {
  const a = open();
  expect(a.link.play(true)).toBe(true);
  const b = open();
  a.link.host.game.xu = 5000;
  run(a, 21);
  expect(a.taken).toBe(0);
  expect(kept().xu).toBe(5000);
  // The menu runs on for a while, and then its tab is closed.
  run(b, 45);
  b.link.save();
  b.link.close();
  expect(kept().xu).toBe(5000);
  // The one that plays is not disturbed by any of it.
  a.link.host.game.xu = 6000;
  run(a, 21);
  expect(a.taken).toBe(0);
  expect(kept().xu).toBe(6000);
});

test('to play on in a tab with an old town, the newest one has to be opened first', () => {
  const a = open();
  a.link.play(true);
  const b = open();
  a.link.host.game.xu = 5000;
  a.link.close();
  expect(b.link.play(true)).toBe(false);
  b.link.close();
  const again = open();
  expect(again.link.host.game.xu).toBe(5000);
  expect(again.link.play(true)).toBe(true);
  expect(kept().xu).toBe(5000);
});

test('of two tabs that play, the one that started last goes on, and the other one is told once', () => {
  const a = open();
  a.link.play(true);
  a.link.host.game.xu = 5000;
  // Its page is hidden: the town is saved as it is now.
  a.link.save();
  const b = open();
  expect(b.link.host.game.xu).toBe(5000);
  b.link.play(true);
  b.link.host.game.xu = 7000;
  b.link.save();
  a.link.host.game.xu = 1;
  a.link.check();
  a.link.check();
  expect(a.link.save()).toBe(false);
  run(a, 21);
  a.link.close();
  expect([a.taken, a.unsaved, b.taken]).toEqual([1, 0, 0]);
  expect(kept().xu).toBe(7000);
  expect(b.link.save()).toBe(true);
});

test('a tab that was not told finds out by itself before it saves', () => {
  const a = open();
  a.link.play(true);
  const b = open(true);
  b.link.play(true);
  a.link.host.game.xu = 1;
  run(a, 21);
  expect([a.taken, a.unsaved]).toEqual([1, 0]);
  expect(kept().xu).toBe(b.link.host.game.xu);
});

test('a save from before there were marks opens, is played on and saved', () => {
  const a = open();
  a.link.host.game.xu = 777;
  shelf.set(SAVE, JSON.stringify(a.link.host.game.save()));
  const b = open();
  expect(b.link.host.game.xu).toBe(777);
  expect(b.link.play(true)).toBe(true);
  b.link.host.game.xu = 800;
  run(b, 21);
  expect(kept().xu).toBe(800);
  expect(b.taken).toBe(0);
});

test('a town that is played goes back in when the browser has thrown its save away', () => {
  const a = open();
  a.link.play(true);
  a.link.host.game.xu = 5000;
  shelf.clear();
  a.link.check();
  run(a, 21);
  expect(a.taken).toBe(0);
  expect(kept().xu).toBe(5000);
});

test('a browser without room says so once, and the old save stays', () => {
  const a = open();
  a.link.play(true);
  a.link.host.game.xu = 5000;
  const before = shelf.get(SAVE);
  full = true;
  run(a, 45);
  expect([a.taken, a.unsaved]).toEqual([0, 1]);
  expect(shelf.get(SAVE)).toBe(before);
  full = false;
  expect(a.link.save()).toBe(true);
  expect(kept().xu).toBe(5000);
});
test('nothing is said about saving at the menu, before and after playing, and a refusal is still told later', () => {
  const a = open();
  run(a, 45);
  expect(a.link.play(true)).toBe(true);
  run(a, 21);
  a.link.save();
  a.link.play(false);
  run(a, 45);
  expect(a.unsaved).toBe(0);
  a.link.play(true);
  full = true;
  run(a, 45);
  expect(a.unsaved).toBe(1);
});
