import { parseCommand } from './command';
import type { Cargo, CastState, Command, Construct, Controls, End, FxId, LionsState, Note, PlayerInput, PotsState, Run, TownState, TugState, WorldEvent } from '@starlight/sim';

export const PROTOCOL = 37;

/** One moving rigid body of a construct: construct id, group id, position, rotation. */
export type BodyRow = [c: number, g: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number];
/** Loose item: id, position, rotation, temperature, flags (1 broken, 2 boxed, 4 has a face, 8 to 1024 for each note of a bell an animal comes to, 2048 a kite in the air, and from 4096 on what `finBits` tells of a fish), radius of a snowball or a fish. */
export type ItemRow = [id: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, temp: number, flags: number, r: number | undefined];
/** Player: id, position, facing, look pitch, flags (1 grounded, 2 swimming, 4 seated, 8 freezing, 16 too hot, 32 spicy, 64 soapy, 128 sticky, 256 held up, 512 holds a friend, 1024 under a lantern, 2048 rolls, 4096 dives, 8192 pulls a rope in, 16384 holds on to the old turtle, 32768 walks, 65536 rides the dragon, 131072 and 262144 as a number: its paper lantern is out, about to go out, or burns well, 524288 white with flour, 1048576 black with soot, 2097152 has a fishing rod out), carried item, emote, emote time, what it helps to carry. */
export type PlayerRow = [id: number, x: number, y: number, z: number, face: number, pitch: number, flags: number, carry: number, emote: number, emoteAt: number, haul: number];
/** Working machine: id, share of power served, stored Wh, demand W, supply W, then part id and effort pairs. */
export type GaugeRow = [c: number, served: number, stored: number, demand: number, supply: number, ...efforts: number[]];

export interface RopeRow {
  id: number;
  len: number;
  a?: End;
  b?: End;
  /** Pulleys it runs through from its first end on: machine, part, and how far along it, m. */
  via?: [c: number, id: number, s: number][];
  /** Who holds it, and how far along from its first end, m. */
  hands: [who: number, s: number][];
  /** Who still pays it out. */
  pays?: number;
  /** Pull: the weight of so many kg, in steps of five; for the line of a kite the share of what tears it, percent. */
  load: number;
  /** It is the line of a kite, or one from a rod; its first end is tied to what it is after. */
  line?: 'kite' | 'rod';
}

export interface Snap {
  t: 'snap';
  /** World time, seconds. */
  time: number;
  bodies: BodyRow[];
  items: ItemRow[];
  players: PlayerRow[];
  gauges: GaugeRow[];
  /** Where the cloth on the rope of the tug of war is along the ground, m. */
  tug?: number;
  /** Number of the last input that had come from each player by then, from those who count theirs. */
  heard?: [who: number, n: number][];
}
export interface ConMsg {
  t: 'con';
  con: Pick<Construct, 'id' | 'parts' | 'wires' | 'live' | 'name' | 'owner'>;
  bodies: BodyRow[];
}
/** A line of the chat: who said it, as they were then, and when, ms. */
export interface Said {
  from: number;
  name: string;
  color: number;
  text: string;
  when: number;
  /** Where they stood, if they want to be found. */
  at?: [x: number, y: number, z: number];
}
export type ServerMsg =
  | { t: 'welcome'; you: number; protocol: number; online: boolean }
  /** `away`: the line of that player broke, and the town waits for them. */
  | { t: 'who'; players: { id: number; name: string; color: number; hat: string; folk: number; away: boolean }[] }
  | { t: 'items'; items: { id: number; kind: string; order: number; load?: Cargo['load'] }[] }
  | ConMsg
  | { t: 'gone'; ids: number[] }
  | Snap
  | { t: 'town'; town: TownState }
  | { t: 'nodes'; low: [number, number][] }
  /** Ropes that changed, and those that are no more. */
  | { t: 'ropes'; ropes: RopeRow[]; gone: number[] }
  /** Who pulls at the rope of the tug of war, and the calls and heaves so far; nothing when it lies there. */
  | { t: 'tug'; tug: TugState | null }
  /** What hangs at the clay pots, how each of them swings, and who wears a cloth over the eyes. */
  | { t: 'pots'; pots: PotsState }
  /** Who is in which lion and what they do in it, and the luck that hangs for them. */
  | { t: 'lions'; lions: LionsState }
  /** All fishing lines that are out. */
  | { t: 'casts'; casts: CastState[] }
  | { t: 'stress'; id: number; ratio: [number, number][] }
  | { t: 'ev'; events: WorldEvent[] }
  | { t: 'note'; note: Note }
  | ({ t: 'chat' } & Said)
  /** What was said shortly before somebody came in. */
  | { t: 'said'; past: Said[] }
  /** Somebody is writing, or has stopped. */
  | { t: 'writes'; who: number; on: boolean }
  /** The player's own body: food at work with seconds left, and heat from -1 to 1. */
  /** `air`: seconds left of a chest that holds `lung`. */
  | { t: 'me'; fx: [FxId, number][]; feel: number; air: number; lung: number }
  /** The race this player is in. */
  | { t: 'run'; run: Run | null };

/** A page gives a line up that has gone silent, to try a new one. The word may arrive long after, and is no goodbye. */
export const MENDS = 4010;

export type ClientMsg =
  | { t: 'hello'; protocol: number; name: string; color: number; /** Secret of this browser: proves on the next visit that it is the same bean. */ key: string; /** Which page of it: after its line broke, the same page gets its bean back. */ tab?: string }
  /** `n`: counts up, so that a snapshot can tell what it already knows of. */
  | { t: 'input'; input: PlayerInput; n?: number }
  | { t: 'cmd'; cmd: Command }
  | { t: 'watch'; con: number }
  /** `here`: together with the place where the bean stands. */
  | { t: 'chat'; text: string; here?: boolean }
  | { t: 'writes'; on: boolean }
  /** The keeper shows a player out. */
  | { t: 'out'; who: number };

const num = (v: unknown, lo: number, hi: number, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The single gate for everything a client sends. */
export function parseClientMsg(raw: unknown): ClientMsg | null {
  if (!isRecord(raw)) return null;
  switch (raw.t) {
    case 'hello':
      return { t: 'hello', protocol: num(raw.protocol, 0, 1e6), name: cleanText(raw.name, 16) || 'Đậu', color: Math.floor(num(raw.color, 0, 15)), key: typeof raw.key === 'string' && /^[a-z0-9]{16,64}$/.test(raw.key) ? raw.key : '', tab: typeof raw.tab === 'string' && /^[a-z0-9]{8,64}$/.test(raw.tab) ? raw.tab : '' };
    case 'input': {
      if (!isRecord(raw.input)) return null;
      const i = raw.input;
      const d = isRecord(i.drive) ? i.drive : {};
      let mx = num(i.mx, -1, 1);
      let mz = num(i.mz, -1, 1);
      const l = Math.hypot(mx, mz);
      if (l > 1) {
        mx /= l;
        mz /= l;
      }
      const drive: Controls = { fwd: num(d.fwd, -1, 1), turn: num(d.turn, -1, 1), act: num(d.act, 0, 1), down: num(d.down, 0, 1) };
      return { t: 'input', n: raw.n === undefined ? undefined : Math.floor(num(raw.n, 0, 1e9)), input: { mx, mz, yaw: num(i.yaw, -100, 100), pitch: num(i.pitch, -1.6, 1.6), jump: i.jump === true, run: i.run === true, slow: i.slow === true, roll: i.roll === true, drive } };
    }
    case 'cmd': {
      const cmd = isRecord(raw.cmd) ? parseCommand(raw.cmd) : null;
      return cmd && { t: 'cmd', cmd };
    }
    case 'watch':
      return { t: 'watch', con: Math.floor(num(raw.con, 0, 1e9)) };
    case 'out':
      return { t: 'out', who: Math.floor(num(raw.who, 0, 1e9)) };
    case 'chat': {
      const text = cleanText(raw.text, 120);
      return text ? { t: 'chat', text, here: raw.here === true } : null;
    }
    case 'writes':
      return { t: 'writes', on: raw.on === true };
  }
  return null;
}
/** Letters nobody sees, and those that turn the direction of all that follows. The one that joins two pictures into one stays. */
const UNSEEN = /[\p{Cc}\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/gu;
/** More marks over one letter than any language has: they would run over the lines above. */
const PILES = /(\p{M}{2})\p{M}+/gu;
export const cleanText = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.slice(0, 4 * max).normalize('NFC').replace(UNSEEN, '').replace(PILES, '$1').trim().slice(0, max) : '';
