import { describe, expect, it } from 'vitest';
import { Run } from './reel';

/** Rope that runs at `v` m/s for `t` seconds, with news `rate` times a second and frames `fps` times. */
function knocks(v: number, t: number, step: number, rate: number, fps: number): number {
  const run = new Run(0, step);
  let n = 0;
  for (let i = 1; i <= t * fps; i++) if (run.to((v * Math.floor((i / fps) * rate)) / rate, 1 / fps)) n++;
  return n;
}

describe('sound of running rope', () => {
  it('knocks once for every spoke that comes past, however often the news and the frames come', () => {
    for (const rate of [10, 20, 60]) for (const fps of [30, 60, 144]) expect(Math.abs(knocks(1, 5, 0.2, rate, fps) - 24.5)).toBeLessThan(1.6);
  });
  it('knows how fast it runs, also backwards', () => {
    const run = new Run(0, 0.2);
    for (let i = 1; i <= 120; i++) run.to(-0.02 * i, 1 / 60);
    expect(run.v).toBeCloseTo(-1.2, 1);
  });
  it('is silent while the load only trembles, and after a jump', () => {
    const run = new Run(0, 0.176);
    let n = 0;
    for (let i = 0; i < 600; i++) if (run.to(0.08 * Math.sin(i / 4), 1 / 60)) n++;
    if (run.to(9, 1 / 60)) n++;
    expect(n).toBe(0);
    expect(run.v).toBe(0);
  });
});
