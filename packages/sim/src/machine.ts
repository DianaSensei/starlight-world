import type RAPIER from '@dimforge/rapier3d-compat';
import { floatHull, lieAtAnchor, PUSHES, trim, type Anchor } from './afloat';
import type { Jet } from './air';
import { Bells, type Toll } from './bell';
import { COATS } from './coat';
import { FlightComputer } from './flight';
import { cellKey, CELL, DIRS, opposite, type Dir } from './grid';
import { add, addScaled, clamp, cross, dot, len, norm, qConj, qMul, rotate, scale, sub, v3, type Quat, type Vec } from './math';
import { CellMap, hasFoundation, jointChild, localCentre, localRot, wheelMount, type Construct, type Part, type Pose } from './construct';
import { Rigging } from './sail';
import { isJoint, isWheel, kgOf, partDef, volOf, WHEEL_HALF_WIDTH, WHEEL_RADIUS } from './parts';
import { slabs } from './slab';
import { reeling } from './tackle';
import { onGrid, SLOW_CLOCK, turbineWatts, wind } from './terrain';
import { airTemp, daylight, type Climate } from './weather';

type Rapier = typeof RAPIER;
type World = RAPIER.World;
export type Body = RAPIER.RigidBody;
const G = 9.81;
const FULL = 0xffff;
/** Collision groups: membership in the high half, filter in the low half. */
/** Goods in someone's hands pass through beans: nobody can be pushed, or lifted, by what they carry. */
export const GROUPS = { solid: (0x0001 << 16) | FULL, bean: (0x0004 << 16) | FULL, climb: (0x0004 << 16) | (FULL & ~0x0004), held: (0x0008 << 16) | (FULL & ~0x0004), item: (0x0020 << 16) | FULL, slab: (0x0010 << 16) | 0x0020, tile: (0x0001 << 16) | (FULL & ~0x0020), deck: (0x0020 << 16) | (FULL & ~0x0020), look: (FULL << 16) | (FULL & ~0x0010), ghost: 0 } as const;

/** Parts give no hold to the old turtle: nothing stops it, so it would tear boats off their moorings or turn them over. It shoves them aside by itself. */
export const ELDER_BIT = 0x0100;
const HOLDS = ((FULL << 16) | (FULL & ~ELDER_BIT)) >>> 0;

/** What a driver (person or autopilot) asks of a machine, each -1..1. */
export interface Controls {
  fwd: number;
  turn: number;
  act: number;
  down: number;
  /** What a machine on wheels adds by itself to stay on a deck (`keep.ts`). */
  keep?: number;
}
/** How far wheels turn at most, rad. */
export const LOCK = 0.42;
/** So hard a bend may push whoever drives to the side, m/s². */
const SWAY = 4;
/** Close to an edge a tap on a key counts that much, and the machine steers with it. */
const KEYS = 0.6;
/** Rolling faster than this it steers like a vehicle on the move, also for whoever has let go of the pedal; slower it turns on the spot, m/s. */
export const ROLLS = 1.5;
export const NO_CONTROLS: Controls = { fwd: 0, turn: 0, act: 0, down: 0 };

/** What a machine needs to know about the world around it. */
export interface MachineEnv {
  R: Rapier;
  world: World;
  time: number;
  hour: number;
  sky: Climate;
  /** Slabs that stand in for whole floors where goods and wheels are concerned, by collider handle. */
  slabs: Map<number, Machine>;
  /** Air thrown back by fans and rockets, this step. */
  jets: readonly Jet[];
  /** Ground or water surface under a point. */
  surface(x: number, y: number, z: number): number;
  driver(constructId: number, partId: number): Controls | null;
  /** Live beacons by channel. */
  beacon(channel: number, from: Vec): Vec | null;
  radio(channel: number): boolean;
  /** Pressing weight on a part, kg. */
  weightOn(constructId: number, partId: number): number;
  emit(e: MachineEvent): void;
  /** Goods held by clamps or boxes of a construct. */
  cargo(constructId: number): Body[];
  /** Way from an empty clamp under a machine to the goods it could take from there. */
  below(m: Machine): Vec | undefined;
  /** Temperature inside an icebox, or undefined. */
  boxTemp(constructId: number, partId: number): number | undefined;
}
export type MachineEvent =
  | Toll
  | { t: 'horn'; c: number; p: number; note: number; at: Vec }
  | { t: 'firework'; c: number; p: number; paint: number; at: Vec; dir: Vec }
  | { t: 'rocket'; c: number; p: number; at: Vec };

export interface JointRef {
  part: Part;
  joint: RAPIER.ImpulseJoint;
  a: Body;
  b: Body;
  /** Axis in construct space. */
  axis: Vec;
  /** Smoothed command. */
  s: number;
  /** Wheels: frame at rest, wanted and present steering angle. */
  frame?: Quat;
  steer: number;
  /** Low gear and a brake. */
  geared: boolean;
}

const CRUSH: Partial<Record<Part['kind'], number>> = {
  foundation: 9e5, iron: 1.6e5, brick: 6e4, wood: 4e4, wedge: 4e4, bamboo: 2e4, glass: 5e3, wheel: 1.1e5, motor: 1.1e5, float: 5e4, pad: 1e5, ice: 2.5e4, clamp: 6e4,
};
export const crushForce = (p: Part): number => CRUSH[p.kind] ?? 3e4;

/** One construct compiled into physics bodies, joints and circuits. */
export class Machine {
  readonly bodies = new Map<number, Body>();
  readonly mass = new Map<number, number>();
  readonly partOf = new Map<number, Part>();
  private readonly handleOf = new Map<Part, number>();
  /** Slabs of each rigid group. */
  private readonly covers = new Map<number, RAPIER.Collider[]>();
  readonly byId = new Map<number, Part>();
  readonly joints: JointRef[] = [];
  readonly cells: CellMap;
  /** Signal each logic part sends this step. */
  readonly signal = new Map<number, number>();
  /** Effort of each working part, -1..1 (for the picture, sound and power). */
  readonly effort = new Map<number, number>();
  readonly anchored: boolean;
  /** Share of the electric demand that is met, 0..1. */
  served = 1;
  demand = 0;
  supply = 0;
  stored = 0;
  /** What something outside of it draws from it, W: the lighthouse. */
  tap = 0;
  capacity = 0;
  totalMass = 0;
  /** Kept when the machine is compiled again in mid-air. */
  flight = new FlightComputer();
  private readonly inputs = new Map<number, { from: Part; s: number }[]>();
  private readonly memo = new Map<number, number[]>();
  private readonly last = new Map<number, number>();
  private readonly burn = new Map<number, number>();
  private readonly thrusters: Part[] = [];
  readonly lifters: Part[] = [];
  /** Parts that stir the air around them. */
  readonly vents: Part[] = [];
  private readonly rigging = new Rigging();
  readonly bells = new Bells();
  /** Until then its brakes are off and its anchor is up, because somebody or something tows it. */
  towed = 0;
  private anchor: Anchor | null = null;
  private readonly boxes: { part: Part; vol: number }[] = [];
  private readonly controls = new Map<number, Controls>();
  /** Steering angle wanted by each driven wheel, radians. */
  private readonly aim = new Map<number, number>();
  /**
   * Light wheels under a heavy frame chatter and lose their grip in the solver, so on a vehicle some of the weight of the frame
   * is counted with its wheels. The whole weighs the same, and the wheels are as easy to spin as before.
   */
  private readonly wheelKg: number = 0;
  private readonly lighter: number = 1;
  seatForward: Vec = v3(0, 0, 1);
  /** When it was put together, s. What its parts are cannot be felt before the step after that. */
  readonly born: number;

  constructor(
    readonly env: MachineEnv,
    readonly con: Construct,
  ) {
    this.born = env.time;
    const { R, world } = env;
    this.anchored = hasFoundation(con);
    this.cells = new CellMap(con.parts);
    const groups = new Map<number, Part[]>();
    for (const p of con.parts) {
      this.byId.set(p.id, p);
      (groups.get(p.g) ?? groups.set(p.g, []).get(p.g)!).push(p);
    }
    const wheels = con.parts.filter((p) => isWheel(p.kind));
    if (wheels.length && wheels.length < con.parts.length && !this.anchored) {
      const kg = (l: readonly Part[]): number => l.reduce((n, p) => n + kgOf(p), 0);
      const [all, own] = [kg(con.parts), kg(wheels)];
      this.wheelKg = Math.max(own / wheels.length, all / (8 + wheels.length));
      this.lighter = (all - this.wheelKg * wheels.length) / (all - own);
    }
    for (const [g, parts] of groups) {
      const still = !con.live || parts.some((p) => p.kind === 'foundation');
      const pose: Pose = (con.live && con.poses?.[g]) || { p: con.pos, q: con.rot };
      const desc = still ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic().setLinearDamping(0.03).setAngularDamping(isWheel(parts[0].kind) ? 0.1 : 0.25);
      if (!still) desc.setCcdEnabled(parts.length < 3);
      if (!still && this.wheelKg) desc.setAdditionalSolverIterations(4);
      const body = world.createRigidBody(desc.setTranslation(pose.p.x, pose.p.y, pose.p.z).setRotation(pose.q));
      let m = 0;
      for (const p of parts) {
        const c = this.collider(p);
        const h = world.createCollider(c, body).handle;
        this.partOf.set(h, p);
        this.handleOf.set(p, h);
        m += kgOf(p);
      }
      this.bodies.set(g, body);
      this.cover(g, parts);
      this.mass.set(g, m);
      this.totalMass += m;
    }
    for (const p of con.parts) this.link(p);
    for (const w of con.wires) {
      const a = this.byId.get(w.a);
      const b = this.byId.get(w.b);
      if (a && b) (this.inputs.get(b.id) ?? this.inputs.set(b.id, []).get(b.id)!).push({ from: a, s: w.s });
    }
    for (const p of con.parts) {
      const d = partDef(p.kind);
      if (p.kind === 'fan' || p.kind === 'prop' || p.kind === 'rocket') this.thrusters.push(p);
      if (p.kind === 'balloon' || p.kind === 'hydro') this.lifters.push(p);
      if (p.kind === 'sail' || p.kind === 'rudder') this.rigging.parts.push(p);
      if (p.kind === 'bell') this.bells.parts.push(p);
      if (p.kind === 'fan' || p.kind === 'rocket' || p.kind === 'heater' || p.kind === 'generator') this.vents.push(p);
      if (d.vol > 0) this.boxes.push({ part: p, vol: volOf(p) });
      if (d.store) {
        this.capacity += d.store;
        this.stored += p.wh ?? 0;
      }
      if (p.kind === 'seat' || p.kind === 'autopilot') this.seatForward = rotate(localRot(p), { x: 0, y: 0, z: 1 });
    }
  }

  private collider(p: Part): RAPIER.ColliderDesc {
    const { R } = this.env;
    const d = partDef(p.kind);
    const c = localCentre(p);
    const h = CELL / 2;
    let desc: RAPIER.ColliderDesc;
    if (isWheel(p.kind)) desc = R.ColliderDesc.roundCylinder(WHEEL_HALF_WIDTH - 0.05, WHEEL_RADIUS - 0.05, 0.05);
    else if (p.kind === 'wedge')
      desc = R.ColliderDesc.convexHull(new Float32Array([-h, -h, -h, h, -h, -h, -h, -h, h, h, -h, h, -h, h, -h, h, h, -h])) ?? R.ColliderDesc.cuboid(h, h, h);
    else if (p.kind === 'lamp') desc = R.ColliderDesc.ball(0.2);
    else desc = R.ColliderDesc.cuboid(h, h, h);
    const skin = this.skin(p);
    desc
      .setTranslation(c.x, c.y, c.z)
      .setRotation(localRot(p))
      .setMass(isWheel(p.kind) && this.wheelKg ? this.wheelKg : kgOf(p) * this.lighter)
      .setFriction(skin.friction)
      .setFrictionCombineRule(skin.rule)
      .setRestitution(d.bounce ?? 0.02)
      .setCollisionGroups(GROUPS.solid)
      .setSolverGroups(HOLDS)
      .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(8);
    if (isWheel(p.kind) && this.wheelKg) {
      const [m, r, h] = [this.wheelKg, WHEEL_RADIUS, WHEEL_HALF_WIDTH * 2];
      const side = (m * (3 * r * r + h * h)) / 12;
      desc.setMassProperties(m, v3(), { x: side, y: (d.kg * r * r) / 2, z: side }, { x: 0, y: 0, z: 0, w: 1 });
    }
    if (d.bounce) desc.setRestitutionCombineRule(R.CoefficientCombineRule.Max);
    return desc;
  }
  /** How slippery a part is, with whatever is smeared on it. */
  private skin(p: Part): { friction: number; rule: RAPIER.CoefficientCombineRule } {
    const { Min, Max, Average } = this.env.R.CoefficientCombineRule;
    return { friction: p.coat ? COATS[p.coat].friction : partDef(p.kind).friction ?? 0.6, rule: p.coat === 'glue' ? Max : p.coat === 'soap' || p.kind === 'ice' ? Min : Average };
  }
  /** Takes up a new coat without building the machine again. */
  resurface(p: Part): void {
    const skin = this.skin(p);
    const c = this.env.world.getCollider(this.handleOf.get(p) ?? -1);
    c?.setFriction(skin.friction);
    c?.setFrictionCombineRule(skin.rule);
    this.cover(p.g, this.con.parts.filter((q) => q.g === p.g));
  }
  /** Goods and wheels touch one slab instead of many neighbouring flat blocks. */
  private cover(g: number, parts: readonly Part[]): void {
    const { R, world, slabs: all } = this.env;
    this.uncover(g);
    const list: RAPIER.Collider[] = [];
    const under = new Set<Part>();
    for (const s of slabs(parts, (p) => !!this.cells.next(p, 2), (p) => `${this.skin(p).friction},${this.skin(p).rule}`)) {
      const skin = this.skin(s.part);
      const desc = R.ColliderDesc.cuboid(((s.x1 - s.x0 + 1) * CELL) / 2, CELL / 2, ((s.z1 - s.z0 + 1) * CELL) / 2)
        .setTranslation(((s.x0 + s.x1) / 2) * CELL, s.y * CELL, ((s.z0 + s.z1) / 2) * CELL)
        .setMass(0)
        .setFriction(skin.friction)
        .setFrictionCombineRule(skin.rule)
        .setCollisionGroups(GROUPS.slab)
        .setSolverGroups(HOLDS)
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(8);
      const c = world.createCollider(desc, this.bodies.get(g)!);
      all.set(c.handle, this);
      list.push(c);
      for (let x = s.x0; x <= s.x1; x++) for (let z = s.z0; z <= s.z1; z++) under.add(this.cells.get(x, s.y, z)!);
    }
    // Whatever moves meets a floor through its slabs: wheels on single blocks bounce and lose a third of their speed.
    const [open, laid] = this.bodies.get(g)!.isDynamic() ? [GROUPS.item, GROUPS.deck] : [GROUPS.solid, GROUPS.tile];
    for (const p of parts) world.getCollider(this.handleOf.get(p)!).setCollisionGroups(under.has(p) ? laid : open);
    this.covers.set(g, list);
  }
  private uncover(g: number): void {
    for (const c of this.covers.get(g) ?? []) {
      this.env.slabs.delete(c.handle);
      this.env.world.removeCollider(c, false);
    }
    this.covers.delete(g);
  }
  /** Collider of the block that carries something resting on one of its slabs. */
  under(slab: number, at: Vec): number | undefined {
    const c = this.env.world.getCollider(slab);
    const body = c?.parent();
    if (!c || !body) return undefined;
    const inv = qConj(body.rotation());
    const l = rotate(inv, sub(at, body.translation()));
    const mid = rotate(inv, sub(c.translation(), body.translation()));
    const half = c.halfExtents()!;
    const cell = (v: number, m: number, h: number): number => Math.round(clamp(v, m - h + CELL / 2, m + h - CELL / 2) / CELL);
    const p = this.cells.get(cell(l.x, mid.x, half.x), Math.round(mid.y / CELL), cell(l.z, mid.z, half.z));
    return p && this.handleOf.get(p);
  }

  private link(p: Part): void {
    const { R, world } = this.env;
    if (!this.con.live) return;
    let other: Part | undefined;
    if (isWheel(p.kind)) other = wheelMount(p, this.cells);
    else if (isJoint(p.kind)) other = jointChild(p, this.cells);
    if (!other) return;
    // Body a carries the machine side, body b the part that moves.
    const a = this.bodies.get(isWheel(p.kind) ? other.g : p.g)!;
    const b = this.bodies.get(isWheel(p.kind) ? p.g : other.g)!;
    if (a === b) return;
    const n = DIRS[p.dir];
    let anchor = localCentre(p);
    let axis: Vec = n;
    let data: RAPIER.JointData;
    if (p.kind === 'piston') data = R.JointData.prismatic(anchor, anchor, n);
    else {
      if (p.kind === 'hinge') {
        // The pin sits on the edge between the two cells, along the part's own X.
        axis = rotate(localRot(p), { x: 1, y: 0, z: 0 });
        anchor = addScaled(anchor, n, CELL / 2);
      }
      data = R.JointData.revolute(anchor, anchor, axis);
    }
    const joint = world.createImpulseJoint(data, a, b, true);
    joint.setContactsEnabled(false);
    const unit = joint as RAPIER.RevoluteImpulseJoint;
    unit.configureMotorModel(R.MotorModel.ForceBased);
    if (p.kind === 'piston') unit.setLimits(0, 1);
    // A driver swings a crane by the keys A and D: that needs a low gear and a brake, not a sling's speed.
    const geared = p.kind === 'rotor' && p.cfg !== 2 && this.con.wires.some((w) => w.b === p.id && this.con.parts.some((q) => q.id === w.a && q.kind === 'seat'));
    this.joints.push({ part: p, joint, a, b, axis, s: 0, steer: 0, geared, frame: p.kind === 'motor' ? joint.frameX1() : undefined });
  }

  handle(p: Part): number | undefined {
    return this.handleOf.get(p);
  }
  bodyOf(p: Part): Body {
    return this.bodies.get(p.g)!;
  }
  posOf(p: Part): Vec {
    const b = this.bodyOf(p);
    return add(b.translation(), rotate(b.rotation(), localCentre(p)));
  }
  dirOf(p: Part, v: Vec): Vec {
    return rotate(this.bodyOf(p).rotation(), v);
  }
  rotOf(p: Part): Quat {
    return qMul(this.bodyOf(p).rotation(), localRot(p));
  }
  /** The heaviest free group; the one that stands for the whole machine. */
  mainGroup(): number {
    let best = this.con.parts[0]?.g ?? 1;
    let m = -1;
    for (const [g, k] of this.mass) if (k > m) {
      m = k;
      best = g;
    }
    return best;
  }
  savePoses(): void {
    const out: Record<number, Pose> = {};
    for (const [g, b] of this.bodies) out[g] = { p: b.translation(), q: b.rotation() };
    this.con.poses = out;
  }
  dispose(): void {
    for (const g of [...this.covers.keys()]) this.uncover(g);
    for (const b of this.bodies.values()) this.env.world.removeRigidBody(b);
    this.bodies.clear();
    this.joints.length = 0;
  }

  /** What the driver and the wires ask of a part. */
  helm(p: Part): { v: number; wired: boolean } {
    return this.read(p, false);
  }
  /** Sum of the wired inputs of a part, and whether it has any wire at all. */
  private read(p: Part, plain: boolean): { v: number; wired: boolean } {
    const list = this.inputs.get(p.id);
    if (!list) return { v: 0, wired: false };
    let v = 0;
    for (const { from, s } of list) {
      const c = this.controls.get(from.id);
      let x: number;
      if (c && !plain) x = this.steer(p, c);
      else if (from.kind === 'autopilot') x = this.signal.get(from.id) ?? 0;
      else if (c) x = c.act;
      else x = this.signal.get(from.id) ?? 0;
      v += x * s;
    }
    return { v: clamp(v, -1, 1), wired: true };
  }

  /** The faster it goes, the less its wheels turn: at full speed the whole lock would throw the driver from one side to the other. */
  private lock(): number {
    const v = this.bodies.get(this.mainGroup())?.linvel();
    return v ? Math.min(1, SWAY / LOCK / Math.max(0.1, v.x * v.x + v.z * v.z)) : 1;
  }
  /** Turns "forward" and "turn" into the push a moving part should give, from where it sits on the machine. */
  private steer(p: Part, c: Controls): number {
    if (isJoint(p.kind) || p.kind === 'winch') return p.cfg === 1 ? c.fwd : p.cfg === 2 ? c.act - c.down : c.turn;
    if (p.kind === 'sail') return c.fwd;
    if (p.kind === 'rudder') return c.turn;
    const motor = p.kind === 'motor';
    if (!motor && p.kind !== 'fan' && p.kind !== 'prop') return c.act;
    const n = DIRS[p.dir];
    // A wheel pushes along (axis x up); a thruster pushes along its own direction.
    const t = motor ? cross(n, { x: 0, y: 1, z: 0 }) : n;
    if (Math.abs(t.y) > 0.5) return c.act - c.down;
    const f = this.seatForward;
    const r = sub(localCentre(p), this.centre());
    const arm = -(r.z * t.x - r.x * t.z);
    const turn = Math.abs(arm) < 0.2 ? 0 : Math.sign(arm);
    if (!motor) return clamp(c.fwd * dot(t, f) + c.turn * turn, -1, 1);
    // Driven wheels also steer: the front ones into the turn, the rear ones out of it.
    const long = dot(r, f);
    const goes = Math.abs(c.fwd) > 0.1;
    if (goes || this.speed > ROLLS) {
      const way = this.lock() * (c.keep ? clamp(c.turn * KEYS + c.keep, -1, 1) : c.turn);
      this.aim.set(p.id, -way * clamp(long / 0.8, -1, 1) * LOCK);
      return goes ? clamp(c.fwd * dot(t, f) + way * turn * 0.15, -1, 1) : 0;
    }
    // Turning on the spot: every wheel lines up with the circle round the middle.
    const side = Math.abs(r.x * f.z - r.z * f.x);
    const onward = Math.sign(turn * dot(t, f) * c.turn);
    this.aim.set(p.id, -c.turn * onward * clamp(Math.atan2(long, side), -1, 1) * Math.min(1, Math.abs(turn)));
    return clamp(c.turn * turn * 0.55, -1, 1);
  }
  private centreCache?: Vec;
  /** Mass centre of the whole machine at rest, in construct space. */
  centre(): Vec {
    if (this.centreCache) return this.centreCache;
    let c = v3();
    let m = 0;
    for (const p of this.con.parts) {
      const k = kgOf(p);
      c = addScaled(c, localCentre(p), k);
      m += k;
    }
    return (this.centreCache = scale(c, 1 / (m || 1)));
  }

  private autopilot(p: Part): Controls {
    const at = this.posOf(p);
    const goal = this.served > 0.05 ? this.env.beacon(p.cfg, at) : null;
    const gate = this.read(p, true);
    this.signal.set(p.id, 0);
    if (!goal || (gate.wired && gate.v <= 0)) return NO_CONTROLS;
    const flies = this.con.parts.some((q) => q.kind === 'gyro');
    const to = sub(goal, at);
    const flat = Math.hypot(to.x, to.z);
    if (flat < 2.2) {
      const low = !flies || at.y - this.env.surface(at.x, at.y, at.z) < 3.2;
      if (low) this.signal.set(p.id, 1);
      return flies ? { fwd: 0, turn: 0, act: 0, down: low ? 0 : 1 } : NO_CONTROLS;
    }
    const f = this.dirOf(p, rotate(localRot(p), { x: 0, y: 0, z: 1 }));
    // Positive angle: the goal is to the right.
    const angle = Math.atan2(f.z * to.x - f.x * to.z, f.x * to.x + f.z * to.z) * -1;
    const v = this.bodyOf(p).linvel();
    const speed = Math.hypot(v.x, v.z);
    const slow = flat < 12 ? clamp(flat / 12 - speed / 14, -0.5, 1) : 1;
    let act = 0;
    let down = 0;
    if (flies) {
      let floor = -1e9;
      const d = norm(v3(to.x, 0, to.z));
      for (const k of [0, 6, 14, 24]) if (k <= flat + 4) floor = Math.max(floor, this.env.surface(at.x + d.x * k, 200, at.z + d.z * k));
      const want = Math.max(floor + 7, goal.y + 4);
      act = at.y < want - 1 ? 1 : 0;
      down = at.y > want + 3 ? 1 : 0;
      if (at.y < want - 5) return { fwd: 0, turn: clamp(angle * 1.4, -1, 1), act, down };
    }
    return { fwd: Math.abs(angle) > 1 ? 0 : slow * Math.cos(angle), turn: clamp(angle * 1.6, -1, 1), act, down };
  }

  private think(dt: number): void {
    const { env, signal } = this;
    this.controls.clear();
    for (const p of this.con.parts) {
      if (p.kind === 'seat') this.controls.set(p.id, env.driver(this.con.id, p.id) ?? NO_CONTROLS);
      else if (p.kind === 'autopilot') this.controls.set(p.id, this.autopilot(p));
    }
    const next: [number, number][] = [];
    for (const p of this.con.parts) {
      let v: number | undefined;
      switch (p.kind) {
        case 'seat':
          v = this.controls.get(p.id)!.act;
          break;
        case 'lever':
          v = p.on ? 1 : 0;
          break;
        case 'plate':
          v = env.weightOn(this.con.id, p.id) >= p.cfg ? 1 : 0;
          break;
        case 'eye':
          v = this.sees(p) ? 1 : 0;
          break;
        case 'altimeter': {
          const at = this.posOf(p);
          v = at.y - env.surface(at.x, at.y, at.z) < p.cfg ? 1 : 0;
          break;
        }
        case 'thermo': {
          const at = this.posOf(p);
          let t = airTemp(at.x, at.y, at.z, env.hour, env.sky);
          for (let d = 0; d < 6; d++) {
            const n = this.cells.next(p, d as Dir);
            if (n?.kind === 'icebox') t = env.boxTemp(this.con.id, n.id) ?? t;
          }
          v = t > p.cfg ? 1 : 0;
          break;
        }
        case 'lightsensor':
          v = daylight(env.hour, env.sky) < 0.12 ? 1 : 0;
          break;
        case 'radio':
          v = env.radio(p.cfg) ? 1 : 0;
          break;
        case 'and': {
          const l = this.inputs.get(p.id);
          v = l && l.every((i) => this.value(i.from) * i.s > 0) ? 1 : 0;
          break;
        }
        case 'or':
          v = this.inputs.get(p.id)?.some((i) => this.value(i.from) * i.s > 0) ? 1 : 0;
          break;
        case 'not':
          v = this.inputs.get(p.id)?.some((i) => this.value(i.from) * i.s > 0) ? 0 : 1;
          break;
        case 'pulse': {
          const r = this.read(p, true);
          v = (!r.wired || r.v > 0) && env.time % p.cfg < p.cfg / 2 ? 1 : 0;
          break;
        }
        case 'timer': {
          const q = this.memo.get(p.id) ?? this.memo.set(p.id, []).get(p.id)!;
          q.push(this.read(p, true).v > 0 ? 1 : 0);
          v = q.length > p.cfg / dt ? q.shift()! : 0;
          break;
        }
        case 'memory': {
          const now = this.read(p, true).v > 0 ? 1 : 0;
          if (now && !this.last.get(p.id)) p.on = !p.on;
          this.last.set(p.id, now);
          v = p.on ? 1 : 0;
          break;
        }
      }
      if (v !== undefined) next.push([p.id, v]);
    }
    for (const [id, v] of next) signal.set(id, v);
  }
  private value(p: Part): number {
    return this.signal.get(p.id) ?? 0;
  }
  /** Channels this machine transmits on right now. */
  sending(): number[] {
    const out: number[] = [];
    for (const p of this.con.parts) if (p.kind === 'radio' && this.read(p, true).v > 0) out.push(p.cfg);
    return out;
  }

  private sees(p: Part): boolean {
    const { R, world } = this.env;
    const d = this.dirOf(p, DIRS[p.dir]);
    const o = addScaled(this.posOf(p), d, CELL / 2 + 0.02);
    const own = this.bodyOf(p);
    return world.castRay(new R.Ray(o, d), p.cfg, true, undefined, GROUPS.look >>> 0, undefined, own) !== null;
  }

  /** Power balance: sunshine and wind first, then fuel, then batteries. */
  private electricity(dt: number): void {
    const { env } = this;
    let quick = 0;
    let slow = this.tap;
    for (const p of this.con.parts) {
      const use = partDef(p.kind).use;
      if (!use) continue;
      const e = Math.abs(this.effort.get(p.id) ?? 0);
      const w = p.kind === 'fan' ? use * Math.pow(e, 1.5) : p.kind === 'hinge' || p.kind === 'piston' ? use * (e ? 0.6 : 0) : p.kind === 'winch' ? use * reeling(this.effort.get(p.id) ?? 0) : use * e;
      if (p.kind === 'heater' || p.kind === 'cooler' || p.kind === 'lamp') slow += w;
      else quick += w;
    }
    let free = 0;
    let fuelMax = 0;
    let cellMax = 0;
    for (const p of this.con.parts) {
      if (p.kind === 'solar') {
        const up = Math.max(0, this.dirOf(p, DIRS[p.dir]).y);
        free += 110 * daylight(env.hour, env.sky) * up;
      } else if (p.kind === 'turbine') {
        const at = this.posOf(p);
        const w = turbineWatts(at, env.time, env.sky);
        this.effort.set(p.id, w / 900);
        free += w;
      } else if (p.kind === 'charger' && this.anchored) {
        const at = this.posOf(p);
        if (onGrid(at.x, at.z)) free += 2000;
      } else if (p.kind === 'generator' && (p.wh ?? 0) > 0) fuelMax += 2500;
      else if (partDef(p.kind).store && (p.wh ?? 0) > 0) cellMax += partDef(p.kind).supply ?? 0;
    }
    const need = quick + slow;
    this.demand = need;
    this.supply = free + fuelMax + cellMax;
    this.served = need <= 0 ? (this.supply > 0 ? 1 : 0) : Math.min(1, this.supply / need);
    const rest = Math.max(0, need * this.served - free);
    const share = need > 0 ? (quick + slow * SLOW_CLOCK) / need : 0;
    const fromFuel = Math.min(rest, fuelMax);
    this.drain(['generator'], (fromFuel * share * dt) / 3600);
    this.drain(['battery', 'saltcell'], ((rest - fromFuel) * share * dt) / 3600);
    const spare = Math.max(0, free - need) + (fuelMax > 0 ? Math.max(0, fuelMax - fromFuel) * 0.5 : 0);
    if (spare > 0) this.charge((spare * SLOW_CLOCK * dt) / 3600, fuelMax > 0 ? free : Infinity, dt);
    this.stored = 0;
    for (const p of this.con.parts) if (p.kind === 'battery' || p.kind === 'saltcell') this.stored += p.wh ?? 0;
  }
  private drain(kinds: Part['kind'][], wh: number): void {
    let left = wh;
    const list = this.con.parts.filter((p) => kinds.includes(p.kind) && (p.wh ?? 0) > 0);
    for (let i = 0; i < list.length && left > 0; i++) {
      const take = Math.min(list[i].wh!, left / (list.length - i));
      list[i].wh! -= take;
      left -= take;
    }
  }
  /** Adds energy to lithium cells. */
  charge(wh: number, _limit = Infinity, _dt = 0): number {
    let used = 0;
    const list = this.con.parts.filter((p) => p.kind === 'battery' && (p.wh ?? 0) < 500);
    for (const p of list) {
      const x = Math.min(500 - (p.wh ?? 0), wh / list.length);
      p.wh = (p.wh ?? 0) + x;
      used += x;
    }
    return used;
  }

  step(dt: number): void {
    if (this.bells.parts.length) for (const e of this.bells.step(this, this.signal, this.effort, this.env.time, this.env.sky, dt)) this.env.emit(e);
    if (!this.con.live) {
      this.think(dt);
      for (const p of this.con.parts) {
        const wired = this.read(p, true);
        // Nothing moves before the machine is let go, but lamps shine and goods are kept cold or hot while loading.
        if (p.kind === 'lamp' || p.kind === 'cooler' || p.kind === 'heater') this.effort.set(p.id, wired.wired ? (wired.v > 0 ? 1 : 0) : 1);
        else if (partDef(p.kind).use) this.effort.set(p.id, 0);
      }
      this.electricity(dt);
      return;
    }
    this.think(dt);
    const { env, effort } = this;
    const gyro = this.con.parts.find((p) => p.kind === 'gyro');
    const pilot = this.con.parts.find((p) => (p.kind === 'seat' || p.kind === 'autopilot') && this.controls.get(p.id) !== undefined);
    const up = gyro ? this.thrusters.filter((p) => p.kind === 'fan' && this.dirOf(p, DIRS[p.dir]).y > 0.35 && DIRS[p.dir].y > 0.5) : [];
    // Efforts wanted this step.
    for (const p of this.con.parts) {
      const d = partDef(p.kind);
      if (!d.use && p.kind !== 'rocket' && p.kind !== 'firework') continue;
      const { v, wired } = this.read(p, false);
      let e = v;
      if (p.kind === 'lamp' || p.kind === 'belt' || p.kind === 'heater' || p.kind === 'cooler' || p.kind === 'drill') e = wired ? Math.max(p.kind === 'belt' ? -1 : 0, v) : 1;
      else if (p.kind === 'clamp') e = wired ? (v > 0 ? 1 : 0) : p.on === false ? 0 : 1;
      else if (p.kind === 'gyro' || p.kind === 'autopilot') e = 1;
      else if (p.kind === 'fan' || p.kind === 'prop') e = wired ? (p.kind === 'prop' ? trim(this.bodyOf(p), this.dirOf(p, DIRS[p.dir]), Math.max(-0.6, v)) : Math.max(0, v)) : 0;
      if (p.kind === 'horn') {
        if (v > 0 && !this.last.get(p.id)) env.emit({ t: 'horn', c: this.con.id, p: p.id, note: p.cfg, at: this.posOf(p) });
        this.last.set(p.id, v > 0 ? 1 : 0);
      }
      if (p.kind === 'firework' && v > 0) this.burst(p);
      if (p.kind === 'rocket') {
        if (v > 0 && !p.used) {
          p.used = true;
          this.burn.set(p.id, 1.5);
          env.emit({ t: 'rocket', c: this.con.id, p: p.id, at: this.posOf(p) });
        }
        const left = this.burn.get(p.id) ?? 0;
        e = left > 0 ? 1 : 0;
        if (left > 0) this.burn.set(p.id, left - dt);
      }
      effort.set(p.id, e);
    }
    if (up.length && pilot && this.served > 0.2) this.flight.fly(this, up, this.asked(), this.bodyOf(up[0]), dt);
    this.electricity(dt);
    this.push(dt);
    this.drive(dt);
    floatHull(this, this.boxes, dt);
    this.anchor = env.time > this.towed && !this.con.parts.some((p) => (PUSHES.has(p.kind) && effort.get(p.id)) || env.driver(this.con.id, p.id)) ? lieAtAnchor(this, this.boxes, this.anchor, dt) : null;
    this.rigging.step(this, effort, env.jets, env.time, env.sky, dt);
  }
  /** A tube of fireworks goes off, once. */
  burst(p: Part): void {
    if (p.used) return;
    p.used = true;
    this.env.emit({ t: 'firework', c: this.con.id, p: p.id, paint: p.paint, at: this.posOf(p), dir: this.dirOf(p, DIRS[p.dir]) });
  }
  asked(): Controls {
    const out = { ...NO_CONTROLS };
    for (const c of this.controls.values()) {
      out.fwd = clamp(out.fwd + c.fwd, -1, 1);
      out.turn = clamp(out.turn + c.turn, -1, 1);
      out.act = Math.max(out.act, c.act);
      out.down = Math.max(out.down, c.down);
    }
    return out;
  }

  /** How hard a vent works right now, 0..1. */
  vent(p: Part): number {
    if (!this.con.live) return 0;
    if (p.kind === 'generator') return (p.wh ?? 0) > 0 ? 1 : 0;
    const e = Math.abs(this.effort.get(p.id) ?? 0);
    return p.kind === 'rocket' ? Math.min(1, e) : e * this.served;
  }

  private push(dt: number): void {
    for (const p of this.thrusters) {
      const e = this.effort.get(p.id) ?? 0;
      if (!e) continue;
      const at = this.posOf(p);
      let n = 0;
      if (p.kind === 'rocket') n = 1400;
      else if (p.kind === 'fan') n = 125 * e * Math.pow(this.served, 2 / 3);
      else if (at.y < 0.15) n = 350 * e * Math.pow(this.served, 2 / 3);
      if (n) this.bodyOf(p).applyImpulseAtPoint(scale(this.dirOf(p, DIRS[p.dir]), n * dt), at, true);
    }
    for (const p of this.lifters) {
      const b = this.bodyOf(p);
      const at = this.posOf(p);
      at.y += 2.4;
      const w = wind(at.x, at.y, at.z, this.env.time, this.env.sky);
      const v = b.linvel();
      const rel = v3(w.x - v.x, -v.y, w.z - v.z);
      const gross = (p.kind === 'hydro' ? 50.5 : 46.4) * G * clamp((95 - at.y) / 25, 0, 1);
      const drag = scale(rel, 1.8 * len(rel));
      b.applyImpulseAtPoint(scale(v3(0, gross + drag.y, 0), dt), at, true);
      // The wind pulls on the rope, so it acts where the balloon is tied.
      b.applyImpulseAtPoint(scale(v3(drag.x, 0, drag.z), dt), { x: at.x, y: at.y - 2.4, z: at.z }, true);
    }
  }

  private drive(dt: number): void {
    for (const j of this.joints) {
      const k = j.part.kind;
      if (k === 'wheel') continue;
      const u = j.joint as RAPIER.RevoluteImpulseJoint;
      const want = this.effort.get(j.part.id) ?? 0;
      const before = j.s;
      const rate = k === 'piston' ? 1.6 * dt : k === 'hinge' ? 2.2 * dt : 8 * dt;
      const power = this.served;
      if (k === 'motor') {
        j.s += clamp(want - j.s, -rate, rate);
        const spin = Math.abs(dot(sub(j.b.angvel(), j.a.angvel()), rotate(j.a.rotation(), j.axis)));
        const tau = want ? Math.min(170, 750 / Math.max(1, spin)) * power * Math.abs(want) : this.env.time < this.towed ? 2 : spin > 1.5 ? 75 : 170;
        const aim = this.aim.get(j.part.id) ?? 0;
        if (j.frame && Math.abs(aim - j.steer) > 1e-3) {
          j.steer += clamp(aim - j.steer, -3 * dt, 3 * dt);
          j.joint.setFrameX1(qMul({ x: 0, y: Math.sin(j.steer / 2), z: 0, w: Math.cos(j.steer / 2) }, j.frame));
        }
        // Hands off means brakes on: stiff enough to stop within a few metres and to park on a slope.
        u.configureMotorVelocity(j.s * 27, want ? 12 : 2000);
        u.setMotorMaxForce(tau);
      } else if (k === 'rotor') {
        j.s += clamp(want - j.s, -rate, rate);
        const spin = Math.abs(dot(sub(j.b.angvel(), j.a.angvel()), rotate(j.a.rotation(), j.axis)));
        u.configureMotorVelocity(j.s * (j.geared ? 0.9 : 7), j.geared ? 8000 : 400);
        u.setMotorMaxForce(want ? Math.min(450, 900 / Math.max(0.5, spin)) * power : j.geared ? 1200 : 120);
      } else if (power > 0.05 || !want) {
        // Hinges and pistons hold their place without power, but only move with it.
        if (power > 0.05) j.s += clamp(want - j.s, -rate, rate);
        if (k === 'hinge') {
          u.configureMotorPosition(j.s * (Math.PI / 2), 5200, 320);
          u.setMotorMaxForce(900);
        } else {
          u.configureMotorPosition(Math.max(0, j.s), 26000, 1400);
          u.setMotorMaxForce(5000);
        }
      }
      if (want || Math.abs(before - j.s) > 1e-4) {
        j.a.wakeUp();
        j.b.wakeUp();
      }
    }
  }

  /** How fast it goes the way its driver looks, below 0 backwards, m/s. */
  get onward(): number {
    const b = this.bodies.get(this.mainGroup());
    return b && b.isDynamic() ? dot(b.linvel(), rotate(b.rotation(), this.seatForward)) : 0;
  }
  get speed(): number {
    const b = this.bodies.get(this.mainGroup());
    return b && b.isDynamic() ? len(b.linvel()) : 0;
  }
  neighbours(p: Part): Part[] {
    const out: Part[] = [];
    for (let d = 0; d < 6; d++) {
      const n = this.cells.next(p, d as Dir);
      if (n) out.push(n);
    }
    return out;
  }
}


export const cellOf = (p: Part): string => cellKey(p.x, p.y, p.z);
export { opposite };
