import { describe, expect, it } from 'vitest';
import { chooseNpc, neighbourTarget } from './focusRules';

const me = { x: 10, y: 10 };
const east = { x: 1, y: 0 };

describe('which resident E means', () => {
  it('takes the nearest resident within reach', () => {
    const a = { id: 'a', x: 11.4, y: 10 };
    const b = { id: 'b', x: 10.5, y: 10.4 };
    expect(chooseNpc([a, b], me, east, false)?.id).toBe('b');
  });

  it('skips a resident beyond reach, or one who is hidden', () => {
    expect(chooseNpc([{ x: 12, y: 10 }], me, east, false)).toBeNull();
    expect(chooseNpc([{ x: 10.5, y: 10, hidden: true }], me, east, false)).toBeNull();
  });

  it('a resident standing behind you is skipped unless right next to you', () => {
    expect(chooseNpc([{ id: 'behind', x: 8.6, y: 10 }], me, east, false)).toBeNull();
    expect(chooseNpc([{ id: 'close', x: 9.3, y: 10 }], me, east, false)?.id).toBe('close');
  });

  it('with work in front of you, a resident off to the side does not take the key, but one ahead does', () => {
    expect(chooseNpc([{ id: 'side', x: 10.3, y: 11.4 }], me, east, true)).toBeNull();
    expect(chooseNpc([{ id: 'ahead', x: 11.4, y: 10.1 }], me, east, true)?.id).toBe('ahead');
    expect(chooseNpc([{ id: 'side', x: 10.3, y: 11.4 }], me, east, false)?.id).toBe('side');
  });
});

describe('E beside a station', () => {
  const bench = (t: { x: number; y: number }) => t.x === 11 && t.y === 10;
  it('finds a station on a neighbouring tile', () => {
    expect(neighbourTarget(me, { x: 0, y: -1 }, bench)).toEqual({ x: 11, y: 10 });
  });
  it('prefers the one you face', () => {
    const two = (t: { x: number; y: number }) => (t.x === 11 && t.y === 10) || (t.x === 9 && t.y === 10);
    expect(neighbourTarget(me, { x: -1, y: 0 }, two)).toEqual({ x: 9, y: 10 });
  });
  it('ignores things two tiles away', () => {
    expect(neighbourTarget({ x: 8, y: 10 }, east, bench)).toBeNull();
  });
});
