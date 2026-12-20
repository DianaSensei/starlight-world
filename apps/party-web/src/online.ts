import { SHOVE_COOLDOWN_TICKS, STARS_ROUND_TICKS, TICK_HZ, type GameId, type Input, type RoundEvent, type Star, type Tile } from '@starlight/party-sim';
import { gameInfo } from './games';
import type { PartyClient, RenderState } from '@starlight/party-net';
import type { DrawBody, HudState, Playable } from './playable';

/**
 * A game on a server (or a simulated one), seen through a PartyClient. `step` drives whatever feeds the client for one
 * frame: for a real socket it calls `client.update`; the in-page simulation also advances its own world.
 */
export class OnlineGame implements Playable {
  generation = 0;
  private state: RenderState;
  private ids = '';
  private phase: RenderState['phase'] = 'lobby';

  constructor(
    readonly client: PartyClient,
    private readonly step: (frameSec: number, read: () => Input) => void,
    /** Shown in the lobby so players can tell each other which room to join. */
    private readonly roomNote: string[] = [],
  ) {
    this.state = client.view();
  }

  get game(): GameId {
    return this.state.game;
  }

  get stars(): readonly Star[] {
    return this.state.stars;
  }

  get roundTick(): number {
    return this.state.roundTick;
  }

  pick(game: GameId): void {
    this.client.pickGame(game);
  }

  get tiles(): readonly Tile[] {
    return this.state.tiles;
  }

  get bodies(): readonly DrawBody[] {
    return this.state.bodies;
  }

  update(frameSec: number, read: () => Input): void {
    this.step(frameSec, read);
    const s = this.client.view();
    this.state = s;
    const ids = s.bodies.map((b) => b.id).join(',');
    // A new round (or a different set of players) means new meshes; the floor starts whole again.
    const fresh = s.phase !== this.phase && (s.phase === 'countdown' || s.phase === 'lobby');
    if (ids !== this.ids || fresh) this.generation++;
    this.ids = ids;
    this.phase = s.phase;
  }

  takeEvents(): RoundEvent[] {
    return this.client.takeEvents();
  }

  primary(): void {
    const me = this.state.roster.find((r) => r.id === this.state.me);
    this.client.setReady(!(me?.ready ?? false));
  }

  hud(): HudState {
    const s = this.state;
    const me = s.bodies.find((b) => b.mine);
    const alive = s.bodies.filter((b) => b.alive).length;
    const place = s.placements.find((p) => p.id === s.me)?.place ?? null;
    const notes: string[] = [];
    if (s.status === 'connecting') notes.push('Đang kết nối…');
    else if (s.status === 'reconnecting') notes.push('Mất kết nối, đang nối lại…');
    else if (s.status === 'closed') notes.push('Đã ngắt kết nối');
    else if (s.rttMs > 0) notes.push(`ping ${Math.round(s.rttMs)} ms`);
    const phase: HudState['phase'] = s.phase === 'results' ? 'over' : s.phase;
    let hint = `WASD hoặc mũi tên: chạy   ·   Space: đẩy   ·   Enter: sẵn sàng   ·   ${gameInfo(s.game).hint}`;
    const stars = s.game === 'stars';
    if (s.phase === 'lobby') {
      notes.unshift(...this.roomNote);
      for (const r of s.roster) notes.push(`${r.name}${r.id === s.me ? ' (bạn)' : ''}: ${r.spectator ? 'đang xem' : r.ready ? 'sẵn sàng' : 'chưa sẵn sàng'}`);
    }
    if (s.spectator && s.phase !== 'lobby') {
      notes.push('Bạn đang xem, vòng sau sẽ được chơi');
      hint = 'Bạn đang xem';
    }
    return {
      game: s.game,
      timeLeftSec: stars && s.phase === 'playing' ? Math.max(0, (STARS_ROUND_TICKS - s.roundTick) / TICK_HZ) : null,
      board: stars ? s.bodies.map((b) => ({ name: b.name, score: b.score, mine: b.mine })).sort((a, c) => c.score - a.score) : [],
      lobby: s.phase === 'lobby' ? { selected: s.game, canPick: s.host } : null,
      phase,
      countdown: s.leftTicks / TICK_HZ,
      alive,
      startCount: s.bodies.length,
      roundSec: s.phase === 'playing' ? s.roundTick / TICK_HZ : null,
      meOut: !stars && !!me && !me.alive,
      meLastedSec: null,
      place,
      shoveReady: me ? 1 - me.shoveCooldown / SHOVE_COOLDOWN_TICKS : 1,
      notes,
      hint,
    };
  }
}
