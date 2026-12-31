import { checkBlueprint, isSnap, JOBS, MATS, PARTS, ROPE_MAX, WEATHER_KINDS, type Command } from '@starlight/sim';

/** Turns an unknown value into a safe one, or undefined when it cannot be right. */
type Check = (v: unknown) => unknown;

const whole = (lo: number, hi: number): Check => (v) => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);
const oneOf = (...l: readonly string[]): Check => (v) => (typeof v === 'string' && l.includes(v) ? v : undefined);
const keyOf = (o: object): Check => (v) => (typeof v === 'string' && Object.hasOwn(o, v) ? v : undefined);
const bool: Check = (v) => (typeof v === 'boolean' ? v : undefined);
const word: Check = (v) => (typeof v === 'string' && /^[a-z0-9]{1,24}$/i.test(v) ? v : undefined);
const id = whole(0, 1e12);
const cell = whole(-2000, 2000);
const mat = keyOf(MATS);
const goods = (most: number): Check => (v) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v)) {
    if (mat(k) === undefined || whole(0, most)(n) === undefined) return undefined;
    if (n > 0) out[k] = n;
  }
  return out;
};
const place: Check = (v) => {
  if (typeof v !== 'object' || v === null) return undefined;
  const { x, y, z } = v as Record<string, unknown>;
  return [x, y, z].every((k) => typeof k === 'number' && Math.abs(k) < 1000) ? { x, y, z } : undefined;
};
const near = (most: number): Check => (v) => (typeof v === 'number' && Math.abs(v) <= most ? v : undefined);
/** What a rope is tied to; how far from the middle of the thing is up to the rules. */
const end: Check = (v) => {
  if (typeof v !== 'object' || v === null) return undefined;
  const e = v as Record<string, unknown>;
  const spot = e.k === 'bean' ? {} : place(e.at);
  if (!spot) return undefined;
  if (e.k === 'still') return { k: 'still', at: spot };
  if (id(e.id) === undefined) return undefined;
  if (e.k === 'item') return { k: 'item', id: e.id, at: spot };
  if (e.k === 'bean') return { k: 'bean', id: e.id };
  return e.k === 'part' && id(e.c) !== undefined ? { k: 'part', c: e.c, id: e.id, at: spot } : undefined;
};
const corner: Check = (v) => {
  if (typeof v !== 'object' || v === null) return undefined;
  const { x, y, z } = v as Record<string, unknown>;
  return [x, y, z].every((k) => cell(k) !== undefined) ? { x, y, z } : undefined;
};
const snaps: Check = (v) => (Array.isArray(v) && v.length <= 8 && v.every(isSnap) ? v : undefined);
const optional = (c: Check): Check => Object.assign((v: unknown) => c(v), { optional: true });

const at = { con: id, part: id };
const PART = { kind: keyOf(PARTS), con: id, x: cell, y: cell, z: cell, dir: whole(0, 5), yaw: whole(0, 3), paint: whole(0, 15), on: optional(id), both: optional(bool) };
const SHAPES: Record<Command['c'], Record<string, Check>> = {
  place: PART,
  row: { ...PART, to: corner },
  remove: at,
  undo: {},
  wire: { con: id, a: id, b: id },
  live: { con: id, on: bool },
  cfg: { ...at, v: whole(-1000, 1000) },
  paint: { ...at, paint: whole(0, 15) },
  smear: { ...at, mat: oneOf('soap', 'glue', 'water') },
  use: at,
  pack: { ...at, mat: oneOf('heatpack', 'coldpack') },
  grab: { item: id },
  drop: { at: optional(place), yaw: optional((v) => (typeof v === 'number' && Math.abs(v) < 7 ? v : undefined)) },
  throw: {},
  lift: { who: id },
  treat: { who: id, mat },
  feed: { item: id, mat },
  greet: { who: whole(0, 63) },
  present: { who: whole(0, 63), mat },
  haul: { item: optional(id), con: optional(id), part: optional(id) },
  tie: { to: end },
  rope: { id, s: near(ROPE_MAX) },
  kite: { kind: oneOf('kite_ca', 'kite_den', 'kite_sao') },
  line: { id },
  rod: { on: bool },
  cast: { k: near(1), bait: optional(mat) },
  strike: { t: near(1e9) },
  weigh: {},
  taut: {},
  pass: { who: id },
  reel: { id, by: near(4) },
  untie: { id, end: optional(oneOf('a', 'b')) },
  ping: { at: place, what: optional(word) },
  visit: { who: id },
  stand: {},
  mine: { node: id },
  scoop: {},
  snow: {},
  buy: { mat, n: whole(1, 999) },
  shop: { goods: goods(999) },
  sell: { mat, n: whole(1, 999) },
  stock: { ...at, mat, n: whole(-99, 99) },
  crate: { mat },
  unpack: { item: id },
  mix: { ...at, mix: goods(99), heat: word },
  choose: { ...at, mat },
  deal: { place: word, on: bool },
  auto: { place: word, on: bool },
  job: { place: word, job: keyOf(JOBS), on: bool },
  eat: { mat },
  accept: { id: word },
  abandon: { id: word },
  resend: { id: word },
  stamp: { plan: (v) => checkBlueprint(v) ?? undefined, x: cell, y: cell, z: cell, yaw: whole(0, 3) },
  scrap: { con: id },
  sleep: { to: oneOf('day', 'night', 'season') },
  sky: { season: optional(whole(0, 3)), kind: optional(oneOf(...WEATHER_KINDS)) },
  emote: { e: whole(0, 7) },
  photo: { of: snaps },
  beat: { rim: bool, t: near(1e9), ear: optional(id) },
  tug: {},
  heave: { t: near(1e9) },
  cloth: {},
  lion: { i: whole(0, 1) },
  snap: { t: near(1e9) },
  spring: { t: near(1e9) },
  whack: { yaw: near(100) },
  call: { w: whole(0, 5) },
  rattle: { i: whole(0, 4) },
  hat: { hat: word },
  sandbox: { on: bool },
  law: { own: bool },
  pal: { who: whole(1, 1000), on: bool },
  unstick: {},
};

/** Copies only the fields a command knows, each checked; anything else is dropped. */
export function parseCommand(raw: Record<string, unknown>): Command | null {
  if (typeof raw.c !== 'string' || !Object.hasOwn(SHAPES, raw.c)) return null;
  const out: Record<string, unknown> = { c: raw.c };
  for (const [k, check] of Object.entries(SHAPES[raw.c as Command['c']])) {
    const v = check(raw[k]);
    if (v !== undefined) out[k] = v;
    else if (!('optional' in check) || raw[k] !== undefined) return null;
  }
  return out as unknown as Command;
}
