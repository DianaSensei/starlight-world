import { spawn } from 'node:child_process';

/** After the last one has left, the machine stays awake for so long, ms: whoever lost the line or put the phone away finds the town again. */
const LINGER = 10 * 60_000;

/** Begins to keep this machine awake and tells how to end that. */
export type Hold = (ended: () => void) => () => void;

/** The screen may go dark, the machine may not. This ends by itself with the server, however that ends. */
const caffeinate: Hold = (ended) => {
  const c = spawn('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' });
  c.on('error', ended);
  c.on('exit', ended);
  return () => void c.kill();
};
/** What this system has for it, undefined for none. */
export const holdOf = (platform: string): Hold | undefined => (platform === 'darwin' ? caffeinate : undefined);

/** A server at home runs on somebody's own machine, which falls asleep when nobody touches it, with the friends still in the town. */
export class Awake {
  private release: (() => void) | null = null;
  private until = 0;
  constructor(private readonly hold: Hold) {}
  get on(): boolean {
    return !!this.release;
  }
  /** Every few seconds: does anybody play? `now`, ms. */
  look(some: boolean, now: number): void {
    if (some) {
      this.until = now + LINGER;
      if (this.release) return;
      let mine = true;
      const end = this.hold(() => mine && (this.release = null));
      this.release = () => {
        mine = false;
        end();
      };
    } else if (now >= this.until) this.rest();
  }
  rest(): void {
    this.release?.();
    this.release = null;
  }
}
