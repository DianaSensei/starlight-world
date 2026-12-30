import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Keys, steer } from './keys';

/** Pages as far as the keys know them. */
class Page extends EventTarget {
  pointerLockElement: unknown = null;
}
let page: Page;
let win: EventTarget;
let asked: unknown[];
let refuse: string | null;
/** Not for the moment, as after Esc. */
let shut: boolean;
let keys: Keys;
const canvas = (): HTMLElement =>
  Object.assign(new EventTarget(), {
    style: {},
    requestPointerLock: (o?: unknown) => {
      asked.push(o);
      if ((o && refuse) || shut) return Promise.reject(Object.assign(new Error('no'), { name: refuse ?? 'SecurityError' }));
      page.pointerLockElement = box;
      page.dispatchEvent(new Event('pointerlockchange'));
      return Promise.resolve();
    },
  }) as unknown as HTMLElement;
let box: HTMLElement;
const tick = (): Promise<void> => new Promise((r) => setTimeout(r));
beforeEach(() => {
  page = new Page();
  win = new EventTarget();
  asked = [];
  refuse = null;
  shut = false;
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', win);
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal('HTMLTextAreaElement', class {});
  box = canvas();
  keys = new Keys(box);
});
const mouse = (movementX: number, movementY = 0): void => void page.dispatchEvent(Object.assign(new Event('mousemove'), { movementX, movementY }));
const key = (type: 'keydown' | 'keyup', code: string): void => void win.dispatchEvent(Object.assign(new Event(type), { code, key: code, repeat: false, ctrlKey: false, metaKey: false }));
const taken = (): [number, number] => {
  keys.gather(1e12);
  const at: [number, number] = [keys.dx, keys.dy];
  keys.dx = keys.dy = 0;
  return at;
};

describe('the mouse', () => {
  beforeEach(() => {
    keys.lock();
    mouse(2);
    taken();
  });
  it('loses nothing of a quick flick, however far one event of it goes', () => {
    for (const x of [12, 160, 620, 900, 410, 30]) mouse(x);
    expect(taken()).toEqual([2132, 0]);
    // On a slow page the flick is all there is in two events.
    mouse(3);
    mouse(-700, 90);
    mouse(-520, 60);
    expect(taken()).toEqual([-1217, 150]);
  });
  it('ignores one lone leap that the browser made up', () => {
    for (const x of [4, 5]) mouse(x);
    mouse(-960);
    for (const x of [6, 5]) mouse(x);
    expect(taken()).toEqual([20, 0]);
  });
  it('ignores the leap at the start of a lock', () => {
    keys.lock();
    mouse(300, 200);
    mouse(3, 1);
    expect(taken()).toEqual([3, 1]);
  });
});

it('takes a pinch in Safari, which has an event of its own for it, and never lets it enlarge the page', () => {
  const pinch = (type: string, scale: number): Event => {
    const e = Object.assign(new Event(type, { cancelable: true }), { scale });
    win.dispatchEvent(e);
    return e;
  };
  expect(pinch('gesturestart', 1).defaultPrevented).toBe(true);
  pinch('gesturechange', 1.4);
  expect(keys.wheel).toBe(0);
  // Twice as far apart, in two gestures: some four steps nearer each time.
  keys.lock();
  for (let i = 0; i < 2; i++) {
    pinch('gesturestart', 1);
    for (const x of [1.2, 1.5, 1.7, 2]) pinch('gesturechange', x);
  }
  expect(keys.wheel).toBeCloseTo((-2 * Math.log(2) * 100) / 17);
});

it('asks for a mouse without acceleration when that is wanted, and takes the usual one where there is none', async () => {
  keys.raw = true;
  keys.lock();
  await tick();
  expect(asked).toEqual([{ unadjustedMovement: true }]);
  asked = [];
  refuse = 'NotSupportedError';
  keys.lock();
  await tick();
  expect(asked).toEqual([{ unadjustedMovement: true }, undefined]);
  expect(keys.locked).toBe(true);
  // Refused for another reason, it is not asked again: the pause screen comes back.
  asked = [];
  refuse = 'SecurityError';
  const locks: boolean[] = [];
  keys.onLock = (on) => locks.push(on);
  keys.lock();
  await tick();
  expect(asked).toHaveLength(1);
  expect(locks).toEqual([false]);
});

it('goes near and far with - and =: a step a press, and on and on while they are held', () => {
  keys.lock();
  key('keydown', 'Minus');
  for (let i = 0; i < 12; i++) keys.hold(1 / 60);
  expect(keys.wheel).toBe(1);
  for (let i = 0; i < 60; i++) keys.hold(1 / 60);
  expect(keys.wheel).toBeGreaterThan(7);
  key('keyup', 'Minus');
  keys.wheel = 0;
  key('keydown', 'Equal');
  keys.hold(1 / 60);
  key('keyup', 'Equal');
  keys.hold(1);
  expect(keys.wheel).toBe(-1);
});

it('turns the view as quickly as was set for each of them, and leaves the others alone', () => {
  keys.lock();
  mouse(2);
  taken();
  const wheel = (deltaX: number): void => void win.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), { deltaX, deltaY: 0, deltaMode: 0, ctrlKey: false, wheelDeltaX: -3 * deltaX, wheelDeltaY: 0 }));
  const all = (): number[] => {
    mouse(10, 4);
    const by = [...taken()];
    // Each time as a new swipe.
    keys.scroll.pad = true;
    wheel(-10);
    by.push(taken()[0]);
    key('keydown', 'ArrowRight');
    keys.hold(1 / 60);
    key('keyup', 'ArrowRight');
    by.push(taken()[0]);
    keys.hold(1 / 60);
    return by;
  };
  const usual = all();
  for (const x of usual) expect(x).toBeGreaterThan(0);
  Object.assign(keys.speed, { mouse: 2, pad: 0.5, turn: 3 });
  all().forEach((x, i) => expect(x).toBeCloseTo(usual[i] * [2, 2, 0.5, 3][i]));
});

describe('the arrows', () => {
  const look = { yaw: 0, pitch: 0 };
  it('turn the view on foot: a tap a little, held down quickly', () => {
    keys.lock();
    key('keydown', 'ArrowRight');
    for (let i = 0; i < 5; i++) keys.hold(1 / 60);
    const tap = taken()[0];
    expect(tap).toBeGreaterThan(5);
    expect(tap).toBeLessThan(60);
    for (let i = 0; i < 60; i++) keys.hold(1 / 60);
    expect(taken()[0]).toBeGreaterThan(700);
    expect(steer(keys, true, look, 'none', false).mx).toBeCloseTo(0);
    key('keyup', 'ArrowRight');
    keys.hold(1 / 60);
    expect(taken()[0]).toBeCloseTo(0);
  });
  it('steer in a seat, and walk ahead and back as ever', () => {
    keys.lock();
    keys.drives = true;
    key('keydown', 'ArrowLeft');
    key('keydown', 'ArrowUp');
    keys.hold(1 / 60);
    expect(taken()[0]).toBeCloseTo(0);
    expect(steer(keys, true, look, 'none', false).drive).toMatchObject({ fwd: 1, turn: -1 });
  });
});

describe('a click right after Esc', () => {
  let locks: boolean[];
  /** Esc, and before a second is over a click on the button to go on. */
  beforeEach(async () => {
    vi.useFakeTimers();
    keys.lock();
    page.pointerLockElement = null;
    page.dispatchEvent(new Event('pointerlockchange'));
    locks = [];
    keys.onLock = (on) => locks.push(on);
    [shut, asked] = [true, []];
    await vi.advanceTimersByTimeAsync(400);
    keys.lock();
    await vi.advanceTimersByTimeAsync(0);
  });
  afterEach(() => void vi.useRealTimers());

  it('goes on at once, and the lock follows', async () => {
    expect(locks).toEqual([true]);
    mouse(1);
    taken();
    mouse(5);
    expect(taken()).toEqual([5, 0]);
    expect(box.style.cursor).toBe('none');
    shut = false;
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked).toHaveLength(2);
    expect(page.pointerLockElement).toBe(box);
    expect(locks).toEqual([true, true]);
    expect(box.style.cursor).toBe('');
  });
  it('comes back to the pause screen when the browser still says no', async () => {
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked).toHaveLength(2);
    expect(locks).toEqual([true, false]);
    expect(keys.locked).toBe(false);
  });
  it('is forgotten when somebody opens a panel meanwhile', async () => {
    keys.unlock();
    shut = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked).toHaveLength(1);
    expect(locks).toEqual([true, false]);
  });
});

it('a tap between two pictures still jumps, once', () => {
  const jumps = (): boolean => steer(keys, true, { yaw: 0, pitch: 0 }, 'none', false).jump;
  key('keydown', 'Space');
  key('keyup', 'Space');
  expect([jumps(), jumps()]).toEqual([true, false]);
  key('keydown', 'Space');
  expect([jumps(), jumps()]).toEqual([true, true]);
  key('keyup', 'Space');
  expect(jumps()).toBe(false);
  // Written into the chat, or pressed behind a panel, it is no jump later on.
  key('keydown', 'Space');
  key('keyup', 'Space');
  steer(keys, false, { yaw: 0, pitch: 0 }, 'none', false);
  expect(jumps()).toBe(false);
});
