import { type GameDef } from '../../games';
import { beanHex } from '../../palette';
import { h } from '../dom';
import type { LauncherCtx, PublicRoom } from './ctx';
import { gameInfo } from '../../games';

/** A round avatar: the bean colour with the first letter of the name. */
export function avatar(name: string, color: number, size = 40): HTMLElement {
  const hex = color >= 0 ? beanHex(color) : '#b8c4de';
  return h('span', { cls: 'avatar', style: { width: `${size}px`, height: `${size}px`, background: hex, fontSize: `${Math.round(size * 0.45)}px` }, text: (name.trim()[0] ?? '?').toUpperCase() });
}

/** The big picture of a game: its gradient and icon. */
export function cover(def: GameDef, cls = ''): HTMLElement {
  return h('div', { cls: `cover ${cls}`.trim(), style: { background: def.cover } }, h('span', { cls: 'cover__icon', text: def.icon }));
}

export function sectionTitle(text: string, extra?: HTMLElement): HTMLElement {
  return h('div', { cls: 'sect' }, h('h2', { cls: 'sect__title', text }), extra ?? null);
}

/** Joining by code: a field and a button, used on the home page and on a game page. */
export function joinBox(ctx: LauncherCtx): HTMLElement {
  const err = h('div', { cls: 'menu__err' });
  const input = h('input', { cls: 'input input--code', placeholder: 'MÃ PHÒNG', maxLength: 9 });
  const join = () => {
    const raw = input.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (raw.length < 3 || raw.length > 8) {
      err.textContent = 'Mã phòng gồm 3 đến 8 chữ hoặc số.';
      return;
    }
    ctx.choose({ kind: 'join', code: raw });
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') join();
  });
  return h('div', { cls: 'joinbox' }, h('div', { cls: 'row' }, input, h('button', { cls: 'btn btn--accent', text: 'Vào phòng', onclick: join })), err);
}

/** Open rooms. `only` limits to one game. Loads once when drawn, and again on the refresh button. */
export function roomList(ctx: LauncherCtx, only: string | null): HTMLElement {
  const box = h('div', { cls: 'rooms' });
  const load = () => {
    box.replaceChildren(h('div', { cls: 'empty', text: 'Đang tìm phòng…' }));
    void ctx.rooms().then((list) => {
      if (!box.isConnected && box.parentElement === null && !document.body.contains(box)) return; // the page was left
      box.replaceChildren();
      if (list === null) {
        box.append(h('div', { cls: 'empty', text: 'Không nối được máy chủ để xem danh sách phòng.' }));
        return;
      }
      const shown = list.filter((r) => only === null || r.game === only);
      if (shown.length === 0) box.append(h('div', { cls: 'empty', text: 'Chưa có phòng công khai nào đang mở. Hãy tạo phòng đầu tiên.' }));
      for (const r of shown) box.append(roomRow(ctx, r));
    });
  };
  const wrap = h('div', {}, h('div', { cls: 'row row--end' }, h('button', { cls: 'btn btn--small btn--ghost', text: '↻ Làm mới', onclick: load })), box);
  load();
  return wrap;
}

function roomRow(ctx: LauncherCtx, r: PublicRoom): HTMLElement {
  const def = gameInfo(r.game);
  const full = r.players >= r.max;
  return h(
    'div',
    { cls: 'roomrow' },
    h('span', { cls: 'roomrow__icon', style: { background: def.cover }, text: def.icon }),
    h('span', { cls: 'roomrow__body' }, h('b', { text: `${def.name} · ${r.code}` }), h('span', { cls: 'roomrow__sub', text: `Chủ phòng ${r.host}${r.inRound ? ' · đang chơi' : ' · đang chờ'}` })),
    h('span', { cls: 'chip', text: `${r.players}/${r.max}` }),
    h('button', { cls: 'btn btn--small btn--accent', text: full ? 'Đầy' : 'Vào', disabled: full, onclick: () => ctx.choose({ kind: 'join', code: r.code }) }),
  );
}
