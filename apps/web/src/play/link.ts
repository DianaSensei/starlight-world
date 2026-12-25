import type RAPIER from '@dimforge/rapier3d-compat';
import { faultLog, Host, PROTOCOL, type ClientMsg, type Peer, type ServerMsg } from '@starlight/net';
import { DT, type SaveData } from '@starlight/sim';
import { loadGame, myKey, saveGame } from './store';

/** Where messages come from: a world in this page, or a server. */
export interface Link {
  readonly online: boolean;
  /** How far behind the newest snapshot the picture is to be right now, seconds, and how quickly it goes there, 1/s. */
  readonly lag: number;
  readonly pull: number;
  send(m: ClientMsg): void;
  /** Runs the world for a while; nothing to do online. */
  advance(seconds: number): void;
  save(): boolean;
  close(): void;
}

/** What the own town has to say about itself. */
export interface Worries {
  /** Nothing moves in it any more. */
  stuck(): void;
  /** The browser does not take its save. */
  unsaved(): void;
}
export class SoloLink implements Link {
  readonly online = false;
  readonly pull = 1e9;
  readonly host: Host;
  private readonly id: number;
  private clock = 0;
  private told = false;
  /** `keeps`: false while a save that must not be written over is in the way. */
  constructor(R: typeof RAPIER, take: (m: ServerMsg) => void, name: string, color: number, fresh: boolean, private readonly keeps: boolean, private readonly say: Worries) {
    const save: SaveData | null = fresh ? null : loadGame();
    this.host = new Host(R, 1, false, save ?? undefined);
    this.host.onFault = faultLog('a step of the world failed');
    this.id = (this.host.join(take, name, color) as Peer).id;
  }
  /** The world goes in steps, and a picture falls anywhere between two of them: it shows just that moment, one step ago. */
  get lag(): number {
    return DT * (1 - this.host.rest);
  }
  send(m: ClientMsg): void {
    this.host.receive(this.id, m);
  }
  advance(seconds: number): void {
    if (this.host.stuck) return;
    this.host.advance(seconds);
    if (this.host.stuck) return this.say.stuck();
    this.clock += seconds;
    if (this.clock > 20 && this.host.well) {
      this.clock = 0;
      if (this.save() || !this.keeps || this.told) return;
      this.told = true;
      this.say.unsaved();
    }
  }
  /** What was saved while all was well stays when nothing moves any more. */
  save(): boolean {
    if (this.host.stuck || !this.keeps) return false;
    try {
      return saveGame(this.host.game.save());
    } catch (e) {
      console.error('saving failed', e);
      return false;
    }
  }
  close(): void {
    this.save();
  }
}

/** Behind the world as it is on the server, s: snapshots may come so late before anything stands still. After `STALE` without one the time waits. */
const LAG = 0.135;
const STALE = 0.1;
export class NetLink implements Link {
  readonly online = true;
  readonly pull = 1.6;
  /** World time of the newest snapshot, and when it came, ms. */
  private newest = 0;
  private came = 0;
  private readonly ws: WebSocket;
  constructor(url: string, take: (m: ServerMsg) => void, name: string, color: number, onClose: (why: string) => void) {
    this.ws = new WebSocket(url);
    let open = false;
    this.ws.onopen = () => {
      open = true;
      this.send({ t: 'hello', protocol: PROTOCOL, name, color, key: myKey() });
    };
    this.ws.onmessage = (e) => {
      const m = JSON.parse(e.data as string) as ServerMsg;
      if (m.t === 'snap' && m.time > this.newest) [this.newest, this.came] = [m.time, performance.now()];
      take(m);
    };
    this.ws.onclose = (e) => onClose(e.reason || (open ? 'Mất kết nối với phố.' : 'Không vào được phố chung.'));
  }
  /** Snapshots come 20 times a second. In between the time goes on, or everything would move in 20 small jolts. */
  get lag(): number {
    return LAG - Math.min(STALE, (performance.now() - this.came) / 1000);
  }
  send(m: ClientMsg): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  advance(): void {}
  save(): boolean {
    return true;
  }
  close(): void {
    this.ws.onclose = null;
    this.ws.close();
  }
}
