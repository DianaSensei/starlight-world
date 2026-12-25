import { expect, test } from 'vitest';
import { Awake, holdOf } from './awake';

const MINUTE = 60_000;
/** Counts what is held, and lets go of it from outside. */
function fake() {
  const f = { begun: 0, ended: 0, lost: () => {}, hold: (lost: () => void) => { f.begun++; f.lost = lost; return () => void f.ended++; } };
  return f;
}

test('the machine is kept awake while somebody plays and a while longer', () => {
  const f = fake();
  const a = new Awake(f.hold);
  a.look(false, 0);
  expect(f.begun).toBe(0);
  for (let t = 1; t < 5; t++) a.look(true, t * MINUTE);
  expect([f.begun, f.ended, a.on]).toEqual([1, 0, true]);
  // The line of the only player breaks for a moment.
  a.look(false, 6 * MINUTE);
  a.look(true, 7 * MINUTE);
  a.look(false, 16 * MINUTE);
  expect([f.begun, f.ended, a.on]).toEqual([1, 0, true]);
  a.look(false, 18 * MINUTE);
  a.look(false, 19 * MINUTE);
  expect([f.begun, f.ended, a.on]).toEqual([1, 1, false]);
  a.look(true, 60 * MINUTE);
  expect([f.begun, a.on]).toEqual([2, true]);
});
test('what was ended by somebody else begins again', () => {
  const f = fake();
  const a = new Awake(f.hold);
  a.look(true, 0);
  f.lost();
  expect(a.on).toBe(false);
  a.look(true, 1000);
  expect([f.begun, a.on]).toEqual([2, true]);
});
test('the end of an old hold does not touch the new one', () => {
  const f = fake();
  const a = new Awake(f.hold);
  a.look(true, 0);
  const old = f.lost;
  a.rest();
  a.look(true, 1000);
  old();
  expect(a.on).toBe(true);
});
test('only where the system can do it', () => {
  expect(holdOf('darwin')).toBeTypeOf('function');
  expect(holdOf('linux')).toBeUndefined();
});
