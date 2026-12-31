import { berth, type Berth, type CargoKind } from './cargo';
import { loadCatch, saveCatch, type Book, type CatchSave } from './catch';
import type { Construct, Part, Pose } from './construct';
import type { Bond } from './bonds';
import { buried, settleHerd } from './critters';
import { newClutch } from './turtles';
import { CLAMS } from './dive';
import type { ChestSave } from './wreck';
import { FLAME_STEP, FLAMES } from './flames';
import { newTrek, type Today } from './daily';
import type { Deeds } from './deeds';
import type { Feast } from './dragon';
import type { ActiveOrder, Game, TownState } from './game';
import type { Vec } from './math';
import type { Bag, MatId } from './materials';
import type { OrderDef } from './orders';
import { earSave, newEar, type EarSave } from './pavlov';
import type { Best } from './races';
import { grow } from './growth';
import { loadRegulars, type Regulars } from './regulars';
import { loadRopes, saveRopes, type RopeSave } from './roping';
import { loadStar, saveStar, type StarSave } from './star';
import type { SkyWish } from './weather';

export interface SaveData {
  v: 1;
  time: number;
  xu: number;
  level: number;
  bag: Bag;
  done: string[];
  found: string[];
  taken?: Record<string, string>;
  sandbox: boolean;
  wish?: SkyWish;
  flames?: number[];
  pearls?: number[];
  sunk?: ChestSave;
  /** The last night on which turtles hatched. */
  hatched?: number;
  best?: Record<string, Best>;
  hats?: string[];
  carp?: Feast;
  dragon?: number;
  gem?: boolean;
  starNight?: number;
  /** The star of this night that nobody has brought home yet. */
  star?: StarSave;
  /** Where the animals were, and the bells they know. */
  herd?: Vec[];
  ears?: EarSave[];
  dug?: { day: number; got: number[] };
  today?: Today;
  stats: TownState['stats'];
  /** Who has lived here and what they allow. */
  deeds?: Deeds;
  marks?: string[];
  /** How well the town knows its people. */
  bonds?: Record<string, Bond>;
  /** Customers who want goods every day. */
  regulars?: Regulars;
  /** Fish the town has caught, and those that lie in boxes or somewhere on land. */
  book?: Book;
  catch?: CatchSave[];
  offers: OrderDef[];
  active: { def: OrderDef; done: number; /** World time a brief started at. */ t0?: number; /** Halves of a lamp order that are done. */ night?: boolean; day?: boolean; items: { kind: CargoKind; temp: number; /** Still in the depot, where it neither cools nor melts. */ kept?: boolean; p: Vec; broken?: boolean; /** Came down from high enough for a brief that asks for it. */ fell?: boolean; in?: Berth }[] }[];
  ropes?: RopeSave[];
  /** Crates of goods for a stall, wherever they were left. */
  packs?: { load: { mat: MatId; n: number }; p: Vec; in?: Berth }[];
  constructs: { parts: Part[]; wires: Construct['wires']; pos: Vec; rot: Pose['q']; live: boolean; owner?: number; poses?: Construct['poses']; name?: string; /** Temperature inside each icebox, by part id. */ boxes?: [number, number][] }[];
}

export function saveGame(g: Game): SaveData {
  const w = g.world;
  for (const m of w.machines.values()) if (m.con.live) m.savePoses();
  return {
    v: 1, time: w.time, xu: g.xu, level: g.level, bag: g.bag, done: g.done, found: g.found, taken: g.taken, sandbox: g.sandbox, wish: w.wish, flames: [...g.flames], pearls: [...g.pearls], sunk: g.sunk, hatched: g.clutch.night, best: g.best, hats: g.hats, carp: g.carp, dragon: g.dragon, gem: g.gem, starNight: g.starNight, star: saveStar(g), herd: g.herd.map((i) => w.itemPos(i)), ears: g.herd.map((i) => earSave(g.minds.get(i)?.ear)), dug: { day: g.dug.day, got: g.dug.got }, stats: g.stats, offers: g.offers,
    today: g.today, deeds: g.deeds, marks: g.marks, bonds: g.bonds, regulars: g.regulars, book: g.book, catch: saveCatch(g), ropes: saveRopes(w),
    active: g.active.map((a) => ({ def: a.def, done: a.done, t0: a.trek?.t0, night: a.night, day: a.day, items: a.items.flatMap((i) => {
      const it = w.items.get(i);
      return it ? [{ kind: it.kind, temp: it.temp, kept: it.kept, p: w.itemPos(i), broken: it.broken, fell: a.trek?.fell.has(i) || undefined, in: berth(w, it) }] : [];
    }) })),
    packs: [...w.items.values()].flatMap((it) => (it.load ? [{ load: it.load, p: w.itemPos(it.id), in: berth(w, it) }] : [])),
    constructs: [...w.constructs.values()].map((c) => ({ parts: c.parts, wires: c.wires, pos: c.pos, rot: c.rot, live: c.live, owner: c.owner || undefined, poses: c.poses, name: c.name, boxes: c.parts.flatMap((p): [number, number][] => (p.kind === 'icebox' ? [[p.id, w.boxes.get(`${c.id}:${p.id}`)?.temp ?? 28]] : [])) })),
  };
}
export function loadGame(g: Game, s: SaveData): void {
  const w = g.world;
  w.time = s.time;
  w.wish = s.wish;
  Object.assign(g, { xu: s.xu, level: s.level, bag: s.bag, done: s.done, found: s.found, taken: s.taken ?? {}, sandbox: s.sandbox, stats: s.stats, offers: s.offers, best: s.best ?? {}, hats: s.hats ?? [], carp: s.carp, dragon: s.dragon, gem: s.gem ?? false, starNight: s.starNight ?? -1, today: s.today ?? g.today, deeds: s.deeds ?? g.deeds, marks: s.marks ?? [], bonds: s.bonds ?? {}, regulars: loadRegulars(s.regulars), book: s.book ?? {}, sunk: s.sunk ?? g.sunk });
  g.sideNo = 1 + Math.max(0, ...s.offers.map((o) => Number(o.id.replace('side', '')) || 0), ...s.active.map((a) => Number(a.def.id.replace('side', '')) || 0));
  for (const i of s.pearls ?? []) if (i < CLAMS.length) g.pearls.add(i);
  for (const i of s.flames ?? []) if (i < FLAMES.length) g.flames.add(i);
  w.lantern = Math.floor(g.flames.size / FLAME_STEP);
  const ids: number[] = [];
  for (const { boxes, ...c } of s.constructs) {
    const con: Construct = { ...c, id: w.id(), owner: c.owner ?? 0 };
    for (const p of con.parts) w.nextId = Math.max(w.nextId, p.id + 1);
    w.nextId = Math.max(w.nextId, con.id + 1);
    ids.push(con.id);
    w.rebuild(con);
    for (const [p, temp] of boxes ?? []) w.boxes.set(`${con.id}:${p}`, { temp });
  }
  loadRopes(w, s.ropes ?? []);
  for (const a of s.active) {
    const o: ActiveOrder = { def: a.def, done: a.done, items: [], since: s.time, night: a.night, day: a.day, trek: a.def.brief && { ...newTrek(), t0: a.t0 } };
    for (const i of a.items) {
      const it = w.spawnItem(i.kind, i.p, 1);
      it.temp = i.temp;
      if (i.kept) it.kept = true;
      it.broken = i.broken;
      if (i.in && ids[i.in.c]) w.fix(it.id, ids[i.in.c], i.in.p, i.in.box);
      if (i.fell) o.trek?.fell.add(it.id);
      o.items.push(it.id);
    }
    g.active.push(o);
  }
  for (const k of s.packs ?? []) {
    const it = w.spawnItem('pack', k.p);
    it.load = k.load;
    if (k.in && ids[k.in.c]) w.fix(it.id, ids[k.in.c], k.in.p, k.in.box);
  }
  loadCatch(g, s.catch ?? [], ids);
  if (s.star) loadStar(g, s.star, ids);
  if (s.herd) settleHerd(g, s.herd);
  g.clutch = newClutch(s.hatched);
  s.ears?.forEach((e, n) => Object.assign(g.minds.get(g.herd[n]) ?? {}, { ear: newEar(e) }));
  if (s.dug) g.dug = { day: s.dug.day, got: [...s.dug.got], at: buried(w.terrain, s.dug.day) };
  grow(g);
  g.changed = true;
}
