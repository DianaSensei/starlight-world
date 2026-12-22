import type RAPIER from '@dimforge/rapier3d-compat';
import { blueprintCost, blueprintLevel, checkBlueprint, instantiate, MAX_PARTS, turnBlueprint, type Blueprint } from './blueprint';
import { cargoDef, LIFT_LIMIT, type CargoKind } from './cargo';
import { heatById, react } from './chem';
import { addPart, cleanWires, gridCentre, hasFoundation, isAligned, newConstruct, nextGroup, pieces, regroup, type Construct, type Part, type Pose } from './construct';
import { checkOrders } from './goals';
import { CELL, DIRS, type Dir } from './grid';
import { has, MATS, put, type Bag, type MatId } from './materials';
import { add, dist, v3, type Vec } from './math';
import { MAX_LEVEL, randomOrder, STORY, type OrderDef } from './orders';
import { PAINTS, partDef, PARTS, type PartKind } from './parts';
import type { Player } from './players';
import { DAY_SECONDS, hourAt, MAP, sunlight } from './terrain';
import { BUILDINGS, DEPOTS } from './town';
import { World } from './world';

export type Command =
  | { c: 'place'; kind: PartKind; con: number; x: number; y: number; z: number; dir: Dir; yaw: number; paint: number; on?: number }
  | { c: 'remove'; con: number; part: number }
  | { c: 'undo' }
  | { c: 'wire'; con: number; a: number; b: number }
  | { c: 'live'; con: number; on: boolean }
  | { c: 'cfg'; con: number; part: number; v: number }
  | { c: 'paint'; con: number; part: number; paint: number }
  | { c: 'use'; con: number; part: number }
  | { c: 'pack'; con: number; part: number; mat: 'heatpack' | 'coldpack' }
  | { c: 'grab'; item: number }
  | { c: 'drop' }
  | { c: 'throw' }
  | { c: 'stand' }
  | { c: 'mine'; node: number }
  | { c: 'scoop' }
  | { c: 'buy'; mat: MatId; n: number }
  | { c: 'sell'; mat: MatId; n: number }
  | { c: 'mix'; con: number; part: number; mix: Bag; heat: string }
  | { c: 'accept'; id: string }
  | { c: 'abandon'; id: string }
  | { c: 'resend'; id: string }
  | { c: 'stamp'; plan: Blueprint; x: number; y: number; z: number; yaw: number }
  | { c: 'scrap'; con: number }
  | { c: 'sleep'; to: 'day' | 'night' }
  | { c: 'emote'; e: number }
  | { c: 'sandbox'; on: boolean }
  | { c: 'unstick' };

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
}
export interface TownState {
  xu: number;
  level: number;
  bag: Bag;
  done: string[];
  found: string[];
  orders: { id: string; title: string; who: string; text: string; tip: string; done: number; total: number; to: string; from?: string; xu: number; now?: number; night?: boolean; day?: boolean; story: boolean; items: number[] }[];
  offers: OrderDef[];
  sandbox: boolean;
  stats: { delivered: number; placed: number; earned: number };
}
export interface Note {
  /** 0 = everyone. */
  to: number;
  kind: 'info' | 'good' | 'bad' | 'story' | 'level' | 'ending' | 'found';
  text: string;
  more?: string;
}
export interface SaveData {
  v: 1;
  time: number;
  xu: number;
  level: number;
  bag: Bag;
  done: string[];
  found: string[];
  sandbox: boolean;
  stats: TownState['stats'];
  offers: OrderDef[];
  active: { def: OrderDef; done: number; items: { kind: CargoKind; temp: number; p: Vec; broken?: boolean; in?: { c: number; p: number; box: boolean } }[] }[];
  constructs: { parts: Part[]; wires: Construct['wires']; pos: Vec; rot: Pose['q']; live: boolean; poses?: Construct['poses']; name?: string; /** Temperature inside each icebox, by part id. */ boxes?: [number, number][] }[];
}

const START_BAG: Bag = { bamboo: 40, wood: 50, stone: 24, iron: 8, rubber: 6, copper: 12, chip: 6, charcoal: 2, seawater: 4, vinegar: 2, soda: 2 };
const REACH = 9;
/** How deep floors joined to a foundation may sit in the ground, so decks stay level with it. */
export const SUNK = 0.6;

/** Town rules on top of the physical world: materials, money, orders and building permission. */
export class Game {
  readonly world: World;
  bag: Bag = { ...START_BAG };
  xu = 120;
  level = 1;
  done: string[] = [];
  found: string[] = [];
  active: ActiveOrder[] = [];
  offers: OrderDef[] = [];
  sandbox = false;
  stats = { delivered: 0, placed: 0, earned: 0 };
  notes: Note[] = [];
  /** Raised whenever the town state changed. */
  changed = true;
  private sideNo = 1;
  private readonly mined = new Map<number, number>();
  /** How long goods have rested in their ring, s. */
  readonly settle = new Map<number, number>();
  /** Parts each player put down, newest last, for undo. */
  private readonly placed = new Map<number, number[]>();

  constructor(R: typeof RAPIER) {
    this.world = new World(R);
    for (const b of BUILDINGS) if (b.half) this.world.addStatic(v3(b.x, b.y + b.half[1], b.z), v3(b.half[0], b.half[1], b.half[2]), b.yaw, b.round);
    this.world.onMine = (mat, n) => this.give({ [mat]: n });
    this.fillOffers();
  }

  note(to: number, kind: Note['kind'], text: string, more?: string): void {
    this.notes.push({ to, kind, text, more });
  }
  private give(b: Bag, n = 1): void {
    put(this.bag, b, n);
    this.changed = true;
  }
  private take(b: Bag): boolean {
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
  allowed(k: PartKind): boolean {
    return this.sandbox || partDef(k).level <= this.level;
  }

  state(): TownState {
    return {
      xu: this.xu, level: this.level, bag: { ...this.bag }, done: [...this.done], found: [...this.found], sandbox: this.sandbox, stats: { ...this.stats },
      orders: this.active.map((a) => ({
        id: a.def.id, title: a.def.title, who: a.def.who, text: a.def.text, tip: a.def.tip, done: a.done, to: a.def.to, from: a.def.from, xu: a.def.xu, now: a.now, night: a.night, day: a.day, story: !!a.def.story, items: [...a.items],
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

  private near(pl: Player, at: Vec, r = REACH): boolean {
    return this.sandbox || dist(pl.body.translation(), at) < r;
  }

  private run(pl: Player, cmd: Command): string | void {
    const w = this.world;
    const con = 'con' in cmd ? w.constructs.get(cmd.con) : undefined;
    const m = con && w.machines.get(con.id);
    const part = m && 'part' in cmd ? m.byId.get(cmd.part) : undefined;
    switch (cmd.c) {
      case 'place':
        return this.place(pl, cmd, con);
      case 'stamp':
        return this.stamp(cmd);
      case 'remove': {
        if (!con || !m || !part) return;
        if (!this.near(pl, m.posOf(part), 14)) return 'Xa quá, lại gần hơn.';
        w.emit({ t: 'remove', at: m.posOf(part) });
        this.refund(part);
        this.changed = true;
        return w.dropParts(con, new Set([part.id]));
      }
      case 'undo': {
        const mine = this.placed.get(pl.id) ?? [];
        while (mine.length) {
          const id = mine.pop()!;
          const c = [...w.constructs.values()].find((x) => x.parts.some((p) => p.id === id));
          if (c) return this.run(pl, { c: 'remove', con: c.id, part: id });
        }
        return 'Không còn gì để hoàn tác.';
      }
      case 'scrap': {
        if (!con) return;
        for (const p of con.parts) this.refund(p);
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
        if (con) w.setLive(con, cmd.on);
        return;
      case 'cfg': {
        const def = part && partDef(part.kind).cfg;
        if (!con || !part || !def || !def.values.includes(cmd.v)) return;
        part.cfg = cmd.v;
        w.dirty.add(con.id);
        return;
      }
      case 'paint':
        if (con && part && cmd.paint >= 0 && cmd.paint < PAINTS.length) {
          part.paint = Math.floor(cmd.paint);
          w.dirty.add(con.id);
        }
        return;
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
        if (pl.carry) w.letGo(pl);
        if (it.broken) return 'Món này vỡ rồi. Mở sổ đơn (J) để gọi hàng mới.';
        if (!this.near(pl, w.itemPos(it.id), 4)) return 'Xa quá, lại gần hơn.';
        const kg = cargoDef(it.kind).kg;
        if (kg > LIFT_LIMIT) return `${cargoDef(it.kind).name} nặng ${kg} kg, đậu chỉ ôm được ${LIFT_LIMIT} kg. Dùng tay kẹp hoặc đẩy.`;
        if (it.held && it.held !== pl.id) return 'Bạn khác đang ôm món này.';
        if (it.fixed) w.unfix(it.id);
        w.hold(pl, it.id);
        w.emit({ t: 'grab', at: w.itemPos(it.id) });
        return;
      }
      case 'drop':
        if (pl.carry) {
          w.emit({ t: 'drop', at: w.itemPos(pl.carry) });
          w.letGo(pl);
        }
        return;
      case 'throw': {
        const body = pl.carry ? w.itemBody(pl.carry) : undefined;
        if (!body) return;
        const kg = body.mass();
        const speed = Math.min(9, 95 / kg + 2.5);
        const { yaw, pitch } = pl.input;
        const up = Math.min(1.2, pitch + 0.35);
        w.emit({ t: 'drop', at: body.translation() });
        w.letGo(pl);
        const v = pl.body.linvel();
        body.setLinvel(v3(v.x + Math.sin(yaw) * Math.cos(up) * speed, v.y * 0.5 + Math.sin(up) * speed, v.z + Math.cos(yaw) * Math.cos(up) * speed), true);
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
      case 'sell': {
        const n = Math.min(this.bag[cmd.mat] ?? 0, Math.max(1, Math.floor(cmd.n)));
        if (n <= 0) return;
        this.xu += Math.floor(MATS[cmd.mat].price * n * 0.5);
        this.give({ [cmd.mat]: -n });
        return;
      }
      case 'mix':
        return this.mix(pl, con, part, cmd.mix, cmd.heat);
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
        this.skipTo(cmd.to === 'day' ? 7 : 19.5);
        this.note(0, 'info', cmd.to === 'day' ? 'Trời đã sáng.' : 'Đêm xuống rồi.');
        return;
      }
      case 'emote':
        pl.emote = cmd.e & 7;
        pl.emoteAt = w.time;
        return;
      case 'sandbox':
        this.sandbox = cmd.on;
        this.fillOffers();
        this.changed = true;
        this.note(0, 'info', cmd.on ? 'Đã bật chế độ sáng tạo: linh kiện miễn phí, mở hết mọi thứ.' : 'Đã tắt chế độ sáng tạo.');
        return;
      case 'unstick':
        return w.respawn(pl);
    }
  }

  private refund(p: Part): void {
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

  /** Aligned constructs that own a cell of the world grid. */
  private gridOwner(x: number, y: number, z: number): { c: Construct; p: Part } | undefined {
    const at = gridCentre(x, y, z);
    for (const c of this.world.constructs.values()) {
      if (!isAligned(c) || (c.live && !hasFoundation(c))) continue;
      const lx = (at.x - c.pos.x) / CELL;
      const ly = (at.y - c.pos.y) / CELL;
      const lz = (at.z - c.pos.z) / CELL;
      const ix = Math.round(lx);
      const iy = Math.round(ly);
      const iz = Math.round(lz);
      if (Math.abs(lx - ix) + Math.abs(ly - iy) + Math.abs(lz - iz) > 0.02) continue;
      const p = c.parts.find((q) => q.x === ix && q.y === iy && q.z === iz);
      if (p) return { c, p };
    }
    return undefined;
  }

  /** Something solid already fills this spot. */
  private blocked(at: Vec, rot: Pose['q'], skip: number): string | null {
    const { R, phys } = this.world;
    const hit = phys.intersectionWithShape(at, rot, new R.Cuboid(0.2, 0.2, 0.2), undefined, undefined, undefined, undefined, (c) => {
      if (c.isSensor()) return false;
      const own = this.world.ownerAt(c.handle);
      if (own !== undefined) return own !== skip;
      return c.shape.type !== R.ShapeType.HeightField;
    });
    if (!hit) return null;
    if (this.world.itemAt(hit.handle) !== undefined) return 'Có món hàng đang chắn chỗ này.';
    for (const p of this.world.players.values()) if (p.collider.handle === hit.handle) return 'Có đậu đang đứng ở đây.';
    return 'Chỗ này đang vướng.';
  }

  private place(pl: Player, s: Extract<Command, { c: 'place' }>, target: Construct | undefined): string | void {
    const w = this.world;
    if (!Object.hasOwn(PARTS, s.kind) || !Number.isInteger(s.x) || !Number.isInteger(s.y) || !Number.isInteger(s.z)) return;
    const def = partDef(s.kind);
    if (!this.allowed(s.kind)) return `${def.name} mở ở cấp ${def.level}.`;
    let con = target;
    let spec = { kind: s.kind, x: s.x, y: s.y, z: s.z, dir: s.dir, yaw: s.yaw, paint: s.paint, on: s.on };
    if (con?.live && !hasFoundation(con)) return 'Máy đang chạy. Bấm F để giữ lại rồi hãy sửa.';
    if (con && con.parts.length >= MAX_PARTS) return `Mỗi công trình tối đa ${MAX_PARTS} linh kiện.`;
    if (!con) {
      const at = gridCentre(s.x, s.y, s.z);
      if (Math.abs(at.x) > 400 || at.x < MAP.x0 + 2 || at.x > MAP.x1 - 2 || at.z < MAP.z0 + 2 || at.z > MAP.z1 - 2) return 'Ngoài bản đồ rồi.';
      // Touching something that stands on the same grid joins it.
      for (const d of [3, 0, 1, 4, 5, 2] as const) {
        const v = DIRS[d];
        const n = this.gridOwner(s.x + v.x, s.y + v.y, s.z + v.z);
        if (!n || n.p.kind === 'wheel' || n.p.kind === 'motor') continue;
        con = n.c;
        spec = { ...spec, x: n.p.x - v.x, y: n.p.y - v.y, z: n.p.z - v.z, on: n.p.id };
        break;
      }
    }
    const fresh = !con;
    con ??= newConstruct(w.id(), pl.id, gridCentre(s.x, s.y, s.z));
    if (fresh) spec = { ...spec, x: 0, y: 0, z: 0, on: undefined };
    const m = w.machines.get(con.id);
    const base = m?.byId.get(spec.on ?? -1);
    const pose = base && m ? { p: m.bodyOf(base).translation(), q: m.bodyOf(base).rotation() } : { p: con.pos, q: con.rot };
    const at = add(pose.p, m && base ? m.dirOf(base, v3(spec.x * CELL, spec.y * CELL, spec.z * CELL)) : v3());
    if (!this.near(pl, at, 12)) return 'Xa quá, lại gần hơn.';
    const floor = w.terrain.ground(at.x, at.y + 0.6, at.z);
    if (s.kind === 'foundation') {
      if (!isAligned(con) || (!fresh && !hasFoundation(con) && con.live)) return 'Móng chỉ đặt được trên công trình đứng thẳng trên mặt đất.';
      if (at.y - CELL / 2 - floor > 6) return 'Sâu quá, cọc móng chỉ dài 6 m.';
      if (at.y < floor - 1) return 'Không đặt móng chìm trong đất được.';
      if (base && base.g !== con.parts.find((p) => p.kind === 'foundation')?.g && hasFoundation(con)) return 'Phần này đang chuyển động, không đóng móng vào được.';
    } else if (at.y < floor - (hasFoundation(con) ? SUNK : 0.1)) return 'Chỗ này nằm trong lòng đất.';
    const stop = this.blocked(at, pose.q, con.id);
    if (stop) return stop;
    if (!this.sandbox && !has(this.bag, def.cost)) return `Thiếu ${this.missing(def.cost)}.`;
    if (con.live) m?.savePoses();
    const r = addPart(con, spec, w.id());
    if (typeof r === 'string') return r;
    if (this.sandbox === false) this.take(def.cost);
    if (hasFoundation(con)) {
      if (r.kind === 'foundation' && con.parts.filter((p) => p.kind === 'foundation').length === 1) con.live = true;
      this.mergeAround(con, r);
    }
    this.stats.placed++;
    const mine = this.placed.get(pl.id) ?? [];
    mine.push(r.id);
    if (mine.length > 200) mine.shift();
    this.placed.set(pl.id, mine);
    w.rebuild(con);
    w.emit({ t: 'place', at });
  }
  private missing(cost: Bag): string {
    return (Object.keys(cost) as MatId[]).filter((k) => (this.bag[k] ?? 0) < cost[k]!).map((k) => `${cost[k]! - (this.bag[k] ?? 0)} ${MATS[k].name.toLowerCase()}`).join(', ');
  }

  /** Joins another anchored building when a new part touches it, so bridges can meet in the middle. */
  private mergeAround(c: Construct, p: Part): void {
    const w = this.world;
    const at = add(c.pos, v3(p.x * CELL, p.y * CELL, p.z * CELL));
    const gx = Math.round((at.x - CELL / 2) / CELL);
    const gy = Math.round((at.y - CELL / 2) / CELL);
    const gz = Math.round((at.z - CELL / 2) / CELL);
    const base = c.parts.find((q) => q.kind === 'foundation')!.g;
    if (p.g !== base) return;
    for (const v of DIRS) {
      const n = this.gridOwner(gx + v.x, gy + v.y, gz + v.z);
      if (!n || n.c === c || !hasFoundation(n.c)) continue;
      const other = n.c;
      const root = other.parts.find((q) => q.kind === 'foundation')!.g;
      if (n.p.g !== root) continue;
      const dx = Math.round((other.pos.x - c.pos.x) / CELL);
      const dy = Math.round((other.pos.y - c.pos.y) / CELL);
      const dz = Math.round((other.pos.z - c.pos.z) / CELL);
      const shift = nextGroup(c.parts);
      const om = w.machines.get(other.id)!;
      om.savePoses();
      for (const it of [...w.items.values()]) if (it.fixed?.c === other.id) it.fixed.c = c.id;
      const poses = other.poses ?? {};
      const moved = other.parts.map((q) => ({ ...q, x: q.x + dx, y: q.y + dy, z: q.z + dz, g: q.g === root ? base : q.g + shift, cg: q.cg === undefined ? undefined : q.cg === root ? base : q.cg + shift }));
      c.wires.push(...other.wires);
      c.parts.push(...moved);
      if (c.live) {
        c.poses ??= {};
        // Poses are relative to each construct's own origin cell: shift them to this one.
        for (const [g, pose] of Object.entries(poses)) if (Number(g) !== root) {
          const q = pose.q;
          const o = v3(-dx * CELL, -dy * CELL, -dz * CELL);
          const r = rotateBy(q, o);
          c.poses[Number(g) + shift] = { p: add(pose.p, r), q };
        }
      }
      for (const pl of w.players.values()) if (pl.seat?.c === other.id) pl.seat.c = c.id;
      for (const it of w.items.values()) if (it.fixed?.c === c.id && moved.some((q) => q.id === it.fixed!.p)) w.unfix(it.id);
      other.parts = [];
      w.rebuild(other);
    }
  }

  private stamp(s: Extract<Command, { c: 'stamp' }>): string | void {
    const w = this.world;
    const plan = checkBlueprint(s.plan);
    if (!plan) return 'Bản vẽ này không đọc được.';
    const lvl = blueprintLevel(plan);
    if (!this.sandbox && lvl > this.level) return `Bản vẽ cần linh kiện cấp ${lvl}.`;
    const cost = blueprintCost(plan);
    if (!this.sandbox && !has(this.bag, cost)) return `Thiếu ${this.missing(cost)}.`;
    const b = turnBlueprint(plan, s.yaw);
    const pos = gridCentre(Math.round(s.x), Math.round(s.y), Math.round(s.z));
    const anchored = b.parts.some((p) => p.kind === 'foundation');
    for (const p of b.parts) {
      const at = add(pos, v3(p.x * CELL, p.y * CELL, p.z * CELL));
      const floor = w.terrain.ground(at.x, at.y + 0.6, at.z);
      if (p.kind === 'foundation' && at.y - CELL / 2 - floor > 6) return 'Móng của bản vẽ không chạm tới đất.';
      if (p.kind !== 'foundation' && at.y < floor - 0.1) return 'Bản vẽ bị chìm vào đất, dời sang chỗ phẳng hơn.';
      const stop = this.blocked(at, { x: 0, y: 0, z: 0, w: 1 }, -1);
      if (stop) return stop;
    }
    this.take(cost);
    const con = newConstruct(w.id(), 0, pos);
    con.name = plan.name;
    instantiate(b, con, () => w.id());
    const [main, ...rest] = pieces(con.parts);
    if (rest.length) con.parts = main;
    con.live = anchored;
    cleanWires(con);
    regroup(con.parts);
    w.rebuild(con);
    this.stats.placed += con.parts.length;
    w.emit({ t: 'place', at: pos });
  }

  private use(pl: Player, con: Construct, part: Part, at: Vec): string | void {
    const w = this.world;
    if (!this.near(pl, at, 5)) return 'Xa quá, lại gần hơn.';
    switch (part.kind) {
      case 'seat':
        if (!w.sit(pl, con.id, part.id)) return 'Ghế này có người rồi.';
        if (!con.live) w.setLive(con, true);
        return;
      case 'lever':
      case 'memory':
        part.on = !part.on;
        w.dirty.add(con.id);
        w.emit({ t: 'click', at });
        return;
      case 'clamp':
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
      case 'icebox': {
        const inside = w.boxed(con.id, part.id);
        if (pl.carry) {
          if (inside) return 'Trong thùng đã có hàng.';
          const id = pl.carry;
          w.letGo(pl);
          w.fix(id, con.id, part.id, true);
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

  private mix(pl: Player, con: Construct | undefined, part: Part | undefined, mix: Bag, heatId: string): string | void {
    const w = this.world;
    const heat = heatById(heatId);
    const m = con && w.machines.get(con.id);
    if (!con || !m || part?.kind !== 'furnace' || !heat) return;
    if (!this.near(pl, m.posOf(part), 6)) return 'Đứng gần lò hơn.';
    const clean: Bag = {};
    for (const k of Object.keys(mix) as MatId[]) {
      const n = mix[k];
      if (Object.hasOwn(MATS, k) && Number.isInteger(n) && n! > 0 && n! <= 50) clean[k] = n;
    }
    const ids = Object.keys(clean) as MatId[];
    if (!ids.length) return 'Cho ít nhất một nguyên liệu vào lò.';
    // The same mix can go in several times over: 6 wood is two batches of 3.
    let batch = 1;
    for (let n = 10; n > 1; n--) {
      if (!ids.every((k) => clean[k]! % n === 0)) continue;
      const one: Bag = {};
      for (const k of ids) one[k] = clean[k]! / n;
      if (react(one, heat).hit) {
        batch = n;
        for (const k of ids) clean[k] = one[k]!;
        break;
      }
    }
    const all: Bag = {};
    put(all, clean, batch);
    if (!has(this.bag, all) && !this.sandbox) return `Thiếu ${this.missing(all)}.`;
    if (heat.fan && !m.neighbours(part).some((n) => n.kind === 'fan' && (m.effort.get(n.id) ?? 0) * m.served > 0.4)) return 'Cần một quạt đẩy đang chạy, đặt sát lò.';
    const fuel: Bag = {};
    if (heat.fuel) put(fuel, heat.fuel, Math.ceil(batch / 3));
    const total: Bag = {};
    put(total, all);
    put(total, fuel);
    if (!has(this.bag, total) && !this.sandbox) return `Thiếu ${this.missing(total)} (tính cả nhiên liệu).`;
    if (heat.wh) {
      const need = heat.wh * Math.ceil(batch / 3);
      const grid = con.parts.some((p) => p.kind === 'charger') && hasFoundation(con);
      if (!grid && !this.sandbox) {
        if (m.stored < need) return `Cần ${need} Wh trong pin gắn cùng lò, hoặc một trạm sạc.`;
        let left = need;
        for (const p of con.parts) if ((p.kind === 'battery' || p.kind === 'saltcell') && left > 0) {
          const x = Math.min(left, p.wh ?? 0);
          p.wh = (p.wh ?? 0) - x;
          left -= x;
        }
      }
    }
    const r = react(clean, heat);
    w.emit({ t: 'steam', at: add(m.posOf(part), v3(0, 0.6, 0)) });
    this.take(fuel);
    if (!r.hit) return r.hint;
    this.take(all);
    put(this.bag, r.hit.out, batch);
    this.changed = true;
    const made = (Object.keys(r.hit.out) as MatId[]).map((k) => `${r.hit!.out[k]! * batch} ${MATS[k].name.toLowerCase()}`).join(', ');
    if (!this.found.includes(r.hit.id)) {
      this.found.push(r.hit.id);
      this.xu += 25;
      this.note(0, 'found', `Phát hiện mới: ${r.hit.name}`, `${r.hit.eq}. ${r.hit.why} Thưởng 25 Xu.`);
    }
    this.note(pl.id, 'good', `Lò cho ra ${made}.`);
  }

  private skipTo(hour: number): void {
    const wait = (((hour - hourAt(this.world.time)) % 24) + 24) % 24;
    this.world.time += (wait / 24) * DAY_SECONDS;
  }

  // ------------------------------------------------------------------ orders

  private accept(id: string): string | void {
    const def = this.storyOpen().find((s) => s.id === id) ?? this.offers.find((s) => s.id === id);
    if (!def) return;
    if (this.active.length >= 4) return 'Mỗi lúc nhận tối đa bốn đơn.';
    const a: ActiveOrder = { def, done: 0, items: [], since: this.world.time };
    this.active.push(a);
    this.offers = this.offers.filter((o) => o !== def);
    this.fillOffers();
    this.spawnCargo(a);
    this.changed = true;
    this.note(0, def.story ? 'story' : 'info', def.title, def.text);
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
        const at = v3(d.x + ((col % 3) - 1) * 0.75, d.y + 0.4 + Math.floor(i / 9) * 0.6, d.z + (Math.floor(col / 3) - 1) * 0.75);
        a.items.push(this.world.spawnItem(kind, at, 1).id);
        i++;
      }
  }
  private resend(id: string): string | void {
    const a = this.active.find((x) => x.def.id === id);
    if (!a || a.def.kind !== 'deliver') return;
    for (const i of a.items) this.world.removeItem(i);
    a.items = [];
    this.spawnCargo(a);
    this.changed = true;
    this.note(0, 'info', 'Kho đã gửi lại hàng mới.');
  }

  tick(): void {
    this.world.step();
    if (this.world.tick % 15 === 0) checkOrders(this, 0.25);
  }

  /** Pays an order out; story orders also light lanterns and raise the town. */
  finish(a: ActiveOrder): void {
    const d = a.def;
    this.active = this.active.filter((x) => x !== a);
    this.xu += d.xu;
    this.stats.earned += d.xu;
    this.changed = true;
    if (!d.story) return this.note(0, 'good', `Xong đơn: ${d.title}`, `Nhận ${d.xu} Xu.`);
    this.done.push(d.id);
    const last = d.id === 'great';
    this.note(0, 'story', `Hoàn thành: ${d.title}`, `Nhận ${d.xu} Xu. ${last ? 'Cả quần đảo sáng đèn.' : 'Thêm một góc đảo sáng đèn.'}`);
    if (last) {
      // The great lantern is best seen in the dark.
      if (sunlight(hourAt(this.world.time)) > 0.02) this.skipTo(20);
      this.note(0, 'ending', 'Đèn Lớn đã sáng!');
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

  // -------------------------------------------------------------------- save

  save(): SaveData {
    const w = this.world;
    for (const m of w.machines.values()) if (m.con.live) m.savePoses();
    return {
      v: 1, time: w.time, xu: this.xu, level: this.level, bag: this.bag, done: this.done, found: this.found, sandbox: this.sandbox, stats: this.stats, offers: this.offers,
      active: this.active.map((a) => ({ def: a.def, done: a.done, items: a.items.flatMap((i) => {
        const it = w.items.get(i);
        return it ? [{ kind: it.kind, temp: it.temp, p: w.itemPos(i), broken: it.broken, in: it.fixed && { c: [...w.constructs.keys()].indexOf(it.fixed.c), p: it.fixed.p, box: it.fixed.box } }] : [];
      }) })),
      constructs: [...w.constructs.values()].map((c) => ({ parts: c.parts, wires: c.wires, pos: c.pos, rot: c.rot, live: c.live, poses: c.poses, name: c.name, boxes: c.parts.flatMap((p): [number, number][] => (p.kind === 'icebox' ? [[p.id, w.boxes.get(`${c.id}:${p.id}`)?.temp ?? 28]] : [])) })),
    };
  }
  load(s: SaveData): void {
    const w = this.world;
    w.time = s.time;
    Object.assign(this, { xu: s.xu, level: s.level, bag: s.bag, done: s.done, found: s.found, sandbox: s.sandbox, stats: s.stats, offers: s.offers });
    this.sideNo = 1 + Math.max(0, ...s.offers.map((o) => Number(o.id.replace('side', '')) || 0), ...s.active.map((a) => Number(a.def.id.replace('side', '')) || 0));
    const ids: number[] = [];
    for (const { boxes, ...c } of s.constructs) {
      const con: Construct = { ...c, id: w.id(), owner: 0 };
      for (const p of con.parts) w.nextId = Math.max(w.nextId, p.id + 1);
      w.nextId = Math.max(w.nextId, con.id + 1);
      ids.push(con.id);
      w.rebuild(con);
      for (const [p, temp] of boxes ?? []) w.boxes.set(`${con.id}:${p}`, { temp });
    }
    for (const a of s.active) {
      const o: ActiveOrder = { def: a.def, done: a.done, items: [], since: s.time };
      for (const i of a.items) {
        const it = w.spawnItem(i.kind, i.p, 1);
        it.temp = i.temp;
        it.broken = i.broken;
        if (i.in && ids[i.in.c]) w.fix(it.id, ids[i.in.c], i.in.p, i.in.box);
        o.items.push(it.id);
      }
      this.active.push(o);
    }
    this.changed = true;
  }
}

function rotateBy(q: Pose['q'], v: Vec): Vec {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return v3(v.x + q.w * tx + q.y * tz - q.z * ty, v.y + q.w * ty + q.z * tx - q.x * tz, v.z + q.w * tz + q.x * ty - q.y * tx);
}
