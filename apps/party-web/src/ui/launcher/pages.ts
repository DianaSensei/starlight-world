import { GAMES, gameInfo, type GameDef } from '../../games';
import { BEAN_HEX } from '../../palette';
import { ago, QUALITY_PIXEL_CAP, type Quality } from '../../store';
import { h } from '../dom';
import type { LauncherCtx } from './ctx';
import { avatar, cover, joinBox, roomList, sectionTitle } from './parts';

const gameCard = (ctx: LauncherCtx, def: GameDef): HTMLElement =>
  h(
    'button',
    { cls: 'gcard', onclick: () => ctx.go({ page: 'game', game: def.id }) },
    cover(def, 'cover--card'),
    h('span', { cls: 'gcard__name', text: def.name }),
    h('span', { cls: 'gcard__meta' }, h('span', { cls: 'chip', text: def.tag }), h('span', { cls: 'gcard__players', text: `${def.minPlayers}–${def.maxPlayers} người` })),
  );

export function homePage(ctx: LauncherCtx): HTMLElement {
  const p = ctx.store.profile;
  const featured = gameInfo((ctx.store.lastGame as GameDef['id'] | null) ?? GAMES[0].id);
  const hero = h(
    'div',
    { cls: 'hero', style: { background: featured.cover } },
    h('div', { cls: 'hero__text' }, h('div', { cls: 'hero__kicker', text: ctx.store.lastGame ? 'Chơi tiếp' : 'Gợi ý hôm nay' }), h('div', { cls: 'hero__title', text: featured.name }), h('div', { cls: 'hero__blurb', text: featured.blurb }),
      h('div', { cls: 'row' }, h('button', { cls: 'btn btn--go', text: 'Tạo phòng', onclick: () => ctx.choose({ kind: 'create', game: featured.id, isPublic: false }) }), h('button', { cls: 'btn btn--light', text: 'Xem trò chơi', onclick: () => ctx.go({ page: 'game', game: featured.id }) }))),
    h('div', { cls: 'hero__icon', text: featured.icon }),
  );
  const recent = ctx.store.recent.slice(0, 4);
  return h(
    'div',
    { cls: 'page' },
    h('h1', { cls: 'page__title', text: p.name ? `Chào, ${p.name}` : 'Chào bạn' }),
    hero,
    h('div', { cls: 'cols' },
      h('div', { cls: 'cols__main' }, sectionTitle('Phòng đang mở'), roomList(ctx, null)),
      h('div', { cls: 'cols__side' }, sectionTitle('Vào bằng mã'), h('div', { cls: 'card' }, joinBox(ctx)), sectionTitle('Gặp gần đây'), h('div', { cls: 'card' }, ...(recent.length ? recent.map((r) => h('div', { cls: 'friend friend--tight' }, avatar(r.name, -1, 30), h('span', { cls: 'friend__name', text: r.name }), h('span', { cls: 'friend__sub', text: ago(r.lastSeen, ctx.now()) }))) : [h('div', { cls: 'empty', text: 'Chưa gặp ai. Chơi cùng bạn bè để họ hiện ở đây.' })])))),
  );
}

export function libraryPage(ctx: LauncherCtx): HTMLElement {
  return h('div', { cls: 'page' }, h('h1', { cls: 'page__title', text: 'Thư viện' }), h('div', { cls: 'grid' }, ...GAMES.map((g) => gameCard(ctx, g))));
}

export function gamePage(ctx: LauncherCtx, id: GameDef['id']): HTMLElement {
  const def = gameInfo(id);
  const solo = () => ctx.choose({ kind: 'solo', game: id });
  return h(
    'div',
    { cls: 'page' },
    h('button', { cls: 'btn btn--small btn--ghost back', text: '← Thư viện', onclick: () => ctx.go({ page: 'library' }) }),
    h('div', { cls: 'detail' },
      cover(def, 'cover--hero'),
      h('div', { cls: 'detail__info' },
        h('h1', { cls: 'detail__title', text: def.name }),
        h('div', { cls: 'row' }, h('span', { cls: 'chip', text: def.tag }), h('span', { cls: 'chip', text: `${def.minPlayers}–${def.maxPlayers} người` })),
        h('p', { cls: 'detail__blurb', text: def.blurb }),
        h('p', { cls: 'detail__hint', text: `Mẹo: ${def.hint}. WASD / mũi tên để chạy, Space để đẩy.` }),
        h('div', { cls: 'row row--wrap' },
          h('button', { cls: 'btn btn--go btn--big2', text: 'Tạo phòng', onclick: () => ctx.choose({ kind: 'create', game: id, isPublic: false }) }),
          h('button', { cls: 'btn btn--big2', text: 'Phòng công khai', onclick: () => ctx.choose({ kind: 'create', game: id, isPublic: true }) }),
          h('button', { cls: 'btn btn--ghost btn--big2', text: 'Chơi với máy', onclick: solo }),
        ))),
    h('div', { cls: 'cols' },
      h('div', { cls: 'cols__main' }, sectionTitle(`Phòng ${def.name} đang mở`), roomList(ctx, id)),
      h('div', { cls: 'cols__side' }, sectionTitle('Vào bằng mã'), h('div', { cls: 'card' }, joinBox(ctx)))),
  );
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
