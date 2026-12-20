import { GAMES, type GameDef } from '../../games';
import { BEAN_HEX } from '../../palette';
import { ago, QUALITY_PIXEL_CAP, type Quality } from '../../store';
import { h } from '../dom';
import type { LauncherCtx, PublicRoom } from './ctx';
import { avatar, sectionTitle } from './parts';

/** One game as one card: its picture, what it is, and everything you can do with it right here. */
function gameCard(ctx: LauncherCtx, def: GameDef, rooms: PublicRoom[] | null | undefined): HTMLElement {
  const mine = (rooms ?? []).filter((r) => r.game === def.id);
  const open = rooms === undefined ? 'đang tìm phòng…' : rooms === null ? 'không nối được máy chủ' : mine.length === 0 ? 'chưa có phòng mở' : `${mine.length} phòng đang mở`;
  const list = h('div', { cls: 'gcard2__rooms' }, ...mine.slice(0, 3).map((r) => h('div', { cls: 'miniroom' }, h('span', { cls: 'miniroom__text', text: `${r.host || r.code} · ${r.players}/${r.max}${r.inRound ? ' · đang chơi' : ''}` }), h('button', { cls: 'btn btn--small btn--accent', text: r.players >= r.max ? 'Đầy' : 'Vào', disabled: r.players >= r.max, onclick: () => ctx.choose({ kind: 'join', code: r.code }) }))));
  return h(
    'article',
    { cls: 'gcard2' },
    h('div', { cls: 'gcard2__art', style: { background: def.cover } }, h('span', { cls: 'chip chip--onart', text: def.tag }), h('span', { cls: 'gcard2__icon', text: def.icon })),
    h('div', { cls: 'gcard2__body' },
      h('h2', { cls: 'gcard2__name', text: def.name }),
      h('p', { cls: 'gcard2__blurb', text: def.blurb }),
      h('div', { cls: 'gcard2__meta', text: `${def.minPlayers}–${def.maxPlayers} người · ${open}` }),
      list,
      h('div', { cls: 'gcard2__actions' },
        h('button', { cls: 'btn btn--go', text: 'Tạo phòng', onclick: () => ctx.choose({ kind: 'create', game: def.id, isPublic: false }) }),
        h('div', { cls: 'row' },
          h('button', { cls: 'btn btn--small', text: 'Công khai', title: 'Tạo phòng ai cũng thấy trong danh sách', onclick: () => ctx.choose({ kind: 'create', game: def.id, isPublic: true }) }),
          h('button', { cls: 'btn btn--small btn--ghost', text: 'Chơi với máy', onclick: () => ctx.choose({ kind: 'solo', game: def.id }) }),
        ))),
  );
}

/** The home of the launcher: every game is a card, side by side. The last game played comes first. */
export function deckPage(ctx: LauncherCtx): HTMLElement {
  const deck = h('div', { cls: 'deck' });
  const draw = (rooms: PublicRoom[] | null | undefined) => {
    const last = ctx.store.lastGame;
    const order = [...GAMES].sort((x, y) => Number(y.id === last) - Number(x.id === last));
    deck.replaceChildren(...order.map((g) => gameCard(ctx, g, rooms)));
  };
  draw(undefined);
  void ctx.rooms().then((r) => {
    if (deck.isConnected) draw(r);
  });
  return h('div', { cls: 'page page--deck' }, h('div', { cls: 'deck__head' }, h('h1', { cls: 'page__title', text: 'Chọn một trò chơi' }), h('div', { cls: 'muted', text: 'Mỗi thẻ là một game. Tạo phòng rồi gửi mã cho bạn bè.' })), deck);
}

export function friendsPage(ctx: LauncherCtx): HTMLElement {
  const r = ctx.store.recent;
  return h(
    'div',
    { cls: 'page' },
    h('h1', { cls: 'page__title', text: 'Bạn bè' }),
    h('p', { cls: 'muted', text: 'Chưa có tài khoản: danh sách này là những người bạn đã chơi cùng, lưu ngay trên máy này.' }),
    h('div', { cls: 'card' }, ...(r.length ? r.map((x) => h('div', { cls: 'friend' }, avatar(x.name, -1, 38), h('span', { cls: 'friend__name', text: x.name }), h('span', { cls: 'friend__sub', text: `${x.met} lần chơi chung · ${ago(x.lastSeen, ctx.now())}` }))) : [h('div', { cls: 'empty', text: 'Chưa có ai. Vào một phòng cùng bạn bè là họ sẽ hiện ở đây.' })])),
  );
}

const QUALITY_LABEL: Record<Quality, string> = { low: 'Thấp (nhanh nhất)', normal: 'Vừa', high: 'Cao (nét nhất)' };

export function settingsPage(ctx: LauncherCtx): HTMLElement {
  const s = ctx.store.settings;
  const seg = (q: Quality) => h('button', { cls: `seg${s.quality === q ? ' seg--on' : ''}`, text: QUALITY_LABEL[q], onclick: () => { ctx.store.setSettings({ quality: q }); ctx.changed(); ctx.go({ page: 'settings' }); ctx.toast('Độ nét áp dụng khi vào trận mới'); } });
  const fps = h('button', { cls: `toggle${s.showFps ? ' toggle--on' : ''}`, onclick: () => { ctx.store.setSettings({ showFps: !s.showFps }); ctx.changed(); ctx.go({ page: 'settings' }); } }, h('span', { cls: 'toggle__knob' }));
  const key = (k: string, d: string) => h('div', { cls: 'keyrow' }, h('kbd', { text: k }), h('span', { text: d }));
  return h(
    'div',
    { cls: 'page' },
    h('h1', { cls: 'page__title', text: 'Cài đặt' }),
    sectionTitle('Đồ hoạ'),
    h('div', { cls: 'card' },
      h('div', { cls: 'setting' }, h('div', {}, h('b', { text: 'Độ nét' }), h('div', { cls: 'muted', text: `Giới hạn tỉ lệ điểm ảnh ${QUALITY_PIXEL_CAP[s.quality]}×. Cố định, game không tự hạ.` })), h('div', { cls: 'segs' }, seg('low'), seg('normal'), seg('high'))),
      h('div', { cls: 'setting' }, h('div', {}, h('b', { text: 'Hiện fps và ping' }), h('div', { cls: 'muted', text: 'Ở góc trên khi đang chơi.' })), fps)),
    sectionTitle('Điều khiển'),
    h('div', { cls: 'card' }, key('W A S D / ← ↑ ↓ →', 'Chạy'), key('Space', 'Đẩy'), key('Enter / R', 'Sẵn sàng, chơi lại'), key('1 2 3', 'Chọn trò trong phòng (chủ phòng)'), key('Esc', 'Menu tạm dừng')),
  );
}

export function profilePage(ctx: LauncherCtx): HTMLElement {
  const p = ctx.store.profile;
  const nameIn = h('input', { cls: 'input', value: p.name, placeholder: 'Tên hiển thị', maxLength: 16 });
  const prev = h('div', { cls: 'profile__preview' });
  const draw = () => prev.replaceChildren(avatar(nameIn.value || '?', ctx.store.profile.color, 84));
  const swatches = h('div', { cls: 'swatches' });
  const paintSwatches = () => {
    swatches.replaceChildren(
      h('button', { cls: `swatch swatch--auto${ctx.store.profile.color === -1 ? ' swatch--on' : ''}`, title: 'Tự động theo phòng', text: 'A', onclick: () => pick(-1) }),
      ...BEAN_HEX.map((hex, i) => h('button', { cls: `swatch${ctx.store.profile.color === i ? ' swatch--on' : ''}`, style: { background: hex }, title: `Màu ${i + 1}`, onclick: () => pick(i) })),
    );
  };
  const pick = (i: number) => {
    ctx.store.setProfile({ color: i });
    ctx.changed();
    paintSwatches();
    draw();
  };
  const save = () => {
    ctx.store.setProfile({ name: nameIn.value });
    ctx.changed();
    draw();
  };
  nameIn.addEventListener('input', save);
  nameIn.addEventListener('keydown', (e) => e.stopPropagation());
  draw();
  paintSwatches();
  return h(
    'div',
    { cls: 'page' },
    h('h1', { cls: 'page__title', text: 'Hồ sơ' }),
    h('div', { cls: 'card profile' }, prev, h('div', { cls: 'profile__form' }, h('label', { cls: 'field' }, h('span', { cls: 'field__label', text: 'Tên của bạn' }), nameIn), h('div', { cls: 'field__label', text: 'Màu bean' }), swatches, h('p', { cls: 'muted', text: 'Màu "A" để phòng tự chia màu. Nếu trùng màu người vào trước, phòng sẽ đổi màu của bạn.' }))),
  );
}
