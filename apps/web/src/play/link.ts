import type RAPIER from '@dimforge/rapier3d-compat';
import { faultLog, Host, type ClientMsg, type Peer, type ServerMsg } from '@starlight/net';
import { DT, type SaveData } from '@starlight/sim';
import { loadGame, markOfSave, saveGame } from './store';

/** Where messages come from: a world in this page, or a server. */
export interface Link {
  readonly online: boolean;
  /** How far behind the newest snapshot the picture is to be right now, seconds, and how quickly it goes there, 1/s. */
  readonly lag: number;
  readonly pull: number;
  send(m: ClientMsg): void;
  /** What is sent now gets there. */
  readonly holds: boolean;
  /** Runs the world for a while; nothing to do online. */
  advance(seconds: number): void;
  save(): boolean;
  /** Somebody starts to play here, or stops. False when this is not the newest state of the town, so that it has to be opened again first. */
  play(on: boolean): boolean;
  /** Another tab may have written something. */
  check(): void;
  close(): void;
}

/** What the own town has to say about itself. */
export interface Worries {
  /** Nothing moves in it any more. */
  stuck(): void;
  /** The browser does not take its save. */
  unsaved(): void;
  /** Another tab goes on with it, and has the newer save. */
  taken(): void;
}
export class SoloLink implements Link {
  readonly online = false;
  readonly holds = true;
  readonly pull = 1e9;
  readonly host: Host;
  private readonly id: number;
  private clock = 0;
  private told = false;
  /** Behind the menu nothing is saved: a tab that only stands there must not write over what is played in another one. */
  private idle = true;
  /** Mark of the save this world came from or wrote last. */
  private mark: string | null;
  /** `keeps`: false while a save that must not be written over is in the way. */
  constructor(R: typeof RAPIER, take: (m: ServerMsg) => void, name: string, color: number, fresh: boolean, private readonly keeps: boolean, private readonly say: Worries) {
    const save: SaveData | null = fresh ? null : loadGame();
    this.mark = markOfSave();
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
      // Behind the menu nothing is meant to be saved, so nothing has been refused.
      if (this.save() || this.idle || !this.keeps || this.told || this.stale) return;
      this.told = true;
      this.say.unsaved();
    }
  }
  /** What was saved while all was well stays when nothing moves any more. */
  save(): boolean {
    this.check();
    return this.write();
  }
  private write(): boolean {
    if (this.host.stuck || !this.keeps || this.idle || this.stale) return false;
    try {
      const mark = saveGame(this.host.game.save());
      if (mark) this.mark = mark;
      return !!mark;
    } catch (e) {
      console.error('saving failed', e);
      return false;
    }
  }
  /** Another tab has written since. With nothing there at all, this town is the only one left, and goes back in. */
  private get stale(): boolean {
    const mark = markOfSave();
    return this.keeps && mark !== null && mark !== this.mark;
  }
  play(on: boolean): boolean {
    if (on && this.stale) return false;
    this.idle = !on;
    // Whoever starts last goes on: the other tabs learn of it from this save.
    if (on) this.write();
    return true;
  }
  check(): void {
    if (this.idle || !this.stale) return;
    this.idle = true;
    this.say.taken();
  }
  close(): void {
    this.write();
  }
}
