import { CARGO, KEEPER, PARTS, type SaveData } from '@starlight/sim';
import type { TownSave } from './host';

/** More than any town has ever had, and little enough for a server to carry. */
const CONSTRUCTS = 1500;
const PARTS_MOST = 12_000;
const LOOSE = 2000;
const DEEP = 14;
const LONG = 600;
const HUGE = 1e12;
const FAR = 2000;
/** Names that mean something to the language itself. */
const SLY = new Set(['__proto__', 'constructor', 'prototype']);

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown, most: number): v is unknown[] => Array.isArray(v) && v.length <= most;
const near = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= FAR;
const spot = (v: unknown): boolean => isRec(v) && near(v.x) && near(v.y) && near(v.z);
/** A turn in space has a length of one; a little off is only rounding. */
const turn = (v: unknown): boolean => isRec(v) && Math.abs(Math.hypot(...[v.x, v.y, v.z, v.w].map((x) => (typeof x === 'number' ? x : NaN))) - 1) < 0.1;
const pose = (v: unknown): boolean => isRec(v) && spot(v.p) && turn(v.q);
const whole = (v: unknown, lo: number, hi: number): boolean => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** Only plain values of a size that makes sense, whatever they are for. */
function plain(v: unknown, deep = 0): boolean {
  if (v === null || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) < HUGE;
  if (typeof v === 'string') return v.length <= LONG;
  if (typeof v !== 'object' || deep >= DEEP) return false;
  return Array.isArray(v) ? v.every((x) => plain(x, deep + 1)) : Object.entries(v).every(([k, x]) => !SLY.has(k) && k.length <= LONG && plain(x, deep + 1));
}
const part = (v: unknown): boolean => isRec(v) && typeof v.kind === 'string' && Object.hasOwn(PARTS, v.kind) && [v.x, v.y, v.z].every((x) => whole(x, -4000, 4000)) && whole(v.dir, 0, 5) && whole(v.yaw, 0, 3) && whole(v.id, 0, 1e9) && whole(v.g, 0, 1e9);
const wire = (v: unknown): boolean => isRec(v) && whole(v.a, 0, 1e9) && whole(v.b, 0, 1e9);
const goods = (v: unknown): boolean => isRec(v) && typeof v.kind === 'string' && Object.hasOwn(CARGO, v.kind) && spot(v.p);

/** A town that somebody brings along from their own page, or null when it is none. It comes from a stranger: nothing in it is taken for granted. */
export function checkTown(v: unknown): SaveData | null {
  if (!isRec(v) || v.v !== 1 || !plain(v)) return null;
  if (!list(v.constructs, CONSTRUCTS) || !list(v.active, 60) || !list(v.offers, 60) || !list(v.done, 200) || !list(v.found, 2000)) return null;
  if (!isRec(v.bag) || !isRec(v.stats) || !['time', 'xu', 'level'].every((k) => typeof v[k] === 'number' && (v[k] as number) >= 0)) return null;
  let parts = 0;
  for (const c of v.constructs) {
    if (!isRec(c) || !Array.isArray(c.parts) || !c.parts.length || !Array.isArray(c.wires) || !spot(c.pos) || !turn(c.rot)) return null;
    if (c.poses !== undefined && (!isRec(c.poses) || !Object.values(c.poses).every(pose))) return null;
    if ((parts += c.parts.length) > PARTS_MOST || !c.parts.every(part) || !c.wires.every(wire)) return null;
  }
  for (const a of v.active) if (!isRec(a) || !isRec(a.def) || !list(a.items, 200) || !a.items.every(goods)) return null;
  if (v.sunk !== undefined && (!isRec(v.sunk) || (v.sunk.at !== undefined && !spot(v.sunk.at)))) return null;
  for (const k of ['packs', 'catch', 'herd', 'ropes']) if (v[k] !== undefined && !list(v[k], LOOSE)) return null;
  return v as unknown as SaveData;
}
/** That town for friends: whoever brings it keeps its keys, and everything built in it so far is theirs. */
export function townOf(save: SaveData, name: string, mark: string): TownSave {
  return { ...save, marks: [mark], deeds: { folk: [{ name, pals: [] }], own: save.deeds?.own ?? false }, constructs: save.constructs.map((c) => ({ ...c, owner: KEEPER })) };
}
