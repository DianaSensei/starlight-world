import { GAMES, gameInfo } from '../games';
import { beanHex } from '../palette';
import type { HubState, Playable, PlayerRow } from '../playable';
import { clear, h, Keyed } from './dom';
import type { Toasts } from './toasts';

const badge = (text: string, title: string, cls = '') => h('span', { cls: `badge ${cls}`.trim(), text, title });

function playerRow(p: PlayerRow): HTMLElement {
  return h(
    'div',
    { cls: `player${p.mine ? ' player--me' : ''}${p.away ? ' player--away' : ''}${p.spectator ? ' player--watch' : ''}` },
    h('span', { cls: 'player__dot', style: { background: p.colorIndex >= 0 ? beanHex(p.colorIndex) : '#c4cde0' } }),
    h('span', { cls: 'player__name', text: p.name }),
    p.mine && badge('bạn', 'Đây là bạn'),
    p.host && badge('👑', 'Chủ phòng: chọn trò chơi'),
    p.bot && badge('🤖', 'Máy chơi'),
    p.spectator && badge('👁', 'Đang xem, vòng sau mới chơi'),
    p.away && badge('⏳', 'Mất kết nối hoặc đã rời tab'),
    h('span', { cls: `player__ready${p.ready ? ' on' : ''}`, text: p.ready ? '✓ sẵn sàng' : p.spectator ? '' : 'chưa' }),
  );
}

/** The hub: who is here, which game, and the ready button. Everything it reads comes from `HubState`. */
export class HubScreen {
  readonly el = h('div', { cls: 'screen hub' });
  private readonly keyed = new Keyed();

  constructor(
    private readonly game: () => Playable,
    private readonly toasts: Toasts,
  ) {}

  render(s: HubState): void {
    if (!this.keyed.changed(s)) return;
    const g = this.game();
    clear(this.el);

    const room = h('div', { cls: 'panel room' });
    if (s.mode === 'online') {
      room.append(
        h('div', { cls: 'room__label', text: 'Mã phòng' }),
        h('div', { cls: 'room__code', text: s.roomCode ?? '—' }),
        h('div', { cls: 'row' }, 
          h('button', { cls: 'btn btn--small', text: 'Chép mã', disabled: !s.roomCode, onclick: () => void this.copy(s.roomCode, 'Đã chép mã phòng') }),
          h('button', { cls: 'btn btn--small', text: 'Chép link mời', disabled: !s.inviteLink, onclick: () => void this.copy(s.inviteLink, 'Đã chép link mời') }),
        ),
      );
    } else room.append(h('div', { cls: 'room__label', text: 'Chơi với máy' }), h('div', { cls: 'room__sub', text: 'Bot sẽ chơi cùng bạn.' }));

    const players = h('div', { cls: 'panel players' }, h('div', { cls: 'panel__title', text: `Người chơi ${s.players.filter((p) => !p.spectator).length}/${s.maxPlayers}` }), ...s.players.map(playerRow));

    const left = h('div', { cls: 'hub__col' }, room, players, h('button', { cls: 'btn btn--ghost btn--small', text: s.mode === 'online' ? 'Rời phòng' : 'Về màn hình đầu', onclick: () => g.leave() }));

    const cards = GAMES.map((def, i) => {
      const on = def.id === s.selected;
      const canClick = s.canPick && !on;
      return h(
        'button',
        { cls: `game${on ? ' game--on' : ''}${s.canPick ? '' : ' game--locked'}`, title: s.canPick ? `Phím ${i + 1}` : 'Chủ phòng chọn trò chơi', onclick: canClick ? () => g.pick(def.id) : undefined },
        h('span', { cls: 'game__icon', text: def.icon }),
        h('span', { cls: 'game__body' }, h('span', { cls: 'game__name', text: def.name }), h('span', { cls: 'game__blurb', text: def.blurb })),
        h('span', { cls: 'game__meta' }, h('span', { cls: 'chip', text: def.tag }), h('span', { cls: 'game__num', text: `${i + 1}` })),
      );
    });
    const pickNote = s.canPick ? 'Chọn trò chơi cho cả phòng' : 'Chủ phòng đang chọn trò chơi';
    const info = gameInfo(s.selected);
    const status = s.status !== 'online' ? h('div', { cls: 'hub__status', text: s.status === 'connecting' ? 'Đang kết nối…' : s.status === 'reconnecting' ? 'Mất kết nối, đang nối lại…' : 'Đã ngắt kết nối' }) : null;
    const waiting = s.mode === 'online' ? `${s.readyCount}/${s.needCount} sẵn sàng` : `${s.needCount} người chơi`;
    const right = h(
      'div',
      { cls: 'hub__col hub__col--right' },
      h('div', { cls: 'panel games' }, h('div', { cls: 'panel__title', text: pickNote }), ...cards),
      h('div', { cls: 'panel start' }, h('div', { cls: 'start__game', text: `${info.icon} ${info.name}` }), h('div', { cls: 'start__hint', text: info.hint }), status, h('button', { cls: `btn btn--big ${s.meReady ? 'btn--ghost' : 'btn--go'}`, text: s.readyLabel, disabled: !s.canReady, onclick: () => g.ready() }), h('div', { cls: 'start__count', text: waiting }), s.pingMs !== null && h('div', { cls: 'start__ping', text: `ping ${Math.round(s.pingMs)} ms` })),
    );

    this.el.append(left, h('div', { cls: 'hub__mid' }), right);
  }

  private async copy(text: string | null, done: string): Promise<void> {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.toasts.show(done, 2000);
    } catch {
      this.toasts.show(`Chép tay: ${text}`, 6000);
    }
  }
}
