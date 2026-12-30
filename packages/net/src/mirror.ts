import { BREATH, CellMap, climateAt, makerName, mayChange, type Cargo, type CastState, type Climate, type Construct, type FxId, type Part, type LionsState, type PotsState, type Quat, type Run, type TownState, tugAt, type TugState, type Vec, type WorldEvent, type Note, v3 } from '@starlight/sim';
import { speechOf } from './gossip';
import type { GaugeRow, RopeRow, Said, ServerMsg } from './protocol';

interface Sample {
  t: number;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}
/** Recent poses of one moving thing, read back smoothly at any moment. */
export class Track {
  private s: Sample[] = [];
  readonly p: Vec = v3();
  readonly q: Quat = { x: 0, y: 0, z: 0, w: 1 };
  push(t: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, gap: number): void {
    const last = this.s[this.s.length - 1];
    if (last && t <= last.t) this.s.length = 0;
    // Asleep things send nothing: hold the last pose until just before the new one.
    else if (last && t - last.t > gap * 1.8) this.s.push({ ...last, t: t - gap });
    this.s.push({ t, x, y, z, qx, qy, qz, qw });
    // Two may have come at once: taking one away each time would let the list grow for as long as the game runs.
    while (this.s.length > 10) this.s.shift();
  }
  /** Speed at a moment, m/s; asleep things have none. */
  pace(t: number): number {
    const [a, b] = this.s.slice(-2);
    return !b || t - b.t > 0.4 || b.t <= a.t ? 0 : Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / (b.t - a.t);
  }
  /** The same with its direction. */
  speed(t: number): Vec {
    const [a, b] = this.s.slice(-2);
    const k = !b || t - b.t > 0.4 || b.t <= a.t ? 0 : 1 / (b.t - a.t);
    return k ? v3((b.x - a.x) * k, (b.y - a.y) * k, (b.z - a.z) * k) : v3();
  }
  read(t: number): void {
    const s = this.s;
    if (!s.length) return;
    let i = s.length - 1;
    while (i > 0 && s[i - 1].t > t) i--;
    const b = s[i];
    const a = i > 0 ? s[i - 1] : b;
    const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
    // Far jumps (respawn) are not smoothed.
    const far = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) > 6;
    const u = far ? 1 : k;
    this.p.x = a.x + (b.x - a.x) * u;
    this.p.y = a.y + (b.y - a.y) * u;
    this.p.z = a.z + (b.z - a.z) * u;
    const sign = a.qx * b.qx + a.qy * b.qy + a.qz * b.qz + a.qw * b.qw < 0 ? -1 : 1;
    let x = a.qx + (b.qx * sign - a.qx) * u;
    let y = a.qy + (b.qy * sign - a.qy) * u;
    let z = a.qz + (b.qz * sign - a.qz) * u;
    let w = a.qw + (b.qw * sign - a.qw) * u;
    const l = Math.hypot(x, y, z, w) || 1;
    x /= l;
    y /= l;
    z /= l;
    w /= l;
    this.q.x = x;
    this.q.y = y;
    this.q.z = z;
    this.q.w = w;
  }
}

export interface ConView {
  id: number;
  parts: Part[];
  byId: Map<number, Part>;
  cells: CellMap;
  wires: Construct['wires'];
  live: boolean;
  name?: string;
  /** Number of its maker in the deeds, 0 for everybody's. */
  owner: number;
  anchored: boolean;
  bodies: Map<number, Track>;
  effort: Map<number, number>;
  served: number;
  stored: number;
  demand: number;
  supply: number;
  stress: Map<number, number>;
  /** Grows with every change of parts or wires. */
  rev: number;
}
export interface ItemView {
  id: number;
  kind: string;
  order: number;
  /** What is in a crate for a stall. */
  load?: Cargo['load'];
  track: Track;
  temp: number;
  broken: boolean;
  boxed: boolean;
  /** Radius of a snowball or a fish, and whether it has a face. */
  r?: number;
  face?: boolean;
  /** Notes of a bell an animal comes to, a bit for each. */
  ear: number;
  /** A kite that is in the air. */
  up?: boolean;
  /** Of a fish: how it is. */
  fin?: Fin;
}
export interface Fin {
  alive: boolean;
  puffed: boolean;
  /** On the run, or with nothing left in it. */
  runs: boolean;
  spent: boolean;
  /** 0..1. */
  fresh: number;
}
export interface PlayerView {
  id: number;
  name: string;
  color: number;
  hat: string;
  /** Number in the deeds of the town. */
  folk: number;
  /** Has lost the line; the town waits for them. */
  away: boolean;
  /** Writes to the others just now, and speaks until then, by the time of the world. */
  writes: boolean;
  says: number;
  track: Track;
  face: number;
  faceNow: number;
  pitch: number;
  grounded: boolean;
  swim: boolean;
  seated: boolean;
  /** Since then it sits, or did last, by the time of the world. */
  sat: number;
  freezing: boolean;
  hot: boolean;
  spicy: boolean;
  soapy: boolean;
  sticky: boolean;
  /** Something holds this bean up, or it holds a friend up itself. */
  held: boolean;
  lifting: boolean;
  /** Hangs under an open lantern. */
  glide: boolean;
  roll: boolean;
  /** Swims under water. */
  dive: boolean;
  /** Holds on to the old turtle under water. */
  rides: boolean;
  /** Sits on the back of the dragon. */
  flies: boolean;
  /** Its paper lantern: 0 none, 1 out, 2 about to go out, 3 burns well. */
  lamp: number;
  /** White or black from head to foot, out of a clay pot. */
  dust?: 'flour' | 'soot';
  /** Its legs move it, and not only the floor it stands on. */
  strides: boolean;
  /** The own bean is shown ahead of the news: whether it stands in the picture. */
  feet?: boolean;
  /** Pulls the rope in its hands in. */
  pulls: boolean;
  carry: number;
  emote: number;
  emoteAt: number;
  /** Goods or machine it helps to carry, 0 for none. */
  haul: number;
  /** Rope in its hands, 0 for none. */
  rope: number;
  /** Has a fishing rod out. */
  rod: boolean;
}

/** Never the same number twice, not in another copy of the town either: what is drawn goes by it. */
let revs = 0;

/** The player's picture of the world, built only from server messages. */
export class Mirror {
  you = 0;
  online = false;
  time = 0;
  /** Number of the last own input the newest snapshot knows of, 0 when it tells of none. */
  heard = 0;
  town?: TownState;
  readonly cons = new Map<number, ConView>();
  readonly items = new Map<number, ItemView>();
  readonly players = new Map<number, PlayerView>();
  readonly ropes = new Map<number, RopeRow>();
  /** Fishing lines, by the number of their rope. */
  readonly casts = new Map<number, CastState>();
  readonly nodeLow = new Map<number, number>();
  /** The race this player is in. */
  run: Run | null = null;
  /** The tug of war as told, and how the rope and everybody on it look just now. */
  tug: TugState | null = null;
  pull: ReturnType<typeof tugAt> | null = null;
  /** The clay pots on the festival ground, and who wears a cloth over the eyes. */
  pots: PotsState | null = null;
  /** Who is in which lion, and the luck that hangs for them. */
  lions: LionsState | null = null;
  private cloth = new Track();
  private clothV = 0;
  /** The player's own body, as last reported. */
  me: { fx: [FxId, number][]; feel: number; air: number; lung: number; at: number } = { fx: [], feel: 0, air: BREATH, lung: BREATH, at: 0 };
  /** World time shown on screen. */
  shown = 0;
  onEvents: (e: WorldEvent[]) => void = () => {};
  onNote: (n: Note) => void = () => {};
  /** Somebody says something. `onPast`: what was said before this page came in. */
  onChat: (s: Said) => void = () => {};
  onPast: (past: Said[]) => void = () => {};
  onTown: (t: TownState) => void = () => {};
  private gap = 1 / 60;
  private lastSnap = 0;

  /** Season and weather over the town. */
  get sky(): Climate {
    return climateAt(this.shown, this.town?.wish);
  }
  /** This player's number in the deeds of the town. */
  get folk(): number {
    return this.players.get(this.you)?.folk ?? 0;
  }
  /** Somebody else has these goods in their arms. */
  taken(item: number): boolean {
    for (const p of this.players.values()) if (p.carry === item && p.id !== this.you) return true;
    return false;
  }
  /** Why this player may not change that thing, if so. */
  locked(c: ConView): string | undefined {
    const d = this.town?.deeds;
    return d && !mayChange(d, this.folk, c.owner) ? `Đồ của ${makerName(d, c.owner)}` : undefined;
  }

  take(m: ServerMsg): void {
    switch (m.t) {
      case 'welcome':
        this.you = m.you;
        this.online = m.online;
        return;
      case 'who': {
        const ids = new Set(m.players.map((p) => p.id));
        for (const id of this.players.keys()) if (!ids.has(id)) this.players.delete(id);
        for (const p of m.players) {
          const v = this.player(p.id);
          v.name = p.name;
          v.color = p.color;
          v.hat = p.hat;
          v.folk = p.folk;
          v.away = p.away;
        }
        if (this.town) this.onTown(this.town);
        return;
      }
      case 'items': {
        const ids = new Set(m.items.map((i) => i.id));
        for (const id of this.items.keys()) if (!ids.has(id)) this.items.delete(id);
        for (const i of m.items) if (!this.items.has(i.id)) this.items.set(i.id, { ...i, track: new Track(), temp: 28, broken: false, boxed: false, ear: 0 });
        return;
      }
      case 'con': {
        const old = this.cons.get(m.con.id);
        const parts = m.con.parts;
        const v: ConView = {
          id: m.con.id, parts, byId: new Map(parts.map((p) => [p.id, p])), cells: new CellMap(parts), wires: m.con.wires, live: m.con.live, name: m.con.name, owner: m.con.owner, anchored: parts.some((p) => p.kind === 'foundation'),
          bodies: new Map(), effort: old?.effort ?? new Map(), served: old?.served ?? 1, stored: old?.stored ?? 0, demand: old?.demand ?? 0, supply: old?.supply ?? 0, stress: old?.stress ?? new Map(), rev: ++revs,
        };
        for (const b of m.bodies) {
          const t = old?.bodies.get(b[1]) ?? new Track();
          t.push(this.time, b[2], b[3], b[4], b[5], b[6], b[7], b[8], this.gap);
          v.bodies.set(b[1], t);
        }
        this.cons.set(v.id, v);
        return;
      }
      case 'gone':
        for (const id of m.ids) this.cons.delete(id);
        return;
      case 'snap': {
        if (m.time > this.time) {
          const g = m.time - this.lastSnap;
          if (g > 0 && g < 0.3) this.gap = g;
          this.lastSnap = m.time;
          if (m.time - this.time > 5) this.shown = m.time;
        }
        this.time = m.time;
        this.heard = m.heard?.find(([who]) => who === this.you)?.[1] ?? 0;
        for (const b of m.bodies) this.cons.get(b[0])?.bodies.get(b[1])?.push(m.time, b[2], b[3], b[4], b[5], b[6], b[7], b[8], this.gap);
        for (const i of m.items) {
          const v = this.items.get(i[0]);
          if (!v) continue;
          v.track.push(m.time, i[1], i[2], i[3], i[4], i[5], i[6], i[7], this.gap);
          v.temp = i[8];
          v.broken = (i[9] & 1) > 0;
          v.boxed = (i[9] & 2) > 0;
          v.face = (i[9] & 4) > 0;
          v.ear = (i[9] >> 3) & 255;
          v.up = (i[9] & 2048) > 0;
          v.r = i[10] ?? undefined;
          const fin = i[9] >> 12;
          v.fin = fin ? { alive: (fin & 1) > 0, puffed: (fin & 2) > 0, runs: (fin & 4) > 0, spent: (fin & 8) > 0, fresh: (fin >> 4) / 15 } : undefined;
        }
        for (const p of m.players) {
          const v = this.player(p[0]);
          v.track.push(m.time, p[1], p[2], p[3], 0, 0, 0, 1, this.gap);
          v.face = p[4];
          v.pitch = p[5];
          v.grounded = (p[6] & 1) > 0;
          v.swim = (p[6] & 2) > 0;
          const sits = (p[6] & 4) > 0;
          if (sits && !v.seated) v.sat = m.time;
          v.seated = sits;
          v.freezing = (p[6] & 8) > 0;
          v.hot = (p[6] & 16) > 0;
          v.spicy = (p[6] & 32) > 0;
          v.soapy = (p[6] & 64) > 0;
          v.sticky = (p[6] & 128) > 0;
          v.held = (p[6] & 256) > 0;
          v.lifting = (p[6] & 512) > 0;
          v.glide = (p[6] & 1024) > 0;
          v.roll = (p[6] & 2048) > 0;
          v.dive = (p[6] & 4096) > 0;
          v.pulls = (p[6] & 8192) > 0;
          v.rides = (p[6] & 16384) > 0;
          v.strides = (p[6] & 32768) > 0;
          v.flies = (p[6] & 65536) > 0;
          v.lamp = (p[6] >> 17) & 3;
          v.dust = p[6] & 524288 ? 'flour' : p[6] & 1048576 ? 'soot' : undefined;
          v.rod = (p[6] & 2097152) > 0;
          v.carry = p[7];
          v.emote = p[8];
          v.emoteAt = p[9];
          v.haul = p[10];
        }
        for (const g of m.gauges) this.gauge(g);
        if (m.tug !== undefined) this.cloth.push(m.time, m.tug, 0, 0, 0, 0, 0, 1, this.gap);
        return;
      }
      case 'town':
        this.town = m.town;
        return this.onTown(m.town);
      case 'nodes':
        this.nodeLow.clear();
        for (const [k, v] of m.low) this.nodeLow.set(k, v);
        return;
      case 'ropes':
        for (const id of m.gone) this.ropes.delete(id);
        for (const r of m.ropes) this.ropes.set(r.id, r);
        for (const p of this.players.values()) p.rope = 0;
        for (const r of this.ropes.values()) for (const [who] of r.hands) this.player(who).rope = r.id;
        return;
      case 'casts':
        this.casts.clear();
        for (const c of m.casts) this.casts.set(c.id, c);
        return;
      case 'run':
        this.run = m.run;
        return;
      case 'tug':
        if (!this.tug) this.cloth = new Track();
        this.tug = m.tug;
        return;
      case 'lions':
        this.lions = m.lions;
        return;
      case 'pots':
        this.pots = m.pots;
        return;
      case 'me':
        this.me = { fx: m.fx, feel: m.feel, air: m.air, lung: m.lung, at: this.time };
        return;
      case 'stress': {
        const c = this.cons.get(m.id);
        if (c) c.stress = new Map(m.ratio);
        return;
      }
      case 'ev':
        for (const e of m.events) {
          if (e.t === 'firework' || e.t === 'rocket') {
            // Burnt out until somebody loads it again.
            const p = this.cons.get(e.c)?.byId.get(e.p);
            if (p) p.used = true;
          }
          const p = e.t === 'sale' ? this.cons.get(e.con)?.byId.get(e.part) : undefined;
          if (e.t !== 'sale' || !p) continue;
          p.stock = { ...p.stock, [e.mat]: e.left };
          if (!e.left) delete p.stock[e.mat];
          p.earned = e.earned;
        }
        return this.onEvents(m.events);
      case 'note':
        return this.onNote(m.note);
      case 'chat': {
        const p = this.players.get(m.from);
        if (p) [p.writes, p.says] = [false, this.shown + speechOf(m.text)];
        return this.onChat(m);
      }
      case 'said':
        return this.onPast(m.past);
      case 'writes': {
        const p = this.players.get(m.who);
        if (p) p.writes = m.on;
        return;
      }
    }
  }
  private gauge(g: GaugeRow): void {
    const c = this.cons.get(g[0]);
    if (!c) return;
    c.served = g[1];
    c.stored = g[2];
    c.demand = g[3];
    c.supply = g[4];
    c.effort.clear();
    for (let i = 5; i + 1 < g.length; i += 2) c.effort.set(g[i], g[i + 1]);
  }
  private player(id: number): PlayerView {
    let v = this.players.get(id);
    if (!v) {
      v = { id, name: '', color: 0, hat: '', folk: 0, away: false, writes: false, says: -99, track: new Track(), face: 0, faceNow: 0, pitch: 0, grounded: true, swim: false, seated: false, sat: -99, freezing: false, hot: false, spicy: false, soapy: false, sticky: false, held: false, lifting: false, glide: false, roll: false, dive: false, rides: false, flies: false, lamp: 0, strides: false, pulls: false, carry: 0, emote: 0, emoteAt: -99, haul: 0, rope: 0, rod: false };
      this.players.set(id, v);
    }
    return v;
  }

  private rope(t: number, dt: number): void {
    const { x } = this.cloth.p;
    this.cloth.read(t);
    if (dt > 0) this.clothV += ((this.cloth.p.x - x) / dt - this.clothV) * Math.min(1, dt * 12);
    this.pull = this.tug && tugAt(this.tug, t, this.cloth.p.x, this.clothV);
  }
  /**
   * Moves the shown time forward and reads every track. `lag`: how far behind the newest snapshot to stay, seconds; `pull`: how quickly the shown time
   * makes up what it is off, 1/s. It has to be gentle where snapshots come unevenly: each correction is a small jolt of the whole world.
   */
  frame(dt: number, lag: number, pull = 1.6): void {
    const goal = this.time - lag;
    this.shown += dt;
    const off = goal - this.shown;
    if (Math.abs(off) > 0.35) this.shown = goal;
    else this.shown += off * Math.min(1, dt * pull);
    const t = this.shown;
    for (const c of this.cons.values()) for (const b of c.bodies.values()) b.read(t);
    for (const i of this.items.values()) i.track.read(t);
    this.rope(t, dt);
    for (const p of this.players.values()) {
      p.track.read(t);
      let d = p.face - p.faceNow;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      p.faceNow += d * Math.min(1, dt * 14);
    }
  }
}
