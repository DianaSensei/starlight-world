import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type RAPIER from '@dimforge/rapier3d-compat';
import { faultLog, Host, MAX_PLAYERS, type Peer, type ServerMsg, type TownSave } from '@starlight/net';

/** World steps between two snapshots: 20 a second. */
const EVERY = 3;
/** Seconds a town may lose when the machine goes down at once. Writing one with five thousand parts takes 2 ms. */
const SAVE_EVERY = 10;
/** World steps a town that somebody brings along has to get through before it is taken. */
const TRIAL = 60;
/** An empty room stays in memory this long, so a reload does not restart it. */
const LINGER = 45;

export interface Room {
  code: string;
  host: Host;
  sinceSave: number;
  empty: number;
}

/** All open rooms. Each is one shared town, kept in a file named after its code. */
export class Rooms {
  readonly open = new Map<string, Room>();
  /** Called when a room had to be given up; whoever holds the lines must cut them. */
  onLost: (room: Room) => void = () => {};

  constructor(private readonly R: typeof RAPIER, private readonly dir: string, private readonly max: number) {
    mkdirSync(dir, { recursive: true });
  }

  /** Codes are letters and digits only, so they are safe as file names. */
  static code(raw: string | null): string | null {
    const c = (raw ?? '').toUpperCase();
    return /^[A-Z0-9]{3,10}$/.test(c) ? c : null;
  }
  /** The towns somebody is in, and who. */
  list(): { code: string; folk: string[]; full: boolean }[] {
    return [...this.open.values()].filter((r) => r.host.peers.size).map((r) => ({ code: r.code, folk: [...r.host.game.world.players.values()].map((p) => p.name), full: r.host.peers.size >= MAX_PLAYERS }));
  }
  private file(code: string): string {
    return path.join(this.dir, `${code}.json`);
  }
  private read(code: string): TownSave | undefined {
    let text: string;
    try {
      text = readFileSync(this.file(code), 'utf8');
    } catch (e) {
      // Only a file that is not there means a new town. One that cannot be read just now must not be written over.
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw e;
    }
    try {
      return JSON.parse(text) as TownSave;
    } catch {
      // Keep the damaged file for a look instead of writing over it.
      renameSync(this.file(code), `${this.file(code)}.broken-${Date.now()}`);
      console.error(`room ${code}: save file was damaged and has been put aside`);
      return undefined;
    }
  }

  /** Opens a town that somebody brings along under a code nobody uses yet. Tells why not, when there is a reason. */
  bring(code: string, save: TownSave): string | undefined {
    if (this.open.has(code) || existsSync(this.file(code))) return 'Mã này đã có phố rồi. Chọn mã khác nhé.';
    if (this.open.size >= this.max) return 'Máy chủ đang đủ phố, thử lại sau nhé.';
    let host: Host | undefined;
    try {
      host = new Host(this.R, EVERY, true, save);
      // Without anybody to hear of it a step that fails ends this trial.
      for (let i = 0; i < TRIAL; i++) host.step();
    } catch (e) {
      console.error(`room ${code}: the town brought along does not work`, e);
      host?.game.world.dispose();
      return 'Máy chủ chưa mở được phố này.';
    }
    const room = this.enter(code, host);
    this.save(room);
    return undefined;
  }
  private enter(code: string, host: Host): Room {
    host.onFault = faultLog(`room ${code}: a step failed`);
    const room = { code, host, sinceSave: 0, empty: 0 };
    this.open.set(code, room);
    return room;
  }

  join(code: string, send: (m: ServerMsg) => void, name: string, color: number, mark: string, tab = ''): { room: Room; peer: Peer } | string {
    let room = this.open.get(code);
    if (!room) {
      if (this.open.size >= this.max) return 'Máy chủ đang đủ phố, thử lại sau nhé.';
      let host: Host;
      try {
        host = new Host(this.R, EVERY, true, this.read(code));
      } catch (e) {
        // The file stays as it is: a later version may well read it.
        console.error(`room ${code}: could not be opened`, e);
        return 'Phố này đang trục trặc, chưa mở được. Thử lại sau nhé.';
      }
      room = this.enter(code, host);
    }
    const peer = room.host.join(send, name, color, mark, tab);
    return typeof peer === 'string' ? peer : { room, peer };
  }

  advance(dt: number): void {
    for (const room of [...this.open.values()]) {
      if (room.host.peers.size) {
        room.empty = 0;
        room.host.advance(dt);
        if (room.host.stuck) {
          this.giveUp(room);
          continue;
        }
        room.sinceSave += dt;
        if (room.sinceSave > SAVE_EVERY && room.host.well) this.save(room);
      } else if ((room.empty += dt) > LINGER) this.close(room);
    }
  }
  /** Closes a town that does not move any more. Its file keeps what was saved while all was well. */
  private giveUp(room: Room): void {
    console.error(`room ${room.code}: stuck, goes back to its last save`);
    this.open.delete(room.code);
    this.onLost(room);
    this.dispose(room);
  }
  private dispose(room: Room): void {
    try {
      room.host.game.world.dispose();
    } catch (e) {
      console.error(`room ${room.code}: could not be cleared away`, e);
    }
  }
  save(room: Room): void {
    room.sinceSave = 0;
    // Written beside the old file first: a crash in the middle never costs the town.
    const tmp = `${this.file(room.code)}.tmp`;
    try {
      writeFileSync(tmp, JSON.stringify(room.host.save()));
      renameSync(tmp, this.file(room.code));
    } catch (e) {
      console.error(`room ${room.code}: could not save`, e);
    }
  }
  private close(room: Room): void {
    this.save(room);
    this.dispose(room);
    this.open.delete(room.code);
  }
  closeAll(): void {
    for (const room of [...this.open.values()]) this.close(room);
  }
}
