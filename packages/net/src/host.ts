import type RAPIER from '@dimforge/rapier3d-compat';
import { BREATH, calendarDay, castsState, dress, DT, earBits, enrol, finBits, Game, idleInput, isFish, KEEPER, lionsState, potsState, pulls, raiseLookout, tugState, type End, type FxId, type Machine, type Rope, type SaveData } from '@starlight/sim';
import { PROTOCOL, type BodyRow, type ClientMsg, type GaugeRow, type RopeRow, type ServerMsg, type Snap } from './protocol';

/** How a lantern burns: 1 out, 2 about to go out, 3 well; 0 without one. */
const glow = (l?: { fire: number }): number => (!l ? 0 : l.fire <= 0 ? 1 : l.fire < 0.55 ? 2 : 3);

export interface Peer {
  id: number;
  send(m: ServerMsg): void;
  /** Construct whose joint loads this player is looking at. */
  watch: number;
  last: number;
  /** Last body report sent. */
  body: string;
  run: string;
}
export const MAX_PLAYERS = 8;
/** How long somebody shown out has to wait, ms. */
const BAR_MS = 10 * 60_000;
/** After so many failed steps in a row a world does not come round by itself any more: two seconds. */
const STUCK = 120;

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const r4 = (v: number): number => Math.round(v * 10000) / 10000;

const r2 = (v: number): number => Math.round(v * 100) / 100;
const roundEnd = (e?: End): End | undefined => (!e || e.k === 'bean' ? e : { ...e, at: { x: r3(e.at.x), y: r3(e.at.y), z: r3(e.at.z) } });
const ropeRow = (r: Rope): RopeRow => ({ id: r.id, len: r2(r.len), a: roundEnd(r.a), b: roundEnd(r.b), via: r.via?.length ? r.via.map((v) => [v.c, v.id, r2(v.s)]) : undefined, hands: [...r.hands].map(([who, s]) => [who, r2(s)]), pays: r.pays, load: r.load, line: r.line && (r.line.drag ? 'rod' : 'kite') });

/** Runs one world and tells every player about it. The same class serves the solo game in the page and the online server. */
export class Host {
  readonly game: Game;
  readonly peers = new Map<number, Peer>();
  private acc = 0;
  private nextPeer = 1;
  private frame = 0;

  /** Players shown out by the keeper, by mark, and when they may come back, ms. */
  private readonly barred = new Map<string, number>();
  /** Called when the keeper shows somebody out; whoever holds the line must cut it. */
  onOut: (id: number) => void = () => {};
  /**
   * Called when a step failed. Whoever runs a town for players sets it, and the town goes on: one moment that went wrong must not
   * end it, let alone the other towns of the same server. Without it the error is passed on, so that no test misses one.
   */
  onFault?: (e: unknown) => void;
  /** Steps that have failed in a row. */
  private faults = 0;

  /** `every`: world steps between two snapshots. */
  constructor(R: typeof RAPIER, private readonly every: number, private readonly online: boolean, save?: SaveData) {
    this.game = new Game(R);
    if (save) this.game.load(save);
    else raiseLookout(this.game);
    this.game.setDay(calendarDay(Date.now()));
  }

  /** `mark`: tells a returning bean from a new one; empty for a guest. Resolves to the reason when there is no way in. */
  join(send: (m: ServerMsg) => void, name: string, color: number, mark = ''): Peer | string {
    if (mark && (this.barred.get(mark) ?? 0) > Date.now()) return 'Chủ phố đã mời bạn ra. Lát nữa hãy quay lại.';
    if (this.peers.size >= MAX_PLAYERS) return `Phố này đã đủ ${MAX_PLAYERS} đậu.`;
    const peer: Peer = { id: this.nextPeer++, send, watch: 0, last: 0, body: '|0', run: '' };
    this.peers.set(peer.id, peer);
    const bean = this.game.world.addPlayer(peer.id, name, color);
    enrol(this.game, bean, mark);
    dress(this.game, bean);
    send({ t: 'welcome', you: peer.id, protocol: PROTOCOL, online: this.online });
    for (const id of this.game.world.constructs.keys()) send(this.conMsg(id));
    send(this.itemsMsg());
    send({ t: 'ropes', ropes: [...this.game.world.ropes.values()].map(ropeRow), gone: [] });
    send({ t: 'town', town: this.game.state() });
    if (this.game.world.tug) send(this.tugMsg());
    if (this.game.world.pots) send({ t: 'pots', pots: potsState(this.game.world.pots) });
    if (this.game.world.lions) send({ t: 'lions', lions: lionsState(this.game.world.lions) });
    if (this.game.world.casts.size) send({ t: 'casts', casts: castsState(this.game.world) });
    send(this.snap(true));
    this.who();
    for (const p of this.peers.values()) if (p !== peer) p.send({ t: 'note', note: { to: p.id, kind: 'info', text: `${bean.name} vừa vào phố.` } });
    return peer;
  }
  leave(id: number): void {
    if (!this.peers.delete(id)) return;
    const name = this.game.world.players.get(id)?.name;
    this.game.world.removePlayer(id);
    this.who();
    if (name) this.cast({ t: 'note', note: { to: 0, kind: 'info', text: `${name} vừa rời phố.` } });
  }
  private who(): void {
    this.cast({ t: 'who', players: [...this.game.world.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, hat: p.hat, folk: p.folk })) });
  }
  private cast(m: ServerMsg): void {
    for (const p of this.peers.values()) p.send(m);
  }

  receive(id: number, m: ClientMsg): void {
    const w = this.game.world;
    const pl = w.players.get(id);
    const peer = this.peers.get(id);
    if (!pl || !peer) return;
    if (m.t === 'input') pl.input = m.input;
    else if (m.t === 'cmd') {
      const hat = pl.hat;
      this.game.command(id, m.cmd);
      if (pl.hat !== hat) this.who();
    }
    else if (m.t === 'watch') peer.watch = m.con;
    else if (m.t === 'chat') this.cast({ t: 'chat', from: id, text: m.text });
    else if (m.t === 'hello') {
      pl.name = m.name;
      pl.color = m.color;
      if (pl.folk) this.game.deeds.folk[pl.folk - 1].name = m.name;
      this.who();
    }
    else if (m.t === 'out') this.out(pl.folk, m.who);
  }
  private out(keeper: number, who: number): void {
    const p = this.game.world.players.get(who);
    if (keeper !== KEEPER || !p || p.folk === KEEPER) return;
    if (p.folk) this.barred.set(this.game.marks[p.folk - 1], Date.now() + BAR_MS);
    this.game.note(0, 'info', `Chủ phố đã mời ${p.name} ra.`);
    this.onOut(who);
  }
  /** Stops a silent player from walking on by itself. */
  idle(id: number): void {
    const p = this.game.world.players.get(id);
    if (p) p.input = { ...idleInput(), yaw: p.input.yaw };
  }

  /** Advances by real time; at most a few steps so a slow machine slows down instead of freezing. */
  advance(seconds: number): number {
    this.acc = Math.min(this.acc + seconds, DT * 5);
    let n = 0;
    while (this.acc >= DT && !this.stuck) {
      this.acc -= DT;
      this.step();
      n++;
    }
    return n;
  }
  /** The last step went well. */
  get well(): boolean {
    return !this.faults;
  }
  /** Nothing moves here any more. Only the last save helps. */
  get stuck(): boolean {
    return this.faults >= STUCK;
  }
  /** Fraction of a step not simulated yet. */
  get rest(): number {
    return this.acc / DT;
  }

  step(): void {
    try {
      this.turn();
      this.faults = 0;
    } catch (e) {
      if (!this.onFault) throw e;
      this.faults++;
      this.onFault(e);
    }
  }
  private turn(): void {
    const { game } = this;
    const w = game.world;
    game.tick();
    this.frame++;
    this.sync();
    if (this.frame % this.every === 0) this.cast(this.snap(false));
    if (this.frame % 6 === 0) this.ropes();
    if (this.frame % 12 === 0)
      for (const p of this.peers.values()) {
        const s = p.watch ? w.stress.get(p.watch) : undefined;
        if (s) p.send({ t: 'stress', id: p.watch, ratio: [...s.ratio].map(([k, v]) => [k, r3(v)]) });
      }
    if (this.frame % 15 === 0) this.bodies();
    if (this.frame % 2 === 0) this.races();
    if (this.frame % 600 === 0) game.setDay(calendarDay(Date.now()));
    if (this.frame % 60 === 0) this.cast({ t: 'nodes', low: [...w.nodeLeft].map(([k, v]) => [k, v]) });
  }

  private ropesAt = 0;
  private readonly told = new Map<number, string>();
  /** Tells about ropes that were tied, moved in somebody's hands or pulled harder than before. */
  private ropes(): void {
    const w = this.game.world;
    if (w.ropesAt === this.ropesAt) return;
    this.ropesAt = w.ropesAt;
    const gone = [...this.told.keys()].filter((id) => !w.ropes.has(id));
    for (const id of gone) this.told.delete(id);
    const ropes: RopeRow[] = [];
    for (const r of w.ropes.values()) {
      const row = ropeRow(r);
      const key = JSON.stringify(row);
      if (this.told.get(r.id) === key) continue;
      this.told.set(r.id, key);
      ropes.push(row);
    }
    if (ropes.length || gone.length) this.cast({ t: 'ropes', ropes, gone });
  }
  /** Tells each player which ring comes next. */
  private races(): void {
    for (const peer of this.peers.values()) {
      const r = this.game.runs.get(peer.id);
      const key = r ? `${r.race},${r.next},${r3(r.t0)}` : '';
      if (key === peer.run) continue;
      peer.run = key;
      peer.send({ t: 'run', run: r ? { ...r } : null });
    }
  }
  /** Tells each player how their own body is doing, only when there is something to tell. */
  private bodies(): void {
    for (const peer of this.peers.values()) {
      const p = this.game.world.players.get(peer.id);
      if (!p) continue;
      const fx = (Object.keys(p.fx) as FxId[]).map((k): [FxId, number] => [k, Math.ceil(p.fx[k]!)]);
      const feel = Math.round(p.feel * 50) / 50;
      const { air, lung } = p.dive ?? { air: BREATH, lung: BREATH };
      const left = Math.ceil(air * 2) / 2;
      const key = `${fx.join()}|${feel}|${left}|${lung}`;
      if (key === peer.body) continue;
      peer.body = key;
      peer.send({ t: 'me', fx, feel, air: left, lung });
    }
  }

  private known = '';
  private tugAt = 0;
  private potsAt = 0;
  private lionsAt = 0;
  private castsAt = 0;
  /** Sends what changed: constructs, goods, town, sounds and notes. */
  sync(): void {
    const { game } = this;
    const w = game.world;
    if (w.gone.size) {
      this.cast({ t: 'gone', ids: [...w.gone] });
      w.gone.clear();
    }
    for (const id of w.dirty) if (w.constructs.has(id)) this.cast(this.conMsg(id));
    w.dirty.clear();
    const key = [...w.items.keys()].join();
    if (key !== this.known) {
      this.known = key;
      this.cast(this.itemsMsg());
    }
    if (w.events.length) {
      this.cast({ t: 'ev', events: w.events });
      w.events = [];
    }
    if (w.tugAt !== this.tugAt) {
      this.tugAt = w.tugAt;
      this.cast(this.tugMsg());
    }
    if (w.pots && w.potsAt !== this.potsAt) {
      this.potsAt = w.potsAt;
      this.cast({ t: 'pots', pots: potsState(w.pots) });
    }
    if (w.lions && w.lionsAt !== this.lionsAt) {
      this.lionsAt = w.lionsAt;
      this.cast({ t: 'lions', lions: lionsState(w.lions) });
    }
    if (w.castsAt !== this.castsAt) {
      this.castsAt = w.castsAt;
      this.cast({ t: 'casts', casts: castsState(w) });
    }
    if (game.changed) {
      game.changed = false;
      this.cast({ t: 'town', town: game.state() });
    }
    if (game.notes.length) {
      for (const n of game.notes) if (n.to) this.peers.get(n.to)?.send({ t: 'note', note: n });
      else this.cast({ t: 'note', note: n });
      game.notes = [];
    }
  }

  private tugMsg(): ServerMsg {
    const { tug } = this.game.world;
    return { t: 'tug', tug: tug ? tugState(tug) : null };
  }
  private itemsMsg(): ServerMsg {
    return { t: 'items', items: [...this.game.world.items.values()].map((i) => ({ id: i.id, kind: i.kind, order: i.order, load: i.load })) };
  }
  private rows(m: Machine): BodyRow[] {
    const out: BodyRow[] = [];
    for (const [g, b] of m.bodies) {
      const p = b.translation();
      const q = b.rotation();
      out.push([m.con.id, g, r3(p.x), r3(p.y), r3(p.z), r4(q.x), r4(q.y), r4(q.z), r4(q.w)]);
    }
    return out;
  }
  private conMsg(id: number): ServerMsg {
    const c = this.game.world.constructs.get(id)!;
    const m = this.game.world.machines.get(id)!;
    return { t: 'con', con: { id, parts: c.parts.map((p) => ({ ...p })), wires: c.wires.map((x) => ({ ...x })), live: c.live, name: c.name, owner: c.owner }, bodies: this.rows(m) };
  }
  private snap(all: boolean): Snap {
    const w = this.game.world;
    const bodies: BodyRow[] = [];
    const gauges: GaugeRow[] = [];
    for (const m of w.machines.values()) {
      if (all || m.con.live) {
        for (const [g, b] of m.bodies) {
          if (!all && (!b.isDynamic() || b.isSleeping())) continue;
          const p = b.translation();
          const q = b.rotation();
          bodies.push([m.con.id, g, r3(p.x), r3(p.y), r3(p.z), r4(q.x), r4(q.y), r4(q.z), r4(q.w)]);
        }
      }
      if (m.effort.size || m.signal.size) {
        const row: GaugeRow = [m.con.id, r3(m.served), Math.round(m.stored * 10) / 10, Math.round(m.demand), Math.round(m.supply)];
        for (const [k, v] of m.effort) row.push(k, Math.round(v * 100) / 100);
        for (const [k, v] of m.signal) if (!m.effort.has(k)) row.push(k, Math.round(v * 100) / 100);
        gauges.push(row);
      }
    }
    return {
      t: 'snap', time: r4(w.time), bodies, gauges, tug: w.tug && r3(w.tug.x),
      items: [...w.items.values()].map((i) => {
        const p = w.itemPos(i.id);
        const q = w.itemRot(i.id);
        return [i.id, r3(p.x), r3(p.y), r3(p.z), r4(q.x), r4(q.y), r4(q.z), r4(q.w), Math.round(i.temp * 10) / 10, (i.broken ? 1 : 0) | (i.fixed?.box ? 2 : 0) | (i.face ? 4 : 0) | (earBits(this.game.minds.get(i.id)) << 3) | (w.kites.get(i.id)?.up ? 2048 : 0) | (isFish(i.kind) ? finBits(w.fish.get(i.id), i.fresh) << 12 : 0), i.r && r4(i.r)];
      }),
      players: [...w.players.values()].map((p) => {
        const a = p.body.translation();
        return [p.id, r3(a.x), r3(a.y), r3(a.z), r3(p.face), r3(p.input.pitch), (p.grounded ? 1 : 0) | (p.swim ? 2 : 0) | (p.seat ? 4 : 0) | (p.feel < -0.6 ? 8 : 0) | (p.feel > 0.6 ? 16 : 0) | (p.fx.spicy ? 32 : 0) | (p.coat ? (p.coat.k === 'soap' ? 64 : 128) : 0) | (p.by ? 256 : 0) | (p.lift ? 512 : 0) | (p.glide ? 1024 : 0) | (p.roll ? 2048 : 0) | (p.dive?.under ? 4096 : 0) | (pulls(p) ? 8192 : 0) | (p.ride ? 16384 : 0) | (w.dragon?.riders.has(p.id) ? 65536 : 0) | (Math.hypot(p.input.mx, p.input.mz) > 0.1 ? 32768 : 0) | (glow(w.lamps.get(p.id)) << 17) | (p.dust ? (p.dust.k === 'flour' ? 524288 : 1048576) : 0) | (p.rod ? 2097152 : 0), p.carry, p.emote, r3(p.emoteAt), p.haul?.id ?? 0];
      }),
    };
  }
}
