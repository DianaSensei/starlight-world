import type { ConView, Mirror } from '@starlight/net';
import {
  freeHold, grip, dist, FIRM, isFish, isKite, add, cargoDef, CELL, defaultPaint, DIRS, dot, gridCentre, headway, hooked, isCritter, isJoint, isMachine, isPlank, isWheel, keel, layCells, len, MATS, nearestDir, partDef, partRot, PRESETS, qConj, qMul, rotate, rowCells, scale, sizeOf, sub, SUNK, times, twin, v3, WALKER,
  type Bag, type Blueprint, type CargoKind, type Cell, type Coat, type Command, type Dir, type MatId, type Part, type PartKind, type Quat, type Terrain, type Vec,
} from '@starlight/sim';
import type { Ghost, WorldView } from '../view/world';
import { lookOf } from '../view/goods';
import { partPose } from '../view/machines';
import type { Board, Foot, Lead } from './bridge';
import type { Eye } from './camera';
import { aboutMachine } from './about';
import { flight, landing, lostAt, roomElsewhere, type Landing } from './carry';
import { lacking, offer } from './cost';
import { beside, fit, OUT, seek } from './fit';
import { hauling } from './haul';
import { below, BUMPS, parked, pick, taken, type Hit } from './pick';
import { astray, meant, Planning } from './planning';
import { adrift, belly, pierSpot, Slowly, spanOf, strengthOf, type PlaceCmd, type Pull, type Strength } from './pull';
import { ponding } from './pond';
import { boxBy, emptyBoxes, markOf, Reach, spoils } from './reach';
import { knotOn, meantRope, ropeNear, ropeOnMe, ropeWork, underfoot, type RopeWork } from './rope';
import { aboutThing, strong, type Say } from './things';
import { myCloth, potting } from './pots';
import { lioning, myLion } from './lion';
import { bearing, kiteWork, kiting } from './kiting';
import { BigFish, bringing } from './catch';
import { leftRod, rodWork } from './rod';
import { myPlace, tugging } from './tugging';
import { brushing, feeding } from './treat';
import { Wiring } from './wiring';
import type { Frame } from '../view/hologram';
import { wallSeen } from '../view/wall';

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
  /** What is missing costs more than there is. */
  dear?: boolean;
  /** Hangs on a whole block instead of a point, so it keeps further away. */
  block?: boolean;
  /** Only its keys count, and a box of their own has them. */
  quiet?: boolean;
}
/** Parts whose direction matters enough to draw an arrow. */
const ARROW = new Set<PartKind>(['fan', 'prop', 'rocket', 'piston', 'hinge', 'rotor', 'clamp', 'drill', 'eye', 'belt', 'seat', 'turbine', 'firework', 'autopilot', 'sail']);
/** Parts a vehicle has on both sides: they go down in pairs unless told otherwise. */
const PAIRS = new Set<PartKind>(['wheel', 'motor', 'fan', 'float', 'rocket']);
const DIR_NAMES = ['Đông', 'Tây', 'lên', 'xuống', 'Nam', 'Bắc'];
const THROW: [string, string] = ['Giữ chuột trái', 'Ngắm rồi ném'];
export const BUILD_REACH = 9;
const USE_REACH = 3.4;
/** How far from the bean parts can be put, metres. */
const ARM = 11.5;
/** Legs of a foundation reach so far down, metres. */
const PILE = 6;
/** What the coach points at draws the reticle from so far, m, and the far end of a pull from so many cells. */
const DRAWS = 0.9;
const DRAWS_END = 4;
/** A click so soon after a drawing has left the hands by itself was still meant for the drawing, s. */
const STARTLED = 0.5;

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
  /** The pull the coach asks for: near enough to its corners is as good as on them. */
  lead: Lead | null = null;
  /** And the place on the ground where it asks for a foundation, or for a drawing. */
  foot: Foot | null = null;
  arrow: { p: Vec; d: Vec } | null = null;
  /** Where the goods in hand would be set down, or the path of a throw while the button is held. */
  land: Landing | null = null;
  arc: Vec[] = [];
  winding = false;
  private setLabel = 'Đặt xuống';
  readonly wiring: Wiring;
  readonly near: Reach;
  private readonly big = new BigFish();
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
  private readonly planning: Planning;

  constructor(private readonly m: Mirror, private readonly view: WorldView, private readonly terrain: Terrain, private readonly eye: Eye, private readonly send: (c: Command) => void) {
    this.wiring = new Wiring(m, eye, send);
    this.near = new Reach(m, terrain, () => view.nodes);
    this.planning = new Planning(m, () => view.nodes, terrain);
  }

  setTool(t: Tool): void {
    // Two hands cannot hold a rod as well.
    const you = this.m.players.get(this.m.you);
    if (t.t !== 'none' && you?.rod && !you.rope) this.send({ c: 'rod', on: false });
    this.tool = t;
    this.pull = null;
    this.wiring.reset();
    this.lift = 0;
    this.aim = null;
    if (t.t === 'stamp') this.yaw = 0;
  }
  /** Takes in what the coach asks for. Answers true when the drawing in hand is not needed there any more, as a friend has built it: it is put away, nobody needs a second one. */
  asks({ lead, foot, board }: { lead: Lead | null; foot: Foot | null; board: Board | null }, now: number): boolean {
    const late = !foot && this.tool.t === 'stamp' && meant(this.foot, this.tool.name) && this.m.players.size > 1;
    [this.lead, this.foot, this.near.board] = [lead, foot, board];
    if (late) this.putAway(now);
    return late;
  }
  private awayAt = -9;
  private putAway(now: number): void {
    this.setTool({ t: 'none' });
    this.awayAt = now;
  }
  /** Hands that are empty all of a sudden do nothing for a moment: a click for the drawing would else take the seat of what a friend has just built there. */
  startled(now: number): boolean {
    return !this.building && now >= this.awayAt && now - this.awayAt < STARTLED;
  }
  get building(): boolean {
    return this.tool.t !== 'none';
  }
  /** What M is for: to buy what is missing, or for the map. A press that was meant for goods never opens the map. */
  buys(now: number): Bag | 'dear' | 'late' | null {
    return this.tip?.short ?? (this.tip?.dear ? 'dear' : this.startled(now) ? 'late' : null);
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
  raise(d: number): void {
    this.lift = Math.max(-1, Math.min(12, this.lift + d));
  }
  get raises(): boolean {
    return (this.tool.t === 'part' || this.tool.t === 'stamp') && this.hit?.t === 'ground' && !(this.cmd?.c === 'place' && this.cmd.con);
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
    this.knot = null;
    this.view.kites.aim = undefined;
    this.view.machines.highlight = null;
    this.wiring.rest();
    if (!you || you.seated) {
      this.winding = false;
      this.pull = null;
      return;
    }
    // On the back of the dragon there is nothing to reach for.
    if (you.flies && !you.carry && !you.lifting) return;
    if (this.pull) return this.aimPull(this.pull);
    if (myPlace(m) >= 0) return this.say(tugging(m, this.me, eye.dir)!);
    if (myCloth(m)) return this.say(potting(m, this.me, eye)!);
    if (myLion(m)) return this.say(lioning(m, this.me, eye)!);
    const together = hauling(m, you, eye.yaw);
    if (together) return void Object.assign(this, together);
    const line = m.ropes.get(you.rope);
    if (line || tool.t === 'rope') {
      if (!line?.b) this.hit = pick(m, this.terrain, this.view.nodes, eye.pos, eye.dir, { from: eye.near, max: BUILD_REACH + 0.6, items: true, pets: true, things: true, beans: true, water: true });
      return this.show(!line?.line ? ropeWork(m, you, line, this.hit, eye) : line.line === 'kite' ? kiteWork(m, you, line, this.hit, eye) : rodWork(m, you, line, this.hit, eye, () => underfoot(m, this.terrain, this.me, eye.yaw)));
    }
    const reach = tool.t === 'none' ? USE_REACH : BUILD_REACH;
    const how = { from: eye.near, max: reach + 0.6, items: tool.t === 'none', pets: tool.t === 'feed' || (tool.t === 'brush' && tool.what === 'soap'), things: tool.t === 'none', beans: (tool.t === 'none' && !you.lifting) || tool.t === 'feed' || (tool.t === 'brush' && tool.what !== 'paint'), water: tool.t !== 'wire' && tool.t !== 'brush' && tool.t !== 'feed', skipItem: you.carry || undefined };
    this.hit = pick(m, this.terrain, this.view.nodes, eye.pos, eye.dir, how);
    // Over the top of everything near: whatever lies below the reticle is meant.
    if (tool.t === 'part' || tool.t === 'stamp') this.hit ??= below((down) => pick(m, this.terrain, this.view.nodes, eye.pos, headed(eye.yaw, eye.pitch - down), how));
    if (tool.t === 'part') this.aimPart(tool.kind);
    else if (tool.t === 'stamp') {
      const asked = this.asked(tool.name);
      const { yaw = 0, exact } = (asked && this.foot) ?? {};
      Object.assign(this, this.planning.aim(tool.plan, exact ? yaw : (this.yaw + yaw) & 3, asked ?? this.hit, asked ? 0 : this.lift, exact, asked ? undefined : astray(this.foot, tool.name, this.hit, this.me, BUILD_REACH)));
    } else if (tool.t === 'wire') this.tip = this.wiring.aim(this.target(), this.me);
    else if (tool.t === 'brush') this.aimBrush(tool.what);
    else if (tool.t === 'feed') this.say(feeding(m, this.hit, tool.mat));
    else {
      const it = you.carry ? m.items.get(you.carry) : undefined;
      const seen = this.hit;
      this.hit = this.near.find(this.hit, you.lifting ? 'seat' : it?.load ? 'stock' : you.carry ? 'stow' : 'use', eye, you.carry);
      if (!you.carry && !you.lifting && (!this.hit || this.hit.t === 'ground')) this.hit = wallSeen(eye.pos, eye.dir, this.me) ?? this.hit;
      const cord = you.carry || you.lifting || you.held ? null : meantRope(this.view.ropes, m, you, eye, this.hit);
      const work = cord && ropeNear(m, you, cord);
      if (work) return this.show(work);
      const on = this.hit?.t ?? 'ground';
      const folk = on === 'bean' || on === 'person';
      // Friends walk up to the rope side by side: only whoever is right under the reticle is meant instead of it.
      const tug = you.carry || you.lifting || you.held || (on !== 'ground' && !folk) ? null : tugging(m, this.me, eye.dir, seen?.t === 'bean' || seen?.t === 'person' ? markOf(m, seen) : undefined);
      const meant = seen?.t === 'bean' || seen?.t === 'person';
      const free = !you.carry && !you.lifting && !you.held;
      const reel = seen?.t === 'item' || this.hit?.t === 'item' ? m.items.get(this.hit?.t === 'item' ? this.hit.id : 0)?.kind === 'spool' : false;
      const kite = free ? kiting(m, this.me, eye, reel ? null : seen, this.hit, on === 'ground' || folk || reel) : null;
      // A lion on its table makes way for a friend under the reticle. One that is out has a friend under it, who is the one to look at.
      const beast = free && (on === 'ground' || folk) ? lioning(m, this.me, eye) : null;
      const lion = beast?.waits && meant ? null : beast;
      const rod = free ? (this.big.find(m, this.me, eye, seen) ?? leftRod(m, this.me, eye, on === 'ground' || folk)) : null;
      const play = rod ?? kite ?? (lion?.sure ? lion : null) ?? tug ?? lion ?? (free && !meant && (on === 'ground' || folk) ? potting(m, this.me, eye) : null);
      if (play) {
        this.mark = play.at;
        return this.say(play);
      }
      this.aimUse(you.carry);
      // With a rod in the hands nobody bends down for a handful of water.
      if (you.rod && (this.cmd as Command | null)?.c === 'scoop') this.tip = this.cmd = null;
      const pond = this.tip || you.carry || you.lifting || you.rod ? null : ponding(m, this.me, eye.dir);
      if (pond) return this.say(pond);
      const tip = this.tip as Tip | null;
      const mine = tip || you.carry || you.lifting ? null : ropeOnMe(m, you);
      if (mine) return this.show(mine);
      if (!tip || you.lifting) return;
      if (you.carry) {
        if (tip.quiet || this.mark) return;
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
  /** Unties the rope on the thing under the reticle. */
  private knot: Command | null = null;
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
    if (hit?.t === 'part' && hit.face === 2 && !isJoint(hit.part.kind)) {
      const low = kind === 'foundation' ? belly(this.terrain, hit.con, this.drawn(hit.con, hit.part)) : null;
      hit = low ? { ...hit, part: low.part, face: 3 } : { ...hit, face: this.overEdge(hit) };
    } else if (hit?.t !== 'part') {
      hit = seek(this.m, this.terrain, this.eye, this.me, kind, hit) ?? hit;
      if (hit?.t === 'part' && hit.face === 2 && def.cat === 'frame') hit = { ...hit, face: this.overEdge(hit) };
    }
    if (hit?.t === 'part') hit = fit(hit, kind, this.terrain, this.aim !== null);
    const foot = this.footed(kind);
    hit = foot ?? this.led(kind) ?? hit;
    const slid = foot ? !this.hit || dist(this.hit.at, foot.at) > CELL : hit?.t === 'part' && (this.hit?.t !== 'part' || this.hit.part !== hit.part);
    if (!hit) {
      this.tip = { title: def.name, lines: ['Nhìn xuống đất hoặc vào một linh kiện để đặt.'], keys: [] };
      return;
    }
    let bad: string | undefined;
    if (!town?.sandbox && def.level > (town?.level ?? 1)) bad = `Mở ở cấp ${def.level}`;
    else bad = lacking(this.m, def.cost);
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
      if (hit.t === 'part') this.spot = this.spotFor(hit.con, this.hit?.t === 'part' && this.hit.con === hit.con ? this.hit.part : hit.part);
      const under = hit.t === 'part' && hit.face === 2 && hit.con.parts.some((f) => f.kind === 'foundation' && f.x === hit.part.x && f.z === hit.part.z && f.y <= hit.part.y);
      if (p.y - CELL / 2 - this.terrain.ground(p.x, p.y + 0.6, p.z) > PILE) bad ??= under ? 'Ô này có móng rồi' : 'Sâu quá, cọc móng chỉ dài 6 m';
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
      else if (lacking(this.m, two)) alone = `${lacking(this.m, two)} cho bên kia`;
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
    if (bad?.startsWith('Thiếu')) offer(this.m, this.tip, def.cost);
    if (other) this.tip.keys.push(['Y', this.paired(kind) ? 'Chỉ một bên' : 'Cả hai bên']);
    if (alone) {
      this.tip.warn = alone;
      if (alone.startsWith('Thiếu')) offer(this.m, this.tip, times(def.cost, 2));
    }
    const ends = con ? hooked(con, kind) : [];
    if (ends.length) this.tip.lines.push(kind === 'seat' || kind === 'autopilot' ? `Tự nối dây tới ${ends.length} món` : 'Tự nối dây với ghế lái');
    if (dive) this.tip.lines.push('Gắn xuống đáy, chìm dưới nước');
    if (hit.t === 'part' && hit.face === 3 && kind === 'foundation') this.tip.lines.push('Chống từ dưới lên');
    this.tellStrength(this.tip, s, kind === 'foundation' ? Infinity : WALKER);
    if (c && !this.tip.warn) this.tip.warn = adrift(this.terrain, hit.t === 'part' ? hit.con : undefined, kind, [c], (q) => v3(p.x, p.y + (q.y - c.y) * CELL, p.z));
    if (hit.t === 'ground') this.tip.keys.push(['Lăn chuột', 'Nâng, hạ']);
  }
  /** How far along the look a place is when the reticle is close to it, or nothing. */
  private by(at: Vec): number | null {
    const to = sub(at, this.eye.pos);
    const far = dot(to, this.eye.dir);
    return far > 0 && dist(at, this.me) < BUILD_REACH && len(sub(to, scale(this.eye.dir, far))) < DRAWS ? far : null;
  }
  /** The place on a bank the coach points at. A touch above it the look ends out of reach, and the stone would come down at the feet, beside the first one. */
  private footed(kind: PartKind): Extract<Hit, { t: 'ground' }> | null {
    const hit = kind === (this.foot?.part ?? 'foundation') ? this.asked() : null;
    const p = hit && gridCentre(Math.floor(hit.at.x / CELL), Math.round(hit.at.y / CELL) - (kind === 'foundation' ? 1 : 0), Math.floor(hit.at.z / CELL));
    return p && !this.away(p) && !taken(this.m, this.view.nodes, p) ? hit : null;
  }
  /** The place that is asked for, when the reticle is close to it and the hands hold what belongs there: the drawing of that name, or a foundation. A turn of the wheel only takes a drawing off it that would do elsewhere, too. */
  private asked(plan?: string): Extract<Hit, { t: 'ground' }> | null {
    const { foot: at } = this;
    const d = at && (!this.lift || at.exact || at.wet) && plan === (at.plan && PRESETS[at.plan].name) ? this.by(at) : null;
    return at && d !== null ? { t: 'ground', d, at, water: at.y < 1 } : null;
  }
  /** The corner the coach points at, when the reticle is close to it. */
  private led(kind: PartKind): Extract<Hit, { t: 'part' }> | null {
    const { lead, m } = this;
    const con = lead && m.cons.get(lead.con);
    const part = con?.byId.get(lead!.on);
    if (!part || !isPlank([{ kind }]) || partDef(kind).cat !== 'frame' || kind === 'foundation') return null;
    const d = this.by(lead!.from);
    return d === null ? null : { t: 'part', con: con!, part, face: lead!.face, at: lead!.from, d };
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
    if (key !== this.joints.key) this.joints = { key, s: strengthOf(this.terrain, c, this.m.cons.values(), cmd.on, cmd.kind, cells) };
    return this.joints.s;
  }
  private weak = new Slowly<Cell | null>();
  private spotFor(c: ConView, on: Part): Vec | null {
    // What the coach asks for first is a way across for beans.
    const cart = !this.m.town?.orders.some((o) => o.id === 'bridge');
    const at = this.weak.ask(`${c.id}:${c.rev}:${on.y}:${this.m.cons.size}:${cart}`, () => pierSpot(this.terrain, c, this.m.cons.values(), on, cart ? 'cart' : 'bean', (p) => (belly(this.terrain, c, p)?.air ?? 99) < PILE));
    const body = c.bodies.get(on.g);
    return at && body ? add(body.p, rotate(body.q, v3(at.x * CELL, (at.y + 0.5) * CELL, at.z * CELL))) : null;
  }
  /** The bright cell draws a pier over from the cells around it: rough aim is enough. */
  private drawn(c: ConView, on: Part): Part {
    this.spotFor(c, on);
    const at = this.weak.value;
    return (at && Math.abs(at.x - on.x) < 2 && Math.abs(at.z - on.z) < 2 && c.cells.get(at.x, at.y, at.z)) || on;
  }
  /** Says who can walk or drive there. `upTo`: stay quiet above this many kilos. */
  private tellStrength(tip: Tip, s: Strength | null, upTo: number): void {
    if (!s || tip.bad || s.kg > upTo) return;
    const at = this.spot && this.start?.p;
    const there = !!at && Math.hypot(at.x - this.spot!.x, at.z - this.spot!.z) < CELL / 2;
    const how = at ? (there ? 'Đúng chỗ rồi, đặt xong chống thêm móng nữa.' : 'Dời tới ô sáng thì vững hơn.') : `${this.pull ? 'Cứ đặt, rồi cầm' : 'Cầm'} móng đá ngắm vào sàn: ô sáng là chỗ cần chống từ dưới lên.`;
    if (s.kg <= 0) tip.warn = `Tự nặng quá, đứng lên là gãy. ${how}`;
    else if (s.kg < WALKER) tip.warn = `Chỉ chịu thêm ${Math.floor(s.kg)} kg, đậu ôm thùng nặng ${WALKER} kg. ${how}`;
    else {
      const { over } = s;
      const cart = this.m.town?.orders.some((o) => o.id === 'cart');
      const rolls = over !== undefined && (over < Infinity || cart);
      // While the cart is what it is for, only that counts: where it gets over everybody does.
      if (!rolls || !cart) tip.lines.push(s.kg > 999 ? 'Rất vững' : `Chịu thêm ${Math.floor(s.kg)} kg mỗi chỗ, đậu ôm thùng đi được`);
      if (!rolls) return;
      if (over < FIRM) tip.lines.push('Xe thồ đầy hàng qua được');
      else if (over < 1) tip.warn = 'Xe thồ đầy hàng qua thì sát sức chịu, xóc là rụng. Chống thêm vào ô sáng.';
      else if (over < Infinity) tip.warn = 'Xe thồ đầy hàng thì chưa qua được, chống thêm vào ô sáng.';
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
    const end = this.lead && !u.stand && u.moved ? rotate(qConj(u.grid), scale(sub(this.lead.to, u.p), 1 / CELL)) : null;
    if (end && Math.max(Math.abs(end.x - to.x), Math.abs(end.z - to.z)) <= DRAWS_END && Math.abs(end.y - to.y) < 0.5) Object.assign(to, { x: Math.round(end.x), z: Math.round(end.z) });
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
      if (kind === 'foundation' && p.y - CELL / 2 - floor > PILE) return 'Sâu quá, cọc móng chỉ dài 6 m';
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
    // A row that ends at something else that is built has arrived.
    const met = laid.length > 0 && !unpaid.length && row.why === BUMPS;
    this.frame = { p: mid, q: u.grid, h: v3(size[0] / 2, size[1] / 2, size[2] / 2), look: !laid.length ? 'bad' : (stopped.length && !met) || (s && s.kg < WALKER) ? 'warn' : 'ok' };
    const n = laid.length * sides;
    const metres = size.filter((v) => v > CELL).map((v) => v.toLocaleString('vi-VN'));
    this.tip = { title: cells.length * sides > 1 ? `${def.name} × ${n}` : def.name, lines: metres.length ? [`${metres.length > 1 ? 'Cỡ' : 'Dài'} ${metres.join(' × ')} m`] : [], bad: n ? undefined : row.why, keys: [['Thả chuột', n > 1 ? `Đặt ${n} khối` : 'Đặt'], ['Chuột phải', 'Thôi'], ['R', u.stand ? 'Trải ngang' : 'Dựng đứng']] };
    if (unpaid.length) {
      const cost = times(def.cost, row.laid.length * sides);
      const lacks = lacking(m, cost) ?? '';
      if (s && s.kg < WALKER) this.tellStrength(this.tip, s, WALKER);
      // What breaks under the first step matters more than how much longer it could be.
      if (this.tip.warn) this.tip.lines.push(lacks);
      else this.tip[n ? 'warn' : 'bad'] = lacks;
      offer(m, this.tip, cost);
    } else {
      // Some blocks in the way of something else do not change what the others can carry.
      if (n && row.why && !met) this.tip.lines.push(`${row.stopped.length} khối bỏ qua: ${row.why.toLowerCase()}`);
      if (met) this.tip.lines.push('Chạm tới khối bên kia rồi');
      this.tellStrength(this.tip, s, cells.length > 1 ? Infinity : WALKER);
    }
    if (n && !this.tip.warn && (this.tip.warn = adrift(this.terrain, con, kind, laid.map((c) => ({ x: cmd.x + c.x, y: cmd.y + c.y, z: cmd.z + c.z })), (q) => world({ x: q.x - cmd.x, y: q.y - cmd.y, z: q.z - cmd.z })))) this.frame.look = 'warn';
    if (!n) return;
    this.cmd = cells.length === 1 ? cmd : { ...cmd, c: 'row', to: { x: cmd.x + to.x, y: cmd.y + to.y, z: cmd.z + to.z } };
  }
  /** The button came up: everything shown is built at once. */
  letGo(): void {
    this.pull = null;
    if (this.cmd?.c === 'place' || this.cmd?.c === 'row') this.send(this.cmd);
  }

  private aimBrush(what: Smear): void {
    this.hit = beside(this.m, this.eye, this.me, this.hit, true) ?? this.hit;
    const t = this.target();
    this.view.machines.highlight = t ? { c: t.con.id, p: t.part.id } : null;
    this.say(brushing(this.m, this.hit, what, this.paint));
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
      if (this.winding) this.arc = flight(m, this.terrain, v3(this.me.x, this.me.y + 1, this.me.z), this.own, this.eye.yaw, this.eye.pitch, 'friend', strong(m));
      if (hit?.t === 'part' && hit.part.kind === 'seat') {
        this.tip.keys[0] = ['E', 'Đặt vào ghế'];
        this.cmd = { c: 'use', con: hit.con.id, part: hit.part.id };
      }
      return;
    }
    view.machines.highlight = hit?.t === 'part' ? { c: hit.con.id, p: hit.part.id } : null;
    if (carry) {
      const it = m.items.get(carry);
      if (it && isKite(it.kind)) {
        const b = bearing(m, you, this.eye);
        this.mark = b.at ?? null;
        return this.say(b);
      }
      const fish = it && !this.winding ? bringing(m, this.me, this.eye.yaw, hit, it) : null;
      if (fish) {
        fish.tip?.keys.push(THROW);
        this.mark = fish.at ?? null;
        return this.say(fish);
      }
      const name = it?.load ? `Thùng ${MATS[it.load.mat].name.toLowerCase()}` : it ? cargoDef(it.kind as CargoKind).name : 'Hàng';
      this.tip = { title: name, lines: [], keys: [['E', 'Đặt xuống'], THROW] };
      if (hit?.t === 'part' && hit.part.kind === 'icebox') {
        if (!this.toHold(hit.con, hit.part, name, 0)) {
          this.tip = { title: 'Thùng giữ nhiệt', lines: [], keys: [], bad: 'Thùng nào cũng có hàng rồi' };
          this.cmd = null;
        }
        // A clamp that holds something, or is on a wire, is only in the way.
      } else if (it && !this.winding && hit?.t === 'part' && hit.part.kind === 'clamp' && this.toHold(hit.con, hit.part, name, sizeOf(it))) {
        return;
      } else if (it?.load && hit?.t === 'part' && hit.part.kind === 'stall') {
        this.tip = { title: 'Quầy hàng', lines: [`${name}, ${it.load.n} phần`], keys: [['E', 'Xếp lên quầy']] };
        this.cmd = { c: 'use', con: hit.con.id, part: hit.part.id };
      } else {
        this.cmd = { c: 'drop' };
        if (!it) return;
        if (this.winding) {
          // The label stays, or the button under a thumb would be made anew.
          this.tip.keys[0] = ['E', this.setLabel];
          this.arc = flight(m, this.terrain, it.track.p, this.own, this.eye.yaw, this.eye.pitch, it, strong(m));
          return;
        }
        this.land = landing(m, this.terrain, view.nodes, this.me, this.eye.yaw, hit, it);
        if (spoils(it.kind) && lostAt(this.terrain, this.me, this.land) && boxBy(m, this.me)) {
          // The key came a step too early for the box, or one too late.
          this.tip = { title: name, lines: ['Lại gần thùng giữ nhiệt rồi bấm E để cất vào'], keys: [THROW] };
          this.cmd = this.land = null;
          return;
        }
        if (!this.land) return;
        this.cmd = { c: 'drop', at: this.land.at, yaw: this.land.yaw };
        if (hit?.t === 'part' && !hit.con.anchored && this.land.yaw === undefined && this.land.r < 0.25) {
          // No room on the floor of the machine: one of its boxes or clamps will do.
          if (this.toHold(hit.con, hit.part, name, sizeOf(it))) return void (this.land = null);
          this.tip.lines.push(dist(hit.at, this.me) > 2.6 ? 'Lại gần hơn để xếp lên xe' : roomElsewhere(m, hit, it) ? 'Phía này hết chỗ, sang phía còn trống' : 'Máy này không còn chỗ trống');
        }
        if (this.land.yaw !== undefined && hit?.t === 'part' && spoils(it.kind) && emptyBoxes(m, hit.con).length) this.tip.lines.push('Nằm ngoài thì mau hỏng, lại gần thùng giữ nhiệt để cất vào');
        this.setLabel = this.land.home ? 'Giao hàng' : this.land.yaw !== undefined ? 'Xếp lên xe' : 'Đặt xuống';
        this.tip.keys[0] = ['E', this.setLabel];
        if (!isCritter(it.kind) && !isFish(it.kind) && it.kind !== 'star' && it.kind !== 'snow') this.ghosts.push({ model: `c_${it.kind}`, p: this.land.at, q: this.land.q, ok: true, paint: it.load ? lookOf(it.load.mat)[1] : 0 });
      }
      return;
    }
    if (!hit) return;
    this.say(hit.t === 'part' ? aboutMachine(m, hit.con, hit.part, this.stressOn) : aboutThing(m, this.terrain, this.eye, hit));
    const knot = knotOn(m, hit);
    if (!knot || !this.tip) return;
    this.tip.keys.push(['Chuột phải', knot.word]);
    this.knot = knot.cmd;
  }
  private say({ tip, cmd }: Say): void {
    this.tip = tip;
    this.cmd = cmd;
    if (cmd?.c === 'kite') this.view.kites.aim = cmd.kind;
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
      return this.putAway(now);
    }
    if (this.cmd.c !== 'place' || held || !this.start) return;
    this.pull = { ...this.start, cmd: this.cmd, stand: false, eye: { ...this.eye.pos }, dir: { ...this.eye.dir }, moved: false };
  }
  /** Right button. Returns true when it only cancelled something. */
  clickRight(): boolean {
    const loose = this.rope?.loose ?? this.knot;
    if (loose) {
      this.send(loose);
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
  /** The vehicle somebody works on or looks at. */
  bench(): ConView | null {
    const free = (c: ConView): boolean => !c.anchored && isMachine(c.parts);
    if (this.tool.t === 'part' || this.tool.t === 'wire') return this.nearestMachine(5, (c) => free(c) && !c.live);
    const c = this.tool.t === 'none' ? this.target()?.con : undefined;
    return c && free(c) ? c : null;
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
