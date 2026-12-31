import type RAPIER from '@dimforge/rapier3d-compat';
import { freeHold } from './bed';
import { greet, present, type Bond } from './bonds';
import { cargoDef, weightOf } from './cargo';
import { putAt, throwDir, throwSpeed } from './carry';
import type { Construct, Part } from './construct';
import { smear, stepCoats } from './coat';
import { briefsFor, finishBrief, newTrek, RULES, stepBriefs, type Brief, type Today, type Trek } from './daily';
import { stepReef } from './dive';
import { stepFlames } from './flames';
import { eat, liftLimit } from './food';
import { hand } from './handling';
import { takeHold } from './haul';
import { mix } from './lab';
import { lay, layRow, place, stamp, undo } from './building';
import { checkOrders } from './goals';
import { bagText, has, lack, MATS, priceOf, put, type Bag } from './materials';
import { pays } from './shop';
import { add, dist, makeRng, scale, v3, type Vec } from './math';
import { MAX_LEVEL, randomOrder, STORY, type OrderDef } from './orders';
import { PAINTS, partDef, PARTS, type PartKind } from './parts';
import { guarded, KEEPER, setLaw, setPal, type Deeds } from './deeds';
import { lift, putDown, record, treat } from './friends';
import type { Player } from './players';
import { skip, stepElements, untilHour } from './elements';
import { DAY_SECONDS, hourAt, sunlight } from './terrain';
import { untilSeason, type SkyWish } from './weather';
import { BUILDINGS, DEPOTS } from './town';
import { wear } from './hats';
import { stepAfloat } from './afloat';
import { hangBell, shoreLookout } from './belltower';
import { stepBlow } from './air';
import { CRAGS, cragAt, cragR } from './crags';
import { blownAt, feed, hear, settleHerd, stepCritters, type Dug, type Mind } from './critters';
import { Townsfolk } from './residents';
import { stepRaces, type Best, type Run } from './races';
import { dropRope } from './rope';
import { kiteOn, layRack, stepKiting, takeKite, takeLine } from './kiting';
import { cast, stepAngling, strike, takeCast, takeRod, unhook } from './angling';
import { gut, seize, stepStale, weigh, type Book } from './catch';
import { fixLength, foldRopes, grabRope, passRope, reel, stepRoping, tie, untie } from './roping';
import { stepSights } from './sights';
import { beat } from './drum';
import { photo } from './snaps';
import { stepRoll } from './roll';
import { keep } from './strain';
import { newWatch, stepLighthouse, type Lamp, type Watch } from './lighthouse';
import { broodOf, newClutch, stepTurtles, type Brood, type Clutch } from './turtles';
import { cheer, stepSalute } from './salute';
import { scoopSnow, stepSnow, type Ball } from './snowball';
import { stepBells, tollBy } from './tolls';
import { stepStar, type Star } from './star';
import { heave, stepTug, takeTug } from './tug';
import { IN_LION, layStands, lionOf, snapLion, springLion, stepLions, takeLion } from './lion';
import { callOut, clothOf, layPots, NO_HANDS, rattle, stepDust, stepPots, takeCloth, whack } from './pots';
import type { Command } from './command';
import { hearken, type Answer, type Feast } from './dragon';
import { layWreck, lifted, stepWreck, type Chest, type ChestSave } from './wreck';
import { ping, stepMates, visit } from './mates';
import { loadGame, saveGame, type SaveData } from './save';
import { findOf } from './journal';
import { pack, shelve, stepTrade, stock, Trade, unpack } from './trade';
import { choose, stepWorks, Works } from './works';
import { DT, World } from './world';

export interface ActiveOrder {
  def: OrderDef;
  done: number;
  items: number[];
  since: number;
  /** Progress of non-delivery orders. */
  now?: number;
  night?: boolean;
  day?: boolean;
  held?: number;
  /** When it was last said that somebody stands too near for goods that come alone. */
  shy?: number;
  /** Goods of a brief on their way. */
  trek?: Trek;
}
export interface TownState {
  xu: number;
  level: number;
  bag: Bag;
  done: string[];
  found: string[];
  /** Who took the first picture of each thing worth one, by the id of the find. */
  taken: Record<string, string>;
  orders: { id: string; title: string; who: string; text: string; tip: string; done: number; total: number; to: string; from?: string; xu: number; brief?: Brief; t0?: number; now?: number; night?: boolean; day?: boolean; story: boolean; items: number[] }[];
  offers: OrderDef[];
  today: Today;
  sandbox: boolean;
  /** Season and weather asked for in sandbox mode. */
  wish?: SkyWish;
  deeds: Deeds;
  flames: number[];
  /** Pearls the town has found, by the number of their clam. */
  pearls: number[];
  best: Record<string, Best>;
  hats: string[];
  bonds: Record<string, Bond>;
  /** Kinds of fish the town has caught, with the best of each. */
  book: Book;
  /** World time at which the music of the pole dance began. */
  sap?: number;
  /** What the carp of the island in the clouds had to eat, when the dragon rises or rose, and whether its pearl is caught. */
  carp?: Feast;
  dragon?: number;
  gem?: boolean;
  /** A bell that the dragon answers. */
  answer?: Answer;
  lamp: Lamp;
  /** The turtles that hatched tonight; nothing by day. */
  brood?: Brood;
  stats: { delivered: number; placed: number; earned: number; stars?: number; /** Most pairs of poles danced through in a row. */ sap?: number; /** Most games of tug of war won in a row. */ tug?: number; /** Clay pots broken blindfold, and the quickest one, s. */ pots?: number; /** Lettuces that lions have eaten. */ luck?: number; /** Nights the lighthouse burned right through. */ lamp?: number; /** Turtles that reached the sea. */ turtles?: number; /** How high a kite has flown above the hands that held it, m. */ kite?: number; potIn?: number; /** Buried jars found by pigs. */ jars?: number; /** Highest leap off the stair of jellyfish, metres. */ leap?: number; /** Longest throw of a bean, and jump off a rope, m. */ toss?: number; swing?: number; /** Briefs by their medal, 1 bronze to 3 gold. */ briefs?: number[] };
}
export interface Note {
  /** 0 = everyone. */
  to: number;
  kind: 'info' | 'good' | 'bad' | 'story' | 'level' | 'ending' | 'found';
  text: string;
  more?: string;
}

const START_BAG: Bag = { bamboo: 40, wood: 50, stone: 24, iron: 8, rubber: 6, copper: 12, chip: 6, charcoal: 2, seawater: 4, vinegar: 2, soda: 2 };
const REACH = 9;

/** Town rules on top of the physical world: materials, money, orders and building permission. */
export class Game {
  readonly world: World;
  bag: Bag = { ...START_BAG };
  xu = 120;
  level = 1;
  done: string[] = [];
  found: string[] = [];
  taken: Record<string, string> = {};
  carp?: Feast;
  dragon?: number;
  gem = false;
  active: ActiveOrder[] = [];
  /** Fireworks of the town that wait for their turn on the night of the great lantern. */
  private shots: ReturnType<typeof cheer> = [];
  offers: OrderDef[] = [];
  sandbox = false;
  deeds: Deeds = { folk: [], own: false };
  /** Secret marks of the folk, in the same order. They never leave the host. */
  marks: string[] = [];
  stats: TownState['stats'] = { delivered: 0, placed: 0, earned: 0 };
  notes: Note[] = [];
  /** Raised whenever the town state changed. */
  changed = true;
  sideNo = 1;
  private readonly mined = new Map<number, number>();
  /** When each player last pointed at something, and last went to a friend. */
  readonly pinged = new Map<number, number>();
  readonly trips = new Map<number, number>();
  /** How long beans have been keeping each other warm, s. */
  cosy = 0;
  /** How long goods have rested in their ring, s. */
  readonly settle = new Map<number, number>();
  readonly trade = new Trade();
  readonly works = new Works();
  /** Flames found, by number. */
  readonly flames = new Set<number>();
  readonly pearls = new Set<number>();
  /** Beans in a race, by player. */
  readonly runs = new Map<number, Run>();
  best: Record<string, Best> = {};
  /** Day of the calendar, set by whoever runs the game, and what was done with its briefs. */
  today: Today = { day: 0, best: {} };
  star?: Star;
  chest?: Chest;
  /** Sunken chests opened so far, and where the next one is. */
  sunk: ChestSave = { n: 0, day: -1 };
  /** The lighthouse, and how this night has gone for it. */
  lamp: Lamp = { w: 0, wh: 0, lit: false };
  /** The turtles of this night. */
  clutch: Clutch = newClutch();
  watch: Watch = newWatch();
  /** Snowballs, by their number among the goods. */
  readonly snow = new Map<number, Ball>();
  /** Last night a star fell in. */
  starNight = -1;
  /** Bells that rang a moment ago, and when the one on the lookout last warned of a storm. */
  tolls: { note: number; at: Vec; time: number }[] = [];
  warned = -1e9;
  hats: string[] = [];
  /** How well the town knows its people, and where they are. */
  bonds: Record<string, Bond> = {};
  book: Book = {};
  readonly folk: Townsfolk;
  /** Animals of the islands: goods by their number in the herd, and what each of them has in mind. */
  readonly herd: number[] = [];
  readonly minds = new Map<number, Mind>();
  /** Chance for animals only, so that they do not change the orders. */
  readonly whim = makeRng(77);
  /** Jars found today. */
  dug: Dug = { day: -1, got: [], at: [] };
  /** Parts each player put down in one go, newest last, for undo. */
  readonly placed = new Map<number, number[][]>();

  constructor(R: typeof RAPIER) {
    this.world = new World(R);
    this.folk = new Townsfolk(this.world.terrain, () => this.world.nodes);
    for (const b of BUILDINGS) if (b.half) this.world.addStatic(v3(b.x, b.y + b.half[1], b.z), v3(b.half[0], b.half[1], b.half[2]), b.yaw, b.round);
    layStands(this.world);
    for (const c of CRAGS) this.world.addStone(cragAt(c), cragR(c));
    layWreck(this.world);
    layPots(this.world);
    layRack(this.world);
    this.world.onMine = (mat, n) => this.give({ [mat]: n });
    this.world.onToss = (p, by, m) => record(this, p, by, m);
    this.world.onLoose = (who, kind, text) => who.forEach((id) => this.note(id, kind, text));
    this.fillOffers();
    settleHerd(this);
  }

  note(to: number, kind: Note['kind'], text: string, more?: string): void {
    this.notes.push({ to, kind, text, more });
  }
  /** Something nobody in town had seen before. True the first time. What to say about it is in the journal, unless told here. */
  discover(id: string, name = findOf(id)?.name ?? id, text = findOf(id)?.text ?? '', xu = findOf(id)?.xu ?? 0): boolean {
    if (this.found.includes(id)) return false;
    this.found.push(id);
    this.xu += xu;
    this.changed = true;
    this.note(0, 'found', `Phát hiện mới: ${name}`, `${text} Thưởng ${xu} Xu.`);
    return true;
  }
  give(b: Bag, n = 1): void {
    put(this.bag, b, n);
    this.changed = true;
  }
  take(b: Bag): boolean {
    if (this.sandbox) return true;
    if (!has(this.bag, b)) return false;
    put(this.bag, b, -1);
    this.changed = true;
    return true;
  }
  /** Side orders cross the canal, so they wait for the first bridge. */
  private fillOffers(): void {
    if (!this.done.includes('bridge') && !this.sandbox) return;
    while (this.offers.length < 3) this.offers.push(randomOrder(this.world.rng, this.level, this.sideNo++));
  }
  /** Story orders that can be taken now. */
  storyOpen(): OrderDef[] {
    return STORY.filter((s) => s.level <= this.level && (!s.after || this.done.includes(s.after)) && !this.done.includes(s.id) && !this.active.some((a) => a.def.id === s.id)).slice(0, 3);
  }
  /** Turns the page of the calendar; a brief already taken can still be finished. */
  setDay(day: number): void {
    if (day === this.today.day) return;
    this.today = { day, best: {} };
    this.changed = true;
  }
  allowed(k: PartKind): boolean {
    return this.sandbox || partDef(k).level <= this.level;
  }

  state(): TownState {
    return {
      xu: this.xu, level: this.level, bag: { ...this.bag }, done: [...this.done], found: [...this.found], taken: { ...this.taken }, sandbox: this.sandbox, wish: this.world.wish, deeds: { own: this.deeds.own, folk: this.deeds.folk.map((f) => ({ name: f.name, pals: [...f.pals] })) }, today: { day: this.today.day, best: { ...this.today.best } }, flames: [...this.flames], pearls: [...this.pearls], best: { ...this.best }, hats: [...this.hats], bonds: { ...this.bonds }, book: { ...this.book }, stats: { ...this.stats }, sap: this.world.sap?.at, carp: this.carp, dragon: this.dragon, gem: this.gem, answer: this.world.dragon?.answer, lamp: { ...this.lamp }, brood: broodOf(this.clutch),
      orders: this.active.map((a) => ({
        id: a.def.id, title: a.def.title, who: a.def.who, text: a.def.text, tip: a.def.tip, done: a.done, to: a.def.to, from: a.def.from, xu: a.def.xu, brief: a.def.brief, t0: a.trek?.t0, now: a.now, night: a.night, day: a.day, story: !!a.def.story, items: [...a.items],
        total: a.def.kind === 'deliver' ? a.def.cargo!.reduce((s, c) => s + c.n, 0) : a.def.goal!,
      })),
      offers: [...this.storyOpen(), ...this.offers],
    };
  }

  // ---------------------------------------------------------------- commands

  command(pid: number, cmd: Command): void {
    const pl = this.world.players.get(pid);
    if (!pl) return;
    const err = this.run(pl, cmd);
    if (err) this.note(pid, 'bad', err);
  }

  near(pl: Player, at: Vec, r = REACH): boolean {
    return this.sandbox || dist(pl.body.translation(), at) < r;
  }

  private run(pl: Player, cmd: Command): string | void {
    const w = this.world;
    const con = 'con' in cmd && cmd.con !== undefined ? w.constructs.get(cmd.con) : undefined;
    const m = con && w.machines.get(con.id);
    const part = m && 'part' in cmd && cmd.part !== undefined ? m.byId.get(cmd.part) : undefined;
    const no = con && guarded(this, pl, cmd.c, con.owner);
    if (no) return no;
    if (NO_HANDS.has(cmd.c) && clothOf(w.pots, pl.id)) return 'Đang cầm gậy, không còn tay nào.';
    if (IN_LION.has(cmd.c) && lionOf(w.lions, pl.id)) return 'Đang múa lân, không còn tay nào.';
    switch (cmd.c) {
      case 'place':
        return lay(this, pl, cmd, con, place);
      case 'row':
        return lay(this, pl, cmd, con, layRow);
      case 'stamp':
        return stamp(this, pl, cmd);
      case 'remove': {
        if (!con || !m || !part) return;
        if (!this.near(pl, m.posOf(part), 14)) return 'Xa quá, lại gần hơn.';
        w.emit({ t: 'remove', at: m.posOf(part) });
        this.refund(part);
        this.changed = true;
        foldRopes(this, new Set([part.id]));
        return w.dropParts(con, new Set([part.id]));
      }
      case 'undo':
        return undo(this, pl);
      case 'scrap': {
        if (!con) return;
        for (const p of con.parts) this.refund(p);
        foldRopes(this, new Set(con.parts.map((p) => p.id)));
        w.removeConstruct(con.id);
        return;
      }
      case 'wire': {
        const a = m?.byId.get(cmd.a);
        const b = m?.byId.get(cmd.b);
        if (!con || !a || !b || a === b) return;
        if (!partDef(a.kind).output) return `${partDef(a.kind).name} không phát tín hiệu.`;
        if (!partDef(b.kind).input && b.kind !== 'gyro') return `${partDef(b.kind).name} không nhận tín hiệu.`;
        const i = con.wires.findIndex((x) => x.a === a.id && x.b === b.id);
        if (i < 0) con.wires.push({ a: a.id, b: b.id, s: 1 });
        else if (con.wires[i].s === 1) con.wires[i].s = -1;
        else con.wires.splice(i, 1);
        w.emit({ t: 'wire', at: m!.posOf(b) });
        return this.refresh(con);
      }
      case 'live':
        if (con && cmd.on) w.setLive(con, true);
        else if (con) keep(w, con, pl.id);
        return;
      case 'cfg': {
        const def = part && partDef(part.kind).cfg;
        if (!con || !part || !def || !def.values.includes(cmd.v)) return;
        part.cfg = cmd.v;
        this.changed = true;
        w.dirty.add(con.id);
        return;
      }
      case 'paint':
        if (con && part && cmd.paint >= 0 && cmd.paint < PAINTS.length) {
          part.paint = Math.floor(cmd.paint);
          w.dirty.add(con.id);
        }
        return;
      case 'smear':
        return smear(this, pl, con, part, cmd.mat);
      case 'use':
        if (con && m && part) return this.use(pl, con, part, m.posOf(part));
        return;
      case 'pack': {
        const box = con && part?.kind === 'icebox' ? w.boxes.get(`${con.id}:${part.id}`) : undefined;
        if (!box || !con || !part) return;
        if (!this.take({ [cmd.mat]: 1 })) return `Trong kho không còn ${MATS[cmd.mat].name.toLowerCase()}.`;
        const it = w.boxed(con.id, part.id);
        const c = 9000 + ((it && cargoDef(it.kind).c) ?? 0);
        const q = cmd.mat === 'heatpack' ? 650_000 : -560_000;
        const goal = box.temp + q / c;
        box.temp = cmd.mat === 'heatpack' ? Math.min(goal, 95) : Math.max(goal, -21);
        if (it && cargoDef(it.kind).c) it.temp = box.temp;
        w.emit({ t: 'steam', at: m!.posOf(part) });
        return;
      }
      case 'grab': {
        const it = w.items.get(cmd.item);
        if (!it || pl.seat) return;
        if (it.kind === 'spool') return takeLine(this, pl, kiteOn(w, it.id));
        if (it.kind === 'bob') return;
        const slips = this.near(pl, w.itemPos(it.id), 4) && seize(this, pl, it);
        if (slips) return slips;
        w.letGo(pl);
        if (it.broken) return 'Món này vỡ rồi. Mở sổ đơn (J) để gọi hàng mới.';
        if (!this.near(pl, w.itemPos(it.id), 4)) return 'Xa quá, lại gần hơn.';
        if (this.active.some((a) => a.def.brief?.rule === 'hands' && a.items.includes(it.id))) return `Đề này cấm ôm. ${RULES.hands.text}`;
        const kg = Math.round(weightOf(it) - lifted(it, w.itemPos(it.id).y));
        if (kg > liftLimit(pl)) return `${cargoDef(it.kind).name} nặng ${kg} kg, đậu chỉ ôm được ${liftLimit(pl)} kg. Rủ bạn khiêng chung, dùng tay kẹp, đẩy${kg <= 48 ? ', hoặc ăn cơm nắm' : ''}.`;
        if (it.held && it.held !== pl.id) return 'Bạn khác đang ôm món này.';
        if (it.fixed) w.unfix(it.id);
        w.hold(pl, it.id);
        w.emit({ t: 'grab', at: w.itemPos(it.id) });
        return;
      }
      case 'lift':
        return lift(w, pl, cmd.who);
      case 'treat':
        return treat(this, pl, cmd.who, cmd.mat);
      case 'greet':
        return greet(this, pl, cmd.who);
      case 'present':
        return present(this, pl, cmd.who, cmd.mat);
      case 'feed':
        return feed(this, pl, cmd.item, cmd.mat);
      case 'haul': {
        if (pl.haul) return w.letGo(pl);
        if (con) return takeHold(w, pl, con.id, cmd.part);
        if (cmd.item === undefined) return;
        if (this.active.some((a) => a.def.brief?.rule === 'hands' && a.items.includes(cmd.item!))) return `Đề này cấm ôm. ${RULES.hands.text}`;
        const it = w.items.get(cmd.item);
        return (it && this.near(pl, w.itemPos(it.id), 4) && seize(this, pl, it)) || takeHold(w, pl, cmd.item);
      }
      case 'tie':
        return tie(this, pl, cmd.to);
      case 'rope':
        return grabRope(this, pl, cmd.id, cmd.s);
      case 'kite':
        return takeKite(this, pl, cmd.kind);
      case 'line':
        return w.casts.has(cmd.id) ? takeCast(this, pl, cmd.id) : takeLine(this, pl, cmd.id);
      case 'rod':
        return takeRod(this, pl, cmd.on);
      case 'cast':
        return cast(this, pl, cmd.k, cmd.bait);
      case 'strike':
        return strike(this, pl, cmd.t);
      case 'weigh':
        return weigh(this, pl);
      case 'taut':
        return fixLength(this, pl);
      case 'pass':
        return passRope(this, pl, cmd.who);
      case 'reel':
        return reel(this, pl, cmd.id, cmd.by);
      case 'untie':
        return w.casts.has(cmd.id) ? unhook(this, pl, cmd.id) : untie(this, pl, cmd.id, cmd.end);
      case 'ping':
        return ping(this, pl, cmd.at, cmd.what);
      case 'visit':
        return visit(this, pl, cmd.who);
      case 'drop':
        if (pl.haul) return w.letGo(pl);
        if (pl.rope) return dropRope(w, pl, true);
        if (pl.lift) return putDown(w, pl, false);
        if (pl.carry) {
          // The hands are at it already: asked for once more, they would only begin again.
          if (cmd.at && pl.put) return;
          if (cmd.at && putAt(w, pl, cmd.at, cmd.yaw)) return;
          w.emit({ t: 'drop', at: w.itemPos(pl.carry) });
          w.letGo(pl);
        }
        return;
      case 'throw': {
        if (pl.lift) return putDown(w, pl, true);
        const body = pl.carry ? w.itemBody(pl.carry) : undefined;
        const it = w.items.get(pl.carry);
        if (!body) return;
        const f = scale(throwDir(pl.input.yaw, pl.input.pitch), throwSpeed(body.mass(), it?.kind));
        w.emit({ t: 'drop', at: body.translation() });
        w.letGo(pl);
        const v = pl.body.linvel();
        body.setLinvel(v3(v.x + f.x, v.y * 0.5 + f.y, v.z + f.z), true);
        if (it) it.flung = { by: pl.id, at: { ...body.translation() }, t: w.time };
        return;
      }
      case 'stand':
        return w.standUp(pl);
      case 'mine': {
        const n = w.nodes.find((x) => x.id === cmd.node);
        if (!n || !this.near(pl, v3(n.x, n.y + 0.6, n.z), 3.4)) return;
        if (w.time - (this.mined.get(pl.id) ?? -9) < 0.32) return;
        this.mined.set(pl.id, w.time);
        if (!w.takeNode(n.id, 2)) return 'Chỗ này cạn rồi, lát nữa sẽ mọc lại.';
        w.emit({ t: 'mine', at: v3(n.x, n.y + 0.9, n.z), mat: n.mat, n: 2 });
        this.give({ [n.mat]: 2 });
        return;
      }
      case 'snow':
        if (w.time - (this.mined.get(pl.id) ?? -9) < 0.32) return;
        this.mined.set(pl.id, w.time);
        return scoopSnow(this, pl);
      case 'scoop':
        if (w.time - (this.mined.get(pl.id) ?? -9) < 0.32) return;
        if (pl.body.translation().y > 1.6 || w.terrain.at(pl.body.translation().x, pl.body.translation().z) > 1.2) return 'Đứng sát mép nước mới múc được nước biển.';
        this.mined.set(pl.id, w.time);
        w.emit({ t: 'splash', at: pl.body.translation() });
        this.give({ seawater: 2 });
        return;
      case 'buy': {
        const n = Math.max(1, Math.min(50, Math.floor(cmd.n)));
        const price = MATS[cmd.mat].price * n;
        if (!price) return;
        if (this.xu < price && !this.sandbox) return `Thiếu ${price - this.xu} Xu.`;
        if (!this.sandbox) this.xu -= price;
        this.give({ [cmd.mat]: n });
        return;
      }
      case 'shop': {
        const price = priceOf(cmd.goods);
        if (!price) return;
        if (this.xu < price && !this.sandbox) return `Thiếu ${price - this.xu} Xu.`;
        if (!this.sandbox) this.xu -= price;
        this.give(cmd.goods);
        return this.note(pl.id, 'good', `Đã mua ${bagText(cmd.goods)}`, `${price} Xu`);
      }
      case 'sell': {
        const n = Math.min(this.bag[cmd.mat] ?? 0, Math.max(1, Math.floor(cmd.n)));
        if (n <= 0) return;
        const xu = pays(cmd.mat, n);
        if (!xu) return `Sạp không trả được đồng nào cho ${bagText({ [cmd.mat]: n })}.`;
        this.xu += xu;
        this.give({ [cmd.mat]: -n });
        return;
      }
      case 'mix':
        return mix(this, pl, con, part, cmd.mix, cmd.heat);
      case 'choose':
        return choose(this, pl, con, part, cmd.mat);
      case 'eat':
        return eat(this, pl, cmd.mat);
      case 'stock':
        return stock(this, pl, con, part, cmd.mat, cmd.n);
      case 'crate':
        return pack(this, pl, cmd.mat);
      case 'unpack':
        return unpack(this, pl, cmd.item);
      case 'accept':
        return this.accept(cmd.id);
      case 'abandon': {
        const a = this.active.find((x) => x.def.id === cmd.id);
        if (!a) return;
        for (const i of a.items) w.removeItem(i);
        this.active = this.active.filter((x) => x !== a);
        this.fillOffers();
        this.changed = true;
        return;
      }
      case 'resend':
        return this.resend(cmd.id);
      case 'sleep': {
        const by = cmd.to === 'season' ? untilSeason(w.time) : untilHour(hourAt(w.time), cmd.to === 'day' ? 7 : 19.5);
        // Two friends on the bench both ask for it: the second one would take a whole day more.
        if (cmd.to !== 'season' && by > (DAY_SECONDS * 23) / 24) return cmd.to === 'day' ? 'Trời vừa sáng xong.' : 'Đêm vừa xuống xong.';
        skip(this, by);
        // A new season announces itself.
        if (cmd.to !== 'season') this.note(0, 'info', cmd.to === 'day' ? 'Trời đã sáng.' : 'Đêm xuống rồi.');
        return;
      }
      case 'sky':
        if (!this.sandbox) return 'Chỉ chế độ sáng tạo mới gọi được mưa gió.';
        w.wish = cmd.season === undefined && !cmd.kind ? undefined : { season: cmd.season, kind: cmd.kind };
        this.changed = true;
        return;
      case 'hat':
        return wear(this, pl, cmd.hat);
      case 'photo':
        return photo(this, pl, cmd.of);
      case 'beat':
        return beat(this, pl, cmd.rim, cmd.t, cmd.ear);
      case 'tug':
        return takeTug(this, pl);
      case 'lion':
        return takeLion(this, pl, cmd.i);
      case 'snap':
        return snapLion(this, pl, cmd.t);
      case 'spring':
        return springLion(this, pl, cmd.t);
      case 'heave':
        return heave(this, pl, cmd.t);
      case 'cloth':
        return takeCloth(this, pl);
      case 'whack':
        return whack(this, pl, cmd.yaw);
      case 'call':
        return callOut(this, pl, cmd.w);
      case 'rattle':
        return rattle(this, pl, cmd.i);
      case 'emote':
        pl.emote = cmd.e & 7;
        pl.emoteAt = w.time;
        return;
      case 'law':
        return setLaw(this, pl, cmd.own);
      case 'pal':
        return setPal(this, pl, cmd.who, cmd.on);
      case 'sandbox':
        if (this.deeds.own && pl.folk !== KEEPER) return 'Chỉ chủ phố bật, tắt được.';
        this.sandbox = cmd.on;
        if (!cmd.on) w.wish = undefined;
        this.fillOffers();
        this.changed = true;
        this.note(0, 'info', `${pl.name} đã ${cmd.on ? 'bật chế độ sáng tạo: linh kiện miễn phí, mở hết mọi thứ.' : 'tắt chế độ sáng tạo.'}`);
        return;
      case 'unstick':
        return w.respawn(pl);
    }
  }

  refund(p: Part): void {
    if (p.stock) this.give(p.stock);
    if (this.sandbox || p.used) return;
    if (p.kind === 'saltcell' && (p.wh ?? 0) < 140) return;
    if (p.kind === 'ice' && (p.left ?? 1) < 0.9) return;
    this.give(partDef(p.kind).cost);
  }
  private refresh(c: Construct): void {
    const m = this.world.machines.get(c.id);
    if (c.live) m?.savePoses();
    this.world.rebuild(c);
  }

  missing(cost: Bag): string {
    return bagText(lack(this.bag, cost));
  }

  private use(pl: Player, con: Construct, part: Part, at: Vec): string | void {
    const w = this.world;
    if (!this.near(pl, at, 5)) return 'Xa quá, lại gần hơn.';
    switch (part.kind) {
      case 'seat':
        if (pl.lift) {
          const b = w.players.get(pl.lift)!;
          if (!w.sit(b, con.id, part.id)) return 'Ghế này có người rồi.';
          return this.note(b.id, 'info', `${pl.name} đặt bạn vào ghế. Bấm E để đứng dậy.`);
        }
        if (pl.by) return 'Đang bị nhấc. Bấm Space để nhảy xuống.';
        if (!w.sit(pl, con.id, part.id)) return 'Ghế này có người rồi.';
        if (!con.live) w.setLive(con, true);
        return;
      case 'lever':
      case 'memory':
        part.on = !part.on;
        w.dirty.add(con.id);
        w.emit({ t: 'click', at });
        return;
      case 'bell':
        return tollBy(this, pl, con.id, part);
      case 'clamp':
        if (pl.carry && !con.wires.some((x) => x.b === part.id)) return hand(w, pl, con, part);
        part.on = part.on === false;
        w.dirty.add(con.id);
        w.emit({ t: 'click', at });
        return;
      case 'generator':
        if (!this.take({ charcoal: 1 })) return 'Kho hết than củi. Nung 3 gỗ trong lò để có 2 than.';
        part.wh = (part.wh ?? 0) + 400;
        w.dirty.add(con.id);
        w.emit({ t: 'click', at });
        return;
      case 'rocket':
        if (!part.used) return 'Tên lửa đã nạp sẵn, chờ tín hiệu.';
        if (!this.take({ co2: 1 })) return 'Cần 1 bình CO₂. Trộn soda với giấm trong lò.';
        part.used = false;
        w.dirty.add(con.id);
        w.emit({ t: 'click', at });
        return;
      case 'firework':
        if (!part.used) return 'Pháo đã nạp sẵn, chờ tín hiệu.';
        if (!this.take({ spark: 1 })) return 'Cần 1 bột pháo màu.';
        part.used = false;
        w.dirty.add(con.id);
        w.emit({ t: 'click', at });
        return;
      case 'stove':
      case 'table':
        return gut(this, pl, at);
      case 'stall': {
        const it = pl.carry ? w.items.get(pl.carry) : undefined;
        if (it?.load && !shelve(this, con, part, it)) return 'Quầy không đủ chỗ cho cả thùng.';
        return;
      }
      case 'icebox': {
        const inside = w.boxed(con.id, part.id);
        if (pl.carry) {
          const box = freeHold(con, part, (p) => !!w.boxed(con.id, p.id));
          if (!box) return 'Thùng nào cũng có hàng rồi.';
          const id = pl.carry;
          w.letGo(pl);
          w.fix(id, con.id, box.id, true);
          w.emit({ t: 'click', at });
          return;
        }
        if (!inside) return 'Thùng đang trống. Ôm hàng tới rồi bấm E để cất.';
        w.unfix(inside.id);
        w.itemBody(inside.id)?.setTranslation(add(at, v3(0, 0.75, 0)), true);
        w.hold(pl, inside.id);
        w.emit({ t: 'grab', at });
        return;
      }
    }
  }

  // ------------------------------------------------------------------ orders

  private accept(id: string): string | void {
    const def = this.storyOpen().find((s) => s.id === id) ?? this.offers.find((s) => s.id === id) ?? this.briefs().find((s) => s.id === id);
    if (!def || this.active.some((a) => a.def.id === id)) return;
    if (this.active.length >= 4) return 'Mỗi lúc nhận tối đa bốn đơn.';
    const a: ActiveOrder = { def, done: 0, items: [], since: this.world.time, trek: def.brief && newTrek() };
    this.active.push(a);
    this.offers = this.offers.filter((o) => o !== def);
    this.fillOffers();
    this.spawnCargo(a);
    this.changed = true;
    this.note(0, 'info', `Đã nhận đơn: ${def.title}`);
    if (def.id === 'bell') shoreLookout(this);
  }
  /** Briefs that can be taken: they cross the canal, like the side orders. */
  private briefs(): OrderDef[] {
    return this.done.includes('bridge') || this.sandbox ? briefsFor(this.today.day).filter((b) => b.level <= this.level || this.sandbox) : [];
  }
  private spawnCargo(a: ActiveOrder): void {
    if (a.def.kind !== 'deliver') return;
    const d = DEPOTS[a.def.from!];
    let left = a.done;
    let i = this.active.reduce((s, o) => s + (o.def.from === a.def.from ? o.items.length : 0), 0);
    for (const { kind, n } of a.def.cargo!)
      for (let k = 0; k < n; k++) {
        if (left > 0) {
          left--;
          continue;
        }
        const col = i % 9;
        const at = a.def.spots?.[a.done + a.items.length] ?? v3(d.x + ((col % 3) - 1) * 0.75, d.y + 0.4 + Math.floor(i / 9) * 0.6, d.z + (Math.floor(col / 3) - 1) * 0.75);
        const it = this.world.spawnItem(kind, at, 1);
        if (cargoDef(kind).c) it.kept = true;
        a.items.push(it.id);
        i++;
      }
  }
  private resend(id: string): string | void {
    const a = this.active.find((x) => x.def.id === id);
    if (!a || a.def.kind !== 'deliver') return;
    for (const i of a.items) this.world.removeItem(i);
    a.items = [];
    if (a.def.brief) Object.assign(a, { done: 0, trek: newTrek() });
    this.spawnCargo(a);
    this.changed = true;
    this.note(0, 'info', a.def.brief ? 'Hàng về kho, đồng hồ về không.' : 'Kho đã gửi lại hàng mới.');
  }

  tick(): void {
    this.world.step();
    stepAfloat(this.world, DT);
    stepRoll(this.world, DT);
    stepBlow(this.world, DT, (id, from) => blownAt(this, id, from));
    stepTug(this, DT);
    if (this.world.tick % 2 === 1) stepSnow(this, DT * 2);
    if (this.world.events.length) {
      hear(this);
      stepBells(this);
      hearken(this);
    }
    if (this.shots.length) stepSalute(this.world, this.shots);
    if (this.world.tick % 3 === 2) stepCritters(this);
    if (this.world.tick % 3 === 0) stepPots(this);
    if (this.world.tick % 3 === 2) stepLions(this, DT * 3);
    if (this.world.tick % 3 === 1) stepKiting(this, DT * 3);
    if (this.world.tick % 3 === 0) stepAngling(this, DT * 3);
    if (this.world.tick % 15 === 0) checkOrders(this, 0.25);
    if (this.world.tick % 6 === 1) stepBriefs(this);
    if (this.world.tick % 2 === 0) stepRaces(this);
    if (this.world.tick % 4 === 1) stepFlames(this);
    if (this.world.tick % 6 === 3) stepStar(this);
    if (this.world.tick % 6 === 5) stepRoping(this, DT * 6);
    if (this.world.tick % 30 === 7) stepCoats(this);
    if (this.world.tick % 30 === 9) stepDust(this.world, 0.5);
    if (this.world.tick % 30 === 13) stepElements(this, 0.5);
    if (this.world.tick % 30 === 19) stepTrade(this, 0.5);
    if (this.world.tick % 30 === 21) stepWorks(this, 0.5);
    if (this.world.tick % 30 === 23) stepMates(this, 0.5);
    if (this.world.tick % 30 === 25) stepStale(this, 0.5);
    if (this.world.tick % 30 === 27) stepLighthouse(this, 0.5);
    if (this.world.tick % 30 === 17) stepTurtles(this);
    if (this.world.tick % 15 === 11) stepSights(this, 0.25);
    if (this.world.tick % 6 === 4) stepReef(this, DT * 6);
    if (this.world.tick % 6 === 5) stepWreck(this, DT * 6);
  }

  /** Pays an order out; story orders also light lanterns and raise the town. */
  finish(a: ActiveOrder): void {
    const d = a.def;
    this.active = this.active.filter((x) => x !== a);
    if (d.brief) return finishBrief(this, a);
    this.xu += d.xu;
    this.stats.earned += d.xu;
    if (d.gift) this.give(d.gift);
    const paid = `Nhận ${d.xu} Xu${d.gift ? `, ${bagText(d.gift)}` : ''}.`;
    this.changed = true;
    if (!d.story) return this.note(0, 'good', `Xong đơn: ${d.title}`, paid);
    this.done.push(d.id);
    if (d.id === 'bell') hangBell(this);
    const last = d.id === 'great';
    this.note(0, 'story', `Hoàn thành: ${d.title}`, `${paid} ${last ? 'Cả quần đảo sáng đèn.' : 'Thêm một góc đảo sáng đèn.'}`);
    if (last) {
      // The great lantern is best seen in the dark.
      if (sunlight(hourAt(this.world.time)) > 0.02) skip(this, untilHour(hourAt(this.world.time), 20));
      this.note(0, 'ending', 'Đèn Lớn đã sáng!');
      this.shots = cheer(this.world);
    }
    const left = STORY.filter((s) => s.level === this.level && !this.done.includes(s.id));
    if (!left.length && this.level < MAX_LEVEL) {
      this.level++;
      const news = (Object.keys(PARTS) as PartKind[]).filter((k) => partDef(k).level === this.level).map((k) => partDef(k).name);
      this.note(0, 'level', `Bến Xưởng lên cấp ${this.level}`, news.length ? `Mở thêm: ${news.join(', ')}.` : 'Mọi linh kiện đã mở.');
      this.offers = [];
    }
    this.fillOffers();
  }

  save(): SaveData {
    return saveGame(this);
  }
  load(s: SaveData): void {
    loadGame(this, s);
  }
}
