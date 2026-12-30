import { expect, test } from 'vitest';
import { beside, dodge, isClear, lies, type Box } from './room';

const box = (l: number, t: number, w: number, h: number): Box => ({ l, t, r: l + w, b: t + h });
const moved = (a: Box, x: number, y: number): Box => ({ l: a.l + x, t: a.t + y, r: a.r + x, b: a.b + y });
/** The buttons of a loaded cart on a phone of 667 x 331. */
const THUMBS = [box(350, 180, 107, 52), box(464, 180, 72, 52), box(543, 180, 112, 52), box(566, 131, 89, 42), box(577, 241, 78, 78), box(508, 259, 60, 60)];

test('words that lie over nothing stay where they are', () => {
  expect(dodge(box(100, 100, 80, 20), [], 40, 300)).toBe(0);
  expect(dodge(box(100, 100, 80, 20), THUMBS, 40, 300)).toBe(0);
});

test('a name goes above the button that covered it', () => {
  const a = box(378, 176, 94, 30);
  const y = dodge(a, THUMBS, 40, 331)!;
  expect(y).toBeLessThan(0);
  expect(moved(a, 0, y).b).toBeLessThanOrEqual(175);
  expect(isClear(moved(a, 0, y), THUMBS)).toBe(true);
});

test('between two things there is only room if it fits', () => {
  const walls = [box(0, 100, 200, 20), box(0, 150, 200, 20)];
  expect(dodge(box(10, 110, 50, 20), walls, 0, 300)).toBe(15);
  // Too high for the gap: over the upper one or under the lower one, whichever is nearer.
  const y = dodge(box(10, 110, 50, 40), walls, 0, 300)!;
  expect(isClear(moved(box(10, 110, 50, 40), 0, y), walls)).toBe(true);
  expect(dodge(box(10, 110, 50, 40), walls, 90, 180)).toBeNull();
});

test('it does not jump to and fro between the two sides', () => {
  const wall = [box(0, 100, 200, 20)];
  // A little below the middle the way down is shorter, but whoever has gone up stays up.
  const a = box(10, 101, 50, 20);
  expect(dodge(a, wall, 0, 300, 0)).toBeGreaterThan(0);
  expect(dodge(a, wall, 0, 300, -20)).toBeLessThan(0);
});

test('where nothing is free above, the card goes to the left of the buttons', () => {
  const a = box(470, 150, 130, 60);
  const walls = [...THUMBS, box(228, 8, 230, 67), box(460, 60, 200, 60)];
  const { x, y } = beside(a, walls, 40, 331)!;
  expect(x).toBeLessThan(0);
  expect(isClear(moved(a, x, y), walls)).toBe(true);
});

test('it says so when there is no room for the card, and a smaller one fits', () => {
  // The bell on its hook, on the smallest phone: orders to the left, two rows above, two wide buttons below.
  const walls = [box(10, 8, 210, 140), box(228, 8, 230, 67), box(500, 8, 157, 80), box(428, 180, 240, 52), box(228, 180, 130, 20)];
  expect(beside(box(385, 92, 270, 127), walls, 6, 325)).toBeNull();
  expect(beside(box(385, 191, 110, 28), walls, 6, 325)).not.toBeNull();
});

test('a figure lies under a button only where they really meet', () => {
  expect(lies(box(420, 170, 47, 20), THUMBS)).toBe(true);
  expect(lies(box(420, 158, 47, 20), THUMBS)).toBe(false);
});
