import type { ClientMsg, ServerMsg } from '@starlight/net';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { NetLink as Line } from './line';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { NetLink } = await import('./line');

/** Lines as the browser opens them, with the town at the other end played by the test. */
class Wire {
  static readonly OPEN = 1;
  static readonly all: Wire[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number; reason: string }) => void) | null = null;
  readonly sent: ClientMsg[] = [];
  constructor(readonly url: string) {
    Wire.all.push(this);
  }
  send(s: string): void {
    this.sent.push(JSON.parse(s) as ClientMsg);
  }
  closed = 0;
  close(code = 1005): void {
    if (this.readyState < 2) this.closed = code;
    this.readyState = 3;
  }
  // What the other end does.
  opens(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  says(m: ServerMsg): void {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  breaks(code = 1006, reason = ''): void {
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }
}
const welcome: ServerMsg = { t: 'welcome', you: 1, protocol: 1, online: true };
const chat = (text: string): ServerMsg => ({ t: 'chat', from: 1, name: 'An', color: 1, text, when: 1 });
const last = (): Wire => Wire.all.at(-1)!;
const page = { visibilityState: 'visible', on: new Map<string, () => void>() };
const add = (t: string, f: () => void): void => void page.on.set(t, f);

function stay(again = false) {
  const s = { log: [] as string[], got: [] as string[], link: undefined as unknown as Line };
  let n = 0;
  s.link = new NetLink('ws://town', 'An', 1, {
    enter: (again) => {
      const at = ++n;
      s.log.push(again ? 'back' : 'in');
      return (m) => m.t === 'chat' && s.got.push(`${at}${m.text}`);
    },
    lost: () => s.log.push('lost'),
    over: (why, old) => s.log.push(old ? 'load anew' : `over: ${why}`),
  }, again);
  return s;
}
const frames = (link: Line, ms: number): void => {
  for (let t = 0; t < ms; t += 20) {
    vi.advanceTimersByTime(20);
    link.advance();
  }
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  Wire.all.length = 0;
  Object.assign(page, { visibilityState: 'visible' });
  vi.stubGlobal('WebSocket', Wire);
  const there = { addEventListener: add, removeEventListener: (t: string) => page.on.delete(t) };
  vi.stubGlobal('window', there);
  vi.stubGlobal('document', Object.assign(page, there));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('a line that breaks is mended, and the page says who it is', () => {
  const s = stay();
  last().opens();
  last().says(welcome);
  last().says(chat('a'));
  s.link.send({ t: 'chat', text: 'x' });
  last().breaks();
  expect(s.log).toEqual(['in', 'lost']);
  const old = last();
  s.link.send({ t: 'chat', text: 'into the void' });
  // Nobody answers twice.
  vi.advanceTimersByTime(500);
  last().breaks();
  vi.advanceTimersByTime(1000);
  expect(Wire.all.length).toBe(3);
  last().opens();
  last().says(welcome);
  last().says(chat('b'));
  // What still comes through the old line is not heard any more.
  old.says(chat('late'));
  expect(s.log).toEqual(['in', 'lost', 'back']);
  expect(s.got).toEqual(['1a', '2b']);
  const hello = Wire.all.map((w) => w.sent.filter((m) => m.t === 'hello')).flat();
  expect(hello.length).toBe(2);
  expect(hello[0].tab).toMatch(/^[a-z0-9]{16}$/);
  expect(hello[1]).toEqual(hello[0]);
  expect(old.sent.map((m) => m.t)).toEqual(['hello', 'chat']);
});

test('silence is a broken line as well, but not for a page that has just woken up', () => {
  const s = stay();
  last().opens();
  last().says(welcome);
  frames(s.link, 4000);
  expect(s.log).toEqual(['in']);
  frames(s.link, 1500);
  expect(s.log).toEqual(['in', 'lost']);
  // The town is told that this is no goodbye.
  expect(last().closed).toBe(4010);
  vi.advanceTimersByTime(500);
  // This try is heard by nobody, the one after it is.
  const mute = last();
  vi.advanceTimersByTime(6000 + 1000);
  expect(last()).not.toBe(mute);
  last().opens();
  last().says(welcome);
  expect(s.log).toEqual(['in', 'lost', 'back']);
  vi.advanceTimersByTime(60_000);
  s.link.advance();
  frames(s.link, 1000);
  last().says(chat('still here'));
  frames(s.link, 3000);
  expect(s.log).toEqual(['in', 'lost', 'back']);
});

test('nobody waits when the network is back or the page is looked at again', () => {
  stay();
  last().opens();
  last().says(welcome);
  last().breaks();
  for (let i = 0; i < 5; i++) {
    vi.advanceTimersByTime(5000);
    last().breaks();
  }
  const n = Wire.all.length;
  page.on.get('online')!();
  expect(Wire.all.length).toBe(n + 1);
  // One try at a time.
  page.on.get('visibilitychange')!();
  expect(Wire.all.length).toBe(n + 1);
});

test('a phone that sleeps for an hour is not sent away', () => {
  const s = stay();
  last().opens();
  last().says(welcome);
  page.visibilityState = 'hidden';
  last().breaks();
  const n = Wire.all.length;
  for (let i = 0; i < 720; i++) {
    vi.advanceTimersByTime(5000);
    last().breaks();
  }
  expect(s.log).toEqual(['in', 'lost']);
  // Out of sight it does not hurry either.
  expect(Wire.all.length - n).toBeLessThanOrEqual(720);
  page.visibilityState = 'visible';
  page.on.get('visibilitychange')!();
  last().opens();
  last().says(welcome);
  expect(s.log).toEqual(['in', 'lost', 'back']);
});

test('a page that was loaded anew while nobody answers goes on asking', () => {
  const s = stay(true);
  last().breaks();
  expect(s.log).toEqual(['lost']);
  vi.advanceTimersByTime(500);
  // Not a word this time.
  vi.advanceTimersByTime(6000 + 1000);
  expect(Wire.all.length).toBe(3);
  last().opens();
  last().says(welcome);
  expect(s.log).toEqual(['lost', 'in']);
  // Loading it once more would not make it any newer.
  const old = stay(true);
  last().opens();
  last().breaks(4003, 'Bản game đã cũ, tải lại trang nhé.');
  expect(old.log).toEqual(['over: Bản game đã cũ, tải lại trang nhé.']);
});

test('some ends are for good', () => {
  const never = stay();
  last().breaks();
  expect(never.log).toEqual(['over: Không vào được phố chung.']);
  const out = stay();
  last().opens();
  last().says(welcome);
  last().breaks(4005, 'Chủ phố đã mời bạn ra.');
  expect(out.log).toEqual(['in', 'over: Chủ phố đã mời bạn ra.']);
  const old = stay();
  last().opens();
  last().says(welcome);
  last().breaks(1001);
  vi.advanceTimersByTime(500);
  last().opens();
  last().breaks(4003, 'Bản game đã cũ, tải lại trang nhé.');
  expect(old.log).toEqual(['in', 'lost', 'load anew']);
  const left = stay();
  last().opens();
  last().says(welcome);
  left.link.close();
  expect(last().closed).toBe(1000);
  const n = Wire.all.length;
  vi.advanceTimersByTime(60_000);
  expect([left.log, Wire.all.length]).toEqual([['in'], n]);
  // At some point it is enough.
  const long = stay();
  last().opens();
  last().says(welcome);
  last().breaks();
  for (let i = 0; i < 60 && long.log.length < 3; i++) {
    vi.advanceTimersByTime(5000);
    last().breaks();
  }
  expect(long.log.at(-1)).toMatch(/^over: Mất kết nối với phố/);
});
