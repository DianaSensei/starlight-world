/**
 * Plays the clip that fits what a character is doing, blended so nothing snaps: the wanted clip fades in as the others
 * fade out, one-shot actions (a swing, a hit) restart when a new one begins and play only the part that matters, and
 * walking and running follow the character's speed. The game decides every frame (`update`); this only does the mixing.
 */
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';

/** What the character should be doing now. */
export interface ClipWant {
  name: string;
  /** A one-shot action; otherwise the clip loops. */
  once: boolean;
  /** Identifies a one-shot, so a new one restarts the clip. */
  key?: string;
  /** Seconds the one-shot should take. */
  dur?: number;
  /** Fixed playback speed for a looping clip. */
  speed?: number;
}

export interface ClipFrame {
  /** Seconds since the last update. */
  dt: number;
  moving: boolean;
  /** Ground speed in tiles per second. */
  speed: number;
  /** Progress 0..1 of the current action pose, when there is one. */
  poseK?: number;
  /** Seconds the pose lasts. */
  poseDur?: number;
}

/** Where clips come from: a map, or something that makes them on demand. */
export interface ClipSource {
  get(name: string): AnimationGroup | undefined;
}

/** Part of a clip that is played, as fractions of its length. */
export type ClipWindows = Readonly<Record<string, readonly [number, number]>>;

interface Live {
  g: AnimationGroup;
  w: number;
}

const seconds = (g: AnimationGroup): number => {
  const fps = g.targetedAnimations[0]?.animation.framePerSecond || 60;
  return Math.max(1e-3, (g.to - g.from) / fps);
};

export class ClipPlayer {
  private readonly live = new Map<string, Live>();
  private lastKey = '';
  private lastK = 0;
  /** Name of the clip with the most weight right now. */
  current = '';

  constructor(
    private readonly groups: ClipSource,
    private readonly windows: ClipWindows = {},
    private readonly defaultDur = 0.5,
  ) {
    if (groups instanceof Map) for (const g of groups.values()) g.stop();
  }

  has(name: string): boolean {
    return !!this.groups.get(name);
  }

  private begin(e: Live, want: ClipWant, f: ClipFrame): void {
    const g = e.g;
    const win = want.once ? this.windows[want.name] : undefined;
    const len = g.to - g.from;
    g.stop();
    if (want.once) {
      const secs = seconds(g) * (win ? win[1] - win[0] : 1);
      const speed = secs / Math.max(0.12, want.dur ?? f.poseDur ?? this.defaultDur);
      g.start(false, speed, g.from + (win ? win[0] : 0) * len, win ? g.from + win[1] * len : g.to);
    } else {
      g.start(true, 1, g.from, g.to);
    }
    g.setWeightForAllAnimatables(Math.max(0.0001, e.w));
  }

  update(want: ClipWant, f: ClipFrame): void {
    const fresh = want.once && (( want.key ?? '') !== this.lastKey || (f.poseK !== undefined && f.poseK < this.lastK - 0.2));
    this.lastKey = want.key ?? '';
    this.lastK = f.poseK ?? 0;
    let entry = this.live.get(want.name);
    if (!entry) {
      const g = this.groups.get(want.name);
      if (!g) return;
      entry = { g, w: want.once ? 0.35 : 0 };
      this.live.set(want.name, entry);
      this.begin(entry, want, f);
    } else if (fresh) {
      entry.w = Math.max(entry.w, 0.5);
      this.begin(entry, want, f);
    }
    if (!want.once) entry.g.speedRatio = want.speed ?? (f.moving ? Math.max(0.7, Math.min(1.6, f.speed / (want.name === 'run' || want.name === 'Running_A' ? 4.2 : 2.0))) : 1);
    this.current = want.name;
    for (const [name, e] of this.live) {
      const goal = name === want.name ? 1 : 0;
      e.w += (goal - e.w) * Math.min(1, f.dt * (want.once ? 16 : 9));
      e.g.setWeightForAllAnimatables(Math.max(0.0001, e.w));
      if (goal === 0 && e.w < 0.03) {
        e.g.stop();
        this.live.delete(name);
      }
    }
  }

  /** Freezes every running clip (a figure far off screen) or lets them go on from where they stopped. */
  sleep(on: boolean): void {
    for (const e of this.live.values()) {
      if (on) e.g.pause();
      else e.g.restart();
    }
  }

  dispose(): void {
    for (const e of this.live.values()) e.g.dispose();
    if (this.groups instanceof Map) for (const g of this.groups.values()) g.dispose();
    this.live.clear();
  }
}
