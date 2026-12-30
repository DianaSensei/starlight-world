import { MENDS, PROTOCOL, type ClientMsg, type ServerMsg } from '@starlight/net';
import type { Link } from './link';
import { myKey, myTab } from './store';

/** Behind the world as it is on the server, s: snapshots may come so late before anything stands still. After `STALE` without one the time waits. */
const LAG = 0.135;
const STALE = 0.1;
/** A town tells something 20 times a second. After so long without a word the line is dead, even if nobody has said so, ms. */
const SILENT = 5000;
/** A page that was asleep wakes up: what came meanwhile has so long to arrive, ms. */
const WAKES = 2000;
/** What one more try may take, how long to wait before the next, ms, and how many there are. */
const ANSWERS = 6000;
const WAITS = [500, 1000, 2000, 3000, 5000] as const;
const TRIES = 40;
/** Reasons of the server: the page is older than the town, and it did not hear a hello in time. */
const OLD = 4003;
const SLOW = 4001;

/** What a page does while it is in a shared town. */
export interface Stay {
  /** The town lets it in, `again` after the line was gone. All there is to know follows, for whoever takes it from here on. */
  enter(again: boolean): (m: ServerMsg) => void;
  /** The line is gone and is being mended. */
  lost(): void;
  /** There is no way back. `old`: the server speaks a newer language, the page has to be loaded anew. */
  over(why: string, old: boolean): void;
}

/** The line to a shared town. It mends itself: a phone that slept, a Wi-Fi that was gone, a server that started again. */
export class NetLink implements Link {
  readonly online = true;
  readonly pull = 1.6;
  /** World time of the newest snapshot, and when it came, ms. */
  private newest = 0;
  private came = 0;
  private ws!: WebSocket;
  /** Set while the line holds. */
  private take: ((m: ServerMsg) => void) | null = null;
  private been = false;
  private gone = false;
  private tries = 0;
  /** Until the next try, or for the answer to this one. */
  private timer: ReturnType<typeof setTimeout> | undefined;
  private rests = false;
  private heard = 0;
  private seen = 0;

  /** `again`: this page was in the town before it was loaded anew, so it does not give up when nobody answers at first. */
  constructor(private readonly url: string, private readonly name: string, private readonly color: number, private readonly stay: Stay, private readonly again = false) {
    window.addEventListener('online', this.now);
    document.addEventListener('visibilitychange', this.now);
    this.open();
  }
  private get belongs(): boolean {
    return this.been || this.again;
  }
  private open(): void {
    this.rests = false;
    const ws = (this.ws = new WebSocket(this.url));
    let open = false;
    ws.onopen = () => {
      open = true;
      ws.send(JSON.stringify({ t: 'hello', protocol: PROTOCOL, name: this.name, color: this.color, key: myKey(), tab: myTab() } satisfies ClientMsg));
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data as string) as ServerMsg;
      this.heard = performance.now();
      if (m.t === 'welcome') this.welcome();
      if (m.t === 'snap' && m.time > this.newest) [this.newest, this.came] = [m.time, this.heard];
      this.take?.(m);
    };
    ws.onclose = (e) => this.ended(e.code, e.reason || (open ? 'Mất kết nối với phố.' : 'Không vào được phố chung.'));
    if (this.belongs) this.timer = setTimeout(() => this.ended(0, ''), ANSWERS);
  }
  private welcome(): void {
    clearTimeout(this.timer);
    this.take = this.stay.enter(this.been);
    this.been = true;
    this.gone = false;
    this.tries = 0;
    // A town that started again goes on from its last save, so its clock may have gone back.
    this.newest = 0;
  }
  /** Lets go of this line, whether the other end knows of it or not. */
  private cut(code: number): void {
    clearTimeout(this.timer);
    const { ws } = this;
    ws.onopen = ws.onmessage = ws.onclose = null;
    ws.close(code);
  }
  private ended(code: number, why: string): void {
    this.cut(MENDS);
    const again = this.belongs && (code < 4000 || code === SLOW);
    // Nobody gives up while the page is out of sight: a phone may sleep for hours.
    const asleep = document.visibilityState === 'hidden';
    if (!again || (!asleep && this.tries >= TRIES)) {
      this.close();
      return this.stay.over(again ? 'Mất kết nối với phố, thử mãi chưa nối lại được.' : why, this.been && code === OLD);
    }
    if (!this.gone) this.stay.lost();
    this.gone = true;
    this.take = null;
    this.rests = true;
    this.timer = setTimeout(() => this.open(), WAITS[asleep ? WAITS.length - 1 : Math.min(this.tries++, WAITS.length - 1)]);
  }
  /** The network is back, or somebody looks at the page again: no need to wait any longer. */
  private readonly now = (): void => {
    if (this.take || !this.belongs || document.visibilityState === 'hidden') return;
    this.tries = 0;
    if (!this.rests) return;
    clearTimeout(this.timer);
    this.open();
  };
  /** Snapshots come 20 times a second. In between the time goes on, or everything would move in 20 small jolts. */
  get lag(): number {
    return LAG - Math.min(STALE, (performance.now() - this.came) / 1000);
  }
  get holds(): boolean {
    return !!this.take && this.ws.readyState === WebSocket.OPEN;
  }
  send(m: ClientMsg): void {
    if (this.holds) this.ws.send(JSON.stringify(m));
  }
  /** Once a picture: a line may die without a word. */
  advance(): void {
    const t = performance.now();
    if (t - this.seen > 1000) this.heard = Math.max(this.heard, t - SILENT + WAKES);
    this.seen = t;
    if (this.take && t - this.heard > SILENT) this.ended(0, '');
  }
  save(): boolean {
    return true;
  }
  /** The server keeps the town, and sees to it that one page plays at a time. */
  play(): boolean {
    return true;
  }
  check(): void {}
  close(): void {
    window.removeEventListener('online', this.now);
    document.removeEventListener('visibilitychange', this.now);
    this.cut(1000);
  }
}
