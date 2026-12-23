import type { ConView, ItemView, Mirror } from '@starlight/net';
import {
  beansToLift, freeHold, lifted, grip, dist, add, bagText, blueprintCost, blueprintLevel, cargoDef, CELL, COATS, defaultPaint, DIRS, eats, footing, gridCentre, has, headway, hooked, isCritter, isJoint, isWheel, keel, lack, layCells, len, localRot, FOODS, MATS, nearestDir, partDef, priceOf, LIFT_LIMIT, LIFT_STRONG, partRot, qConj, qMul, rotate, rowCells, sizeOf, sub, SUNK, times, turnBlueprint, twin, v3, WALKER, weightOf,
  type Bag, type Blueprint, type CargoKind, type Cell, type Coat, type Command, type Dir, type MatId, type Part, type PartKind, type Quat, type Terrain, type Vec,
} from '@starlight/sim';
import type { Ghost, WorldView } from '../view/world';
import { lookOf } from '../view/goods';
import { partPose } from '../view/machines';
import type { Eye } from './camera';
import { aboutMachine } from './about';
import { flight, landing, snowy, type Landing } from './carry';
import { beside, fit, OUT, seek } from './fit';
import { hauling } from './haul';
import { parked, pick, taken, type Hit } from './pick';
import { adrift, pierSpot, spanOf, strengthOf, type PlaceCmd, type Pull, type Strength } from './pull';
import { markOf, Reach } from './reach';
import { meantRope, ropeNear, ropeOnMe, ropeWork, type RopeWork } from './rope';
import { Wiring } from './wiring';
import type { Frame } from '../view/hologram';
import { wallSeen, wallTip } from '../view/wall';

const headed = (yaw: number, pitch: number): Vec => v3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

/** What the brush leaves behind. */
export type Smear = Coat | 'water' | 'paint';
export type Tool = { t: 'none' } | { t: 'part'; kind: PartKind } | { t: 'wire' } | { t: 'rope' } | { t: 'brush'; what: Smear } | { t: 'feed'; mat: MatId } | { t: 'stamp'; plan: Blueprint; name: string };
/** What the reticle says. */
export interface Tip {
  title: string;
  lines: string[];
  keys: [string, string][];
  bad?: string;
  /** Can be done, but will likely go wrong. */
  warn?: string;
  /** What is missing and could be bought right here. */
  short?: Bag;
  /** Hangs on a whole block instead of a point, so it keeps further away. */
  block?: boolean;
}
/** Parts whose direction matters enough to draw an arrow. */
const ARROW = new Set<PartKind>(['fan', 'prop', 'rocket', 'piston', 'hinge', 'rotor', 'clamp', 'drill', 'eye', 'belt', 'seat', 'turbine', 'firework', 'autopilot', 'sail']);
/** Parts a vehicle has on both sides: they go down in pairs unless told otherwise. */
const PAIRS = new Set<PartKind>(['wheel', 'motor', 'fan', 'float', 'rocket']);
const DIR_NAMES = ['Đông', 'Tây', 'lên', 'xuống', 'Nam', 'Bắc'];
const THROW: [string, string] = ['Giữ chuột trái', 'Ngắm rồi ném'];
const BUILD_REACH = 9;
const USE_REACH = 3.4;
/** How far from the bean parts can be put, metres. */
const ARM = 11.5;
/** Up to this weight one bean can still drag a thing along, kg. */
const DRAG = 50;

export class Hands {
  tool: Tool = { t: 'none' };
  hit: Hit | null = null;
  tip: Tip | null = null;
  /** Where the thing sits that E would use. */
  mark: Vec | null = null;
  ghosts: Ghost[] = [];
  /** Edges round the parts about to be built. */
  frame: Frame | null = null;
  /** Top of the part of a bridge that needs a pier most, shown while a foundation is in hand. */
  spot: Vec | null = null;
  pull: Pull | null = null;
  arrow: { p: Vec; d: Vec } | null = null;
  /** Where the goods in hand would be set down, or the path of a throw while the button is held. */
  land: Landing | null = null;
  arc: Vec[] = [];
  winding = false;
  private setLabel = 'Đặt xuống';
  readonly wiring: Wiring;
  private readonly near: Reach;
  /** -1 uses each part's own colour. */
  paint = -1;
  stressOn = 0;
  private yaw = 0;
  private aim: Dir | null = null;
  private lift = 0;
  private cmd: Command | null = null;
  private lastPlace = 0;
  private lastCell = '';
  private joints: { key: string; s: Strength | null } = { key: '', s: null };
  private turned: { plan: Blueprint; yaw: number; out: Blueprint } | null = null;

  constructor(private readonly m: Mirror, private readonly view: WorldView, private readonly terrain: Terrain, private readonly eye: Eye, private readonly send: (c: Command) => void) {
    this.wiring = new Wiring(m, eye, send);
    this.near = new Reach(m, terrain, () => view.nodes);
  }

  setTool(t: Tool): void {
    this.tool = t;
    this.pull = null;
    this.wiring.reset();
    this.lift = 0;
    this.aim = null;
    if (t.t === 'stamp') this.yaw = 0;
  }
  get building(): boolean {
    return this.tool.t !== 'none';
  }
  turn(shift: boolean): string | null {
    if (this.rope?.belt) {
      this.tieTo(this.rope.belt);
      return null;
    }
    if (this.tool.t === 'none') this.near.next(this.eye.yaw);
    if (this.tool.t !== 'part' && this.tool.t !== 'stamp') return null;
    if (this.pull) {
      this.pull.stand = !this.pull.stand;
      return null;
    }
    if (!shift || this.tool.t === 'stamp') {
      this.yaw = (this.yaw + 1) & 3;
      return null;
    }
    const order: (Dir | null)[] = [null, 2, 3, 0, 4, 1, 5];
    this.aim = order[(order.indexOf(this.aim) + 1) % order.length];
    return this.aim === null ? 'Hướng: tự chọn' : `Hướng: ${DIR_NAMES[this.aim]}`;
  }
  /** Kinds that go against their habit of being put down in pairs. */
  private readonly odd = new Set<PartKind>();
  private paired(k: PartKind): boolean {
    return PAIRS.has(k) !== this.odd.has(k);
  }
  /** Puts this kind on both sides of a vehicle from now on, or on one. */
  pair(): string | null {
    if (this.tool.t !== 'part' || this.pull) return null;
    const { kind } = this.tool;
    if (!this.odd.delete(kind)) this.odd.add(kind);
    return this.paired(kind) ? `${partDef(kind).name}: đặt cả hai bên` : `${partDef(kind).name}: đặt từng bên`;
  }
  /** Mouse wheel while building: raises or lowers what stands on open ground. */
  raise(d: number): boolean {
    if ((this.tool.t !== 'part' && this.tool.t !== 'stamp') || !this.hit || this.hit.t !== 'ground' || (this.cmd?.c === 'place' && this.cmd.con)) return false;
    this.lift = Math.max(-1, Math.min(12, this.lift + d));
    return true;
  }

  private get strong(): boolean {
    return this.m.me.fx.some(([k]) => k === 'strong');
  }
  /** Own speed over the ground, which a throw takes along. */
  own = v3();
  private get me(): Vec {
    return this.m.players.get(this.m.you)?.track.p ?? v3();
  }
  target(): { con: ConView; part: Part } | null {
    return this.hit?.t === 'part' ? { con: this.hit.con, part: this.hit.part } : null;
  }

  update(): void {
    const { m, eye, tool } = this;
    const you = m.players.get(m.you);
    this.ghosts = [];
    this.frame = null;
    this.spot = null;
    this.arrow = null;
    this.land = null;
    this.arc = [];
    this.cmd = null;
    this.tip = null;
    this.hit = null;
    this.mark = null;
    this.rope = null;
    this.wiring.rest();
    if (!you || you.seated) {
      this.winding = false;
      this.pull = null;
      return;
    }
    if (this.pull) return this.aimPull(this.pull);
    if ((this.tip = hauling(m, you))) return void (this.cmd = { c: 'drop' });
    const line = m.ropes.get(you.rope);
    if (line || tool.t === 'rope') {
      if (!line?.b) this.hit = pick(m, this.terrain, this.view.nodes, eye.pos, eye.dir, { from: eye.near, max: BUILD_REACH + 0.6, items: true, pets: true, things: true, beans: true, water: true });
      return this.show(ropeWork(m, you, line, this.hit, eye));
    }
    const reach = tool.t === 'none' ? USE_REACH : BUILD_REACH;
    const how = { from: eye.near, max: reach + 0.6, items: tool.t === 'none', pets: tool.t === 'feed' || (tool.t === 'brush' && tool.what === 'soap'), things: tool.t === 'none', beans: (tool.t === 'none' && !you.lifting) || tool.t === 'feed' || (tool.t === 'brush' && tool.what !== 'paint'), water: tool.t !== 'wire' && tool.t !== 'brush' && tool.t !== 'feed', skipItem: you.carry || undefined };
    this.hit = pick(m, this.terrain, this.view.nodes, eye.pos, eye.dir, how);
    // Over the top of everything near: whatever lies below the reticle is meant.
    if (tool.t === 'part' || tool.t === 'stamp') for (let k = 1; !this.hit && k < 12; k++) this.hit = pick(m, this.terrain, this.view.nodes, eye.pos, headed(eye.yaw, eye.pitch - k * 0.07), { ...how, max: 5.5 });
    if (tool.t === 'part') this.aimPart(tool.kind);
    else if (tool.t === 'stamp') this.aimStamp(tool.plan);
    else if (tool.t === 'wire') this.tip = this.wiring.aim(this.target(), this.me);
    else if (tool.t === 'brush') this.aimBrush(tool.what);
    else if (tool.t === 'feed') this.aimFeed(tool.mat);
    else {
      const it = you.carry ? m.items.get(you.carry) : undefined;
      this.hit = this.near.find(this.hit, you.lifting ? 'seat' : it?.load ? 'stock' : you.carry ? 'stow' : 'use', eye, you.carry);
      if (!you.carry && !you.lifting && (!this.hit || this.hit.t === 'ground')) this.hit = wallSeen(eye.pos, eye.dir, this.me) ?? this.hit;
      const cord = you.carry || you.lifting || you.held ? null : meantRope(this.view.ropes, m, you, eye, this.hit);
      const work = cord && ropeNear(m, you, cord);
      if (work) return this.show(work);
      this.aimUse(you.carry);
      const tip = this.tip as Tip | null;
      const mine = tip || you.carry || you.lifting ? null : ropeOnMe(m, you);
      if (mine) return this.show(mine);
      if (!tip || you.lifting) return;
      if (you.carry) {
        // The label hangs where the goods would stand, or on the box they would go into.
        const at = (this.land as Landing | null)?.at;
        const box = (this.cmd as Command | null)?.c === 'use' && this.hit;
        this.mark = this.winding ? null : at ?? (box ? markOf(m, box) : null);
        return;
      }
      if (this.near.several) tip.keys.push(['R', 'Món khác']);
      if (this.hit && this.hit.t !== 'ground') this.mark = markOf(m, this.hit);
    }
  }

  // -------------------------------------------------------------- ropes

  /** The rope in hand or in reach, and what can be done with it. */
  rope: RopeWork | null = null;
  private show(w: RopeWork): void {
    this.rope = w;
    this.tip = w.tip;
    this.cmd = w.use ?? null;
    this.mark = w.at ?? null;
    this.arc = w.path ?? [];
  }
  /** Ties the end in hand to what the reticle is on. Once one end is tied the rope is in the hands, and the tool has done its work. */
  tieTo(c = this.rope?.tie): void {
    if (!c) return;
    this.send(c);
    this.setTool({ t: 'none' });
  }
  /** What G and Y do with the rope in hand or in reach. */
  cord(key: 'g' | 'y'): boolean {
    const c = this.rope?.[key];
    if (c) this.send(c);
    return !!c;
  }

  // ------------------------------------------------------------- placing

  private missing(cost: Bag): string {
    return bagText(lack(this.m.town?.bag ?? {}, cost));
  }
  /** Offers to buy what is missing, so nobody has to remember numbers on the way to a stall. */
  private offer(tip: Tip, cost: Bag): void {
    const t = this.m.town;
    if (!t || t.sandbox) return;
    const short = lack(t.bag, cost);
    const price = priceOf(short);
    if (!price) return;
    if (price > t.xu) return void tip.lines.push(`Mua đủ hết ${price} Xu, bạn có ${Math.floor(t.xu)}`);
    tip.short = short;
    tip.keys.unshift(['M', `Mua đủ, ${price} Xu`]);
  }
  private facing(q: { x: number; y: number; z: number; w: number }): number {
    const l = rotate(qConj(q), this.eye.dir);
    return Math.round(Math.atan2(l.x, l.z) / (Math.PI / 2)) & 3;
  }
  private orient(kind: PartKind, face: Dir, q: { x: number; y: number; z: number; w: number }, on?: ConView): { dir: Dir; yaw: number } {
    if (isWheel(kind)) return { dir: face, yaw: this.yaw };
    const way = on && !on.anchored ? headway(on.parts) : null;
    if (way && this.aim === null && (kind === 'seat' || kind === 'autopilot')) {
      // Looking across the wheels nobody could drive on: the seat faces the way they roll.
      const l = rotate(qConj(q), this.eye.dir);
      return { dir: 2, yaw: ((way === 'x' ? (l.x >= 0 ? 1 : 3) : l.z >= 0 ? 0 : 2) + this.yaw) & 3 };
    }
    let dir: Dir = this.aim ?? (OUT.has(kind) ? face : 2);
    if (kind === 'prop' && this.aim === null) {
      // The second one pushes the same way as the first.
      const first = on?.parts.find((p) => p.kind === 'prop' && p.dir !== 2 && p.dir !== 3);
      const l = rotate(qConj(q), this.eye.dir);
      dir = first?.dir ?? nearestDir(v3(l.x, 0, l.z));
    }
    const look = dir === 2 && kind !== 'foundation' ? this.facing(q) : 0;
    return { dir, yaw: (look + this.yaw) & 3 };
  }

  /** A deck with open air below: a foundation goes under it, as a pier. */
  private hollow(hit: Extract<Hit, { t: 'part' }>): boolean {
    const body = hit.con.bodies.get(hit.part.g);
    if (!body || body.q.w < 0.9999 || hit.part.kind === 'foundation' || hit.con.cells.get(hit.part.x, hit.part.y - 1, hit.part.z)) return false;
    const w = add(body.p, v3(hit.part.x * CELL, (hit.part.y - 1) * CELL, hit.part.z * CELL));
    return w.y - this.terrain.ground(w.x, w.y, w.z) > 0.1;
  }

  /** Pointing at a boat from above: its propeller belongs below the water line, under the block pointed at. */
  private under(hit: Extract<Hit, { t: 'part' }>, cell: Vec, body: { p: Vec; q: Quat }): (Vec & { on: number }) | null {
    if (hit.con.anchored || rotate(body.q, v3(0, 1, 0)).y < 0.95) return null;
    const world = (c: Vec): Vec => add(body.p, rotate(body.q, v3(c.x * CELL, c.y * CELL, c.z * CELL)));
    const up = world(cell);
    if (up.y < -0.1 || this.terrain.ground(up.x, 0, up.z) > -0.6) return null;
    const low = keel(hit.con.parts, hit.part.g, [cell, hit.part]);
    return low && world(low).y < 0 ? low : null;
  }

  /** Pointing at the far rim of a block's top continues the floor; pointing at its middle stacks. */
  private overEdge(hit: Extract<Hit, { t: 'part' }>): Dir {
    const body = hit.con.bodies.get(hit.part.g);
    if (!body) return hit.face;
    const inv = qConj(body.q);
    const l = rotate(inv, v3(hit.at.x - body.p.x, hit.at.y - body.p.y, hit.at.z - body.p.z));
    const look = rotate(inv, this.eye.dir);
    const flat = Math.hypot(look.x, look.z) || 1;
    for (const f of [0, 1, 4, 5] as const) {
      const v = DIRS[f];
      const rim = CELL / 2 - (l.x - hit.part.x * CELL) * v.x - (l.z - hit.part.z * CELL) * v.z;
      if (rim > 0.2 || (look.x * v.x + look.z * v.z) / flat < 0.5 || hit.con.cells.get(hit.part.x + v.x, hit.part.y, hit.part.z + v.z)) continue;
      const w = add(body.p, rotate(body.q, v3((hit.part.x + v.x) * CELL, hit.part.y * CELL, (hit.part.z + v.z) * CELL)));
      if (w.y > this.terrain.ground(w.x, w.y + 0.5, w.z) - (hit.con.anchored ? 0.6 : 0.1)) return f;
    }
    return hit.face;
  }

  private aimPart(kind: PartKind): void {
    const def = partDef(kind);
    const town = this.m.town;
    const paint = this.paint < 0 ? defaultPaint(kind) : this.paint;
    let hit = this.hit;
    if (hit?.t === 'part' && hit.face === 2 && !isJoint(hit.part.kind)) hit = { ...hit, face: kind === 'foundation' && this.hollow(hit) ? 3 : this.overEdge(hit) };
    else if (hit?.t !== 'part') {
      hit = seek(this.m, this.terrain, this.eye, this.me, kind, hit) ?? hit;
      if (hit?.t === 'part' && hit.face === 2 && def.cat === 'frame') hit = { ...hit, face: this.overEdge(hit) };
    }
    if (hit?.t === 'part') hit = fit(hit, kind, this.terrain, this.aim !== null);
    const slid = hit?.t === 'part' && (this.hit?.t !== 'part' || this.hit.part !== hit.part);
    if (!hit) {
      this.tip = { title: def.name, lines: ['Nhìn xuống đất hoặc vào một linh kiện để đặt.'], keys: [] };
      return;
    }
    const bag = town?.bag ?? {};
    let bad: string | undefined;
    if (!town?.sandbox && def.level > (town?.level ?? 1)) bad = `Mở ở cấp ${def.level}`;
    else if (!town?.sandbox && !has(bag, def.cost)) bad = `Thiếu ${this.missing(def.cost)}`;
    let p: Vec;
    let q;
    let o;
    let dive = false;
    if (hit.t === 'part') {
      const v = DIRS[hit.face];
      const body = hit.con.bodies.get(hit.part.g)!;
      let on = hit.part.id;
      let cell = { x: hit.part.x + v.x, y: hit.part.y + v.y, z: hit.part.z + v.z };
      const low = kind === 'prop' && !this.aim ? this.under(hit, cell, body) : null;
      if (low) {
        ({ on, ...cell } = low);
        dive = true;
      }
      o = this.orient(kind, hit.face, body.q, hit.con);
      p = add(body.p, rotate(body.q, v3(cell.x * CELL, cell.y * CELL, cell.z * CELL)));
      q = qMul(body.q, partRot(o.dir, o.yaw));
      bad ??= this.m.locked(hit.con);
      if (hit.con.live && !hit.con.anchored && !parked(this.m, hit.con)) bad ??= 'Máy đang chạy, bấm F để giữ lại';
      else if (isWheel(hit.part.kind)) bad ??= 'Không gắn lên bánh xe được';
      else if (isWheel(kind) && isJoint(hit.part.kind) && hit.face === hit.part.dir) bad ??= 'Đặt một khối khung trước đã';
      this.cmd = { c: 'place', kind, con: hit.con.id, ...cell, ...o, paint, on };
      this.lift = 0;
    } else {
      const at = hit.at;
      const gx = Math.floor(at.x / CELL);
      const gz = Math.floor(at.z / CELL);
      const c = gridCentre(gx, 0, gz);
      const h = hit.t === 'ground' && hit.water ? 0 : Math.max(...[-1, 1].flatMap((i) => [-1, 1].map((j) => this.terrain.ground(c.x + i * 0.22, at.y + 0.5, c.z + j * 0.22))));
      // Foundations sink in so the floor is level with the ground; everything else stands on it.
      const gy = (kind === 'foundation' && !(hit.t === 'ground' && hit.water) ? Math.ceil((h - 0.06) / CELL) - 1 : Math.ceil((h - 0.12) / CELL)) + this.lift;
      p = gridCentre(gx, gy, gz);
      o = this.orient(kind, 2, { x: 0, y: 0, z: 0, w: 1 });
      q = partRot(o.dir, o.yaw);
      if (isWheel(kind)) bad ??= 'Bánh xe phải gắn vào mặt bên của một khối khung';
      this.cmd = { c: 'place', kind, con: 0, x: gx, y: gy, z: gz, ...o, paint };
    }
    if (kind === 'foundation') {
      if (hit.t === 'part') this.spot = this.spotFor(hit.con, hit.part);
      const under = hit.t === 'part' && hit.face === 2 && hit.con.parts.some((f) => f.kind === 'foundation' && f.x === hit.part.x && f.z === hit.part.z && f.y <= hit.part.y);
      if (p.y - CELL / 2 - this.terrain.ground(p.x, p.y + 0.6, p.z) > 6) bad ??= under ? 'Ô này có móng rồi' : 'Sâu quá, cọc móng chỉ dài 6 m';
    }
    bad ??= this.away(p) ?? taken(this.m, this.view.nodes, p, this.cmd?.c === 'place' ? this.cmd.con : 0);
    if (bad) this.cmd = null;
    const c = this.cmd?.c === 'place' ? this.cmd : null;
    const con = c && hit.t === 'part' && !hit.con.anchored ? hit.con : null;
    const other = c && con ? twin(con.parts, con.cells, c) : null;
    let alone: string | undefined;
    if (other && con && this.paired(kind)) {
      const body = con.bodies.get(hit.t === 'part' ? hit.part.g : 0)!;
      const at = add(body.p, rotate(body.q, v3(other.x * CELL, other.y * CELL, other.z * CELL)));
      const two = times(def.cost, 2);
      const stop = this.away(at) ?? taken(this.m, this.view.nodes, at, con.id);
      if (stop) alone = `Bên kia: ${stop.toLowerCase()}`;
      else if (!town?.sandbox && !has(bag, two)) alone = `Thiếu ${this.missing(two)} cho bên kia`;
      else {
        this.cmd = { ...c!, both: true };
        this.ghosts.push({ model: kind, p: at, q: qMul(body.q, partRot(other.dir, other.yaw)), ok: true, paint });
      }
    }
    this.start = { p, grid: hit.t === 'part' ? hit.con.bodies.get(hit.part.g)!.q : { x: 0, y: 0, z: 0, w: 1 }, q };
    const s = this.cmd?.c === 'place' ? this.strengthFor(this.cmd, [this.cmd]) : null;
    this.ghosts.push({ model: kind, p, q, ok: !bad, paint, heat: s?.each[0] });
    this.frame = { p, q: this.start.grid, h: v3(CELL / 2, CELL / 2, CELL / 2), look: bad ? 'bad' : s && s.kg < WALKER ? 'warn' : 'ok' };
    if (ARROW.has(kind)) this.arrow = { p, d: rotate(q, kind === 'belt' || kind === 'seat' || kind === 'turbine' || kind === 'autopilot' || kind === 'sail' ? v3(0, 0, 1) : v3(0, 1, 0)) };
    this.tip = { title: def.name, lines: [], bad, keys: [['Chuột trái', 'Đặt'], ['Giữ, kéo', 'Cả dãy'], ['Chuột phải', 'Tháo'], ['R', 'Xoay'], ['Shift R', 'Đổi hướng']] };
    // The part goes somewhere beside the reticle: the label goes there too.
    if (slid) {
      this.mark = p;
      this.tip.block = true;
    }
    if (bad?.startsWith('Thiếu')) this.offer(this.tip, def.cost);
    if (other) this.tip.keys.push(['Y', this.paired(kind) ? 'Chỉ một bên' : 'Cả hai bên']);
    if (alone) {
      this.tip.warn = alone;
      if (alone.startsWith('Thiếu')) this.offer(this.tip, times(def.cost, 2));
    }
    const ends = con ? hooked(con, kind) : [];
    if (ends.length) this.tip.lines.push(kind === 'seat' || kind === 'autopilot' ? `Tự nối dây tới ${ends.length} món` : 'Tự nối dây với ghế lái');
    if (dive) this.tip.lines.push('Gắn xuống đáy, chìm dưới nước');
    if (hit.t === 'part' && hit.face === 3 && kind === 'foundation') this.tip.lines.push('Chống từ dưới lên');
    this.tellStrength(this.tip, s, kind === 'foundation' ? Infinity : WALKER);
    if (c && !this.tip.warn) this.tip.warn = adrift(this.terrain, con ?? undefined, kind, [c], (q) => v3(p.x, p.y + (q.y - c.y) * CELL, p.z));
    if (hit.t === 'ground') this.tip.keys.push(['Lăn chuột', 'Nâng, hạ']);
  }
  /** Where the part under the reticle would stand: a pull starts from there. */
  private start: Pick<Pull, 'p' | 'grid' | 'q'> | null = null;

  /** Why hands cannot build here, seen from the bean. */
  private away(p: Vec): string | undefined {
    const { me } = this;
    if (Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) > ARM && !this.m.town?.sandbox) return 'Xa quá';
    if (Math.abs(p.x - me.x) < 0.45 && Math.abs(p.z - me.z) < 0.45 && Math.abs(p.y - me.y) < 0.72) return 'Bạn đang đứng ở đây';
  }
  private strengthFor(cmd: PlaceCmd, cells: readonly Cell[]): Strength | null {
    const c = this.m.cons.get(cmd.con);
    if (!c) return null;
    const last = cells.at(-1);
    const key = `${c.id}:${c.rev}:${cmd.kind}:${cells.length}:${cells[0]?.x},${cells[0]?.y},${cells[0]?.z}:${last?.x},${last?.y},${last?.z}:${this.m.cons.size}`;
    if (key !== this.joints.key) this.joints = { key, s: strengthOf(c, this.m.cons.values(), cmd.on, cmd.kind, cells) };
    return this.joints.s;
  }
  private weak: { key: string; at: Cell | null } = { key: '', at: null };
  private spotFor(c: ConView, on: Part): Vec | null {
    const key = `${c.id}:${c.rev}:${on.y}:${this.m.cons.size}`;
    if (key !== this.weak.key) this.weak = { key, at: pierSpot(c, this.m.cons.values(), on) };
    const { at } = this.weak;
    const body = c.bodies.get(on.g);
    return at && body ? add(body.p, rotate(body.q, v3(at.x * CELL, (at.y + 0.5) * CELL, at.z * CELL))) : null;
  }
  /** Says who can walk or drive there. `upTo`: stay quiet above this many kilos. */
  private tellStrength(tip: Tip, s: Strength | null, upTo: number): void {
    if (!s || tip.bad || s.kg > upTo) return;
    const how = 'Cầm móng đá ngắm vào sàn: ô sáng là chỗ cần chống từ dưới lên.';
    if (s.kg <= 0) tip.warn = `Tự nặng quá, đứng lên là gãy. ${how}`;
    else if (s.kg < WALKER) tip.warn = `Chỉ chịu thêm ${Math.floor(s.kg)} kg, đậu ôm thùng nặng ${WALKER} kg. ${how}`;
    else {
      tip.lines.push(s.kg > 999 ? 'Rất vững' : `Chịu thêm ${Math.floor(s.kg)} kg mỗi chỗ, đậu ôm thùng đi được`);
      const cart = this.m.town?.orders.some((o) => o.id === 'cart');
      if (s.over === undefined || (s.over === Infinity && !cart)) return;
      if (s.over < 1) tip.lines.push('Xe thồ đầy hàng qua được');
      else if (s.over < Infinity) tip.warn = 'Xe thồ đầy hàng thì chưa qua được, chống thêm vào ô sáng.';
      else tip.warn = 'Xe thồ rộng 3,5 m, cầu còn hẹp. Kéo thêm sàn bên cạnh.';
    }
  }

  /** The button is down: a row, a floor or a wall from the first cell to the reticle. */
  private aimPull(u: Pull): void {
    const { m } = this;
    const { cmd } = u;
    const { kind } = cmd;
    const def = partDef(kind);
    const town = m.town;
    const con = m.cons.get(cmd.con);
    if (cmd.con && (!con || (con.live && !con.anchored && !parked(m, con)))) return void (this.pull = null);
    const free = !!town?.sandbox;
    const to = spanOf(u, this.eye.pos, this.eye.dir);
    const world = (c: Cell): Vec => add(u.p, rotate(u.grid, v3(c.x * CELL, c.y * CELL, c.z * CELL)));
    // The far corner stays within reach.
    const long = (['x', 'y', 'z'] as const).slice().sort((a, b) => Math.abs(to[b]) - Math.abs(to[a]))[0];
    while (!free && to[long] && len(sub(world(to), this.me)) > ARM) to[long] -= Math.sign(to[long]);
    const cells = rowCells({ x: 0, y: 0, z: 0 }, to);
    const own = (c: Cell): Part | undefined => con?.cells.get(cmd.x + c.x, cmd.y + c.y, cmd.z + c.z);
    const other = cmd.both && con ? twin(con.parts, con.cells, { ...cmd, to: { x: cmd.x + to.x, y: cmd.y + to.y, z: cmd.z + to.z } }) : null;
    const sides = other ? 2 : 1;
    const left = free ? Infinity : Math.floor(Math.min(...(Object.keys(def.cost) as MatId[]).map((k) => (town?.bag[k] ?? 0) / def.cost[k]!)) / sides);
    const out = DIRS[cmd.dir];
    // Laid as if there were enough of everything: that tells how much is missing, and what there is goes to the first cells.
    const row = layCells(cells, (c) => !!own(c), (c) => {
      const p = world(c);
      if (isWheel(kind) && !own({ x: c.x - out.x, y: c.y - out.y, z: c.z - out.z })) return 'Bánh xe phải gắn vào một khối khung';
      const floor = this.terrain.ground(p.x, p.y + 0.6, p.z);
      if (kind === 'foundation' ? p.y < floor - 1 : p.y < floor - (con?.anchored ? SUNK : 0.1)) return 'Chỗ này nằm trong lòng đất';
      if (kind === 'foundation' && p.y - CELL / 2 - floor > 6) return 'Sâu quá, cọc móng chỉ dài 6 m';
      return this.away(p) ?? taken(m, this.view.nodes, p, cmd.con);
    });
    const laid = row.laid.slice(0, left);
    const unpaid = row.laid.slice(left);
    const stopped = [...unpaid, ...row.stopped];
    const s = con ? this.strengthFor(cmd, laid.map((c) => ({ x: cmd.x + c.x, y: cmd.y + c.y, z: cmd.z + c.z }))) : null;
    laid.forEach((c, i) => this.ghosts.push({ model: kind, p: world(c), q: u.q, ok: true, paint: cmd.paint, heat: s?.each[i] }));
    for (const c of stopped) this.ghosts.push({ model: kind, p: world(c), q: u.q, ok: false, paint: cmd.paint });
    if (other) {
      const q = qMul(u.grid, partRot(other.dir, other.yaw));
      const all = rowCells(other, other.to);
      cells.forEach((c, i) => laid.includes(c) && this.ghosts.push({ model: kind, p: world({ x: all[i].x - cmd.x, y: all[i].y - cmd.y, z: all[i].z - cmd.z }), q, ok: true, paint: cmd.paint }));
    }
    const mid = world({ x: to.x / 2, y: to.y / 2, z: to.z / 2 });
    const size = [to.x, to.y, to.z].map((v) => (Math.abs(v) + 1) * CELL);
    this.frame = { p: mid, q: u.grid, h: v3(size[0] / 2, size[1] / 2, size[2] / 2), look: !laid.length ? 'bad' : stopped.length || (s && s.kg < WALKER) ? 'warn' : 'ok' };
    const n = laid.length * sides;
    const metres = size.filter((v) => v > CELL).map((v) => v.toLocaleString('vi-VN'));
    this.tip = { title: cells.length * sides > 1 ? `${def.name} × ${n}` : def.name, lines: metres.length ? [`${metres.length > 1 ? 'Cỡ' : 'Dài'} ${metres.join(' × ')} m`] : [], bad: n ? undefined : row.why, keys: [['Thả chuột', n > 1 ? `Đặt ${n} khối` : 'Đặt'], ['Chuột phải', 'Thôi'], ['R', u.stand ? 'Trải ngang' : 'Dựng đứng']] };
    if (unpaid.length) {
      const cost = times(def.cost, row.laid.length * sides);
      this.tip[n ? 'warn' : 'bad'] = `Thiếu ${this.missing(cost)}`;
      this.offer(this.tip, cost);
    } else if (n && row.why) this.tip.warn = row.why;
    else this.tellStrength(this.tip, s, cells.length > 1 ? Infinity : WALKER);
    if (n && !this.tip.warn && (this.tip.warn = adrift(this.terrain, con, kind, laid.map((c) => ({ x: cmd.x + c.x, y: cmd.y + c.y, z: cmd.z + c.z })), (q) => world({ x: q.x - cmd.x, y: q.y - cmd.y, z: q.z - cmd.z })))) this.frame.look = 'warn';
    if (!n) return;
    this.cmd = cells.length === 1 ? cmd : { ...cmd, c: 'row', to: { x: cmd.x + to.x, y: cmd.y + to.y, z: cmd.z + to.z } };
  }
  /** The button came up: everything shown is built at once. */
  letGo(): void {
    this.pull = null;
    if (this.cmd?.c === 'place' || this.cmd?.c === 'row') this.send(this.cmd);
  }

  private aimStamp(plan: Blueprint): void {
    if (!this.turned || this.turned.plan !== plan || this.turned.yaw !== this.yaw) this.turned = { plan, yaw: this.yaw, out: turnBlueprint(plan, this.yaw) };
    const b = this.turned.out;
    const hit = this.hit;
    const town = this.m.town;
    this.tip = { title: plan.name, lines: [], keys: [['Chuột trái', 'Dựng'], ['R', 'Xoay'], ['Lăn chuột', 'Nâng, hạ'], ['Chuột phải', 'Thôi']] };
    if (!hit) {
      this.tip.lines.push('Nhìn xuống chỗ trống để dựng.');
      return;
    }
    let bad: string | undefined;
    const lvl = blueprintLevel(b);
    const cost = blueprintCost(b);
    if (!town?.sandbox && lvl > (town?.level ?? 1)) bad = `Cần cấp ${lvl}`;
    else if (!town?.sandbox && !has(town?.bag ?? {}, cost)) bad = `Thiếu ${this.missing(cost)}`;
    const gx = Math.floor(hit.at.x / CELL);
    const gz = Math.floor(hit.at.z / CELL);
    let h = hit.t === 'ground' && hit.water ? 0 : hit.at.y;
    for (const p of b.parts) if (p.y === 0) h = Math.max(h, this.terrain.ground((gx + p.x + 0.5) * CELL, hit.at.y + 1, (gz + p.z + 0.5) * CELL));
    const flush = b.parts.some((p) => p.y === 0 && p.kind === 'foundation');
    const gy = Math.ceil((h - 0.12) / CELL) - (flush ? 1 : 0) + this.lift + (hit.t === 'part' ? 1 : 0);
    const o = gridCentre(gx, gy, gz);
    bad ??= footing(this.terrain, b, o);
    const all = !bad;
    for (const p of b.parts) {
      const at = add(o, v3(p.x * CELL, p.y * CELL, p.z * CELL));
      // Only the parts in the way turn red, so one sees which side to move.
      const stop = all ? taken(this.m, this.view.nodes, at) : undefined;
      bad ??= stop;
      this.ghosts.push({ model: p.kind, p: at, q: localRot(p as Part), ok: all && !stop, paint: p.paint });
    }
    this.tip.bad = bad;
    if (bad?.startsWith('Thiếu')) this.offer(this.tip, cost);
    if (!bad) this.cmd = { c: 'stamp', plan, x: gx, y: gy, z: gz, yaw: this.yaw };
  }

  private aimBrush(what: Smear): void {
    const near = beside(this.m, this.eye, this.me, this.hit, true);
    if (near) this.hit = near;
    const t = this.target();
    const town = this.m.town;
    const names = { paint: 'Sơn lại', water: 'Rửa bằng nước ngọt' };
    const title = what === 'soap' || what === 'glue' ? COATS[what].name : names[what];
    const left = what === 'paint' || town?.sandbox ? '' : `Còn ${town?.bag[what] ?? 0}. `;
    this.tip = { title, lines: [`${left}${what === 'soap' || what === 'glue' ? COATS[what].text : what === 'water' ? 'Rửa sạch xà phòng và hồ.' : 'Chọn màu trong kho linh kiện (Q).'}`], keys: [['Giữ chuột trái', what === 'paint' ? 'Sơn' : what === 'water' ? 'Rửa' : 'Bôi'], ['Chuột phải', 'Thôi']] };
    this.view.machines.highlight = t ? { c: t.con.id, p: t.part.id } : null;
    if (what !== 'paint') this.tip.keys.push(['R', 'Lên chính mình']);
    if (this.hit?.t === 'bean' && what !== 'paint') {
      this.tip.title = `${title}, lên ${this.nameOf(this.hit.id)}`;
      this.cmd = { c: 'treat', who: this.hit.id, mat: what };
      return;
    }
    const pet = this.pet();
    if (pet && what === 'soap') {
      this.tip.title = `${title}, lên ${cargoDef(pet.kind as CargoKind).name.toLowerCase()}`;
      this.cmd = { c: 'feed', item: pet.id, mat: what };
      return;
    }
    if (!t) return;
    const at = { con: t.con.id, part: t.part.id };
    if (what === 'paint') {
      const paint = this.paint < 0 ? defaultPaint(t.part.kind) : this.paint;
      if (paint !== t.part.paint) this.cmd = { c: 'paint', ...at, paint };
    } else if (!town?.sandbox && !town?.bag[what]) this.tip.bad = `Hết ${MATS[what].name.toLowerCase()}`;
    else if (what === 'water' ? !!t.part.coat : t.part.coat !== what) this.cmd = { c: 'smear', ...at, mat: what };
  }

  /** The animal under the reticle. */
  pet(): ItemView | undefined {
    const i = this.hit?.t === 'item' ? this.m.items.get(this.hit.id) : undefined;
    return i && isCritter(i.kind) ? i : undefined;
  }
  private nameOf(id: number): string {
    return this.m.players.get(id)?.name || 'bạn';
  }
  private aimFeed(mat: MatId): void {
    const town = this.m.town;
    const f = FOODS[mat];
    this.tip = { title: `Mời ${MATS[mat].name.toLowerCase()}`, lines: [`${town?.sandbox ? '' : `Còn ${town?.bag[mat] ?? 0}. `}${f?.text ?? ''}`], keys: [['Chuột trái', this.pet() ? 'Cho ăn' : 'Mời bạn đang ngắm'], ['Chuột phải', 'Thôi']] };
    const pet = this.pet();
    if (pet) {
      const name = cargoDef(pet.kind as CargoKind).name.toLowerCase();
      this.tip.title = `Cho ${name} ăn ${MATS[mat].name.toLowerCase()}`;
      if (!eats(mat)) this.tip.bad = `${cargoDef(pet.kind as CargoKind).name} không ăn món này`;
      else if (!town?.sandbox && !town?.bag[mat]) this.tip.bad = `Hết ${MATS[mat].name.toLowerCase()}`;
      else this.cmd = { c: 'feed', item: pet.id, mat };
      return;
    }
    if (this.hit?.t !== 'bean') return;
    this.tip.title = `Mời ${this.nameOf(this.hit.id)} ${MATS[mat].name.toLowerCase()}`;
    if (!town?.sandbox && !town?.bag[mat]) this.tip.bad = `Hết ${MATS[mat].name.toLowerCase()}`;
    else this.cmd = { c: 'treat', who: this.hit.id, mat };
  }

  // ------------------------------------------------------------- using

  /** Offers to put the goods in hand into a box or a clamp of this machine, the one pointed at or a free one near it. */
  private toHold(c: ConView, at: Part, name: string, r: number): boolean {
    const mouth = (p: Part): Vec => (p.kind === 'clamp' ? grip(partPose(c, p).p, rotate(c.bodies.get(p.g)!.q, DIRS[p.dir]), r) : partPose(c, p).p);
    const carry = this.m.players.get(this.m.you)?.carry;
    const hold = freeHold(c, at, (p) => [...this.m.items.values()].some((i) => i.id !== carry && i.boxed === (p.kind === 'icebox') && dist(i.track.p, mouth(p)) < CELL / 2));
    if (!hold) return false;
    const box = hold.kind === 'icebox';
    this.tip = { title: partDef(hold.kind).name, lines: [box ? `Cất ${name.toLowerCase()} vào ${hold === at || at.kind !== 'icebox' ? 'thùng' : 'thùng trống bên cạnh'}` : `Kẹp giữ ${name.toLowerCase()}`], keys: [['E', box ? 'Cất vào' : 'Đưa vào kẹp']] };
    this.cmd = { c: 'use', con: c.id, part: hold.id };
    this.view.machines.highlight = { c: c.id, p: hold.id };
    return true;
  }
  private aimUse(carry: number): void {
    const { m, view } = this;
    const { hit } = this;
    const you = m.players.get(m.you)!;
    if (you.held) {
      this.tip = { title: 'Bạn đang bị nhấc lên', lines: [], keys: [['Space', 'Nhảy xuống']] };
      return;
    }
    if (you.lifting) {
      this.tip = { title: 'Đang nhấc bạn', lines: ['Nhìn cao thì ném xa hơn.'], keys: [['E', 'Đặt xuống'], THROW] };
      this.cmd = { c: 'drop' };
      if (this.winding) this.arc = flight(m, this.terrain, v3(this.me.x, this.me.y + 1, this.me.z), this.own, this.eye.yaw, this.eye.pitch, 'friend', this.strong);
      if (hit?.t === 'part' && hit.part.kind === 'seat') {
        this.tip.keys[0] = ['E', 'Đặt vào ghế'];
        this.cmd = { c: 'use', con: hit.con.id, part: hit.part.id };
      }
      return;
    }
    view.machines.highlight = hit?.t === 'part' ? { c: hit.con.id, p: hit.part.id } : null;
    if (carry) {
      const it = m.items.get(carry);
      const name = it?.load ? `Thùng ${MATS[it.load.mat].name.toLowerCase()}` : it ? cargoDef(it.kind as CargoKind).name : 'Hàng';
      this.tip = { title: name, lines: [], keys: [['E', 'Đặt xuống'], THROW] };
      if (hit?.t === 'part' && hit.part.kind === 'icebox') {
        if (!this.toHold(hit.con, hit.part, name, 0)) {
          this.tip = { title: 'Thùng giữ nhiệt', lines: [], keys: [], bad: 'Thùng nào cũng có hàng rồi' };
          this.cmd = null;
        }
      } else if (it?.load && hit?.t === 'part' && hit.part.kind === 'stall') {
        this.tip = { title: 'Quầy hàng', lines: [`${name}, ${it.load.n} phần`], keys: [['E', 'Xếp lên quầy']] };
        this.cmd = { c: 'use', con: hit.con.id, part: hit.part.id };
      } else {
        this.cmd = { c: 'drop' };
        if (!it) return;
        if (this.winding) {
          // The label stays, or the button under a thumb would be made anew.
          this.tip.keys[0] = ['E', this.setLabel];
          this.arc = flight(m, this.terrain, it.track.p, this.own, this.eye.yaw, this.eye.pitch, it, this.strong);
          return;
        }
        this.land = landing(m, this.terrain, this.me, this.eye.yaw, hit, it);
        if (!this.land) return;
        this.cmd = { c: 'drop', at: this.land.at, yaw: this.land.yaw };
        if (hit?.t === 'part' && !hit.con.anchored && this.land.yaw === undefined && this.land.r < 0.25) {
          // No room on the floor of the machine: one of its boxes or clamps will do.
          if (this.toHold(hit.con, hit.part, name, sizeOf(it))) return void (this.land = null);
          this.tip.lines.push(dist(hit.at, this.me) > 2.6 ? 'Lại gần hơn để xếp lên xe' : 'Máy này không còn chỗ trống');
        }
        this.setLabel = this.land.home ? 'Giao hàng' : this.land.yaw !== undefined ? 'Xếp lên xe' : 'Đặt xuống';
        this.tip.keys[0] = ['E', this.setLabel];
        if (!isCritter(it.kind) && it.kind !== 'star' && it.kind !== 'snow') this.ghosts.push({ model: `c_${it.kind}`, p: this.land.at, q: this.land.q, ok: true, paint: it.load ? lookOf(it.load.mat)[1] : 0 });
      }
      return;
    }
    if (!hit) return;
    if (hit.t === 'bean') {
      this.tip = { title: this.nameOf(hit.id), lines: [], keys: [['E', 'Nhấc lên']] };
      this.cmd = { c: 'lift', who: hit.id };
    } else if (hit.t === 'item') {
      const it = m.items.get(hit.id);
      if (!it) return;
      const d = cargoDef(it.kind as CargoKind);
      if (this.pet()) {
        const rice = m.town?.sandbox || !!m.town?.bag.rice;
        this.tip = { title: d.name, lines: [d.text], keys: [['E', 'Bế lên'], ['G', rice ? 'Cho ăn gạo' : 'Cho ăn (hết gạo)']] };
        this.cmd = { c: 'grab', item: hit.id };
        return;
      }
      const kg = Math.round(weightOf(it) - lifted(it, it.track.p.y));
      const heavy = kg > (this.strong ? LIFT_STRONG : LIFT_LIMIT);
      const keys: [string, string][] = [['E', heavy ? 'Khiêng chung' : 'Ôm']];
      const lines = [`${kg} kg${d.t0 !== undefined ? `, ${it.temp.toFixed(0)} °C` : ''}. ${d.text}`];
      if (it.load) keys.push(['G', 'Mở thùng, cất vào túi']);
      const tip: Tip = { title: it.broken ? `${d.name} (hỏng)` : it.load ? `Thùng ${MATS[it.load.mat].name.toLowerCase()}, ${it.load.n} phần` : d.name, lines, keys, bad: it.broken ? 'Mở sổ đơn (J) để gọi hàng mới' : undefined };
      if (heavy) tip.warn = kg <= DRAG && it.kind !== 'snow' ? 'Một mình thì kéo lê được. Hai đậu thì nhấc bổng' : `Cần ${beansToLift(kg)} đậu cùng khiêng. ${it.kind === 'snow' ? 'Không thì đi vào nó mà đẩy' : 'Không thì dùng tay kẹp, hoặc bôi xà phòng lên sàn mà đẩy'}`;
      this.tip = tip;
      if (heavy) return void (this.cmd = { c: 'haul', item: hit.id });
      this.cmd = { c: 'grab', item: hit.id };
    } else if (hit.t === 'node') {
      const left = m.nodeLow.get(hit.node.id) ?? 24;
      this.tip = { title: MATS[hit.node.mat].name, lines: [left < 2 ? 'Cạn rồi, lát nữa sẽ mọc lại.' : `Còn ${left} phần`], keys: left < 2 ? [] : [['Giữ E', 'Lấy']] };
      this.cmd = { c: 'mine', node: hit.node.id };
    } else if (hit.t === 'person') this.tip = { title: hit.person.name, lines: [hit.person.idle], keys: [['E', 'Nói chuyện']] };
    else if (hit.t === 'building') {
      if (hit.b.kind === 'board') this.tip = { title: 'Bảng đơn hàng', lines: [], keys: [['E', 'Xem đơn']] };
      else if (hit.b.kind === 'bench') this.tip = { title: 'Ghế đá', lines: ['Ngồi chờ tới sáng hoặc tối.'], keys: [['E', 'Ngồi chờ']] };
      else if (hit.b.kind === 'photowall') this.tip = { ...wallTip(m.town ?? undefined, hit.at), keys: [['E', 'Xem sổ ảnh']] };
      else if (hit.b.kind === 'stall') this.tip = { title: 'Sạp vật liệu', lines: [], keys: [['E', 'Mua bán']] };
      else if (hit.b.kind === 'portal') this.tip = { title: 'Cổng Starlight Arcade', lines: ['Sang chơi các trò tiệc tùng.'], keys: [['E', 'Mở']] };
    } else if (hit.t === 'ground') {
      if (hit.at.y < 0.7 || hit.water) {
        // A swimmer has water on every side: E still takes some, but no label about it stands in the view.
        if (!you.swim) this.tip = { title: 'Nước biển', lines: ['Nguyên liệu làm muối, hydro, gói tự nóng.'], keys: [['Giữ E', 'Múc']] };
        this.cmd = { c: 'scoop' };
      } else if (this.eye.pitch < -0.42 && snowy(m, this.terrain, this.me)) {
        this.tip = { title: 'Tuyết', lines: ['Lăn cho to dần, hoặc ném nhau.'], keys: [['E', 'Nắm tuyết']] };
        this.cmd = { c: 'snow' };
      }
    } else ({ tip: this.tip, cmd: this.cmd } = aboutMachine(m, hit.con, hit.part, this.stressOn));
  }

  // ------------------------------------------------------------- actions

  /** Left button. `held` repeats while the button stays down. */
  click(held: boolean, now: number): void {
    if (this.tool.t === 'wire') return this.wiring.click(held);
    if (this.tool.t === 'rope') return held ? undefined : this.tieTo();
    if (!this.cmd) return;
    if (this.cmd.c === 'treat' || this.cmd.c === 'feed') {
      if (!held) this.send(this.cmd);
      return;
    }
    if (this.cmd.c === 'smear' || this.cmd.c === 'paint') {
      const key = `${this.cmd.con}:${this.cmd.part}`;
      if (held && (key === this.lastCell || now - this.lastPlace < 0.06)) return;
      this.lastCell = key;
      this.lastPlace = now;
      return this.send(this.cmd);
    }
    if (this.cmd.c === 'stamp') {
      if (held) return;
      this.send(this.cmd);
      this.setTool({ t: 'none' });
      return;
    }
    if (this.cmd.c !== 'place' || held || !this.start) return;
    this.pull = { ...this.start, cmd: this.cmd, stand: false, eye: { ...this.eye.pos }, dir: { ...this.eye.dir }, moved: false };
  }
  /** Right button. Returns true when it only cancelled something. */
  clickRight(): boolean {
    if (this.rope?.loose) {
      this.send({ c: 'untie', id: this.rope.loose });
      return true;
    }
    if (this.winding || this.pull) {
      this.winding = false;
      this.pull = null;
      return true;
    }
    if (this.tool.t === 'wire' && this.wiring.from) {
      this.wiring.reset();
      return true;
    }
    if (this.tool.t === 'part') {
      const t = this.target();
      if (t) this.send({ c: 'remove', con: t.con.id, part: t.part.id });
      return true;
    }
    if (this.tool.t !== 'none') {
      this.setTool({ t: 'none' });
      return true;
    }
    return false;
  }
  /** What E would do right now. */
  get action(): Command | null {
    return this.tool.t === 'none' ? this.cmd : null;
  }
  nearestMachine(max: number, pickCon: (c: ConView) => boolean): ConView | null {
    const t = this.target();
    if (t && pickCon(t.con)) return t.con;
    let best: ConView | null = null;
    let d = max;
    for (const c of this.m.cons.values()) {
      if (!pickCon(c)) continue;
      for (const b of c.bodies.values()) {
        const l = Math.hypot(b.p.x - this.me.x, b.p.y - this.me.y, b.p.z - this.me.z);
        if (l < d) {
          d = l;
          best = c;
        }
      }
    }
    return best;
  }
}
