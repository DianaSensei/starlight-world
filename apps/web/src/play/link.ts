import type RAPIER from '@dimforge/rapier3d-compat';
import { faultLog, Host, PROTOCOL, type ClientMsg, type Peer, type ServerMsg } from '@starlight/net';
import { DT, type SaveData } from '@starlight/sim';
import { loadGame, myKey, saveGame } from './store';

/** Where messages come from: a world in this page, or a server. */
export interface Link {
  readonly online: boolean;
  /** How far behind the newest snapshot the picture stays, seconds. */
  readonly lag: number;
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
  readonly lag = DT * 1.2;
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

export class NetLink implements Link {
  readonly online = true;
  readonly lag = 0.11;
  private readonly ws: WebSocket;
  constructor(url: string, take: (m: ServerMsg) => void, name: string, color: number, onClose: (why: string) => void) {
    this.ws = new WebSocket(url);
    let open = false;
    this.ws.onopen = () => {
      open = true;
      this.send({ t: 'hello', protocol: PROTOCOL, name, color, key: myKey() });
    };
    this.ws.onmessage = (e) => take(JSON.parse(e.data as string) as ServerMsg);
    this.ws.onclose = (e) => onClose(e.reason || (open ? 'Mất kết nối với phố.' : 'Không vào được phố chung.'));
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
