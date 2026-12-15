import { afterEach, describe, expect, it } from 'vitest';
import {
  QUALITY_PROFILES,
  QUALITY_TIERS,
  isQualityTier,
  isSafari,
  liteByDefault,
  liteMode,
  qualityProfile,
  qualityTier,
  qualityTierFrom,
  scale3d,
  setLiteMode,
  setQualityTier,
} from './quality';

afterEach(() => {
  setLiteMode(false);
  setQualityTier('standard');
});

describe('profiles', () => {
  it('lists four tiers cheapest to best with complete profiles', () => {
    expect([...QUALITY_TIERS]).toEqual(['lite', 'standard', 'high', 'ultra']);
    for (const tier of QUALITY_TIERS) {
      expect(QUALITY_PROFILES[tier].id).toBe(tier);
      expect(QUALITY_PROFILES[tier].name.length).toBeGreaterThan(0);
    }
    expect(QUALITY_PROFILES.high.msaa).toBe(1);
    expect(QUALITY_PROFILES.high.shafts).toBe(false);
    expect(QUALITY_PROFILES.ultra.msaa).toBe(4);
    expect(QUALITY_PROFILES.ultra.shafts).toBe(true);
    expect(QUALITY_PROFILES.high.shadowMapSize).toBe(4096);
    expect(QUALITY_PROFILES.high.clusterLights).toBe(32);
    expect(QUALITY_PROFILES.ultra.clusterLights).toBeGreaterThan(QUALITY_PROFILES.high.clusterLights);
    expect(QUALITY_PROFILES.standard.extras).toBe(2);
    expect(QUALITY_PROFILES.standard.shafts).toBe(false);
    expect(QUALITY_PROFILES.lite.extras).toBe(0);
    expect(QUALITY_PROFILES.lite.lodBias).toBeLessThan(QUALITY_PROFILES.high.lodBias);
    expect(QUALITY_PROFILES.ultra.lodBias).toBeGreaterThanOrEqual(QUALITY_PROFILES.high.lodBias);
  });
});

describe('scale3d', () => {
  it('keeps the screen ratio for a normal window and lowers it for a huge Retina one', () => {
    const standard = QUALITY_PROFILES.standard;
    expect(scale3d(1100, 700, 2, standard)).toBe(2);
    expect(scale3d(1100, 700, 1, standard)).toBe(1);
    const big = scale3d(2000, 1154, 2, standard);
    expect(big).toBeGreaterThan(1.1);
    expect(big).toBeLessThan(1.3);
    expect(2000 * 1154 * big * big).toBeLessThanOrEqual(standard.maxPixels * 1.01);
  });
  it('never goes below 1', () => {
    expect(scale3d(6000, 4000, 2, QUALITY_PROFILES.standard)).toBe(1);
  });
  it('gives ultra a larger pixel budget than high', () => {
    expect(QUALITY_PROFILES.ultra.maxPixels).toBeGreaterThan(QUALITY_PROFILES.high.maxPixels);
  });
});

describe('lite mode', () => {
  it('is the lite profile and its scale is 1', () => {
    setQualityTier('standard');
    setLiteMode(false);
    expect(liteMode()).toBe(false);
    expect(qualityTier()).toBe('standard');
    expect(scale3d(1100, 700, 2, QUALITY_PROFILES.lite)).toBe(1);
    expect(scale3d(1100, 700, 2)).toBe(2);
  });
  it('forces the lite profile while keeping the saved tier for when it is released', () => {
    setQualityTier('high');
    setLiteMode(true);
    expect(liteMode()).toBe(true);
    expect(qualityTier()).toBe('lite');
    expect(qualityProfile().id).toBe('lite');
    expect(scale3d(1100, 700, 2)).toBe(1);
    setLiteMode(false);
    expect(qualityTier()).toBe('high');
    expect(liteMode()).toBe(false);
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

describe('quality tier resolution', () => {
  it('takes the address first, then the stored tier, then the old gfx key, and is standard otherwise', () => {
    expect(qualityTierFrom('?quality=ultra', null)).toBe('ultra');
    expect(qualityTierFrom('?quality=lite', 'high')).toBe('lite');
    expect(qualityTierFrom('?gfx=high', null)).toBe('high');
    expect(qualityTierFrom('?quality=high&gfx=standard', null)).toBe('high');
    expect(qualityTierFrom('', 'high')).toBe('high');
    expect(qualityTierFrom('', null, 'high')).toBe('high');
    expect(qualityTierFrom('', 'lite', 'high')).toBe('lite');
    expect(qualityTierFrom('?quality=ultra', 'high', 'standard')).toBe('ultra');
    expect(qualityTierFrom('?quality=junk', null)).toBe('standard');
    expect(qualityTierFrom('', 'junk')).toBe('standard');
  });
  it('recognises only the four tier names', () => {
    expect(isQualityTier('lite')).toBe(true);
    expect(isQualityTier('ultra')).toBe(true);
    expect(isQualityTier('pixel')).toBe(false);
    expect(isQualityTier(null)).toBe(false);
  });
});
