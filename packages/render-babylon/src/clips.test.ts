import { describe, expect, it } from 'vitest';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import { ClipPlayer } from './clips.js';

/** A clip that records how it is driven: 60 fps, 120 frames (two seconds). */
function fake(name: string) {
  const g = {
    name,
    from: 0,
    to: 120,
    speedRatio: 1,
    weight: 0,
    running: false,
    started: [] as { loop: boolean; speed: number; from: number; to: number }[],
    targetedAnimations: [{ animation: { framePerSecond: 60 } }],
    start(loop: boolean, speed: number, from: number, to: number) {
      g.running = true;
      g.started.push({ loop, speed, from, to });
    },
    stop() {
      g.running = false;
    },
    setWeightForAllAnimatables(w: number) {
      g.weight = w;
    },
    dispose() {},
  };
  return g;
}
type Fake = ReturnType<typeof fake>;
const source = (...names: string[]) => new Map(names.map((n) => [n, fake(n) as unknown as AnimationGroup] as const));
const as = (m: Map<string, AnimationGroup>, n: string) => m.get(n) as unknown as Fake;
const frame = { dt: 1 / 60, moving: false, speed: 0 };

describe('ClipPlayer', () => {
  it('fades the wanted clip in and the previous one out, then stops it', () => {
    const m = source('idle', 'walk');
    const p = new ClipPlayer(m);
    p.update({ name: 'idle', once: false }, frame);
    for (let i = 0; i < 60; i++) p.update({ name: 'idle', once: false }, frame);
    expect(as(m, 'idle').weight).toBeGreaterThan(0.95);
    for (let i = 0; i < 90; i++) p.update({ name: 'walk', once: false }, { ...frame, moving: true, speed: 2 });
    expect(as(m, 'walk').weight).toBeGreaterThan(0.95);
    expect(as(m, 'idle').running).toBe(false);
  });

  it('plays a one-shot in the time asked, over the window of the clip only', () => {
    const m = source('dig');
    const p = new ClipPlayer(m, { dig: [0.1, 0.4] });
    p.update({ name: 'dig', once: true, key: 'a', dur: 0.3 }, { ...frame, poseK: 0 });
    const s = as(m, 'dig').started[0];
    expect(s.loop).toBe(false);
    expect(s.from).toBeCloseTo(12);
    expect(s.to).toBeCloseTo(48);
    // the window is 0.3 of a 2 s clip = 0.6 s of motion, to be shown in 0.3 s: twice as fast
    expect(s.speed).toBeCloseTo(2);
  });

  it('restarts a one-shot when a new action begins, not while the same one goes on', () => {
    const m = source('hit');
    const p = new ClipPlayer(m);
    p.update({ name: 'hit', once: true, key: 'a', dur: 0.5 }, { ...frame, poseK: 0.1 });
    p.update({ name: 'hit', once: true, key: 'a', dur: 0.5 }, { ...frame, poseK: 0.4 });
    expect(as(m, 'hit').started).toHaveLength(1);
    p.update({ name: 'hit', once: true, key: 'b', dur: 0.5 }, { ...frame, poseK: 0.05 });
    expect(as(m, 'hit').started).toHaveLength(2);
  });

  it('speeds a walk up with the character and caps it', () => {
    const m = source('walk');
    const p = new ClipPlayer(m);
    p.update({ name: 'walk', once: false }, { ...frame, moving: true, speed: 2.6 });
    expect(as(m, 'walk').speedRatio).toBeCloseTo(1.3);
    p.update({ name: 'walk', once: false }, { ...frame, moving: true, speed: 20 });
    expect(as(m, 'walk').speedRatio).toBe(1.6);
  });

  it('ignores a clip the model does not have', () => {
    const p = new ClipPlayer(source('idle'));
    expect(() => p.update({ name: 'nope', once: true }, frame)).not.toThrow();
    expect(p.has('nope')).toBe(false);
  });
});
