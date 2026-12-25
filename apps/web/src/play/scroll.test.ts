import { describe, expect, it } from 'vitest';
import { Scroll, type Slid, type Slide, type Wheel } from './scroll';

const px = (deltaX: number, deltaY: number, more: Partial<Wheel> = {}): Wheel => ({ deltaX, deltaY, deltaMode: 0, ctrlKey: false, wheelDeltaX: deltaX * -3, wheelDeltaY: deltaY * -3, ...more });
/** Plays events one after the other and adds up what they ask for. */
function play(events: readonly Wheel[], { gap = 12, how = 'auto' as Slide, s = new Scroll(), from = 5000 } = {}): Slid {
  const sum = { steps: 0, x: 0, y: 0 };
  events.forEach((e, i) => {
    const r = s.read(e, from + i * gap, how);
    sum.steps += r.steps;
    sum.x += r.x;
    sum.y += r.y;
  });
  return sum;
}
/** Two fingers over the pad and what runs out after them, as a Mac reports it: whole pixels. */
const swipe = (x: number, y: number): Wheel[] => [0.02, 0.05, 0.1, 0.16, 0.2, 0.17, 0.12, 0.08, 0.05, 0.03, 0.02].map((k) => px(Math.round(x * k), Math.round(y * k)));

describe('two fingers on a trackpad', () => {
  it('turn the view the way they move, and leave the zoom alone', () => {
    // Pages follow the fingers: to the right is below 0 sideways, up is above 0.
    const right = play(swipe(-600, 0));
    expect(right.steps).toBe(0);
    expect(right.x).toBeGreaterThan(700);
    expect(right.y).toBeCloseTo(0);
    const up = play(swipe(0, 400));
    expect(up.steps).toBe(0);
    expect(up.y).toBeLessThan(-450);
    const across = play(swipe(-300, 200));
    expect(across.steps).toBe(0);
    expect(across.x).toBeGreaterThan(0);
  });
  it('pinch as a wheel turns: twice as far apart is about four steps nearer', () => {
    const apart = play(Array.from({ length: 23 }, () => px(0, -3, { ctrlKey: true })));
    expect(apart.steps).toBeGreaterThan(-4.5);
    expect(apart.steps).toBeLessThan(-3.5);
    expect([Math.abs(apart.x), Math.abs(apart.y)]).toEqual([0, 0]);
  });
  it('are known for what they are after a few events, even when the first one looks like a knock', () => {
    const r = play([px(0, 40), ...swipe(0, 400)]);
    expect(Math.abs(r.steps)).toBeLessThanOrEqual(7);
    expect(r.y).toBeLessThan(-200);
  });
  it('stop gliding at a click, and turn the view again with the next swipe', () => {
    const s = new Scroll();
    play(swipe(-600, 0), { s });
    s.stop();
    expect(Math.abs(play(swipe(-600, 0), { s, from: 5000 + 11 * 12 }).x)).toBe(0);
    expect(play(swipe(-600, 0), { s, from: 9000 }).x).toBeGreaterThan(700);
  });
  it('zoom by the way they go for those who want that', () => {
    const r = play(swipe(0, 300), { how: 'zoom' });
    expect(r.steps).toBeCloseTo(5, 0);
    expect(r.y).toBe(0);
  });
});

describe('a wheel with knocks', () => {
  it('gives one step a knock on every system', () => {
    const turned: [string, Wheel, number][] = [
      ['Windows', px(0, 100, { wheelDeltaY: -120 }), 1],
      ['Windows, one line a knock', px(0, 33.33333206176758, { wheelDeltaY: -120 }), 1],
      ['Windows, spun fast', px(0, -300, { wheelDeltaY: 360 }), -3],
      ['a Mac, slowly', px(0, 4.000244140625, { wheelDeltaY: -12 }), 1],
      ['a Mac, faster', px(0, -58.80126953125, { wheelDeltaY: 176 }), -1],
      ['a Mac, while running with Shift', px(4.000244140625, 0, { wheelDeltaX: -12 }), 1],
      ['Firefox', px(0, 3, { deltaMode: 1 }), 1],
    ];
    for (const [name, e, steps] of turned) {
      const r = play([e, e, e], { gap: 120 });
      expect([name, r.steps]).toEqual([name, steps * 3]);
      expect([Math.abs(r.x), Math.abs(r.y)]).toEqual([0, 0]);
    }
  });
  it('still zooms when the key Ctrl is held with it', () => {
    expect(new Scroll().read(px(0, 100, { ctrlKey: true, wheelDeltaY: -120 }), 5000, 'auto', true).steps).toBe(1);
  });
  it('goes on as a wheel until it rests, whatever its events look like', () => {
    const r = play([px(0, 4.000244140625, { wheelDeltaY: -12 }), px(0, 40, { wheelDeltaY: -120 }), px(0, 12, { wheelDeltaY: -36 })], { gap: 60 });
    expect(r).toEqual({ steps: 3, x: 0, y: 0 });
  });
});
