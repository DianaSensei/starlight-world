import { GAMES, type GameDef } from '../../games';
import { BEAN_HEX } from '../../palette';
import { ago, QUALITY_PIXEL_CAP, type Quality } from '../../store';
import { h } from '../dom';
import type { LauncherCtx, PublicRoom } from './ctx';
import { avatar, sectionTitle } from './parts';

/** What the card says about the rooms of its game (and the list of the first few to join). */
function applyRooms(card: HTMLElement, ctx: LauncherCtx, def: GameDef, rooms: PublicRoom[] | null | undefined): void {
  const mine = (rooms ?? []).filter((r) => r.game === def.id);
  const text = rooms === undefined ? 'Đang tìm phòng…' : rooms === null ? 'Không nối được máy chủ' : mine.length === 0 ? 'Chưa có phòng mở' : `${mine.length} phòng đang mở`;
  card.querySelector('.gcard2__open')!.textContent = text;
  card.querySelector('.gcard2__rooms')!.replaceChildren(...mine.slice(0, 2).map((r) => h('div', { cls: 'miniroom' }, h('span', { cls: 'miniroom__text', text: `${r.host || r.code} · ${r.players}/${r.max}${r.inRound ? ' · đang chơi' : ''}` }), h('button', { cls: 'btn btn--small btn--accent', text: r.players >= r.max ? 'Đầy' : 'Vào', disabled: r.players >= r.max, onclick: () => ctx.choose({ kind: 'join', code: r.code }) }))));
}

const stat = (icon: string, label: string, value: string) => h('div', { cls: 'stat' }, h('span', { cls: 'stat__icon', text: icon }), h('span', { cls: 'stat__text' }, h('span', { cls: 'stat__label', text: label }), h('b', { text: value })));

/**
 * One game as one card: a clip of real play, what it is, how it is played (genre, online or alone, players, length), and
 * everything you can do with it right here.
 */
function gameCard(ctx: LauncherCtx, def: GameDef): HTMLElement {
  const modes = [def.online ? 'Online' : '', def.offline ? 'Với máy' : ''].filter(Boolean).join(' · ');
  const video = h('video', { cls: 'gcard2__clip' });
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = `previews/${def.id}.webm`;
  video.addEventListener('error', () => video.remove()); // no clip yet: the cover stays
  return h(
    'div',
    { cls: 'gcard2__inner' },
    h('div', { cls: 'gcard2__art', style: { background: def.cover } }, h('span', { cls: 'gcard2__icon', text: def.icon }), video, h('span', { cls: 'chip chip--onart', text: def.tag })),
    h('div', { cls: 'gcard2__body' },
      h('h2', { cls: 'gcard2__name', text: def.name }),
      h('p', { cls: 'gcard2__blurb', text: def.blurb }),
      h('div', { cls: 'stats' }, stat('👥', 'Số người', `${def.minPlayers}–${def.maxPlayers}`), stat('⏱', 'Một ván', def.duration), stat('🌐', 'Chế độ', modes)),
      h('div', { cls: 'gcard2__open' }),
      h('div', { cls: 'gcard2__rooms' }),
      h('div', { cls: 'gcard2__actions' },
        h('button', { cls: 'btn btn--go', text: 'Tạo phòng', onclick: () => ctx.choose({ kind: 'create', game: def.id, isPublic: false }) }),
        h('div', { cls: 'row' },
          h('button', { cls: 'btn btn--small', text: 'Công khai', title: 'Tạo phòng ai cũng thấy trong danh sách', onclick: () => ctx.choose({ kind: 'create', game: def.id, isPublic: true }) }),
          h('button', { cls: 'btn btn--small btn--ghost', text: 'Chơi với máy', onclick: () => ctx.choose({ kind: 'solo', game: def.id }) }),
        ))),
  );
}

/** How far from the focus (in cards) the carousel still draws. */
const REACH = 2;
/** A short push animation on a button that was pressed. */
const pulse = (e: MouseEvent): void => {
  const b = e.currentTarget as HTMLElement;
  b.classList.remove('arrow--press');
  void b.offsetWidth;
  b.classList.add('arrow--press');
};
const mod = (n: number, m: number): number => ((n % m) + m) % m;

/**
 * The home of the launcher: the games as a looping carousel. Three cards of the same size are in view and all usable (the
 * middle one is the focus); the one beyond each side is smaller and fades out. Arrow keys, the wheel, the arrows on screen or a click on a side card move the
 * focus, and it loops, so a short list still feels endless.
 */
export function deckPage(ctx: LauncherCtx): HTMLElement {
  const order = [...GAMES].sort((x, y) => Number(y.id === ctx.store.lastGame) - Number(x.id === ctx.store.lastGame));
  const n = order.length;
  const stage = h('div', { cls: 'carousel__stage' });
  const dots = h('div', { cls: 'carousel__dots' });
  /** Cards on stage by their position on the endless line (not by game), so a card slides instead of being redrawn. */
  const cards = new Map<number, HTMLElement>();
  let focus = 0;
  let rooms: PublicRoom[] | null | undefined = undefined;

  const place = (el: HTMLElement, pos: number) => {
    const d = pos - focus;
    const a = Math.abs(d);
    const side = Math.sign(d);
    el.style.setProperty('--x', String(d));
    // The focused card and its two neighbours are the same size and all usable. Further out the cards turn away, sink
    // back and dim, so the line of games reads as a ring that goes behind the stage.
    const x = a <= 1 ? d * 410 : side * (410 + (a - 1) * 250);
    const z = a <= 1 ? 0 : -140 * (a - 1);
    const rot = a <= 1 ? 0 : -side * 32;
    el.style.transform = `translateX(${x}px) translateZ(${z}px) rotateY(${rot}deg) scale(${a <= 1 ? 1 : 0.84})`;
    el.style.opacity = a <= 1 ? '1' : a === 2 ? '0.75' : '0';
    el.style.zIndex = String(10 - a);
    el.style.transitionDelay = `${Math.min(a, 3) * 35}ms`; // the cards follow one another, not all at once
    el.classList.toggle('gcard2--focus', a === 0);
    el.classList.toggle('gcard2--far', a > 1);
    el.style.pointerEvents = a > REACH ? 'none' : 'auto';
    // Only the cards in view play their clip; the others wait on their first frame.
    const clip = el.querySelector('video');
    if (clip) {
      if (a <= 1) void Promise.resolve(clip.play()).catch(() => {}); // (the promise is missing where video is not supported)
      else clip.pause();
    }
  };
  const fillCard = (pos: number): HTMLElement => {
    const def = order[mod(pos, n)];
    const el = cards.get(pos) ?? h('article', { cls: 'gcard2' }, gameCard(ctx, def));
    applyRooms(el, ctx, def, rooms);
    return el;
  };
  const draw = () => {
    for (let pos = focus - REACH - 1; pos <= focus + REACH + 1; pos++) {
      let el = cards.get(pos);
      if (!el) {
        el = fillCard(pos);
        el.addEventListener('click', (e) => {
          // A click on an outer card brings it in; the three in the middle are all usable as they are.
          const here = [...cards.entries()].find(([, v]) => v === el)![0];
          if (Math.abs(here - focus) > 1) {
            e.stopPropagation();
            move(here - focus);
          }
        }, true);
        cards.set(pos, el);
        stage.append(el);
        place(el, pos + Math.sign(pos - focus)); // starts one step further out, then slides in
        void el.offsetWidth;
      }
      place(el, pos);
    }
    for (const [pos, el] of cards) {
      if (Math.abs(pos - focus) > REACH + 1) {
        cards.delete(pos);
        setTimeout(() => el.remove(), 350);
      }
    }
    dots.replaceChildren(...order.map((g, i) => h('button', { cls: `dot${mod(focus, n) === i ? ' dot--on' : ''}`, title: g.name, onclick: () => move(shortest(i - mod(focus, n))) })));
  };
  const shortest = (d: number): number => (Math.abs(d) * 2 > n ? d - Math.sign(d) * n : d);
  const tint = () => {
    // The whole launcher glows in the colour of the game in focus (the colour change is animated in the theme).
    stage.closest<HTMLElement>('.launcher')?.style.setProperty('--tint', order[mod(focus, n)].accent);
  };
  const move = (d: number) => {
    if (d === 0) return;
    focus += d;
    draw();
    tint();
    const el = cards.get(focus);
    if (el) {
      el.classList.remove('gcard2--shine');
      void el.offsetWidth;
      el.classList.add('gcard2--shine'); // a light sweeps over the card that arrives
    }
    stage.dataset.dir = d > 0 ? 'next' : 'prev';
  };
  const refill = () => {
    for (const pos of cards.keys()) fillCard(pos);
  };
  // The cards fan out from the middle when the launcher opens.
  const opening = focus;
  draw();
  for (const [pos, el] of cards) {
    const target = { t: el.style.transform, o: el.style.opacity };
    el.style.transition = 'none';
    el.style.transform = `translateX(0px) translateZ(-300px) scale(0.6)`;
    el.style.opacity = '0';
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        el.style.transition = '';
        el.style.transitionDelay = `${Math.abs(pos - opening) * 70}ms`;
        el.style.transform = target.t;
        el.style.opacity = target.o;
      }),
    );
  }
  queueMicrotask(tint);
  void ctx.rooms().then((r) => {
    rooms = r;
    if (stage.isConnected) refill();
  });

  // Keys and wheel work only while the cards are on screen and no panel or text box has the focus.
  const onKey = (e: KeyboardEvent) => {
    if (!stage.isConnected) return document.removeEventListener('keydown', onKey);
    if (e.target instanceof HTMLInputElement || document.querySelector('.sheet:not([style*="none"])')) return;
    if (e.key === 'ArrowLeft') move(-1);
    else if (e.key === 'ArrowRight') move(1);
  };
  document.addEventListener('keydown', onKey);
  let wheelLock = 0;
  const view = h('div', { cls: 'carousel' }, stage);
  // A card leans toward the pointer a little, like a card held in the hand.
  stage.addEventListener('pointermove', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.gcard2');
    if (!card || card.classList.contains('gcard2--far')) return;
    const r = card.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    card.style.setProperty('--tilt-y', `${(px * 8).toFixed(2)}deg`);
    card.style.setProperty('--tilt-x', `${(-py * 6).toFixed(2)}deg`);
  });
  stage.addEventListener('pointerout', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.gcard2');
    if (card && !card.contains(e.relatedTarget as Node | null)) {
      card.style.setProperty('--tilt-y', '0deg');
      card.style.setProperty('--tilt-x', '0deg');
    }
  });
  view.addEventListener('wheel', (e) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(d) < 12 || Date.now() < wheelLock) return;
    wheelLock = Date.now() + 260;
    move(d > 0 ? 1 : -1);
  });

  return h(
    'div',
    { cls: 'page page--deck' },
    h('div', { cls: 'deck__head' }, h('h1', { cls: 'page__title', text: 'Chọn một trò chơi' }), h('div', { cls: 'muted', text: 'Mỗi thẻ là một game. Lướt bằng ← → để xem thêm.' })),
    h('div', { cls: 'carousel__row' }, h('button', { cls: 'arrow', text: '‹', title: 'Trước', onclick: (e) => { pulse(e); move(-1); } }), view, h('button', { cls: 'arrow', text: '›', title: 'Sau', onclick: (e) => { pulse(e); move(1); } })),
    dots,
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
