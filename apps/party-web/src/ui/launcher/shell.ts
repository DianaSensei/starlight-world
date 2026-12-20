import type { LauncherStore } from '../../store';
import { clear, h } from '../dom';
import type { LaunchChoice, LauncherCtx, PageId, PublicRoom, Route } from './ctx';
import { friendsPage, gamePage, homePage, libraryPage, profilePage, settingsPage } from './pages';
import { avatar } from './parts';

export interface LauncherOptions {
  store: LauncherStore;
  /** The room a shared link points to: the launcher offers it first. */
  inviteCode: string;
  rooms: () => Promise<PublicRoom[] | null>;
  toast: (t: string) => void;
  now?: () => number;
}

const NAV: { id: PageId; icon: string; label: string }[] = [
  { id: 'home', icon: '🏠', label: 'Trang chủ' },
  { id: 'library', icon: '🎮', label: 'Thư viện' },
  { id: 'friends', icon: '👥', label: 'Bạn bè' },
  { id: 'settings', icon: '⚙️', label: 'Cài đặt' },
];

/** The launcher: a sidebar and a page. Resolves once the player starts or joins something, and removes itself. */
export function showLauncher(root: HTMLElement, opts: LauncherOptions): Promise<LaunchChoice> {
  return new Promise((resolve) => {
    const wrap = h('div', { cls: 'screen launcher' });
    const side = h('nav', { cls: 'side' });
    const content = h('main', { cls: 'content' });
    wrap.append(side, content);
    let route: Route = { page: 'home' };

    const ctx: LauncherCtx = {
      store: opts.store,
      now: opts.now ?? (() => Date.now()),
      rooms: opts.rooms,
      choose: (c) => {
        if (opts.store.profile.name === '') {
          opts.toast('Hãy đặt tên của bạn trước.');
          go({ page: 'profile' });
          return;
        }
        if (c.kind !== 'join') opts.store.setLastGame(c.game);
        wrap.remove();
        resolve(c);
      },
      go: (r) => go(r),
      changed: () => drawSide(),
      toast: opts.toast,
    };

    function go(r: Route): void {
      route = r;
      drawSide();
      clear(content);
      content.scrollTop = 0;
      if (r.page === 'game') content.append(gamePage(ctx, r.game));
      else if (r.page === 'library') content.append(libraryPage(ctx));
      else if (r.page === 'friends') content.append(friendsPage(ctx));
      else if (r.page === 'settings') content.append(settingsPage(ctx));
      else if (r.page === 'profile') content.append(profilePage(ctx));
      else content.append(homePage(ctx));
    }

    function drawSide(): void {
      const p = opts.store.profile;
      const active: PageId = route.page === 'game' ? 'library' : route.page;
      clear(side);
      side.append(
        h('div', { cls: 'side__logo' }, h('span', { text: 'Sàn' }), h('span', { cls: 'menu__logo2', text: 'chơi' })),
        ...NAV.map((n) => h('button', { cls: `nav${active === n.id ? ' nav--on' : ''}`, onclick: () => go({ page: n.id }) }, h('span', { cls: 'nav__icon', text: n.icon }), h('span', { text: n.label }))),
        h('div', { cls: 'side__grow' }),
        h('button', { cls: `me${active === 'profile' ? ' me--on' : ''}`, onclick: () => go({ page: 'profile' }) }, avatar(p.name || '?', p.color, 38), h('span', { cls: 'me__text' }, h('b', { text: p.name || 'Đặt tên' }), h('span', { cls: 'muted', text: 'Hồ sơ' }))),
      );
    }

    root.append(wrap);
    // A shared link: put the room first.
    if (opts.inviteCode) {
      const banner = h('div', { cls: 'invite' }, h('span', { text: `Bạn được mời vào phòng ${opts.inviteCode}` }), h('button', { cls: 'btn btn--go btn--small', text: 'Vào ngay', onclick: () => ctx.choose({ kind: 'join', code: opts.inviteCode }) }));
      go({ page: 'home' });
      content.prepend(banner);
    } else go({ page: 'home' });
  });
}
