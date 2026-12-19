/** Smoothed milliseconds each part of a frame takes, for measuring in a real browser: with ?prof=1, `window.__phase()` returns them. */
const ema: Record<string, number> = {};

export function phase<T>(name: string, fn: () => T): T {
  const t = performance.now();
  try {
    return fn();
  } finally {
    const d = performance.now() - t;
    ema[name] = ema[name] === undefined ? d : ema[name] + (d - ema[name]) * 0.05;
  }
}

if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('prof') === '1') {
  (window as unknown as { __phase: () => Record<string, number> }).__phase = () => ({ ...ema });
}
