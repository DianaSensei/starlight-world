import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Host, type Peer, type ServerMsg } from '@starlight/net';
import type { SaveData } from '@starlight/sim';

/** World steps between two snapshots: 20 a second. */
const EVERY = 3;
const SAVE_EVERY = 60;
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

  constructor(private readonly R: typeof RAPIER, private readonly dir: string, private readonly max: number) {
    mkdirSync(dir, { recursive: true });
  }

  /** Codes are letters and digits only, so they are safe as file names. */
  static code(raw: string | null): string | null {
    const c = (raw ?? '').toUpperCase();
    return /^[A-Z0-9]{3,10}$/.test(c) ? c : null;
  }
  private file(code: string): string {
    return path.join(this.dir, `${code}.json`);
  }
  private read(code: string): SaveData | undefined {
    let text: string;
    try {
      text = readFileSync(this.file(code), 'utf8');
    } catch {
      return undefined;
    }
    try {
      return JSON.parse(text) as SaveData;
    } catch {
      // Keep the damaged file for a look instead of writing over it.
      renameSync(this.file(code), `${this.file(code)}.broken-${Date.now()}`);
      console.error(`room ${code}: save file was damaged and has been put aside`);
      return undefined;
    }
  }

  join(code: string, send: (m: ServerMsg) => void, name: string, color: number, mark: string): { room: Room; peer: Peer } | string {
    let room = this.open.get(code);
    if (!room) {
      if (this.open.size >= this.max) return 'Máy chủ đang đủ phố, thử lại sau nhé.';
      room = { code, host: new Host(this.R, EVERY, true, this.read(code)), sinceSave: 0, empty: 0 };
      this.open.set(code, room);
    }
    const peer = room.host.join(send, name, color, mark);
    return typeof peer === 'string' ? peer : { room, peer };
  }

  advance(dt: number): void {
    for (const room of [...this.open.values()]) {
      if (room.host.peers.size) {
        room.empty = 0;
        room.host.advance(dt);
        room.sinceSave += dt;
        if (room.sinceSave > SAVE_EVERY) this.save(room);
      } else if ((room.empty += dt) > LINGER) this.close(room);
    }
  }
  save(room: Room): void {
    room.sinceSave = 0;
    // Written beside the old file first: a crash in the middle never costs the town.
    const tmp = `${this.file(room.code)}.tmp`;
    try {
      writeFileSync(tmp, JSON.stringify(room.host.game.save()));
      renameSync(tmp, this.file(room.code));
    } catch (e) {
      console.error(`room ${room.code}: could not save`, e);
    }
  }
  private close(room: Room): void {
    this.save(room);
    room.host.game.world.dispose();
    this.open.delete(room.code);
  }
  closeAll(): void {
    for (const room of [...this.open.values()]) this.close(room);
  }
}
