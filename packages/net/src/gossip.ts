import type { Said } from './protocol';

/** So many lines may follow each other at once, and after that one more every so many seconds. */
export const TALK = { burst: 5, every: 2.5 } as const;
/** What somebody who comes in still hears of: the last lines, as far as they are not too old, ms. */
const KEPT = 30;
const FRESH = 30 * 60_000;
/** Letters a second as a bean speaks. */
export const PACE = 30;

/** How long somebody speaks at a line, s. */
export const speechOf = (text: string): number => [...text].length / PACE;

/** What was said in a town. Nobody writes it down: it is gone with the server, and it is in no save. */
export class Gossip {
  private lines: Said[] = [];
  /** Lines each player may still say at once, and when that was worked out, s. */
  private readonly breath = new Map<number, { left: number; at: number }>();

  /** False when somebody says too much at a time. `now`: the time of the host, s. */
  may(who: number, now: number): boolean {
    const was = this.breath.get(who) ?? { left: TALK.burst, at: now };
    const left = Math.min(TALK.burst, was.left + (now - was.at) / TALK.every);
    this.breath.set(who, { left: left < 1 ? left : left - 1, at: now });
    return left >= 1;
  }
  /** `clock`: ms. No two lines have the same time, so that a page can tell which ones it knows. */
  add(said: Omit<Said, 'when'>, clock: number): Said {
    const line = { ...said, when: Math.max(clock, (this.lines.at(-1)?.when ?? 0) + 1) };
    this.lines = [...this.lines, line].slice(-KEPT);
    return line;
  }
  recent(clock: number): Said[] {
    return this.lines.filter((l) => clock - l.when < FRESH);
  }
  forget(who: number): void {
    this.breath.delete(who);
  }
}
