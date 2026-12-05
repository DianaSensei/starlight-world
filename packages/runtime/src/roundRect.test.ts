import { describe, expect, it } from 'vitest';
import { roundRectPath } from './roundRect';

const fake = (withNative: boolean) => {
  const calls: string[] = [];
  const g = {
    moveTo: () => calls.push('moveTo'),
    arcTo: () => calls.push('arcTo'),
    closePath: () => calls.push('closePath'),
    ...(withNative ? { roundRect: () => calls.push('roundRect') } : {}),
  } as unknown as CanvasRenderingContext2D;
  return { g, calls };
};

describe('roundRectPath', () => {
  it('uses the native method when there is one', () => {
    const { g, calls } = fake(true);
    roundRectPath(g, 0, 0, 40, 20, 4);
    expect(calls).toEqual(['roundRect']);
  });
  it('draws the four corners itself when there is not (old Safari)', () => {
    const { g, calls } = fake(false);
    roundRectPath(g, 0, 0, 40, 20, 4);
    expect(calls).toEqual(['moveTo', 'arcTo', 'arcTo', 'arcTo', 'arcTo', 'closePath']);
  });
});
