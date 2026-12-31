import type { ConView, ItemView, Mirror, PlayerView } from '@starlight/net';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { add, addScaled, calls, cargoDef, clothOf, DRUM_AT, fireness, hatOf, hourAt, isCritter, isFish, isKite, len, lionOf, onIce, PAINTS, partDef, qAxis, QID, qMul, qYaw, resourceNodes, rotate, sizeOf, sub, v3, ZONES, type CargoKind, type Quat, type ResourceNode, type Terrain, type Vec, type WorldEvent } from '@starlight/sim';
import { Dry } from '../gfx/dry';
import type { Model } from '../gfx/kit';
import { kitMaterial } from '../gfx/material';
import type { Plants } from '../gfx/land';
import type { Lawn } from '../gfx/lawn';
import type { LampSpot } from '../gfx/air';
import type { Ripples } from '../gfx/ripple';
import type { Stage } from '../gfx/stage';
import { Cloth } from '../gfx/cloth';
import { Shafts } from '../gfx/shafts';
import { Veils } from '../gfx/veil';
import type { Landing } from '../play/carry';
import { partUnder, type Step } from '../play/steps';
import type { Below } from '../play/pilot';
import { band } from './band';
import { Batches } from './batches';
import { Ambient } from './ambient';
import { drawBean, HANG, inFace, sashOf } from './beans';
import { Cover } from './cover';
import { drawColumn, FlameView, trail } from './flames';
import { Fx } from './fx';
import { drawHearths } from './hearths';
import { bandOf, drips, frostOf, lookOf, simmer } from './goods';
import { drawFrame, drawSpot, type Frame } from './hologram';
import { Hiders } from './hiders';
import { MachineView, partPose, PROUD } from './machines';
import { fittings, SHELL } from './pieces';
import { RopeView } from './ropes';
import { Springs } from '../gfx/springs';
import { FairView } from './fair';
import { BuoyView } from './buoys';
import { MarchView } from './march';
import { holds, TugView } from './tug';
import { PotsView } from './pots';
import { kitesOf } from './flying';
import { KitesView } from './kites';
import { LighthouseView } from './lighthouse';
import { lionsOf, LionView } from './lion';
import { LuckView } from './luck';
import { Seasons } from './seasons';
import { drawBall, flakes } from './snow';
import { ResidentView } from './residents';
import { Shoppers } from './shoppers';
import { alongRing, drawRaces, rimOf } from './races';
import { StarView } from './star';
import { CritterView } from './critters';
import { dotAhead, drawAim, drawBelow, drawPings, drawPlaces, layPlaces, type Pinged } from './places';
import { Pops, ZIP } from './pops';
import { PrintView } from './prints';
import { DressView } from './dress';
import { taleOf } from './garden';
import { DragonView } from './dragon';
import { AnglingView } from './angling';
import type { OwnRod } from './rod';
import { ElderView } from './elder';
import { ReefView } from './reef';
import { WallView } from './wall';
import { WreckView } from './wreck';
import { Street } from './street';
import { rod, TownView } from './town';

/** What lies on the ground rather than grows from it. */
const STONES = new Set(['stone', 'ironore', 'copperore', 'limestone', 'sulfur']);
/** Stones and ores lie on their slope, four fifths as steep as that; whatever grows stands upright. */
export function leanOf(t: Terrain, n: Pick<ResourceNode, 'mat' | 'x' | 'z'>): Quat {
  if (!STONES.has(n.mat)) return QID;
  const [gx, gz] = [t.at(n.x + 0.6, n.z) - t.at(n.x - 0.6, n.z), t.at(n.x, n.z + 0.6) - t.at(n.x, n.z - 0.6)].map((d) => (d / 1.2) * 0.8);
  const w = 1 + Math.hypot(gx, 1, gz);
  const l = Math.hypot(gx, gz, w);
  return { x: -gz / l, y: 0, z: gx / l, w: w / l };
}
/** Pieces that lie on or inside their part, where nobody would see the shadow they cast. */
const INNER = /^(altimeter|thermo|memory|pulse|belt|eye|plate|seat|rotor\.pinion|autopilot)\./;
/** What sits on the head of a lion, whose own shadow is large enough for all of it. */
const HAIRY = /^d_lion_(mane|jaw|lid|ear|pom)/;
/** So far below its place a load is drawn for whoever carries it and looks through the eyes of the bean, m. */
const LOW = 0.3;
export interface Ghost {
  model: string;
  p: Vec;
  q: { x: number; y: number; z: number; w: number };
  ok: boolean;
  paint: number;
  /** Load on its joint over what that can take, 0..1. */
  heat?: number;
}
export interface Marks {
  /** Construct whose wires are drawn. */
  wires?: ConView;
  /** Part chosen as wire start, where a wire could go, and the end in hand. */
  from?: number;
  ends?: readonly { p: Vec; hot: boolean }[];
  loose?: Vec | null;
  ghosts: Ghost[];
  frame?: Frame | null;
  /** Where a bridge needs its next pier. */
  spot?: Vec | null;
  /** Direction of the part about to be placed. */
  arrow?: { p: Vec; d: Vec } | null;
  /** Where goods in hand will be set down, the path of a throw, and the goods under the reticle. */
  land?: Landing | null;
  arc?: readonly Vec[];
  /** The machine this player sits in, and where it would come down. */
  ride?: number;
  below?: Below | null;
  /** What the lens looks at, and how much it looks through what is in between, 0..1. */
  through?: { at: Vec; k: number };
  /** Signs put up by players. */
  pings?: readonly Pinged[];
  target?: number;
  /** Which way this player faces while its own camera looks at it. */
  face?: number;
  /** A picture is being framed: whoever stands still near by looks into the lens. */
  posing?: boolean;
  /** Camera is inside the player's own bean. */
  hideMe: boolean;
  /** Where the eye looks, for what one holds oneself. */
  yaw?: number;
  /** The own fishing rod, while it is out. */
  rod?: OwnRod;
}

/** Draws the whole picture from the mirror, once per frame. */
export class WorldView {
  readonly fx = new Fx();
  readonly machines: MachineView;
  readonly nodes: ResourceNode[];
  readonly nodeById: Map<number, ResourceNode>;
  /** Shake of a node just hit, seconds left. */
  readonly nodeHit = new Map<number, number>();
  private readonly leans: ReadonlyMap<number, Quat>;
  private readonly dyn: Batches;
  private readonly ghost: Batches;
  /** Balloons that hang between the lens and their pilot. */
  private readonly haze: Batches;
  /** Parts of machines that the lens looks through. */
  private readonly parts: Batches;
  private readonly hiders: Hiders;
  /** Panes of glass. */
  private readonly clear: Batches;
  private readonly still: Batches;
  private readonly critters = new CritterView();
  readonly town = new TownView();
  private readonly lighthouse: LighthouseView;
  readonly pops = new Pops();
  /** Pictures that wait for their moment. */
  private readonly shooting = new Map<number, number>();
  private soon: { at: number; run: () => void }[] = [];
  private cheers: { at: Vec; until: number }[] = [];
  private time = 0;
  /**
   * As long as the page has its cover on, what can be seen through is drawn in front of the eye. The card works out how to draw a thing only when
   * it first has to, and with the first part in hand the game stood still for that.
   */
  covered = true;
  /** Where the ghost is drawn: it glides from cell to cell. */
  private ghostAt: Vec | null = null;
  private readonly ambient: Ambient;
  readonly seasons: Seasons;
  private readonly springs: Springs;
  private readonly fair = new FairView();
  private readonly buoys = new BuoyView();
  private readonly march: MarchView;
  private readonly tug = new TugView();
  readonly pots = new PotsView();
  readonly kites: KitesView;
  private readonly lions = new LionView();
  private readonly luck = new LuckView();
  private flown: ReturnType<typeof kitesOf> = [];
  private readonly cloth: Cloth;
  private readonly shafts?: Shafts;
  private readonly flames = new FlameView();
  private readonly reef: ReefView;
  private readonly elder = new ElderView();
  private readonly dragon = new DragonView();
  private readonly wreck = new WreckView();
  private readonly star = new StarView();
  private readonly angling: AnglingView;
  private readonly wall = new WallView();
  private readonly walk = new Map<number, { phase: number; last: Vec; speed: number; vy: number; kite: number; ball: number; turn: number; slip: number; air: number }>();
  /** Feet of players that came down in this picture: 1 right, -1 left, 0 both after a leap. */
  private readonly steps: { id: number; side: number }[] = [];
  private readonly spots: LampSpot[] = [];
  private readonly cover: Cover;
  private readonly prints?: PrintView;
  private readonly veils: Veils;
  private steam = 0;
  private month = '';
  readonly shoppers: Shoppers;
  readonly ropes: RopeView;
  readonly folk: ResidentView;
  readonly dress: DressView;

  constructor(private readonly stage: Stage, readonly kit: Map<string, Model>, private readonly terrain: Terrain, private readonly plants: Plants, private readonly lawn: Lawn | null, private readonly wake: Ripples | null) {
    this.cover = new Cover(terrain);
    this.prints = stage.prints ? new PrintView(terrain, stage.prints) : undefined;
    this.dress = new DressView(stage, kit, terrain, this.cover.over, (n) => void this.dyn.levels(n));
    this.shoppers = new Shoppers(terrain);
    this.ropes = new RopeView(terrain);
    this.march = new MarchView(terrain);
    this.kites = new KitesView(terrain);
    this.angling = new AnglingView(terrain, this.pops);
    this.shafts = stage.tier === 'low' ? undefined : new Shafts(stage.camera);
    this.cloth = new Cloth(stage.camera, stage.tier === 'low' ? 10 : 24);
    this.ambient = new Ambient(terrain);
    const small = (n: string): boolean => n.startsWith('fx_') || /^(b_(face|eye|shut|brow|smile|laugh|oh|grit|sash)|d_wear)/.test(n) || n.startsWith('t_lantern') || n.startsWith('q_') || n.endsWith('.spin') || n.startsWith('r_') || n === 'w_lamp' || n.endsWith('.corner') || n === 'bamboo.knot' || n === 'bamboo.tie' || INNER.test(n) || HAIRY.test(n);
    this.still = new Batches(stage.scene, kit, stage.kit.mat, stage.shadow, stage.sight, true, (n) => n.startsWith('fx_') || n.startsWith('r_'));
    this.reef = new ReefView(terrain);
    this.town.still(this.still, () => {
      layPlaces(this.still, terrain);
      this.reef.still(this.still);
      this.wreck.still(this.still);
    });
    this.town.dry = new Dry(stage.scene, kit);
    this.lighthouse = new LighthouseView(stage);
    this.town.street = new Street(terrain, this.cover.over);
    this.seasons = new Seasons(stage, kit, terrain, this.still);
    this.springs = new Springs(stage.scene, stage.air);
    this.veils = new Veils(stage.scene, stage.air);
    this.dyn = new Batches(stage.scene, kit, stage.kit.mat, stage.shadow, stage.sight, false, small);
    this.parts = new Batches(stage.scene, kit, stage.parts.mat, stage.shadow, stage.sight, false, small);
    for (const b of this.parts.levels('wood')) b.ready();
    this.hiders = new Hiders(stage.parts.mat);
    const gm = kitMaterial(stage.scene, stage.air, null, 'ghost');
    gm.mat.alpha = 0.8;
    gm.mat.needDepthPrePass = true;
    // While its own shader is being built, the one that only writes depth must not stand in for it: WebGL refuses to draw with that.
    gm.mat.allowShaderHotSwapping = false;
    gm.set(1, 0);
    this.ghost = new Batches(stage.scene, kit, gm.mat, null, stage.sight);
    const hm = kitMaterial(stage.scene, stage.air, null, 'haze');
    hm.mat.alpha = 0.5;
    hm.thin();
    this.haze = new Batches(stage.scene, kit, hm.mat, null, stage.sight);
    const cm = kitMaterial(stage.scene, stage.air, null, 'clear');
    cm.mat.alpha = 0.9;
    cm.thin();
    this.clear = new Batches(stage.scene, kit, cm.mat, null, stage.sight);
    this.machines = new MachineView(terrain, wake, this.ropes.gears.poses);
    this.nodes = resourceNodes(terrain);
    this.folk = new ResidentView(terrain, this.nodes);
    this.leans = new Map(this.nodes.map((n) => [n.id, leanOf(terrain, n)]));
    this.nodeById = new Map(this.nodes.map((n) => [n.id, n]));
  }

  /** Where a model that moves about is drawn right now. */
  places(model: string): (Vec & { k: number })[] {
    return this.dyn.spots(model);
  }

  frame(m: Mirror, dt: number, time: number, eye: Vec, marks: Marks): void {
    const { dyn, fx, stage, spots } = this;
    spots.length = 0;
    this.time = time;
    this.cheers = this.cheers.filter((c) => c.until > time);
    // Off the list first: what goes wrong there goes wrong once, and not in every picture from now on.
    const due = this.soon.filter((x) => x.at <= time);
    if (due.length) this.soon = this.soon.filter((x) => x.at > time);
    for (const x of due) x.run();
    const hour = hourAt(m.shown);
    const { seasons } = this;
    seasons.step(m, eye, dt);
    stage.sky.update(hour, time, seasons.weather, fireness(eye.x, eye.z));
    stage.look();
    for (const k of [stage.kit, stage.parts]) {
      k.set(stage.sky.state.glow, time);
      k.see(marks.through?.at ?? eye, marks.through?.k ?? 0);
    }
    this.hiders.frame(marks.through, eye, time, this.still, this.dress.set);
    this.wake?.begin(eye);
    dyn.begin();
    this.parts.begin();
    this.ghost.begin();
    this.haze.begin();
    this.clear.begin();
    if (this.covered) {
      const at = stage.camera.getDirection(Vector3.Backward()).scaleInPlace(3).addInPlace(stage.camera.position);
      for (const see of [this.ghost, this.haze, this.clear]) see.lay('wood', v3(at.x, at.y, at.z), QID);
    }
    const own = m.players.get(m.you)?.track.p;
    this.machines.draw(m, dyn, this.clear, fx, stage, eye, dt, time, spots, marks.ride && own ? { con: marks.ride, eye, me: own, haze: this.haze } : undefined, marks.through && { ...marks.through, parts: this.parts });
    const cheer = (p: { x: number; z: number }): boolean => this.cheers.some((c) => Math.hypot(c.at.x - p.x, c.at.z - p.z) < 30) || this.dragon.greets(p);
    // Best friends put a lantern of their own up.
    const lit = m.town ? [...m.town.done, ...m.town.found.filter((f) => f.startsWith('pal'))] : [];
    this.town.hearts = taleOf(m).hearts;
    this.town.draw(dyn, lit, dt, time, stage.sky.state.night, eye, own, spots, this.wake, cheer, m.sky.rain > 0.2, m.sky.season[3] > 0.5);
    this.lighthouse.draw(dyn, m.town?.lamp, eye, time, dt, stage.sky.state.night, Math.max(seasons.weather.rain * 0.6, seasons.weather.gloom), spots);
    drawHearths(dyn, stage, time, stage.sky.state.night, eye, spots);
    this.folk.draw(dyn, m, dt, time, eye, own, cheer);
    this.dress.draw(dyn, stage.smoke, m, dt, time, stage.sky.state.night, eye, spots);
    this.ambient.draw(dyn, stage.smoke, eye, time, stage.sky.state, seasons.weather, spots);
    seasons.draw(dyn, stage.smoke, m, eye, time, dt, spots);
    this.springs.update(stage.camera.position, stage.sky.state, time, dt, m.players.values(), this.dragon.away);
    this.fair.draw(dyn, m, dt, time, stage.sky.state.night, eye, own, spots);
    this.march.draw(dyn, fx, m, eye, own, time, dt, stage.sky.state.night, spots);
    this.tug.draw(dyn, fx, m, time, dt, eye, own);
    this.pots.draw(dyn, fx, m, time, dt, eye, own);
    this.lions.draw(dyn, lionsOf(m, marks.face), m.players.values(), eye, time, dt);
    this.luck.draw(dyn, fx, m, eye, time, dt);
    this.flown = kitesOf(m);
    this.kites.draw(dyn, m, this.flown, time, dt, eye, own, stage.sky.state.night, spots, marks.target);
    const blind = !!clothOf(m.pots, m.you) && !!marks.hideMe;
    this.shafts?.frame(stage.sky.state, blind || eye.y < 0 ? 0 : (1 - seasons.weather.gloom) ** 2, dt);
    this.cloth.frame(blind, this.walk.get(m.you)?.speed ?? 0, time, dt);
    this.flames.draw(dyn, m.town?.flames, eye, time, stage.sky.state.night, spots, stage.fire);
    this.reef.draw(dyn, fx, m, eye, time, dt, stage.sky.state.night, spots, this.wake);
    this.elder.draw(dyn, fx, m, eye, time, dt, stage.sky.state.night, spots, this.wake, (p, wild) => this.bubble(p, wild));
    this.dragon.draw(dyn, fx, m, eye, time, dt, stage.sky.state.night, spots, this.wake);
    this.wreck.draw(dyn, fx, m, eye, time, dt, stage.sky.state.night, seasons.weather.rain < 0.3 && seasons.weather.gale < 0.6, spots, this.wake);
    this.wall.draw(dyn, fx, m.town ?? undefined, eye, dt, time, stage.sky.state.night, spots);
    this.buoys.draw(dyn, m, eye, time, dt, stage.sky.state.night, spots, this.wake);
    drawColumn(dyn, eye, time);
    drawRaces(dyn, m.run, eye, time, stage.sky.state.night, spots);
    this.drawNodes(m, dt, time);
    this.drawItems(m, dt, time, eye, marks.target ?? 0, marks.hideMe ? (m.players.get(m.you)?.carry ?? 0) : 0);
    this.angling.sea(dyn, fx, m, eye, this.wake, time);
    fx.stir(this.wake);
    this.ropes.draw(dyn, m, eye, dt, time);
    this.angling.lines(dyn, fx, m, eye, marks.rod, marks.hideMe ? marks.yaw : undefined, time, dt, stage.sky.state.night, spots);
    this.drawPlayers(m, dt, time, marks);
    this.shoppers.draw(dyn, dt, time, eye, own);
    drawPlaces(dyn, this.veils, this.terrain, m, stage.camera.position, time, stage.sky.state.night, spots);
    drawAim(dyn, marks.land ?? null, marks.arc ?? [], time);
    if (marks.below) drawBelow(dyn, marks.below, eye, time);
    if (marks.pings) drawPings(dyn, marks.pings, eye, time);
    if (marks.wires) this.drawWires(marks.wires, marks.from, marks.loose, time);
    for (const e of marks.ends ?? []) {
      const s = e.hot ? 0.055 + 0.007 * Math.sin(time * 9) : 0.034;
      // The same size on the screen, however far away.
      dotAhead(dyn, eye, e.p, (s * Math.max(1.7, len(sub(e.p, eye)))) / 1.7, marks.from === undefined ? 8 : 7, e.hot ? 3 : 1.8);
    }
    const slip = this.glide(marks.ghosts[0]?.p, dt);
    const shine = -0.42 - 0.12 * Math.sin(time * 5);
    for (const g of marks.ghosts) {
      // A kite is not set down with care.
      if (g.model.startsWith('c_kite')) continue;
      const worn = g.heat && g.heat > 0.5 ? g.heat : 0;
      this.ghost.lay(g.model, v3(g.p.x + slip.x, g.p.y + slip.y + (g.model === 'foundation' ? PROUD : 0), g.p.z + slip.z), g.q, 1.015, 1.015, 1.015, g.paint, 0.6, g.ok ? worn : 1, !g.ok ? 0 : g.model.startsWith('c_') ? -0.7 : shine);
    }
    for (const g of marks.ghosts) {
      // A sail is chosen by its cloth, a rudder by its blade.
      const shell = SHELL[g.model];
      const all = fittings(this.kit, g.model, g.q, partDef('bell').cfg!.start);
      for (const f of shell ? [{ model: shell, p: v3(), q: QID, size: 1, long: 1 }] : all)
        this.ghost.lay(f.model, add(add(g.p, slip), rotate(g.q, f.p)), qMul(g.q, f.q), f.size, f.size * f.long, f.size, g.paint, 0.6, g.ok ? 0 : 1, g.ok ? shine : 0);
    }
    if (marks.frame) drawFrame(dyn, marks.frame, slip, time);
    if (marks.spot) drawSpot(dyn, marks.spot, time);
    if (marks.arrow) {
      const { p, d } = marks.arrow;
      rod(dyn, addScaled(p, d, 0.3), addScaled(p, d, 0.85), 0.025, 3, 2.5);
      for (let i = 0; i < 4; i++) dyn.get('fx_spark').add(addScaled(p, d, 0.85 + i * 0.05), QID, 0.16 - i * 0.04, 0.16 - i * 0.04, 0.16 - i * 0.04, 3, 2.5);
    }
    const built = this.cover.update(m);
    const month = seasons.weather.season.map((v) => Math.round(v * 6)).join();
    if (built || month !== this.month) this.plants.clear(this.cover.over, seasons.weather.season);
    this.month = month;
    if (built) this.dress.clear();
    this.plants.sort();
    this.still.sort();
    this.dress.sort();
    this.lawn?.update(eye, time, built, this.cover.over);
    const me = m.players.get(m.you)?.track.p;
    this.pops.step(dt, dyn, fx, me ?? null);
    fx.step(dt, dyn, stage.smoke, stage.sky.state);
    dyn.end();
    this.parts.end();
    this.prints?.draw(dyn, m, seasons.weather, stage.camera, dt, time, this.walk, this.steps);
    this.ghost.end();
    this.haze.end();
    this.clear.end();
    for (const f of fx.flashes) spots.push({ x: f.p.x, y: f.p.y, z: f.p.z, k: f.k * 2, r: 16 });
    stage.lamps(spots);
    stage.drawSmoke();
  }
  /** How far behind its cell the ghost still is. */
  private glide(to: Vec | undefined, dt: number): Vec {
    const at = this.ghostAt;
    if (!to || !at || Math.hypot(to.x - at.x, to.y - at.y, to.z - at.z) > 1.6) {
      this.ghostAt = to ? { ...to } : null;
      return v3();
    }
    const k = 1 - Math.exp(-dt * 34);
    at.x += (to.x - at.x) * k;
    at.y += (to.y - at.y) * k;
    at.z += (to.z - at.z) * k;
    return sub(at, to);
  }

  private drawNodes(m: Mirror, dt: number, time: number): void {
    for (const n of this.nodes) {
      const left = (m.nodeLow.get(n.id) ?? 24) / 24;
      let hit = this.nodeHit.get(n.id) ?? 0;
      if (hit > 0) {
        hit -= dt;
        this.nodeHit.set(n.id, hit);
      }
      const k = n.s * (0.35 + 0.65 * Math.sqrt(Math.max(0, left)));
      const wob = hit > 0 ? Math.sin(hit * 50) * hit * 0.35 : 0;
      const plant = n.mat === 'bamboo' || n.mat === 'wood' || n.mat === 'latex';
      const sway = plant ? Math.sin(time * 1.1 + n.x) * 0.012 : 0;
      const turn = { x: Math.sin((wob + sway) / 2), y: Math.sin(n.id), z: 0, w: Math.cos(n.id) };
      const l = Math.hypot(turn.x, turn.y, turn.w);
      const q = qMul(this.leans.get(n.id)!, { x: turn.x / l, y: turn.y / l, z: 0, w: turn.w / l });
      const bare = n.mat === 'wood' && this.seasons.weather.season[3] > 0.1 + 0.8 * Math.abs(Math.sin(n.id));
      this.dyn.lay(bare ? 'n_wood_bare' : `n_${n.mat}`, v3(n.x, n.y - 0.06, n.z), q, k * (1 + wob * 0.2), k * (1 - wob * 0.2), k);
    }
  }

  private drawItems(m: Mirror, dt: number, time: number, eye: Vec, target: number, mine: number): void {
    this.steam += dt;
    const puff = this.steam > 0.22;
    if (puff) this.steam = 0;
    const held = new Map([...m.players.values()].map((p) => [p.carry, p]));
    this.critters.keep((id) => m.items.has(id));
    for (const i of m.items.values()) {
      if (i.boxed) continue;
      const r = sizeOf(i);
      const p = i.track.p;
      if (!held.has(i.id)) this.wake?.box(p, i.track.q, r, r, r);
      // Through the eyes, the arms with a load hang low, and the view over it is free.
      const low = i.id === mine ? LOW : 0;
      p.y -= low;
      this.dyn.mine(i.id);
      if (isFish(i.kind)) this.angling.item(this.dyn, this.fx, m, i, held.get(i.id), eye, time, dt, this.stage.sky.state.night, this.spots, i.id === target, i.id === mine);
      else this.drawItem(i, held.has(i.id), puff, dt, time, eye, i.id === target);
      p.y += low;
    }
    this.dyn.mine();
  }
  private drawItem(i: ItemView, held: boolean, puff: boolean, dt: number, time: number, eye: Vec, target: boolean): void {
    if (i.kind === 'star') return this.star.draw(this.dyn, this.fx, i, held, eye, dt, time, this.spots);
    if (i.kind === 'snow') return drawBall(this.dyn, i, target ? time : -1);
    if (isCritter(i.kind)) return this.critters.draw(this.dyn, i, held, dt, time);
    // Whoever draws the line draws what is at the end of it.
    if (isKite(i.kind) || i.kind === 'bob') return;
    if (i.kind === 'spool') return void this.dyn.get('t_kitespool').add(i.track.p, qMul(i.track.q, qAxis(v3(0, 0, 1), Math.PI / 2)), 1.2, 1.2, 1.2, 0, 1, 0, target ? -0.5 : 0);
    const d = cargoDef(i.kind as CargoKind);
    const p = i.track.p;
    if (i.broken) this.dyn.lay(`c_${i.kind}`, v3(p.x, p.y - 0.12, p.z), i.track.q, 1.15, 0.45, 1.15, 0, 0);
    else this.dyn.lay(`c_${i.kind}`, p, i.track.q, 1, 1, 1, i.load ? lookOf(i.load.mat)[1] : bandOf(i.kind, i.temp), i.kind === 'core' ? 0.8 + 0.3 * Math.sin(time * 3 + i.id) : 1, 0, target ? -0.5 - 0.15 * Math.sin(time * 5) : 0);
    if (i.kind === 'cream' && !i.broken) frostOf(this.dyn, i);
    if (!puff || d.t0 === undefined || i.broken) return;
    if (p.y < -0.3) {
      if (i.temp > 55) this.bubble(v3(p.x, p.y + 0.24, p.z), 0.3);
    } else if (i.kind === 'pho') simmer(this.fx, i, held);
    else if (i.kind === 'cream') drips(this.fx, i);
    else if (i.temp > 55) this.fx.add({ p: v3(p.x, p.y + 0.24, p.z), v: v3(0.1, 0.45, 0.05), size: 0.05, grow: 0.14, paint: 9, life: 1.2, drag: 0.6 });
    else if (i.temp < 0) this.fx.add({ p: v3(p.x + (Math.random() - 0.5) * 0.3, p.y - 0.1, p.z + (Math.random() - 0.5) * 0.3), v: v3(0, -0.2, 0), size: 0.05, grow: 0.12, paint: 7, life: 0.9, drag: 0.6 });
  }

  /** Frosty breath, sweat, or fire, so friends can see how a bean is doing. */
  private breath(p: PlayerView, dt: number): void {
    if ((p.soapy || p.sticky) && Math.random() < dt * 9) {
      const o = v3(p.track.p.x + (Math.random() - 0.5) * 0.6, p.track.p.y - 0.4 + Math.random() * 0.7, p.track.p.z + (Math.random() - 0.5) * 0.6);
      if (p.soapy) this.fx.add({ model: 'fx_bubble', p: o, v: v3((Math.random() - 0.5) * 0.5, 0.3, (Math.random() - 0.5) * 0.5), size: 0.05 + Math.random() * 0.06, paint: 0, life: 1.6, g: -0.2 });
      else this.fx.add({ p: v3(o.x, p.track.p.y - 0.55, o.z), v: v3(), size: 0.07, paint: 9, life: 1.4, drag: 9 });
    }
    if (p.track.p.y < -0.6 || (!p.freezing && !p.hot && !p.spicy) || Math.random() > dt * (p.spicy ? 22 : 7)) return;
    const at = p.track.p;
    const f = v3(Math.sin(p.faceNow), 0, Math.cos(p.faceNow));
    const mouth = v3(at.x + f.x * 0.3, at.y + 0.12, at.z + f.z * 0.3);
    if (p.spicy) this.fx.add({ p: mouth, v: v3(f.x * 3 + (Math.random() - 0.5), 0.3 + Math.random() * 0.5, f.z * 3 + (Math.random() - 0.5)), model: 'fx_spark', size: 0.09, grow: 0.1, paint: Math.random() < 0.5 ? 3 : 6, lit: 3, life: 0.35 });
    else if (p.freezing) this.fx.add({ p: mouth, v: v3(f.x * 0.6, 0.25, f.z * 0.6), size: 0.05, grow: 0.16, paint: 9, life: 1 });
    else this.fx.add({ p: v3(at.x + (Math.random() - 0.5) * 0.5, at.y + 0.4, at.z + (Math.random() - 0.5) * 0.5), v: v3(0, 0.4, 0), size: 0.035, paint: 7, life: 0.5, g: 5 });
  }

  /** Air from the mouth of a diver: a few bubbles with every breath, more while it works hard. */
  private bubbles(p: PlayerView, dt: number): void {
    const at = p.track.p;
    const puff = (this.time * 0.42 + p.id * 0.37) % 1 < 0.16;
    if (at.y > -0.4 || Math.random() > dt * (puff ? 26 : 1.2)) return;
    const [x, z] = [Math.sin(p.faceNow), Math.cos(p.faceNow)];
    this.bubble(v3(at.x + x * 0.36 + (Math.random() - 0.5) * 0.1, at.y + 0.12, at.z + z * 0.36 + (Math.random() - 0.5) * 0.1), 0.35);
  }
  /** One bubble on its way up; it is gone when it reaches the surface. */
  private bubble(p: Vec, wild: number): void {
    const up = 1 + Math.random() * 0.7;
    this.fx.add({ model: 'fx_bubble', p, v: v3((Math.random() - 0.5) * wild, up, (Math.random() - 0.5) * wild), size: 0.022 + Math.random() ** 2 * 0.06, grow: 0.012, paint: 9, life: Math.min(3.2, Math.max(0.1, -p.y / (up + 0.5))), g: -1.1, drag: 0.7 });
  }

  /** A foot comes down where its swing ends, a quarter turn into its phase; after a leap both do. News of a friend's landing comes before the picture has them down. A floor somebody builds on is gone for a moment, and that is no leap. */
  private tread(m: Mirror, p: PlayerView, w: { phase: number; speed: number; air: number }, was: number, rise: number, dt: number): void {
    const falls = w.air > 0 && rise < -1;
    const stands = !falls && p.grounded && !p.seated && !p.rides && !p.flies && !p.roll && !p.swim;
    const down = stands && w.air > 0.1 ? [0] : stands && w.speed > 0.4 ? [1, -1].filter((s) => Math.floor((w.phase + (s - 2) * (Math.PI / 2)) / (2 * Math.PI)) !== Math.floor((was + (s - 2) * (Math.PI / 2)) / (2 * Math.PI))) : [];
    w.air = falls || (!p.grounded && !p.swim) ? w.air + dt : 0;
    for (const side of down) {
      this.steps.push({ id: p.id, side });
      this.onStep({ at: p.track.p, speed: side ? w.speed : 7, own: p.id === m.you, on: partUnder(m, p.track.p) });
    }
  }

  private drawPlayers(m: Mirror, dt: number, time: number, marks: Marks): void {
    this.steps.length = 0;
    for (const p of m.players.values()) {
      let w = this.walk.get(p.id);
      if (!w) this.walk.set(p.id, (w = { phase: 0, last: { ...p.track.p }, speed: 0, vy: 0, kite: 0, ball: 0, turn: 0, slip: 0, air: 0 }));
      const d = sub(p.track.p, w.last);
      // Whoever only stands on something that moves does not walk.
      const sp = dt > 0 && (p.strides || !p.grounded || p.roll) ? Math.min(26, Math.hypot(d.x, d.z) / dt) : 0;
      w.speed += (sp - w.speed) * Math.min(1, dt * 10);
      w.vy += ((dt > 0 ? d.y / dt : 0) - w.vy) * Math.min(1, dt * 12);
      // Feet that do not push while the bean goes on: it glides over the ice.
      const glides = p.grounded && !p.strides && !p.seated && !p.rides && !p.roll && dt > 0 && onIce(p.track.p.x, p.track.p.z) ? Math.min(1, Math.hypot(d.x, d.z) / dt / 3) : 0;
      w.slip += (glides - w.slip) * Math.min(1, dt * 7);
      w.last = { ...p.track.p };
      this.breath(p, dt);
      w.kite = p.glide ? Math.min(1, w.kite + dt * 4.5) : Math.max(0, w.kite - dt * 7);
      w.ball = p.roll ? w.ball + (w.speed * dt) / 0.4 : 0;
      if (!p.seated && !p.rides && !p.flies) this.wake?.box(p.track.p, QID, 0.22, 0.5, 0.22, p.swim ? Math.min(0.5, w.speed * 0.13) : 0);
      if (p.glide || p.roll) trail(this.fx, p.track.p, v3(dt > 0 ? d.x / dt : 0, w.vy, dt > 0 ? d.z / dt : 0), p.roll, p.grounded, p.color, dt);
      const was = w.phase;
      w.phase += Math.min(w.speed, 9) * dt * 2.9 + (w.speed > 0.4 ? dt * 3 : 0);
      this.tread(m, p, w, was, dt > 0 ? d.y / dt : 0, dt);
      if (p.id === m.you && marks.hideMe && p.lamp && marks.yaw !== undefined) this.march.own(p, this.stage.camera.position, marks.yaw);
      if (p.id === m.you ? marks.hideMe : inFace(p.track.p, this.stage.camera.position)) continue;
      const still = w.speed < 0.3 && !p.seated && !p.rides && !p.flies && !p.roll;
      const emote = m.shown - p.emoteAt < 3.2 ? p.emote : still && this.tug.cheers(m, p.id) ? 2 : 0;
      const eye = this.stage.camera.position;
      const poses = !!marks.posing && still && p.id !== m.you && !p.carry && !p.haul && !p.rope && Math.hypot(eye.x - p.track.p.x, eye.y - p.track.p.y, eye.z - p.track.p.z) < 9;
      w.turn += ((poses ? 1 : 0) - w.turn) * Math.min(1, dt * 7);
      const to = Math.atan2(eye.x - p.track.p.x, eye.z - p.track.p.z) - p.faceNow;
      // In a picture of yourself you look into the lens, whatever you are doing, except in a seat. With a load the rules turn you.
      const face = p.id === m.you && marks.face !== undefined && lionOf(m.lions, p.id)?.tail !== p.id && !p.seated && !p.roll && !p.carry && !p.haul ? marks.face : p.faceNow + Math.atan2(Math.sin(to), Math.cos(to)) * w.turn;
      // Whoever has just taken a picture still has the camera up.
      const sticks = p.seated || p.carry || p.haul || p.rope || p.roll || p.glide ? undefined : band.sticks(p.id, time);
      const shoots = (this.shooting.get(p.id) ?? 0) > time && !p.carry && !p.haul && !p.rope && !p.glide && !p.roll;
      if (shoots) this.dyn.get('b_camera').add(v3(p.track.p.x + Math.sin(face) * 0.36, p.track.p.y + 0.13, p.track.p.z + Math.cos(face) * 0.36), qYaw(face));
      const flies = p.rope ? this.flown.find((k) => k.who === p.id) : undefined;
      const spool = flies && { up: Math.atan2(flies.p.y - p.track.p.y, Math.hypot(flies.p.x - p.track.p.x, flies.p.z - p.track.p.z)), pull: flies.pull };
      const rod = this.angling.hands(p);
      const flank = !!p.carry && this.flown.some((k) => k.held === p.id);
      const hang = this.ropes.lead.get(p.id);
      // The body is in line with the rope, below the hands.
      const at = hang ? addScaled(v3(p.track.p.x, p.track.p.y + HANG, p.track.p.z), hang, -HANG) : p.track.p;
      drawBean(this.dyn, { at, hang, face: sticks ? Math.atan2(DRUM_AT.x - at.x, DRUM_AT.z - at.z) : face, sticks, speed: p.seated ? 0 : Math.max(w.speed, 3.6 * w.slip), phase: w.slip > 0.1 && w.speed < 1 ? 1.15 + 0.4 * Math.sin(time * 2.4) : w.phase, grounded: p.grounded || p.seated, swim: p.swim || p.held, dive: p.dive, lifting: p.lifting, seated: p.seated || p.rides || p.flies, tug: holds(m.pull, p.id), falls: this.tug.falls(m, p.id), spool, rod, flank, cradle: this.angling.fish.arms.get(p.id), says: p.says > m.shown, cord: p.rope > 0 && !p.carry && !rod ? { up: this.ropes.raise.get(p.id) ?? 0, pull: p.pulls } : undefined, carry: p.carry > 0 || p.haul > 0 || p.rope > 0 || shoots || this.lions.under.has(p.id), holds: p.lamp && !shoots ? (hand, turn) => this.march.carry(p, hand, turn) : undefined, pitch: shoots ? 0.2 : p.pitch, color: p.dust ? (p.dust === 'flour' ? 9 : 10) : p.color, whack: this.pots.stick(m, p.id), hat: this.lions.under.has(p.id) ? undefined : `h_${p.hat || hatOf(p.color)}`, emote, time: time + p.id, vy: p.seated || p.rides || p.flies || w.kite ? 0 : w.vy, glow: 0.85, kite: w.kite, roll: p.roll ? w.ball : undefined, sash: sashOf(p.color), pack: !this.lions.under.has(p.id) && !p.seated && !p.rides && !p.flies });
      if (p.dive || p.rides) this.bubbles(p, dt);
      else if (p.swim && w.speed > 0.5) for (let i = 0; i < 3; i++) if (Math.random() < dt * 14) this.fx.drop(v3(p.track.p.x + (Math.random() - 0.5) * 0.5, 0.02, p.track.p.z + (Math.random() - 0.5) * 0.5), v3((Math.random() - 0.5) * 1.8, 0.8 + Math.random() * 1.4, (Math.random() - 0.5) * 1.8), 0.01 + Math.random() * 0.016, 0);
      else if (p.grounded && !p.seated && !p.roll && w.speed > 5.6 && Math.random() < dt * 9) this.fx.puff(v3(p.track.p.x, p.track.p.y - 0.58, p.track.p.z), 1, 0.5, 9, 0.06, 0.45);
    }
  }

  private drawWires(c: ConView, from: number | undefined, loose: Vec | null | undefined, time: number): void {
    const wire = (pa: Vec, pb: Vec, paint: number, on: boolean): void => {
      const mid = v3((pa.x + pb.x) / 2, Math.max(pa.y, pb.y) + 0.34 + Math.hypot(pa.x - pb.x, pa.z - pb.z) * 0.08, (pa.z + pb.z) / 2);
      const at = (t: number): Vec => {
        const u = 1 - t;
        return v3(u * u * pa.x + 2 * u * t * mid.x + t * t * pb.x, u * u * pa.y + 2 * u * t * mid.y + t * t * pb.y, u * u * pa.z + 2 * u * t * mid.z + t * t * pb.z);
      };
      for (let i = 0; i < 8; i++) rod(this.dyn, at(i / 8), at((i + 1) / 8), 0.018, paint, on ? 2.2 : 0.7);
      for (let i = 0; i < 2; i++) this.dyn.get('fx_spark').add(at((time * (on ? 0.9 : 0.35) + i / 2) % 1), QID, 0.09, 0.09, 0.09, paint, on ? 4 : 1.6);
    };
    for (const w of c.wires) {
      const a = c.byId.get(w.a);
      const b = c.byId.get(w.b);
      if (a && b) wire(partPose(c, a).p, partPose(c, b).p, w.s < 0 ? 1 : 3, Math.abs(c.effort.get(a.id) ?? 0) > 0.02 || !!a.on);
    }
    const f = from === undefined ? undefined : c.byId.get(from);
    if (f && loose) wire(partPose(c, f).p, loose, 7, false);
    if (f) this.dyn.get('fx_spark').add(addScaled(partPose(c, f).p, v3(0, 1, 0), 0.5 + 0.06 * Math.sin(time * 6)), QID, 0.16, 0.16, 0.16, 4, 3);
  }

  /** Puffs, sparks and flashes for things that just happened. */
  events(list: readonly WorldEvent[], m: Mirror, eye: Vec): void {
    const { fx } = this;
    for (const e of list) {
      if (this.angling.event(e, m, fx, this.time)) continue;
      switch (e.t) {
        case 'bolt':
          this.seasons.strike(e.at, this.time);
          this.fx.sparks(e.at, 40, 9, 9, 0.7);
          this.fx.puff(e.at, 10, 2.4, 9, 0.4, 1.4);
          break;
        case 'boom':
          fx.sparks(e.at, 90, 13, 6, 1.1, 7);
          fx.sparks(e.at, 40, 8, 3, 0.8, 5);
          fx.puff(e.at, 46, 6.5, 10, 0.5, 1.5);
          fx.flashes.push({ p: e.at, k: 4 });
          break;
        case 'break':
          fx.puff(e.at, 12, 2.6, 0, 0.13, 0.8);
          fx.sparks(e.at, 10, 4, 3, 0.5);
          break;
        case 'smash':
        case 'hit':
          fx.puff(e.at, 5, 1.8, 9, 0.09, 0.5);
          break;
        case 'snow':
          flakes(fx, e.at, e.k);
          break;
        case 'warp':
          fx.sparks(e.at, 34, 4.2, 3, 0.9, 2);
          fx.puff(e.at, 12, 1.8, 3, 0.16, 0.8);
          break;
        case 'splash':
          fx.splash(e.at, 1, 0.38);
          break;
        case 'dive':
          for (let i = 0; i < 26; i++) this.bubble(v3(e.at.x + (Math.random() - 0.5) * 0.7, Math.min(-0.15, e.at.y) - Math.random() * 0.9, e.at.z + (Math.random() - 0.5) * 0.7), 1.2);
          fx.splash(e.at, 0.5, 0.3);
          break;
        case 'gasp':
          for (let i = 0; i < 34; i++) this.bubble(v3(e.at.x + (Math.random() - 0.5) * 0.5, Math.min(-0.2, e.at.y + Math.random() * 0.4), e.at.z + (Math.random() - 0.5) * 0.5), 1.6);
          break;
        case 'pearl':
          fx.sparks(e.at, 40, 2.6, 9, 1.4, -0.6, 0.05);
          fx.sparks(e.at, 18, 1.6, 7, 1.8, -0.9, 0.06);
          for (let i = 0; i < 20; i++) this.bubble(v3(e.at.x + (Math.random() - 0.5) * 0.6, e.at.y, e.at.z + (Math.random() - 0.5) * 0.6), 1.2);
          fx.flashes.push({ p: { ...e.at }, k: 1.4 });
          break;
        case 'carp':
          this.springs.feed(e.at, this.time);
          for (let i = 0; i < 5; i++) fx.splash(v3(e.at.x + (Math.random() - 0.5) * 1.2, 0, e.at.z + (Math.random() - 0.5) * 1.2), 0.12 + Math.random() * 0.2, undefined, e.at.y);
          break;
        case 'gem':
          fx.sparks(e.at, 70, 5, 9, 1.6, 1, 0.09);
          fx.sparks(e.at, 40, 3, 3, 2, -0.4, 0.07);
          fx.flashes.push({ p: { ...e.at }, k: 3 });
          break;
        case 'photo':
          if (e.who === m.you) break;
          this.shooting.set(e.who, this.time + 1.6);
          fx.flashes.push({ p: { ...e.at }, k: 2.4 });
          break;
        case 'bell':
          this.wreck.ring(this.time);
          for (let i = 0; i < 10; i++) this.bubble(v3(e.at.x + (Math.random() - 0.5) * 0.5, e.at.y, e.at.z + (Math.random() - 0.5) * 0.5), 0.8);
          break;
        case 'toll':
          this.machines.bells.strike(e.p, e.k, e.how === 'hum');
          if (calls(e)) this.springs.call(e.at, this.time);
          // The sound can be seen, too.
          if (e.how === 'hum') fx.wave(e.at, 10, 1.4, 7, 0.03);
          else if (e.how !== 'wind') fx.wave(e.at, 26, 2 + 2.6 * e.k, 3, 0.036);
          break;
        case 'whack':
        case 'pot':
        case 'call':
          this.pots.event(e, fx, m);
          break;
        case 'chest':
          fx.sparks(e.at, 46, 3.6, 3, 1.3, 5, 0.07);
          fx.sparks(e.at, 20, 2.4, 6, 1.6, 2, 0.05);
          fx.puff(e.at, 12, 1.6, 9, 0.14, 0.9);
          fx.flashes.push({ p: { ...e.at }, k: 1.8 });
          break;
        case 'steam':
          fx.puff(e.at, 16, 1.2, 9, 0.2, 1.4);
          break;
        case 'land':
          fx.puff(v3(e.at.x, e.at.y - 0.55, e.at.z), 7, 1.8, 9, 0.08, 0.45);
          break;
        case 'bounce':
          if (e.k !== undefined) {
            this.reef.strike(e.at, m.shown, e.k);
            for (let i = 0; i < (e.k % 1 ? 16 : 9); i++) this.bubble(v3(e.at.x + (Math.random() - 0.5) * 1.3, e.at.y + 0.3, e.at.z + (Math.random() - 0.5) * 1.3), 0.9);
            if (e.k % 1) fx.sparks(v3(e.at.x, e.at.y + 0.5, e.at.z), 18, 2.2, 3, 0.8, -0.5, 0.05);
            break;
          }
          fx.puff(v3(e.at.x, e.at.y - 0.5, e.at.z), 8, 2, 8, 0.09, 0.5);
          break;
        case 'chime':
          this.reef.chime(e.k, m.shown);
          fx.sparks(e.at, 26 + 14 * e.k, 3.2, 3, 1.1, 2.5, 0.06);
          if (e.k > 1) fx.confetti(e.at, 60);
          fx.flashes.push({ p: { ...e.at }, k: 1.2 + 0.5 * e.k });
          break;
        case 'puff':
          if (e.hot) fx.sparks(v3(e.at.x, e.at.y - 0.5, e.at.z), 26, 6, 6, 0.5, 5);
          fx.puff(v3(e.at.x, e.at.y - 0.5, e.at.z), 12, 2.2, e.hot ? 6 : 4, 0.13, 0.8);
          break;
        case 'eat':
          fx.puff(v3(e.at.x, e.at.y + 0.3, e.at.z), 5, 0.8, e.drink ? 7 : 3, 0.05, 0.5);
          break;
        case 'smear':
          fx.puff(v3(e.at.x, e.at.y + 0.3, e.at.z), 5, 0.9, e.mat === 'water' ? 7 : 9, 0.06, 0.45);
          break;
        case 'cry':
          if (e.mad) fx.puff(v3(e.at.x, e.at.y + 0.35, e.at.z), 4, 1.2, e.kind === 'pig' ? 8 : 9, 0.05, 0.5);
          break;
        case 'dig':
          fx.sparks(e.at, 9, 3.2, 6, 0.7, 9, 0.07);
          fx.puff(v3(e.at.x, e.at.y - 0.15, e.at.z), 6, 1.6, 6, 0.11, 0.6);
          break;
        case 'egg':
          fx.add({ model: 'fx_egg', p: v3(e.at.x, e.at.y + 0.2, e.at.z), v: v3(0, 2.6, 0), size: 0.2, paint: 0, life: 1.5, g: 2.2, drag: 0.8 });
          fx.puff(e.at, 8, 1.3, 9, 0.07, 0.6);
          break;
        case 'jar':
          fx.add({ model: 'fx_jar', p: v3(e.at.x, e.at.y, e.at.z), v: v3(0, 3.4, 0), size: 0.55, paint: 0, life: 2.4, g: 2.6, drag: 1.1 });
          fx.confetti(v3(e.at.x, e.at.y + 0.4, e.at.z), 50);
          fx.sparks(v3(e.at.x, e.at.y + 0.3, e.at.z), 40, 6, 3, 1, 7);
          break;
        case 'burst':
          fx.sparks(v3(e.at.x, e.at.y - 0.4, e.at.z), 60, 9, 7, 1.1, 9);
          fx.puff(v3(e.at.x, e.at.y - 0.5, e.at.z), 26, 3.4, 9, 0.2, 1.3);
          break;
        case 'spoil':
          fx.puff(e.at, 10, 1.4, 4, 0.12, 1);
          break;
        case 'mine': {
          fx.puff(e.at, 6, 1.8, 0, 0.08, 0.5);
          const n = this.nodes.find((q) => Math.hypot(q.x - e.at.x, q.z - e.at.z) < 0.8);
          if (n) this.nodeHit.set(n.id, 0.35);
          break;
        }
        case 'place':
          this.machines.hello(e.at, (e.n ?? 0) * ZIP);
          if (!e.n || e.n % 3 === 0) this.soon.push({ at: this.time + (e.n ?? 0) * ZIP, run: () => fx.puff(v3(e.at.x, e.at.y - 0.2, e.at.z), e.n ? 5 : 8, 1.7, 9, 0.06, 0.4) });
          break;
        case 'deliver': {
          this.pops.leave(`c_${e.kind}`, e.at, QID, 0, 0.45, 0.9);
          fx.sparks(e.at, 16, 2.6, 3, 0.6, 2);
          const z = ZONES[e.to];
          const n = e.xu ? 70 : 34;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            const c = v3(Math.cos(a), 0, Math.sin(a));
            fx.add({ model: 'fx_spark', p: v3(z.x + c.x * z.r, z.y + 0.12, z.z + c.z * z.r), v: v3(c.x * 2.2, e.xu ? 3.6 : 1.8, c.z * 2.2), size: e.xu ? 0.11 : 0.08, paint: 3, lit: 3.4, life: 0.8, g: 5, drag: 1.4 });
          }
          this.cheers.push({ at: v3(z.x, z.y, z.z), until: this.time + (e.xu ? 6 : 1.8) });
          if (!e.xu) break;
          this.pops.burst(v3(e.at.x, e.at.y + 0.3, e.at.z), e.xu);
          fx.confetti(v3(z.x, z.y + 0.6, z.z), 90);
          fx.flashes.push({ p: v3(e.at.x, e.at.y + 1, e.at.z), k: 2 });
          break;
        }
        case 'remove':
          this.machines.bye(m, e.at, this.pops);
          fx.puff(e.at, 7, 1.5, 0, 0.09, 0.5);
          break;
        case 'grab':
          fx.sparks(e.at, 7, 1.7, 3, 0.4, 2);
          break;
        case 'sale':
          this.shoppers.add(m, e.con, e.part, e.mat, e.xu, eye);
          break;
        case 'flame':
          fx.sparks(e.at, 24, 3.6, 3, 0.7, 1.5);
          fx.sparks(e.at, 12, 1.6, 6, 1.2, -1.2);
          fx.flashes.push({ p: { ...e.at }, k: 1.6 });
          break;
        case 'ring': {
          const d = alongRing(e.at);
          const last = e.k === 0;
          for (const p of rimOf(e.at, last ? 60 : 30)) fx.add({ model: 'fx_spark', p, v: v3(d.x * 5 + (p.x - e.at.x) * 0.9, d.y * 5 + (p.y - e.at.y) * 0.9 + (last ? 2 : 0), d.z * 5 + (p.z - e.at.z) * 0.9), size: last ? 0.13 : 0.09, paint: last ? 1 + Math.floor(Math.random() * 8) : 3, lit: 4, life: last ? 1.3 : 0.6, g: last ? 3 : 0, drag: 2 });
          if (last) fx.confetti(e.at, 90);
          fx.flashes.push({ p: { ...e.at }, k: last ? 2.4 : 1 });
          break;
        }
        case 'star':
          if (!e.landed) break;
          fx.sparks(e.at, 90, 12, 3, 1.2, 8);
          fx.sparks(e.at, 40, 6, 6, 1.6, 2);
          fx.puff(e.at, 40, 5.5, 9, 0.4, 1.6);
          fx.flashes.push({ p: { ...e.at }, k: 5 });
          break;
        case 'open':
          fx.puff(v3(e.at.x, e.at.y + 1.1, e.at.z), 7, 1.6, 9, 0.07, 0.4);
          break;
        case 'roll':
          fx.puff(v3(e.at.x, e.at.y - 0.4, e.at.z), 12, 2.4, 9, 0.1, 0.5);
          break;
        case 'tie':
          fx.puff(e.at, 5, 0.9, 9, 0.05, 0.4);
          break;
        case 'snap':
          this.ropes.tear(e.rope, this.time);
          fx.puff(e.at, 14, 2.6, 0, 0.09, 0.7);
          break;
        case 'toss':
          fx.puff(e.at, 9, 2, 9, 0.09, 0.5);
          break;
        case 'wire':
          fx.sparks(e.at, 12, 2, 7, 0.4, 2);
          break;
        case 'rocket':
          fx.puff(e.at, 16, 3, 9, 0.22, 1.1);
          break;
        case 'beat': {
          const round = band.heard(e, m.you, this.time);
          fx.sparks(v3(e.at.x, e.at.y + 0.5, e.at.z), 3 + Math.round(9 * band.swing(this.time)), 3, 3 + (e.who % 5), 0.6, 3);
          if (round) fx.shell(v3(e.at.x, e.at.y + 0.8, e.at.z), v3((Math.random() - 0.5) * 0.3, 1.2, (Math.random() - 0.5) * 0.3), 1 + Math.floor(Math.random() * 8), (p) => this.onBang(p));
          break;
        }
        case 'sap':
          this.fair.event(fx, e, m.you);
          break;
        case 'luck':
          this.luck.event(fx, e);
          break;
        case 'lamp':
        case 'float':
          this.march.event(fx, e);
          break;
        case 'tug':
          this.tug.event(fx, e);
          if (e.what === 'won') this.cheers.push({ at: e.at, until: this.time + 5 });
          break;
        case 'firework':
          fx.shell(e.at, e.dir, e.paint % PAINTS.length, (p) => this.onBang(p));
          break;
      }
    }
  }
  onBang: (p: Vec) => void = () => {};
  onStep: (s: Step) => void = () => {};
  itemPoint(i: ItemView): Vec {
    return addScaled(i.track.p, v3(0, 1, 0), 0.45);
  }
  /** Direction the front of a part points at, for tooltips and arrows. */
  static front(c: ConView, id: number): Vec {
    const p = c.byId.get(id);
    return p ? rotate(partPose(c, p).q, v3(0, 1, 0)) : v3(0, 1, 0);
  }
}
