import { afterEach, expect, test, vi } from 'vitest';
import { Slowly } from './pull';

afterEach(() => void vi.restoreAllMocks());

test('an answer that takes long is looked for a little at a time, and another question starts it anew', () => {
  // Every look at the clock is five milliseconds after the one before, so there is time for one step each.
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (now += 5));
  function* search(steps: number, answer: string): Generator<void, string> {
    for (let i = 0; i < steps; i++) yield;
    return answer;
  }
  const s = new Slowly<string>();
  const asked = (key: string, steps: number): (string | undefined)[] => Array.from({ length: 5 }, () => s.ask(key, () => search(steps, key)));
  expect(asked('a', 3)).toEqual([undefined, undefined, undefined, 'a', 'a']);
  // The answer to the old one is not taken for that to the new one.
  expect(s.ask('b', () => search(9, 'b'))).toBeUndefined();
  expect(asked('c', 1)).toEqual([undefined, 'c', 'c', 'c', 'c']);
});
