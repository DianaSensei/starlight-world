import { describe, expect, it } from 'vitest';
import { gfxTier, gfxTierFrom, isSafari, liteByDefault, liteMode, scale3d, setGfxTier, setLiteMode } from './quality';

describe('scale3d', () => {
  it('keeps the screen ratio for a normal window and lowers it for a huge Retina one', () => {
    expect(scale3d(1100, 700, 2)).toBe(2);
    expect(scale3d(1100, 700, 1)).toBe(1);
    const big = scale3d(2000, 1154, 2);
    expect(big).toBeGreaterThan(1.1);
    expect(big).toBeLessThan(1.3);
    expect(2000 * 1154 * big * big).toBeLessThanOrEqual(3_200_000 * 1.01);
  });
  it('never goes below 1', () => {
    expect(scale3d(6000, 4000, 2)).toBe(1);
  });
});

describe('lite mode', () => {
  it('is off by default and the lite scale is 1', () => {
    setLiteMode(false);
    expect(liteMode()).toBe(false);
    expect(scale3d(1100, 700, 2, true)).toBe(1);
    expect(scale3d(1100, 700, 2)).toBe(2);
  });
  it('lowers the scale to 1 when switched on', () => {
    setLiteMode(true);
    expect(scale3d(1100, 700, 2)).toBe(1);
    setLiteMode(false);
  });
});

describe('Safari detection', () => {
  const safari = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
  const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  const edge = `${chrome} Edg/124.0.0.0`;
  const iosChrome = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.0.0 Mobile/15E148 Safari/604.1';
  const iosSafari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
  it('tells Safari from the browsers that name it too', () => {
    expect(isSafari(safari)).toBe(true);
    expect(isSafari(iosSafari)).toBe(true);
    expect(isSafari(chrome)).toBe(false);
    expect(isSafari(edge)).toBe(false);
    expect(isSafari(iosChrome)).toBe(false);
  });
  it('lets a stored choice override', () => {
    expect(liteByDefault(safari, null)).toBe(true);
    expect(liteByDefault(safari, 'full')).toBe(false);
    expect(liteByDefault(chrome, null)).toBe(false);
    expect(liteByDefault(chrome, 'lite')).toBe(true);
  });
});

describe('graphics tier', () => {
  it('takes the address first, then the saved switch, and is standard otherwise', () => {
    expect(gfxTierFrom('?gfx=high', null)).toBe('high');
    expect(gfxTierFrom('?gfx=standard', 'high')).toBe('standard');
    expect(gfxTierFrom('', 'high')).toBe('high');
    expect(gfxTierFrom('?gfx=ultra', null)).toBe('standard');
    expect(gfxTierFrom('', 'junk')).toBe('standard');
  });
  it('never runs the high tier on a phone in lite mode', () => {
    const was = liteMode();
    setGfxTier('high');
    setLiteMode(false);
    expect(gfxTier()).toBe('high');
    setLiteMode(true);
    expect(gfxTier()).toBe('standard');
    setLiteMode(was);
    setGfxTier('standard');
  });
});
