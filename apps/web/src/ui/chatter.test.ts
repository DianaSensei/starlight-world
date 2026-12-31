import { cleanText, type Said } from '@starlight/net';
import { v3, WORDS } from '@starlight/sim';
import { expect, test } from 'vitest';
import { besideAim, hereLine, QUICK, readTime, sideOf, unknown } from './chatter';

const line = (when: number, text = 'x'): Said => ({ from: 1, name: 'An', color: 1, text, when });

test('a bubble stays long enough to be read and never for ever', () => {
  expect(readTime('ừ')).toBeGreaterThan(2);
  expect(readTime('đi xây xe với mình không?')).toBeGreaterThan(readTime('ừ'));
  expect(readTime('x'.repeat(120))).toBeLessThan(10);
});

test('after a broken line only what is new is added', () => {
  const past = [line(10), line(20), line(30)];
  expect(unknown(past, 20).map((s) => s.when)).toEqual([30]);
  expect(unknown(past, 0)).toHaveLength(3);
});

test('every phrase goes over the wire as it is written, and says something of its own', () => {
  const all = QUICK.map(([t]) => t);
  expect(new Set(all).size).toBe(all.length);
  for (const t of all) expect(cleanText(t, 120)).toBe(t);
  // The calls to somebody with a cloth over the eyes are another thing.
  expect(all.filter((t) => (WORDS as readonly string[]).includes(t))).toEqual([]);
});

test('whoever wants to be found says where that is', () => {
  expect(hereLine(v3(14, 3, 38))).toBe('Mình đang ở Chợ Đêm, qua đây nè!');
  expect(hereLine(v3(-20, 0, -128))).toMatch(/^Mình đang ở biển gần /);
});

test('the own bubble never hangs in front of the middle of the page', () => {
  // A bean a little left of the middle, right of it, and far out at the side.
  for (const [x, w, page] of [[565, 250, 1280], [300, 210, 667], [700, 250, 1280], [80, 120, 1280]]) {
    const mid = besideAim(x, w, page);
    expect(Math.abs(mid - page / 2) - w / 2).toBeGreaterThan(20);
  }
  expect(besideAim(80, 120, 1280)).toBe(80);
});
test('the own bubble stays on its side while the bean sways about the middle', () => {
  // In a narrow lane the bean runs right in the middle of the picture.
  let side = 0;
  let turns = 0;
  for (let t = 0; t < 10; t += 1 / 60) {
    const now = sideOf(640 + Math.sin(t * 5) * 30, 1280, side);
    if (side && now !== side) turns++;
    side = now;
  }
  expect(turns).toBe(0);
  expect([sideOf(700, 1280, -1), sideOf(560, 1280, 1)]).toEqual([1, -1]);
});
