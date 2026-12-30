import type RAPIER from '@dimforge/rapier3d-compat';
import { cage, cargoDef, isCritter, isKite, type Cargo, type CargoKind } from './cargo';
import { cleanWires, hasFoundation, pieces, regroup, worldCentre, type Construct, type Part } from './construct';
import type { WorldEvent } from './events';
import { jetsOf, type Jet } from './air';
import { layGround } from './ground';
import { keepOn } from './keep';
import { layIce } from './ice';
import { below, belts, clamps, drills, tack } from './handling';
import { crushForce, GROUPS, Machine, type Controls, type MachineEnv, type MachineEvent } from './machine';
import { add, addScaled, clamp, dist, len, makeRng, norm, qConj, qMul, rotate, scale, sub, v3, type Quat, type Vec } from './math';
import { dryOff } from './dive';
import { Elder, shove } from './elder';
import type { Leap } from './jelly';
import type { Sap } from './sap';
import type { Dragon } from './dragon';
import { lavaHeat } from './lava';
import type { Float, Lamp } from './march';
import type { Tug } from './tug';
import type { Pots } from './pots';
import { stepPrance, type Lions } from './lion';
import { stepBody } from './food';
import { burden, free, putDown } from './friends';
import { stepCarry } from './carry';
import { stepHaul } from './haul';
import type { Cast } from './angling';
import { stepSwim, type Fish } from './swim';
import { rig, stepKites, type Kite } from './kite';
import { dropRope, loosen, stepRopes, type Rope } from './rope';
import { struck } from './tolls';
import { upkeep } from './upkeep';
import { spawnPlayer, stepPlayer, type Player } from './players';
import { blowOf, counts, follow, heldPose, measure, newWorn, push, rests, stepBreaks, stepHolds } from './strain';
import type { Stress } from './structure';
import { hourAt, PADS, resourceNodes, SLOW_CLOCK, Terrain, type ResourceNode } from './terrain';
import { airTemp, CALM, climateAt, type Climate, type SkyWish } from './weather';

export const DT = 1 / 60;

export type { WorldEvent } from './events';

interface ItemBody {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  joint?: RAPIER.ImpulseJoint;
  shock: number;
}
export interface BoxState {
  temp: number;
}

/** Nobody kicks a kite around that lies on the grass: feet go through it. */
const groupOf = (k: CargoKind): number => (isKite(k) ? GROUPS.held : GROUPS.item) >>> 0;

/** The shared world: ground, machines, goods and players. Rules about orders and money live in `game.ts`. */
export class World {
  readonly phys: RAPIER.World;
  readonly terrain = new Terrain();
  readonly nodes: ResourceNode[];
  /** The ice of the pond, the ground, and how well things hold on to that now. */
  readonly ice: RAPIER.Collider;
  readonly soil: RAPIER.Collider[];
  traction = 0.9;
  readonly nodeLeft = new Map<number, number>();
  readonly constructs = new Map<number, Construct>();
  readonly machines = new Map<number, Machine>();
  readonly stress = new Map<number, Stress>();
  readonly items = new Map<number, Cargo>();
  readonly players = new Map<number, Player>();
  readonly boxes = new Map<string, BoxState>();
  readonly ropes = new Map<number, Rope>();
  /** Grows whenever players have to hear about the ropes again. */
  ropesAt = 0;
  /** Paper kites, by the number of the goods. */
  readonly kites = new Map<number, Kite>();
  /** Lines that are out for fish, by the number of their rope, how often something about them has changed, and fish that are alive, by the number of the goods. */
  readonly casts = new Map<number, Cast>();
  castsAt = 0;
  readonly fish = new Map<number, Fish>();
  events: WorldEvent[] = [];
  /** Constructs whose parts, wires or running state changed since the last read. */
  readonly dirty = new Set<number>();
  readonly gone = new Set<number>();
  time = 0;
  tick = 0;
  nextId = 1;
  /** How far the paper lanterns have been brought, 0..6. */
  lantern = 0;
  /** Called when a drill or a hand takes material from a node. */
  onMine: (mat: ResourceNode['mat'], n: number) => void = () => {};
  /** A thrown bean came down this many metres away. */
  onToss: (p: Player, by: string, m: number) => void = () => {};
  readonly rng = makeRng(20261223);
  private readonly queue: RAPIER.EventQueue;
  private readonly itemBodies = new Map<number, ItemBody>();
  private readonly itemOf = new Map<number, number>();
  private readonly slabs = new Map<number, Machine>();
  readonly owner = new Map<number, number>();
  /** Pressing force per collider, N, smoothed. */
  readonly press = new Map<number, number>();
  private readonly now = new Map<number, number>();
  /** Machines without a foundation that weight on them matters to, and what rests on their parts, N, smoothed. */
  readonly bare = new Set<number>();
  readonly bear = new Map<number, number>();
  private readonly atop = new Map<number, number>();
  readonly worn = newWorn();
  /** A floor that was only held gave way under these beans, and fell or came to lie on something. */
  onLoose: (who: readonly number[], kind: 'bad' | 'info', text: string) => void = () => {};
  private radioOn = new Set<number>();
  readonly elder: Elder;
  /** Beans a jellyfish has just thrown out of the water. */
  leaps: Leap[] = [];
  /** The pole dance, while the poles sound. */
  sap?: Sap;
  /** The dragon of this night. */
  dragon?: Dragon;
  /** Lanterns in the hands of beans, and lights on the water. */
  readonly lamps = new Map<number, Lamp>();
  floats: Float[] = [];
  /** The rope on the festival ground, how often something about it has changed, and wins in a row against folk. */
  tug?: Tug;
  tugAt = 0;
  tugRow?: { n: number; t: number };
  /** The clay pots on the festival ground, and how often something about them has changed. */
  pots?: Pots;
  potsAt = 0;
  /** The lions of the festival, the luck that hangs for them, and how often something about them has changed. */
  lions?: Lions;
  lionsAt = 0;
  readonly drillWork = new Map<string, number>();
  private readonly env: MachineEnv;
  /** Set by towns in sandbox mode. */
  wish?: SkyWish;
  /** Season and weather of this moment. */
  get sky(): Climate {
    return climateAt(this.time, this.wish);
  }
  get jets(): readonly Jet[] {
    return this.env.jets;
  }

  constructor(readonly R: typeof RAPIER) {
    this.phys = new R.World({ x: 0, y: -9.81, z: 0 });
    this.phys.timestep = DT;
    this.phys.numSolverIterations = 6;
    // After each step the engine looks through every block of the town for pieces that a torn cloth left behind. There is no cloth here, and that takes as long as the step.
    this.phys.mapNewSoftBodies = () => {};
    this.queue = new R.EventQueue(true);
    this.nodes = resourceNodes(this.terrain);
    this.soil = layGround(this);
    this.ice = layIce(this);
    this.elder = new Elder(R, this.phys, this.time);
    this.env = {
      R,
      world: this.phys,
      slabs: this.slabs,
      jets: [],
      time: 0,
      hour: 0,
      sky: CALM,
      surface: (x, y, z) => Math.max(0, this.terrain.ground(x, y, z)),
      driver: (c, p) => this.driver(c, p),
      beacon: (ch, from) => this.beacon(ch, from),
      radio: (ch) => this.radioOn.has(ch),
      weightOn: (c, p) => this.weightOn(c, p),
      emit: (e) => this.onMachineEvent(e),
      cargo: (c) => {
        const l = [];
        for (const it of this.items.values()) if (it.fixed?.c === c) l.push(this.itemBodies.get(it.id)!.body);
        return l;
      },
      below: (m) => below(this, m),
      boxTemp: (c, p) => this.boxes.get(`${c}:${p}`)?.temp,
    };
  }

  /** Adds a fixed box or cylinder of the town (stalls, boards). */
  addStatic(at: Vec, half: Vec, yaw = 0, round = false): void {
    const { R, phys } = this;
    phys.createCollider((round ? R.ColliderDesc.cylinder(half.y, half.x) : R.ColliderDesc.cuboid(half.x, half.y, half.z)).setTranslation(at.x, at.y, at.z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setFriction(0.7));
  }

  /** Adds a fixed boulder. */
  addStone(at: Vec, r: number): void {
    this.phys.createCollider(this.R.ColliderDesc.ball(r).setTranslation(at.x, at.y, at.z).setFriction(0.7));
  }

  /** Frees the memory of the physics engine; the world is unusable afterwards. */
  dispose(): void {
    this.queue.free();
    this.phys.free();
  }
  emit(e: WorldEvent): void {
    if (this.events.length < 400) this.events.push(e);
  }
  id(): number {
    return this.nextId++;
  }

  // ---------------------------------------------------------------- machines

  partAt(handle: number): Part | undefined {
    const c = this.owner.get(handle);
    return c === undefined ? undefined : this.machines.get(c)?.partOf.get(handle);
  }
  ownerAt(handle: number): number | undefined {
    return this.owner.get(handle);
  }
  itemAt(handle: number): number | undefined {
    return this.itemOf.get(handle);
  }

  /** Compiles a construct again after any change to its parts, wires or running state. */
  rebuild(c: Construct): void {
    const old = this.machines.get(c.id);
    const held: { item: number; part: number; box: boolean; was?: { at: Vec; q: Quat } }[] = [];
    for (const it of this.items.values()) {
      if (it.fixed?.c !== c.id) continue;
      const p = old?.byId.get(it.fixed.p);
      const back = old && p && qConj(old.rotOf(p));
      // A part the old machine did not have came with the building that joined it, and stands where it stood.
      held.push({ item: it.id, part: it.fixed.p, box: it.fixed.box, was: back && { at: rotate(back, sub(this.itemPos(it.id), old.posOf(p))), q: qMul(back, this.itemRot(it.id)) } });
      this.unfix(it.id);
    }
    let vel: Map<number, { l: Vec; a: Vec }> | undefined;
    if (old) {
      vel = new Map([...old.bodies].map(([g, b]) => [g, { l: b.linvel(), a: b.angvel() }]));
      for (const h of old.partOf.keys()) {
        this.owner.delete(h);
        this.press.delete(h);
        this.bear.delete(h);
      }
      old.dispose();
      this.machines.delete(c.id);
    }
    if (!c.parts.length) {
      this.constructs.delete(c.id);
      this.stress.delete(c.id);
      this.bare.delete(c.id);
      this.gone.add(c.id);
      return;
    }
    this.constructs.set(c.id, c);
    const m = new Machine(this.env, c);
    if (old) {
      m.flight = old.flight;
      m.bells.like(old.bells);
    }
    this.machines.set(c.id, m);
    for (const h of m.partOf.keys()) this.owner.set(h, c.id);
    if (c.live && vel)
      for (const [g, b] of m.bodies) {
        const v = vel.get(g);
        if (v && b.isDynamic()) {
          b.setLinvel(v.l, true);
          b.setAngvel(v.a, true);
        }
      }
    for (const h of held) {
      const p = m.byId.get(h.part);
      if (!p) continue;
      // Goods come along when the machine is put somewhere else, as when it is stood up for repairs.
      if (h.was) {
        const b = this.itemBodies.get(h.item)!.body;
        b.setTranslation(add(m.posOf(p), rotate(m.rotOf(p), h.was.at)), true);
        b.setRotation(qMul(m.rotOf(p), h.was.q), true);
      }
      this.fix(h.item, c.id, h.part, h.box);
    }
    for (const p of c.parts) if (p.kind === 'icebox' && !this.boxes.has(`${c.id}:${p.id}`)) this.boxes.set(`${c.id}:${p.id}`, { temp: this.tempAt(m.posOf(p)) });
    this.dirty.add(c.id);
    if (counts(c)) this.bare.add(c.id);
    else this.bare.delete(c.id);
    if (m.anchored) measure(this, c.id);
    else this.stress.delete(c.id);
  }

  removeConstruct(id: number): void {
    const c = this.constructs.get(id);
    if (!c) return;
    c.parts = [];
    this.rebuild(c);
  }

  /** Starts or holds a machine. */
  setLive(c: Construct, live: boolean): void {
    const m = this.machines.get(c.id);
    if (!m || c.live === live) return;
    if (!live) {
      const pose = heldPose(m, (x, y, z) => this.terrain.ground(x, y, z));
      c.pos = pose.p;
      c.rot = pose.q;
      delete c.poses;
    } else {
      delete c.poses;
      // Wheels reach below the frame: lift free machines out of the ground a little.
      if (!hasFoundation(c)) {
        let lift = 0;
        for (const p of c.parts) {
          const at = worldCentre(c, p);
          const r = p.kind === 'wheel' || p.kind === 'motor' ? 0.4 : 0.26;
          lift = Math.max(lift, this.terrain.ground(at.x, at.y + 1, at.z) + r - at.y);
        }
        if (lift > 0) c.pos = v3(c.pos.x, c.pos.y + lift, c.pos.z);
      }
    }
    c.live = live;
    for (const p of c.parts) if (p.kind === 'rocket' && !live) p.on = false;
    this.rebuild(c);
    this.emit({ t: live ? 'start' : 'stop', at: c.pos });
  }

  /** Splits a construct when parts lose their connection. `out` parts leave even if still connected. */
  sever(c: Construct, out: ReadonlySet<number>): void {
    const m = this.machines.get(c.id);
    if (!m) return;
    if (c.live) m.savePoses();
    const poses = c.poses;
    const lists: Part[][] = [];
    if (out.size) lists.push(...pieces(c.parts.filter((p) => out.has(p.id))));
    const rest = pieces(c.parts.filter((p) => !out.has(p.id)));
    // The largest anchored piece keeps the identity, or the largest one.
    const score = (l: Part[]): number => l.length + (l.some((p) => p.kind === 'foundation') ? 1e5 : 0) + (l.some((p) => p.kind === 'seat') ? 1e3 : 0);
    rest.sort((a, b) => score(b) - score(a));
    const vel = new Map([...m.bodies].map(([g, b]) => [g, { l: b.linvel(), a: b.angvel(), p: b.translation() }]));
    const [keep, ...others] = rest;
    lists.push(...others);
    c.parts = keep ?? [];
    regroup(c.parts);
    const wires = c.wires;
    cleanWires(c);
    for (const parts of lists) {
      const n: Construct = { id: this.id(), parts, wires: wires.filter((w) => parts.some((p) => p.id === w.a) && parts.some((p) => p.id === w.b)), pos: c.pos, rot: c.rot, live: true, owner: c.owner };
      const src = new Map(parts.map((p) => [p.g, p.g]));
      const was = new Map(parts.map((p) => [p.id, p.g]));
      regroup(parts);
      n.poses = {};
      for (const p of parts) n.poses[p.g] ??= poses?.[was.get(p.id)!] ?? { p: c.pos, q: c.rot };
      this.constructs.set(n.id, n);
      for (const p of parts) if (p.kind === 'icebox') {
        const k = this.boxes.get(`${c.id}:${p.id}`);
        if (k) this.boxes.set(`${n.id}:${p.id}`, k);
      }
      this.rebuild(n);
      const nm = this.machines.get(n.id)!;
      for (const [, b] of nm.bodies) {
        const v = vel.get([...src.values()][0]);
        if (v && b.isDynamic()) b.setLinvel(v.l, true);
      }
      for (const pl of this.players.values()) if (pl.seat?.c === c.id && parts.some((p) => p.id === pl.seat!.p)) pl.seat.c = n.id;
    }
    if (c.live && poses) {
      const np: Construct['poses'] = {};
      for (const p of c.parts) np[p.g] ??= poses[p.g] ?? { p: c.pos, q: c.rot };
      c.poses = np;
    }
    this.rebuild(c);
  }

  private driver(c: number, p: number): Controls | null {
    for (const pl of this.players.values()) if (pl.seat?.c === c && pl.seat.p === p) return { ...pl.input.drive, keep: keepOn(this, this.machines.get(c), pl.input.drive) };
    return null;
  }
  private beacon(channel: number, from: Vec): Vec | null {
    let best: Vec | null = null;
    let bd = Infinity;
    for (const [id, m] of this.machines)
      for (const p of m.con.parts) {
        if (p.kind !== 'beacon' || p.cfg !== channel) continue;
        const wire = m.con.wires.find((w) => w.b === p.id);
        if (wire && (m.signal.get(wire.a) ?? 0) * wire.s <= 0) continue;
        const at = m.posOf(p);
        const d = dist(at, from);
        if (d < bd && d > 0.1 && id) {
          bd = d;
          best = at;
        }
      }
    return best;
  }
  weightOn(c: number, p: number): number {
    const m = this.machines.get(c);
    const part = m?.byId.get(p);
    if (!m || !part) return 0;
    for (const [h, q] of m.partOf) if (q === part) return (this.press.get(h) ?? 0) / 9.81;
    return 0;
  }
  addWeight(handle: number, kg: number): void {
    this.now.set(handle, (this.now.get(handle) ?? 0) + kg * 9.81);
    if (this.bare.has(this.owner.get(handle) ?? -1)) this.atop.set(handle, (this.atop.get(handle) ?? 0) + kg * 9.81);
  }

  private onMachineEvent(e: MachineEvent): void {
    this.emit(e);
    // What is spent looks spent.
    if (e.t === 'firework' || e.t === 'rocket') this.dirty.add(e.c);
    if (e.t === 'firework') for (const [id, m] of [...this.machines]) for (const p of m.con.parts) if (p.kind === 'hydro' && !p.used && dist(add(m.posOf(p), v3(0, 2.4, 0)), addScaled(e.at, e.dir, 3)) < 3.4) this.popHydro(id, p);
  }

  /** Hydrogen meets fire. */
  popHydro(id: number, p: Part): void {
    const m = this.machines.get(id);
    if (!m || p.used) return;
    p.used = true;
    const at = add(m.posOf(p), v3(0, 2.4, 0));
    this.sever(m.con, new Set([p.id]));
    this.explode(at, 5, 260);
    for (const [cid, c] of this.constructs) if (c.parts.length === 1 && c.parts[0] === p) this.removeConstruct(cid);
  }

  explode(at: Vec, r: number, power: number): void {
    this.emit({ t: 'boom', at, r });
    const shove = (b: RAPIER.RigidBody): void => {
      if (!b.isDynamic()) return;
      const c = b.worldCom();
      const d = dist(c, at);
      if (d > r) return;
      const k = 1 - d / r;
      b.applyImpulse(scale(add(norm(sub(c, at)), v3(0, 0.6, 0)), Math.min(power * k, b.mass() * 14)), true);
    };
    for (const p of this.players.values()) if (!p.seat) {
      p.jumpLock = 0.3;
      shove(p.body);
    }
    for (const i of this.itemBodies.values()) shove(i.body);
    const hits: [Construct, Set<number>][] = [];
    for (const m of this.machines.values()) {
      const out = new Set<number>();
      for (const p of m.con.parts) if (dist(m.posOf(p), at) < r * 0.36 && p.kind !== 'foundation' && p.kind !== 'iron') out.add(p.id);
      if (out.size) hits.push([m.con, out]);
      for (const b of m.bodies.values()) shove(b);
    }
    for (const [c, out] of hits) if (this.constructs.has(c.id)) this.sever(c, out);
  }

  // ------------------------------------------------------------------- goods

  tempAt(p: Vec): number {
    return lavaHeat(airTemp(p.x, p.y, p.z, hourAt(this.time), this.sky), p, this.terrain);
  }

  spawnItem(kind: CargoKind, at: Vec, order = 0): Cargo {
    const { R, phys } = this;
    const d = cargoDef(kind);
    const body = phys.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(0.05).setAngularDamping(d.calm ?? (d.shape === 'ball' ? 0.6 : 0.3)).setCcdEnabled(true));
    const desc = d.shape === 'box' ? R.ColliderDesc.roundCuboid(d.r - 0.03, d.r - 0.03, d.r - 0.03, 0.03) : d.shape === 'ball' ? R.ColliderDesc.ball(d.r) : d.shape === 'cage' ? R.ColliderDesc.convexHull(cage(d.r))! : R.ColliderDesc.roundCylinder(d.r - 0.03, d.r - 0.03, 0.03);
    const collider = phys.createCollider(desc.setMass(d.kg).setFriction(0.75).setRestitution(0.05).setCollisionGroups(groupOf(kind)).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(8), body);
    // Animals hold on with their feet, not by rubbing their belly.
    if (isCritter(kind)) collider.setFrictionCombineRule(R.CoefficientCombineRule.Min), collider.setFriction(0.05);
    if (isKite(kind)) rig(body, kind);
    const it: Cargo = { id: this.id(), kind, order, temp: d.t0 ?? 28 };
    this.items.set(it.id, it);
    this.itemBodies.set(it.id, { body, collider, shock: 0 });
    this.itemOf.set(collider.handle, it.id);
    return it;
  }
  itemBody(id: number): RAPIER.RigidBody | undefined {
    return this.itemBodies.get(id)?.body;
  }
  itemCollider(id: number): RAPIER.Collider | undefined {
    return this.itemBodies.get(id)?.collider;
  }
  itemPos(id: number): Vec {
    return this.itemBodies.get(id)?.body.translation() ?? v3(0, -99, 0);
  }
  itemRot(id: number): Quat {
    return this.itemBodies.get(id)?.body.rotation() ?? { x: 0, y: 0, z: 0, w: 1 };
  }
  removeItem(id: number): void {
    const b = this.itemBodies.get(id);
    if (!b) return;
    this.unfix(id);
    this.itemOf.delete(b.collider.handle);
    this.press.delete(b.collider.handle);
    this.phys.removeRigidBody(b.body);
    this.itemBodies.delete(id);
    this.items.delete(id);
    for (const p of this.players.values()) if (p.carry === id) p.carry = 0;
  }
  /** Joins goods to a part. `lift` raises them a little, so a side clamp does not drag them over the ground. */
  fix(item: number, cid: number, pid: number, box: boolean, lift = 0): boolean {
    const { R, phys } = this;
    const it = this.items.get(item);
    const ib = this.itemBodies.get(item);
    const m = this.machines.get(cid);
    const part = m?.byId.get(pid);
    if (!it || !ib || !m || !part || it.fixed) return false;
    const carrier = m.bodyOf(part);
    if (box) {
      ib.body.setTranslation(m.posOf(part), true);
      ib.body.setRotation(m.rotOf(part), true);
      ib.collider.setSensor(true);
    }
    // Moved before it is joined: a joint that has to pull it up would throw the whole machine.
    if (lift) ib.body.setTranslation(add(ib.body.translation(), v3(0, lift, 0)), true);
    const q = qConj(carrier.rotation());
    const a1 = rotate(q, sub(ib.body.translation(), carrier.translation()));
    const f1 = qMul(q, ib.body.rotation());
    ib.joint = phys.createImpulseJoint(R.JointData.fixed(a1, f1, v3(), { x: 0, y: 0, z: 0, w: 1 }), carrier, ib.body, true);
    ib.joint.setContactsEnabled(false);
    // The sweep against fast hits ignores that switch: above 7 m/s it would hold goods back at the very part that carries them.
    ib.body.enableCcd(false);
    ib.body.setLinvel(carrier.velocityAtPoint(ib.body.translation()), true);
    ib.body.setAngvel(carrier.angvel(), true);
    it.fixed = { c: cid, p: pid, box };
    if (it.held) {
      const pl = this.players.get(it.held);
      if (pl) this.letGo(pl);
      delete it.held;
    }
    return true;
  }
  unfix(item: number): void {
    const it = this.items.get(item);
    const ib = this.itemBodies.get(item);
    if (!it?.fixed || !ib) return;
    if (ib.joint?.isValid()) this.phys.removeImpulseJoint(ib.joint, true);
    ib.joint = undefined;
    ib.body.enableCcd(true);
    ib.collider.setSensor(false);
    delete it.fixed;
  }
  boxed(cid: number, pid: number): Cargo | undefined {
    for (const it of this.items.values()) if (it.fixed?.box && it.fixed.c === cid && it.fixed.p === pid) return it;
    return undefined;
  }

  private heat(dt: number): void {
    const slow = dt * SLOW_CLOCK;
    for (const [key, box] of this.boxes) {
      const [cid, pid] = key.split(':').map(Number);
      const m = this.machines.get(cid);
      const part = m?.byId.get(pid);
      if (!m || !part) {
        this.boxes.delete(key);
        continue;
      }
      const it = this.boxed(cid, pid);
      const def = it && cargoDef(it.kind);
      const c = 9000 + (def?.c ?? 0);
      if (it && def?.c) {
        const mix = (box.temp * 9000 + it.temp * def.c) / c;
        box.temp = mix;
        it.temp = mix;
      }
      let w = 0.35 * (this.tempAt(m.posOf(part)) - box.temp);
      for (const n of m.neighbours(part)) {
        const e = (m.effort.get(n.id) ?? 0) * m.served;
        if (n.kind === 'heater' && box.temp < 90) w += 560 * e;
        if (n.kind === 'cooler' && box.temp > -25) w -= 420 * e;
      }
      const dT = clamp((w * slow) / c, -8, 8);
      box.temp += dT;
      if (it && def?.c) it.temp += dT;
    }
    for (const it of [...this.items.values()]) {
      const d = cargoDef(it.kind);
      if (!d.c || it.fixed?.box || it.kept) continue;
      const at = this.itemPos(it.id);
      const k = 1 - Math.exp((-(d.ua ?? 1) * (at.y < 0 ? 6 : 1) * slow) / d.c);
      it.temp += (this.tempAt(at) - it.temp) * k;
      // Broth boils, and gets no hotter however hot the stove is.
      if (it.kind === 'pho') it.temp = Math.min(it.temp, 100);
      if (it.kind === 'boom' && !it.broken && it.temp > (d.max ?? 1e9)) this.blowUp(it);
    }
    // Ice parts melt, hydrogen near lava ignites.
    for (const m of [...this.machines.values()]) {
      let melted: Set<number> | undefined;
      for (const p of m.con.parts) {
        if (p.kind === 'ice') {
          const t = this.tempAt(m.posOf(p));
          if (t > 0) p.left = (p.left ?? 1) - (9 * t * slow) / (60 * 334000);
          if ((p.left ?? 1) <= 0.12) (melted ??= new Set()).add(p.id);
        } else if (p.kind === 'hydro' && !p.used && this.tempAt(add(m.posOf(p), v3(0, 2.4, 0))) > 150) {
          this.popHydro(m.con.id, p);
          break;
        }
      }
      if (melted) {
        const c = m.con;
        for (const id of melted) this.emit({ t: 'steam', at: m.posOf(m.byId.get(id)!) });
        this.dropParts(c, melted);
      }
    }
  }
  private blowUp(it: Cargo): void {
    it.broken = true;
    const at = this.itemPos(it.id);
    this.removeItem(it.id);
    this.explode(at, 6, 320);
  }
  /** Deletes parts for good and splits what is left. */
  dropParts(c: Construct, ids: ReadonlySet<number>): void {
    const m = this.machines.get(c.id);
    if (!m) return;
    for (const it of [...this.items.values()]) if (it.fixed?.c === c.id && ids.has(it.fixed.p)) this.unfix(it.id);
    if (c.live) m.savePoses();
    c.parts = c.parts.filter((p) => !ids.has(p.id));
    cleanWires(c);
    if (pieces(c.parts).length > 1) this.sever(c, new Set());
    else {
      regroup(c.parts);
      if (c.live && c.poses) {
        const keep: Construct['poses'] = {};
        for (const p of c.parts) keep[p.g] ??= c.poses[p.g] ?? Object.values(c.poses)[0];
        c.poses = keep;
      }
      this.rebuild(c);
    }
  }

  /** Takes up to `n` units from a resource node; false when it is used up for now. */
  takeNode(id: number, n: number): boolean {
    const left = this.nodeLeft.get(id) ?? 24;
    if (left < n) return false;
    this.nodeLeft.set(id, left - n);
    return true;
  }

  // ----------------------------------------------------------------- players

  addPlayer(id: number, name: string, color: number): Player {
    const n = this.players.size;
    const p = spawnPlayer(this, id, name, color, v3(PADS[0].x - 3 + (n % 4) * 1.6, 4.2, PADS[0].z + 6 + Math.floor(n / 4) * 1.5));
    this.players.set(id, p);
    return p;
  }
  removePlayer(id: number): void {
    const p = this.players.get(id);
    if (!p) return;
    this.letGo(p);
    free(this, p);
    this.phys.removeRigidBody(p.body);
    this.players.delete(id);
  }
  carryWeight(p: Player): number {
    return burden(this, p);
  }
  /** Puts goods into the hands of a bean. */
  hold(p: Player, id: number): void {
    const it = this.items.get(id);
    if (!it) return;
    this.letGo(p);
    it.held = p.id;
    p.carry = id;
    p.since = this.time;
    this.itemBodies.get(id)?.collider.setCollisionGroups(GROUPS.held >>> 0);
  }
  letGo(p: Player): void {
    const it = this.items.get(p.carry);
    if (it?.held === p.id) {
      delete it.held;
      this.itemBodies.get(it.id)?.collider.setCollisionGroups(groupOf(it.kind));
    }
    p.carry = 0;
    p.put = p.haul = undefined;
    dropRope(this, p);
    if (p.lift) putDown(this, p, false);
  }
  /** Somebody sits in one of its seats. */
  ridden(c: number): boolean {
    for (const p of this.players.values()) if (p.seat?.c === c) return true;
    return false;
  }
  sit(p: Player, c: number, part: number): boolean {
    for (const o of this.players.values()) if (o.seat?.c === c && o.seat.p === part) return false;
    this.letGo(p);
    free(this, p);
    p.seat = { c, p: part };
    dryOff(this, p);
    p.collider.setSensor(true);
    p.body.setGravityScale(0, true);
    return true;
  }
  standUp(p: Player): void {
    if (!p.seat) return;
    const m = this.machines.get(p.seat.c);
    const part = m?.byId.get(p.seat.p);
    p.seat = null;
    p.collider.setSensor(false);
    p.body.setGravityScale(1, true);
    p.input.drive = { fwd: 0, turn: 0, act: 0, down: 0 };
    if (m && part) {
      const at = m.posOf(part);
      const v = m.bodyOf(part).linvel();
      p.body.setTranslation(v3(at.x, at.y + 1.15, at.z), true);
      p.body.setLinvel(v3(v.x, v.y + 1.5, v.z), true);
      p.jumpLock = 0.15;
    }
  }
  /** Puts a player back on the nearest town pad. */
  respawn(p: Player): void {
    const at = p.body.translation();
    this.standUp(p);
    free(this, p);
    loosen(this, p);
    p.flown = undefined;
    const near = [...PADS].sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
    p.body.setTranslation(v3(near.x + 2, near.h + 1.5, near.z + 7), true);
    p.body.setLinvel(v3(), true);
  }

  // -------------------------------------------------------------------- step

  step(): void {
    const { env } = this;
    this.tick++;
    this.time += DT;
    env.time = this.time;
    env.hour = hourAt(this.time);
    env.sky = this.sky;
    env.jets = jetsOf(this.machines.values());
    const radio = new Set<number>();
    for (const m of this.machines.values()) for (const ch of m.sending()) radio.add(ch);
    this.radioOn = radio;
    for (const m of [...this.machines.values()]) m.step(DT);
    this.now.clear();
    this.atop.clear();
    this.elder.step(this.time);
    for (const p of this.players.values()) {
      stepBody(this, p, DT);
      stepPlayer(this, p, DT);
      stepCarry(this, p, DT);
      stepHaul(this, p, DT);
    }
    stepPrance(this);
    stepKites(this, DT);
    if (this.fish.size) stepSwim(this, DT);
    stepRopes(this, DT);
    this.phys.step(this.queue);
    this.contacts();
    if (this.tick % 6 === 0) clamps(this);
    if (this.tick % 6 === 2) shove(this, DT * 6);
    drills(this, DT);
    if (this.tick % 12 === 0) stepBreaks(this);
    if (this.tick % 6 === 3) stepHolds(this);
    if (this.tick % 15 === 0) this.heat(DT * 15);
    if (this.tick % 30 === 0) upkeep(this);
  }

  /** Slabs only smooth a floor over: what they feel belongs to the block below. */
  private tile(h: number, other: number): number {
    const m = this.slabs.get(h);
    return (m && m.under(h, this.phys.getCollider(other).translation())) ?? h;
  }

  private contacts(): void {
    const pairs: [number, number][] = [];
    const now = this.now;
    const net = new Map<number, Vec>();
    this.queue.drainContactForceEvents((e) => {
      const c1 = e.collider1();
      const c2 = e.collider2();
      const a = this.tile(c1, c2);
      const b = this.tile(c2, c1);
      const f = e.totalForceMagnitude();
      now.set(a, (now.get(a) ?? 0) + f);
      now.set(b, (now.get(b) ?? 0) + f);
      pairs.push([a, b]);
      if (this.itemOf.has(a) || this.itemOf.has(b)) push(net, a, b, e.totalForce() as Vec);
      const low = this.bare.size ? rests(this, a, b) : undefined;
      if (low !== undefined) this.atop.set(low, (this.atop.get(low) ?? 0) + Math.abs(e.totalForce().y));
    });
    follow(this.press, now);
    follow(this.bear, this.atop);
    const crushed = new Map<number, Set<number>>();
    for (const [h, f] of now) {
      const p = this.partAt(h);
      if (p) {
        const m = this.machines.get(this.owner.get(h)!)!;
        if (p.kind === 'bell') struck(this, m, p, (f - (this.press.get(h) ?? 0)) * DT, pairs.find(([a, b]) => a === h || b === h)?.find((x) => x !== h));
        // Heavy machines crumple over a longer time, so the speed that breaks a part does not fall with weight.
        if (f > crushForce(p) * Math.max(1, m.totalMass / 120) && m.con.live) {
          const c = this.owner.get(h)!;
          (crushed.get(c) ?? crushed.set(c, new Set()).get(c)!).add(p.id);
        }
        continue;
      }
      const iid = this.itemOf.get(h);
      const it = iid === undefined ? undefined : this.items.get(iid);
      if (!it || it.broken || it.fixed?.box) continue;
      const limit = cargoDef(it.kind).fragile;
      if (limit && blowOf(f, net.get(h)) > limit) {
        if (it.kind === 'boom') this.blowUp(it);
        else {
          it.broken = true;
          this.emit({ t: 'smash', at: this.itemPos(it.id) });
        }
      } else if (f > 1800) this.emit({ t: 'hit', at: this.itemPos(it.id), k: clamp(f / 9000, 0, 1) });
    }
    for (const [c, ids] of crushed) {
      const con = this.constructs.get(c);
      const m = this.machines.get(c);
      if (!con || !m) continue;
      const first = m.byId.get([...ids][0])!;
      this.emit({ t: 'break', at: m.posOf(first), n: ids.size, c });
      const glass = new Set([...ids].filter((i) => m.byId.get(i)?.kind === 'glass'));
      const rest = new Set([...ids].filter((i) => !glass.has(i)));
      if (glass.size) this.dropParts(con, glass);
      if (rest.size && this.constructs.has(c) && con.parts.length > 1) this.sever(con, rest);
    }
    belts(this, pairs);
    tack(this, pairs, DT);
  }

  speedOf(c: number): number {
    const m = this.machines.get(c);
    return m ? len(m.bodies.get(m.mainGroup())!.linvel()) : 0;
  }
}
