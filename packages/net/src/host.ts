import type RAPIER from '@dimforge/rapier3d-compat';
import { BREATH, calendarDay, castsState, dress, DT, earBits, enrol, finBits, Game, idleInput, isFish, KEEPER, lionsState, potsState, pulls, raiseLookout, tugState, type End, type FxId, type Machine, type Player, type Rope, type SaveData } from '@starlight/sim';
import { Gossip } from './gossip';
import { PROTOCOL, type BodyRow, type ClientMsg, type GaugeRow, type RopeRow, type ServerMsg, type Snap } from './protocol';

/** How a lantern burns: 1 out, 2 about to go out, 3 well; 0 without one. */
const glow = (l?: { fire: number }): number => (!l ? 0 : l.fire <= 0 ? 1 : l.fire < 0.55 ? 2 : 3);

export interface Peer {
  id: number;
  send(m: ServerMsg): void;
  /** Construct whose joint loads this player is looking at. */
  watch: number;
  last: number;
  /** Number of its last input, 0 when it does not count them. */
  heard: number;
  /** Last body report sent. */
  body: string;
  run: string;
  /** Which bean it is, and in which page of that player. */
  mark: string;
  tab: string;
  /** Its line broke; the town waits for it so long yet, s. */
  away?: number;
  /** It is writing something to the others. */
  writes?: boolean;
}
/** Whose bean stood where when it was seen last, and when that was, ms. */
type Spot = [mark: string, x: number, y: number, z: number, at: number];
/** A town as a server saves it. */
export interface TownSave extends SaveData {
  spots?: Spot[];
}
export const MAX_PLAYERS = 8;
/** How long somebody shown out has to wait, ms. */
const BAR_MS = 10 * 60_000;
/** After so many failed steps in a row a world does not come round by itself any more: two seconds. */
const STUCK = 120;
/** Whoever fell out of a town goes on where they were when they are back within this time, ms. */
const SPOT_MS = 30 * 60_000;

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
  private readonly spots = new Map<string, Spot>();
  private readonly gossip = new Gossip();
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
  constructor(R: typeof RAPIER, private readonly every: number, private readonly online: boolean, save?: TownSave) {
    this.game = new Game(R);
    if (save) this.game.load(save);
    else raiseLookout(this.game);
    this.game.setDay(calendarDay(Date.now()));
    for (const s of save?.spots ?? []) this.spots.set(s[0], s);
  }

  /**
   * `mark`: tells a returning bean from a new one; empty for a guest. `tab`: tells a page whose line broke from another one of the same
   * player. Resolves to the reason when there is no way in.
   */
  join(send: (m: ServerMsg) => void, name: string, color: number, mark = '', tab = ''): Peer | string {
    if (mark && (this.barred.get(mark) ?? 0) > Date.now()) return 'Chủ phố đã mời bạn ra. Lát nữa hãy quay lại.';
    const old = tab && [...this.peers.values()].find((p) => p.tab === tab && p.mark === mark);
    if (old) return this.back(old, send);
    if (this.peers.size >= MAX_PLAYERS) return `Phố này đã đủ ${MAX_PLAYERS} đậu.`;
    const peer: Peer = { id: this.nextPeer++, send, watch: 0, last: 0, heard: 0, body: '|0', run: '', mark, tab };
    this.peers.set(peer.id, peer);
    const bean = this.game.world.addPlayer(peer.id, name, color);
    enrol(this.game, bean, mark);
    dress(this.game, bean);
    const spot = this.spots.get(mark);
    this.spots.delete(mark);
    if (spot && Date.now() - spot[4] < SPOT_MS) bean.body.setTranslation({ x: spot[1], y: spot[2] + 0.05, z: spot[3] }, true);
    this.greet(peer);
    for (const p of this.peers.values()) if (p !== peer) p.send({ t: 'note', note: { to: p.id, kind: 'info', text: `${bean.name} vừa vào phố.` } });
    return peer;
  }
  /** The same page on a new line. Its bean is still here, with all it holds. */
  private back(peer: Peer, send: (m: ServerMsg) => void): Peer {
    const { away } = peer;
    Object.assign(peer, { send, away: undefined, watch: 0, body: '|0', run: '' });
    this.greet(peer);
    if (away !== undefined) this.tell(peer, 'đã nối lại.');
    return peer;
  }
  /** Something about one player for the others. */
  private tell(peer: Peer, what: string): void {
    const name = this.game.world.players.get(peer.id)?.name;
    for (const p of this.peers.values()) if (p !== peer) p.send({ t: 'note', note: { to: p.id, kind: 'info', text: `${name} ${what}` } });
  }
  /** All there is to know about the town, for somebody who knows nothing of it. */
  private greet(peer: Peer): void {
    const { send } = peer;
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
    const past = this.gossip.recent(Date.now());
    if (past.length) send({ t: 'said', past });
  }
  /** The line of a player broke. The bean stays as it is for so many seconds, so that the page finds it again. */
  lost(id: number, seconds: number): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    if (!peer.tab || seconds <= 0) return this.leave(id);
    Object.assign(peer, { away: seconds, send: () => {} });
    this.idle(id);
    this.writes(peer, false);
    this.who();
    this.tell(peer, 'mất mạng, phố đang chờ.');
  }
  private spotOf({ id, mark }: Peer): Spot | undefined {
    const bean = mark && this.game.world.players.get(id);
    if (!bean) return undefined;
    const { x, y, z } = bean.body.translation();
    return [mark, r2(x), r2(y), r2(z), Date.now()];
  }
  /** The town, and where everybody is who may soon come back. */
  save(): TownSave {
    const now = Date.now();
    const here = [...this.peers.values()].map((p) => this.spotOf(p)).filter((s) => !!s);
    return { ...this.game.save(), spots: [...[...this.spots.values()].filter((s) => now - s[4] < SPOT_MS), ...here] };
  }
  leave(id: number): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    const spot = peer.away === undefined ? undefined : this.spotOf(peer);
    if (spot) this.spots.set(spot[0], spot);
    this.peers.delete(id);
    this.gossip.forget(id);
    const name = this.game.world.players.get(id)?.name;
    this.game.world.removePlayer(id);
    this.who();
    if (name) this.cast({ t: 'note', note: { to: 0, kind: 'info', text: `${name} vừa rời phố.` } });
  }
  private who(): void {
    this.cast({ t: 'who', players: [...this.game.world.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, hat: p.hat, folk: p.folk, away: this.peers.get(p.id)?.away !== undefined })) });
  }
  private cast(m: ServerMsg): void {
    for (const p of this.peers.values()) p.send(m);
  }

  receive(id: number, m: ClientMsg): void {
    const w = this.game.world;
    const pl = w.players.get(id);
    const peer = this.peers.get(id);
    if (!pl || !peer) return;
    if (m.t === 'input') {
      // A short tap can begin and end between two steps of the world.
      if (m.input.jump && !pl.input.jump) pl.asked = w.time;
      [pl.input, peer.heard] = [m.input, m.n ?? 0];
    } else if (m.t === 'cmd') {
      const hat = pl.hat;
      this.game.command(id, m.cmd);
      if (pl.hat !== hat) this.who();
    }
    else if (m.t === 'watch') peer.watch = m.con;
    else if (m.t === 'chat') this.say(peer, pl, m.text, !!m.here);
    else if (m.t === 'writes') this.writes(peer, m.on);
    else if (m.t === 'hello') {
      pl.name = m.name;
      pl.color = m.color;
      if (pl.folk) this.game.deeds.folk[pl.folk - 1].name = m.name;
      this.who();
    }
    else if (m.t === 'out') this.out(pl.folk, m.who);
  }
  private say(peer: Peer, { name, color, body }: Player, text: string, here: boolean): void {
    if (!this.gossip.may(peer.id, this.frame * DT)) {
      this.writes(peer, false);
      return this.game.note(peer.id, 'bad', 'Nhắn chậm lại chút nhé, tin vừa rồi chưa gửi.');
    }
    const p = body.translation();
    // Whoever hears a line knows that its writing is done.
    peer.writes = false;
    this.cast({ t: 'chat', ...this.gossip.add({ from: peer.id, name, color, text, at: here ? [r2(p.x), r2(p.y), r2(p.z)] : undefined }, Date.now()) });
  }
  private writes(peer: Peer, on: boolean): void {
    if (on === !!peer.writes) return;
    peer.writes = on;
    for (const p of this.peers.values()) if (p !== peer) p.send({ t: 'writes', who: peer.id, on });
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
    for (const p of [...this.peers.values()]) if (p.away !== undefined && (p.away -= seconds) <= 0) this.leave(p.id);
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
    const heard = [...this.peers.values()].filter((p) => p.heard).map((p): [number, number] => [p.id, p.heard]);
    return {
      t: 'snap', time: r4(w.time), bodies, gauges, tug: w.tug && r3(w.tug.x), heard: heard.length ? heard : undefined,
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
