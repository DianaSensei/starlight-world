/**
 * Adaptive render resolution. The frame budget at 60 fps is 16.7 ms; when the
 * time we spend per frame (update + draw) stays over budget, drop the internal
 * resolution one step (fewer pixels to fill); when it stays well under, step
 * back up. The canvas is always CSS-sized, so lower steps look slightly softer
 * instead of stuttering.
 */

export interface QualityState {
  level: number;
  /** Exponential moving averages: our JS work per frame, and time between frames (ms). */
  avgMs: number;
  avgInterval: number;
  /** Seconds the average has been over / under the thresholds. */
  overFor: number;
  underFor: number;
  /** Most expensive level that proved too slow (-1: none). Not retried quickly. */
  ceiling: number;
  /**
   * Set after a step down that was triggered by dropped frames: the interval
   * before it, and seconds since. If the lower resolution did not make frames
   * arrive faster, the bottleneck is elsewhere (compositor, other tabs, a
   * 50 Hz display) and costing the player sharpness buys nothing — so we
   * step back up and stop reacting to frame intervals.
   */
  probe: { before: number; for: number } | null;
  intervalUseless: boolean;
}

export const DOWN_MS = 10; // leaves headroom for the browser's own compositing work
export const UP_MS = 4;
/**
 * Canvas drawing is partly deferred (rasterized after our code returns), so
 * work time alone can look healthy while frames are being dropped. A frame
 * interval this long means we are missing vsyncs at 60 Hz.
 */
export const DROP_INTERVAL_MS = 18; // perfect 60 Hz is 16.7; 18 ≈ 1 frame in 10 missed
const DOWN_AFTER = 0.75; // seconds over budget before stepping down
const DOWN_AFTER_SEVERE = 0.3; // ...when frames take over twice the drop threshold (< ~28 fps)
const UP_AFTER = 6; // seconds well under budget before stepping up
const RETRY_AFTER = 30; // seconds before retrying a level that was too slow
const PROBE_SECONDS = 2; // how long to watch a frame-drop downgrade before judging it

/** The native scale (screen pixel ratio, 1–2). */
export const nativeScale = (dpr: number) => Math.min(2, Math.max(1, dpr));

/** Render scales from best to cheapest, capped by the screen's pixel ratio. */
export function qualityScales(dpr: number): number[] {
  const best = Math.min(2, Math.max(1, dpr));
  return [...new Set([best, Math.min(best, 1.5), 1, 0.75])];
}

export function initialQuality(trustIntervals = false): QualityState {
  return { level: 0, avgMs: 0, avgInterval: 0, overFor: 0, underFor: 0, ceiling: -1, probe: null, intervalUseless: !trustIntervals };
}

/** Pure: feeds one frame's work time, returns the next state. */
export function stepQuality(q: QualityState, workMs: number, intervalMs: number, levels: number): QualityState {
  const dt = intervalMs / 1000;
  const k = Math.min(1, dt * 4);
  const avgMs = q.avgMs === 0 ? workMs : q.avgMs + (workMs - q.avgMs) * k;
  const avgInterval = q.avgInterval === 0 ? intervalMs : q.avgInterval + (intervalMs - q.avgInterval) * k;
  let { level, ceiling, probe, intervalUseless } = q;
  const workSlow = avgMs > DOWN_MS;
  const dropping = !intervalUseless && avgInterval > DROP_INTERVAL_MS;
  const fast = avgMs < UP_MS && (intervalUseless || avgInterval < DROP_INTERVAL_MS - 1);
  let overFor = workSlow || dropping ? q.overFor + dt : 0;
  let underFor = fast ? q.underFor + dt : 0;

  if (probe) {
    probe = { ...probe, for: probe.for + dt };
    if (probe.for >= PROBE_SECONDS) {
      if (avgInterval > probe.before * 0.9 && level > 0) {
        // No real gain: undo, and judge by work time only from now on.
        level -= 1;
        ceiling = Math.min(ceiling, level - 1);
        intervalUseless = true;
      }
      probe = null;
      overFor = 0;
      underFor = 0;
    }
    return { level, avgMs, avgInterval, overFor, underFor, ceiling, probe, intervalUseless };
  }

  const severe = !intervalUseless && avgInterval > DROP_INTERVAL_MS * 2;
  if (overFor >= (severe ? DOWN_AFTER_SEVERE : DOWN_AFTER) && level < levels - 1) {
    ceiling = Math.max(ceiling, level);
    if (!workSlow) probe = { before: avgInterval, for: 0 };
    level += 1;
    overFor = 0;
    underFor = 0;
  } else if (level > 0 && ((underFor >= UP_AFTER && level - 1 > ceiling) || underFor >= RETRY_AFTER)) {
    level -= 1;
    if (level <= ceiling) ceiling = level - 1;
    underFor = 0;
  }
  return { level, avgMs, avgInterval, overFor, underFor, ceiling, probe, intervalUseless };
}


/** The graphics tiers, cheapest to best. */
export type QualityTier = 'lite' | 'standard' | 'high' | 'ultra';
export const QUALITY_TIERS: readonly QualityTier[] = ['lite', 'standard', 'high', 'ultra'];

/** One tier's settings. Everything the 3D world, post chain and overlay read about picture quality lives here. */
export interface QualityProfile {
  readonly id: QualityTier;
  readonly name: string;
  readonly description: string;
  /** Most pixels the 3D canvas may draw (see scale3d). */
  readonly maxPixels: number;
  /** Highest device pixel ratio used by the 3D canvas and the overlay. */
  readonly maxDpr: number;
  /** MSAA samples on the scene edges (1 = off; FXAA covers low scales). */
  readonly msaa: number;
  /** Unsharp mask after the tone curve, 0 = off. */
  readonly sharpen: number;
  /** Volumetric sunbeams (WebGL2 only). */
  readonly shafts: boolean;
  /** Sun shadow map resolution in texels. */
  readonly shadowMapSize: number;
  /** Soft shadow filtering (PCF high quality). */
  readonly shadowHighQuality: boolean;
  /** Anisotropic filtering level for the painted ground texture. */
  readonly anisotropic: number;
  /** Clustered warm lights in view (0: the nearest pointLights only). */
  readonly clusterLights: number;
  /** Nearest warm point lights when clustering is off. */
  readonly pointLights: number;
  /** Procedural wear on the props (WebGL). */
  readonly wear: boolean;
  /** Costly post extras at start: 0 none, 1 bloom, 2 bloom and contact shading (SSAO). */
  readonly extras: 0 | 1 | 2;
  /** Character LOD bias: > 1 keeps the detailed mesh on screen longer, < 1 switches to lower LODs sooner. */
  readonly lodBias: number;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  lite: {
    id: 'lite',
    name: 'Tiết kiệm',
    description: 'Dành cho máy yếu hoặc Safari: ít hiệu ứng, bóng đơn giản, ổn định và tiết kiệm bộ nhớ hơn.',
    maxPixels: 3_200_000,
    maxDpr: 1,
    msaa: 1,
    sharpen: 0,
    shafts: false,
    shadowMapSize: 1024,
    shadowHighQuality: false,
    anisotropic: 4,
    clusterLights: 0,
    pointLights: 4,
    wear: false,
    extras: 0,
    lodBias: 0.75,
  },
  standard: {
    id: 'standard',
    name: 'Tiêu chuẩn',
    description: 'Mức cân bằng mặc định: bóng 2K, bloom và bóng tiếp xúc nhẹ (SSAO), 4 đèn gần nhất.',
    maxPixels: 3_200_000,
    maxDpr: 2,
    msaa: 1,
    sharpen: 0,
    shafts: false,
    shadowMapSize: 2048,
    shadowHighQuality: false,
    anisotropic: 4,
    clusterLights: 0,
    pointLights: 4,
    wear: false,
    extras: 2,
    lodBias: 1,
  },
  high: {
    id: 'high',
    name: 'Cao',
    description: 'Bóng 4K lọc mềm, FXAA + làm nét nhẹ, mọi đèn lồng trong khung hình, bề mặt prop mòn; ổn định 60 fps.',
    maxPixels: 3_200_000,
    maxDpr: 2,
    msaa: 1,
    sharpen: 0.32,
    shafts: false,
    shadowMapSize: 4096,
    shadowHighQuality: true,
    anisotropic: 16,
    clusterLights: 32,
    pointLights: 4,
    wear: true,
    extras: 2,
    lodBias: 1.15,
  },
  ultra: {
    id: 'ultra',
    name: 'Cực cao',
    description: 'Như Cao, thêm MSAA 4x, sunbeam, 48 đèn clustered và ngân sách điểm ảnh lớn hơn cho GPU mạnh, màn hình độ phân giải cao.',
    maxPixels: 5_000_000,
    maxDpr: 2,
    msaa: 4,
    sharpen: 0.32,
    shafts: true,
    shadowMapSize: 4096,
    shadowHighQuality: true,
    anisotropic: 16,
    clusterLights: 48,
    pointLights: 4,
    wear: true,
    extras: 2,
    lodBias: 1.2,
  },
};

/** Saved tier. The old `starlight-world:gfx` key (standard/high) is still read so returning players keep their choice. */
export const QUALITY_TIER_KEY = 'starlight-world:quality-tier';
export const LEGACY_GFX_KEY = 'starlight-world:gfx';

let tier: QualityTier = 'standard';
let lite = false;

export function isQualityTier(v: unknown): v is QualityTier {
  return v === 'lite' || v === 'standard' || v === 'high' || v === 'ultra';
}

/** The tier in effect: the saved choice, or lite when memory-saving 3D was forced (crash guard / Safari). */
export function qualityTier(): QualityTier {
  return lite ? 'lite' : tier;
}

export function setQualityTier(t: QualityTier): void {
  tier = t;
}

export function qualityProfile(): QualityProfile {
  return QUALITY_PROFILES[qualityTier()];
}

/** Memory-saving 3D profile is active (see crashGuard.ts and Safari default). */
export function liteMode(): boolean {
  return qualityTier() === 'lite';
}

/** Forces the lite profile regardless of the saved tier (or releases the force). */
export function setLiteMode(on: boolean): void {
  lite = on;
}

/** Safari proper (not Chrome, Edge, Opera or Firefox, which also name Safari in their user agent). Safari kills a tab that holds a lot of video memory, so it starts in lite 3D. */
export function isSafari(ua: string): boolean {
  return /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|EdgiOS|OPR|OPiOS|Android|SamsungBrowser/.test(ua);
}

/** Lite 3D from the first start: Safari by default; `localStorage['starlight-world:3d-quality']` = 'full' or 'lite' overrides. */
export function liteByDefault(ua: string, override: string | null): boolean {
  if (override === 'full') return false;
  if (override === 'lite') return true;
  return isSafari(ua);
}

/**
 * The tier for this page: `?quality=lite|standard|high|ultra` (or legacy `?gfx=high|standard`) wins,
 * then the stored tier, then the legacy gfx choice; default standard.
 */
export function qualityTierFrom(search: string, stored: string | null, legacyGfx: string | null = null): QualityTier {
  const q = new URLSearchParams(search);
  const fromQuery = q.get('quality');
  if (isQualityTier(fromQuery)) return fromQuery;
  const gfx = q.get('gfx');
  if (gfx === 'high' || gfx === 'standard') return gfx;
  if (isQualityTier(stored)) return stored;
  if (legacyGfx === 'high' || legacyGfx === 'standard') return legacyGfx;
  return 'standard';
}

/** The device scale for a 3D canvas of this CSS size: the screen's own ratio (1–2 for full tiers), lowered when the canvas would pass the tier's pixel budget. */
export function scale3d(cssW: number, cssH: number, dpr: number, profile: QualityProfile = qualityProfile()): number {
  if (profile.maxDpr <= 1) return 1;
  const native = Math.min(profile.maxDpr, Math.max(1, dpr));
  const area = Math.max(1, cssW * cssH);
  const fit = Math.sqrt(profile.maxPixels / area);
  return Math.max(1, Math.min(native, Math.round(fit * 100) / 100));
}
