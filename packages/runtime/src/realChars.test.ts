import { describe, expect, it } from 'vitest';
import { getCharStyle, realReady, setCharStyle, styleKey } from './realChars';

describe('character style', () => {
  it('defaults to realistic and can be switched to chibi', () => {
    expect(getCharStyle()).toBe('real');
    setCharStyle('chibi');
    expect(getCharStyle()).toBe('chibi');
    expect(styleKey('healer')).toBe('chibi:0');
    expect(realReady('healer')).toBe(false);
    setCharStyle('real');
    expect(getCharStyle()).toBe('real');
  });
  it('has nothing realistic for residents without a model', () => {
    setCharStyle('chibi');
    expect(styleKey('farmer')).toBe('chibi:0');
    expect(realReady('farmer')).toBe(false);
    setCharStyle('real');
  });
});
