import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HubState, HudState, Playable, PlayerRow, ResultsState, Screen } from '../playable';
import { HubScreen } from './hubScreen';
import { HudScreen } from './hudScreen';
import { showLauncher } from './launcher/shell';
import type { LaunchChoice, PublicRoom } from './launcher/ctx';
import { LauncherStore } from '../store';
import { PauseMenu } from './pauseMenu';
import { ResultsScreen } from './resultsScreen';
import { UiRoot } from './root';
import { Toasts } from './toasts';

const player = (o: Partial<PlayerRow> = {}): PlayerRow => ({ id: 'a', name: 'An', ready: false, host: false, spectator: false, away: false, mine: false, bot: false, colorIndex: 0, ...o });

const hubState = (o: Partial<HubState> = {}): HubState => ({
  mode: 'online', roomCode: 'K7P2M', inviteLink: 'http://x/?room=K7P2M', status: 'online', pingMs: 40,
  players: [player({ mine: true, host: true }), player({ id: 'b', name: 'Bo', ready: true, colorIndex: 1 })],
  maxPlayers: 8, selected: 'collapse', canPick: true, meReady: false, canReady: true, readyCount: 1, needCount: 2, readyLabel: 'Sẵn sàng', ...o,
});

const hudState = (o: Partial<HudState> = {}): HudState => ({
  game: 'stars', phase: 'playing', countdown: 0, title: 'Còn lại 30 s', boardTitle: 'Sao',
  board: [{ name: 'An', value: '3', mine: true, out: false }, { name: 'Bo', value: '1', mine: false, out: true }],
  banner: '', shoveReady: 0.5, hint: 'nhặt sao', status: 'online', pingMs: null, spectating: false, ...o,
});

const resultsState = (o: Partial<ResultsState> = {}): ResultsState => ({
  game: 'collapse', title: 'Bạn thắng!', subtitle: '', backInSec: 5, canAgain: false,
  rows: [{ place: 1, name: 'An', value: '45 s', mine: true }, { place: 2, name: 'Bo', value: '30 s', mine: false }], ...o,
});

function fake(over: Partial<Playable> & { screen?: Screen } = {}) {
  const calls: string[] = [];
  const g = {
    generation: 0, game: 'collapse', stars: [], roundTick: 0, screen: 'hub', tiles: [], bodies: [],
    update: () => {}, takeEvents: () => [], takeNotices: () => [],
    hub: () => hubState(), hud: () => hudState(), results: () => resultsState(),
    pick: (id: string) => void calls.push(`pick:${id}`),
    ready: () => void calls.push('ready'), again: () => void calls.push('again'),
    toHub: () => void calls.push('toHub'), leave: () => void calls.push('leave'),
    ...over,
  } as unknown as Playable;
  return { g, calls };
}

const buttons = (el: HTMLElement) => [...el.querySelectorAll('button')];
const byText = (el: HTMLElement, t: string) => buttons(el).find((b) => b.textContent?.includes(t));

const played: boolean[] = [];
HTMLMediaElement.prototype.play = function () {
  played.push(true);
  return Promise.resolve();
};
HTMLMediaElement.prototype.pause = () => {};

beforeEach(() => {
  document.body.replaceChildren();
  played.length = 0;
});

describe('HubScreen', () => {
  it('shows the room code, the players and their tags', () => {
    const { g } = fake();
    const s = new HubScreen(() => g, new Toasts());
    s.render(hubState({ players: [player({ mine: true, host: true }), player({ id: 'b', name: 'Bo', bot: true }), player({ id: 'c', name: 'Cy', spectator: true }), player({ id: 'd', name: 'Di', away: true })] }));
    const text = s.el.textContent!;
    expect(text).toContain('K7P2M');
    for (const n of ['An', 'Bo', 'Cy', 'Di', '👑', '🤖', '👁', '⏳']) expect(text).toContain(n);
    expect(s.el.querySelectorAll('.slot:not(.slot--empty)').length).toBe(4); // Di is away but seated; Cy watches in his own row
    expect(s.el.querySelectorAll('.slot--empty').length).toBe(5);
  });

  it('lets the host pick a game, and the others only look', () => {
    const { g, calls } = fake();
    const s = new HubScreen(() => g, new Toasts());
    s.render(hubState());
    byText(s.el, 'Tranh sao')!.click();
    expect(calls).toEqual(['pick:stars']);
    byText(s.el, 'Sàn sụp')!.click(); // already chosen: no message
    expect(calls).toEqual(['pick:stars']);

    const other = fake();
    const s2 = new HubScreen(() => other.g, new Toasts());
    s2.render(hubState({ canPick: false }));
    byText(s2.el, 'Tranh sao')!.click();
    expect(other.calls).toEqual([]);
    expect(s2.el.textContent).toContain('Chủ phòng đang chọn');
  });

  it('presses ready, and disables the button when it cannot', () => {
    const { g, calls } = fake();
    const s = new HubScreen(() => g, new Toasts());
    s.render(hubState());
    byText(s.el, 'Sẵn sàng')!.click();
    expect(calls).toEqual(['ready']);
    s.render(hubState({ canReady: false }));
    expect(byText(s.el, 'Sẵn sàng')!.disabled).toBe(true);
  });

  it('leaves, shows a connection problem, and keeps the DOM when nothing changed', () => {
    const { g, calls } = fake();
    const s = new HubScreen(() => g, new Toasts());
    s.render(hubState({ status: 'reconnecting' }));
    expect(s.el.textContent).toContain('đang nối lại');
    byText(s.el, 'Rời phòng')!.click();
    expect(calls).toEqual(['leave']);
    const first = s.el.firstElementChild;
    s.render(hubState({ status: 'reconnecting' }));
    expect(s.el.firstElementChild).toBe(first);
  });

  it('copies the invite link', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    const toasts = new Toasts();
    const { g } = fake();
    const s = new HubScreen(() => g, toasts);
    s.render(hubState());
    byText(s.el, 'Chép link')!.click();
    await Promise.resolve();
    expect(write).toHaveBeenCalledWith('http://x/?room=K7P2M');
    expect(toasts.el.textContent).toContain('Đã chép');
  });

  it('local mode has no room code', () => {
    const { g } = fake();
    const s = new HubScreen(() => g, new Toasts());
    s.render(hubState({ mode: 'local', roomCode: null, inviteLink: null }));
    expect(s.el.textContent).not.toContain('Chép mã');
    expect(s.el.textContent).toContain('Về màn hình đầu');
  });
});

describe('HudScreen', () => {
  it('shows the top bar, scoreboard and shove bar', () => {
    const s = new HudScreen(() => {});
    s.render(hudState(), 60);
    expect(s.el.textContent).toContain('Tranh sao');
    expect(s.el.textContent).toContain('Còn lại 30 s');
    expect(s.el.querySelectorAll('.row-score').length).toBe(2);
    expect(s.el.querySelector('.row-score.me')).not.toBeNull();
    expect(s.el.querySelector('.row-score.out')).not.toBeNull();
    expect((s.el.querySelector('.hud__shovefill') as HTMLElement).style.width).toBe('50%');
    s.render(hudState({ shoveReady: 1 }), 60);
    expect(s.el.querySelector('.hud__shovefill.ready')).not.toBeNull();
  });

  it('counts down with a big number and hides the scoreboard', () => {
    const s = new HudScreen(() => {});
    s.render(hudState({ phase: 'countdown', countdown: 2.4 }), 60);
    expect(s.el.querySelector('.hud__count')!.textContent).toBe('3');
    s.render(hudState({ phase: 'countdown', countdown: 0.2 }), 60);
    expect(s.el.querySelector('.hud__count')!.textContent).toBe('1');
    expect((s.el.querySelector('.hud__board') as HTMLElement).style.display).toBe('none');
    s.render(hudState(), 60);
    expect(s.el.querySelector('.hud__count')!.textContent).toBe('');
  });

  it('shows a banner and a connection warning, and opens the menu', () => {
    const open = vi.fn();
    const s = new HudScreen(open);
    s.render(hudState({ banner: 'Bạn đã rơi', status: 'reconnecting', pingMs: 80 }), 30);
    expect(s.el.querySelector('.hud__banner')!.textContent).toBe('Bạn đã rơi');
    expect(s.el.querySelector('.hud__net')!.textContent).toContain('mất kết nối');
    expect(s.el.querySelector('.hud__net')!.textContent).toContain('80');
    (s.el.querySelector('.hud__menu') as HTMLElement).click();
    expect(open).toHaveBeenCalled();
  });
});

describe('ResultsScreen', () => {
  it('shows the title and ranking, with a countdown back online', () => {
    const { g } = fake();
    const s = new ResultsScreen(() => g);
    s.render(resultsState());
    expect(s.el.textContent).toContain('Bạn thắng!');
    expect(s.el.querySelectorAll('.podium__item').length).toBe(2);
    expect(s.el.querySelector('.podium__item--1')!.textContent).toContain('An');
    expect(s.el.querySelector('.podium__item.me')).not.toBeNull();
    expect(s.el.querySelectorAll('.results__row').length).toBe(0);
    const many = resultsState({ rows: [1, 2, 3, 4, 5].map((n) => ({ place: n, name: `P${n}`, value: `${n}`, mine: n === 5 })) });
    s.render(many);
    expect(s.el.querySelectorAll('.podium__item').length).toBe(3);
    expect(s.el.querySelectorAll('.results__row').length).toBe(2); // 4th and 5th
    expect(s.el.querySelector('.results__row.me')).not.toBeNull();
    expect(s.el.textContent).toContain('Về sảnh sau 5 giây');
    expect(buttons(s.el).length).toBe(0);
  });

  it('local results offer play again and back to the hub', () => {
    const { g, calls } = fake();
    const s = new ResultsScreen(() => g);
    s.render(resultsState({ canAgain: true, backInSec: null }));
    byText(s.el, 'Chơi lại')!.click();
    byText(s.el, 'Về sảnh')!.click();
    expect(calls).toEqual(['again', 'toHub']);
  });
});

describe('PauseMenu', () => {
  it('opens, closes and leaves', () => {
    const leave = vi.fn();
    const p = new PauseMenu(leave, () => 'Rời phòng');
    expect(p.isOpen).toBe(false);
    p.toggle();
    expect(p.isOpen).toBe(true);
    expect(p.el.style.display).toBe('');
    byText(p.el, 'Rời phòng')!.click();
    expect(leave).toHaveBeenCalled();
    byText(p.el, 'Tiếp tục')!.click();
    expect(p.isOpen).toBe(false);
    expect(p.el.style.display).toBe('none');
  });
});

describe('Toasts', () => {
  it('shows at most four and removes them after a while', () => {
    vi.useFakeTimers();
    const t = new Toasts();
    for (let i = 0; i < 6; i++) t.show(`m${i}`, 1000);
    expect(t.el.children.length).toBe(4);
    expect(t.el.textContent).toContain('m5');
    expect(t.el.textContent).not.toContain('m0');
    vi.advanceTimersByTime(1001);
    expect(t.el.children.length).toBe(0);
    vi.useRealTimers();
  });
});

describe('UiRoot', () => {
  it('shows only the screen of the game, and turns notices into toasts', () => {
    const root = document.createElement('div');
    document.body.append(root);
    let screen: Screen = 'hub';
    let notices = ['An vào phòng'];
    const { g } = fake({ takeNotices: () => notices.splice(0) });
    Object.defineProperty(g, 'screen', { get: () => screen });
    const ui = new UiRoot(root);
    ui.attach(g);
    ui.update(60);
    const shown = () => [...root.querySelectorAll<HTMLElement>('.screen')].filter((e) => e.style.display !== 'none').map((e) => e.className.replace('screen ', ''));
    expect(shown()).toEqual(['lobby']);
    expect(root.querySelector('.toast')!.textContent).toBe('An vào phòng');
    screen = 'playing';
    ui.update(60);
    expect(shown()).toEqual(['hud']);
    ui.toggleMenu();
    expect(ui.paused).toBe(true);
    screen = 'results';
    ui.update(60);
    expect(shown()).toEqual(['results']);
    expect(ui.paused).toBe(false); // the menu closes when the round ends
    ui.toggleMenu(); // not in a round: nothing
    expect(ui.paused).toBe(false);
    notices = [];
  });
});

describe('launcher', () => {
  const memory = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  const room = (o: Partial<PublicRoom> = {}): PublicRoom => ({ code: 'ABC12', game: 'stars', players: 2, max: 8, inRound: false, host: 'Lan', ...o });
  const open = (o: { name?: string; invite?: string; rooms?: PublicRoom[] | null; store?: LauncherStore } = {}) => {
    const root = document.createElement('div');
    document.body.append(root);
    const store = o.store ?? new LauncherStore(memory());
    if (o.name !== undefined) store.setProfile({ name: o.name });
    let result: LaunchChoice | null = null;
    const toasts: string[] = [];
    void showLauncher(root, { store, inviteCode: o.invite ?? '', rooms: () => Promise.resolve(o.rooms === undefined ? [] : o.rooms), toast: (t) => toasts.push(t), now: () => 1_000_000 }).then((c) => (result = c));
    return { root, store, result: () => result, toasts };
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const nav = (root: HTMLElement, label: string) => byText(root, label)!.click();

  const focused = (root: HTMLElement) => root.querySelector('.gcard2--focus') as HTMLElement;
  const focusName = (root: HTMLElement) => focused(root).querySelector('.gcard2__name')!.textContent;
  const arrow = (key: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

  it('is a carousel: one focused card with the actions, neighbours on both sides', async () => {
    const l = open({ name: 'An' });
    await flush();
    expect(l.root.querySelectorAll('.gcard2--focus').length).toBe(1);
    for (const t of ['Tạo phòng', 'Công khai', 'Chơi với máy']) expect(byText(focused(l.root), t)).toBeDefined();
    expect(l.root.querySelectorAll('.gcard2').length).toBeGreaterThanOrEqual(5); // the loop repeats a short list
    expect(focused(l.root).textContent).toContain('Chưa có phòng mở');
    // The card tells what the game is like.
    for (const t of ['Số người', 'Một ván', 'Chế độ', 'Online', 'Với máy']) expect(focused(l.root).textContent).toContain(t);
    expect(focused(l.root).querySelector('video')!.getAttribute('src')).toMatch(/^previews\/\w+\.webm$/);
    expect(played.length).toBeGreaterThan(0); // the focused card plays its clip
  });

  it('shows three cards of the same size, all usable, with the outer ones small and faint', async () => {
    const l = open({ name: 'An' });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))); // the opening fan-out
    const at = (x: number) => [...l.root.querySelectorAll<HTMLElement>('.gcard2')].find((c) => c.style.getPropertyValue('--x') === String(x))!;
    for (const x of [-1, 0, 1]) {
      expect(at(x).style.transform).toContain('scale(1)');
      expect(at(x).classList.contains('gcard2--far')).toBe(false);
      expect(byText(at(x), 'Tạo phòng')).toBeDefined();
    }
    for (const x of [-2, 2]) expect(at(x).classList.contains('gcard2--far')).toBe(true);
    expect(at(2).style.transform).toContain('rotateY'); // turned away, behind the stage
  });

  it('moves with the arrows, the keys, the dots and a click on an outer card, and loops', () => {
    const l = open({ name: 'An' });
    const names = [...document.querySelectorAll('.dot')].map((d) => (d as HTMLElement).title);
    expect(names.length).toBe(3);
    const first = focusName(l.root);
    byText(l.root, '›')!.click();
    const second = focusName(l.root);
    expect(second).toBe(names[(names.indexOf(first!) + 1) % 3]);
    arrow('ArrowRight');
    arrow('ArrowRight');
    expect(focusName(l.root)).toBe(first); // three steps round the loop
    arrow('ArrowLeft');
    expect(focusName(l.root)).toBe(names[(names.indexOf(first!) + 2) % 3]);
    (l.root.querySelectorAll('.dot')[names.indexOf(first!)] as HTMLElement).click();
    expect(focusName(l.root)).toBe(first);
    const side = [...l.root.querySelectorAll<HTMLElement>('.gcard2')].find((c) => c.classList.contains('gcard2--far') && c.style.getPropertyValue('--x') === '2')!;
    side.click();
    expect(focusName(l.root)).toBe(side.querySelector('.gcard2__name')!.textContent);
  });

  it('ignores the arrow keys while typing a code or while a panel is open', () => {
    const l = open({ name: 'An' });
    const before = focusName(l.root);
    const input = l.root.querySelector('input') as HTMLInputElement;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(focusName(l.root)).toBe(before);
    nav(l.root, 'Cài đặt');
    arrow('ArrowRight');
    expect(focusName(l.root)).toBe(before);
  });

  it('puts the last game played first', () => {
    const store = new LauncherStore(memory());
    store.setLastGame('sweep');
    const l = open({ name: 'An', store });
    expect(focusName(l.root)).toBe('Thanh quét');
  });

  it('creates a room, public or private, and plays alone, from the focused card', async () => {
    const store = new LauncherStore(memory());
    store.setLastGame('sweep');
    const l = open({ name: 'An', store });
    byText(focused(l.root), 'Công khai')!.click();
    await flush();
    expect(l.result()).toEqual({ kind: 'create', game: 'sweep', isPublic: true });
    expect(l.root.querySelector('.launcher')).toBeNull();

    const m = open({ name: 'An', store });
    byText(focused(m.root), 'Chơi với máy')!.click();
    await flush();
    expect(m.result()).toEqual({ kind: 'solo', game: 'sweep' });
    expect(m.store.lastGame).toBe('sweep');

    const n = open({ name: 'An', store });
    byText(focused(n.root), 'Tạo phòng')!.click();
    await flush();
    expect(n.result()).toMatchObject({ kind: 'create', isPublic: false });
  });

  it('wants a name before it does anything', async () => {
    const l = open();
    byText(focused(l.root), 'Tạo phòng')!.click();
    await flush();
    expect(l.result()).toBeNull();
    expect(l.toasts.join()).toContain('đặt tên');
    expect(l.root.querySelector('.profile')).not.toBeNull(); // sent to the profile sheet
  });

  it('joins by code (normalised) and refuses a bad one', async () => {
    const l = open({ name: 'An' });
    const input = l.root.querySelector('.joinbox input') as HTMLInputElement;
    input.value = '!!';
    byText(l.root, 'Vào phòng')!.click();
    expect(l.toasts.join()).toContain('Mã phòng gồm');
    input.value = 'k7-p2m';
    byText(l.root, 'Vào phòng')!.click();
    await flush();
    expect(l.result()).toEqual({ kind: 'join', code: 'K7P2M' });
  });

  it('offers a shared link first', async () => {
    const l = open({ name: 'An', invite: 'K7P2M' });
    expect(l.root.querySelector('.invite')!.textContent).toContain('K7P2M');
    byText(l.root, 'Vào ngay')!.click();
    await flush();
    expect(l.result()).toEqual({ kind: 'join', code: 'K7P2M' });
  });

  it('lists open rooms on the card of their game, marks full ones, and joins one', async () => {
    const store = new LauncherStore(memory());
    store.setLastGame('stars');
    const l = open({ name: 'An', store, rooms: [room(), room({ code: 'FULL1', players: 8 }), room({ code: 'SWP11', game: 'sweep', host: 'Mi' })] });
    await flush();
    const stars = focused(l.root);
    expect(stars.textContent).toContain('2 phòng đang mở');
    const rows = stars.querySelectorAll('.miniroom');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Lan');
    expect((rows[1].querySelector('button') as HTMLButtonElement).disabled).toBe(true);
    (rows[0].querySelector('button') as HTMLButtonElement).click();
    await flush();
    expect(l.result()).toEqual({ kind: 'join', code: 'ABC12' });
  });

  it('says so when the server cannot be reached', async () => {
    const down = open({ name: 'An', rooms: null });
    await flush();
    expect(down.root.textContent).toContain('Không nối được máy chủ');
  });

  it('saves the profile and settings, and shows recent players', () => {
    const l = open({ name: 'An' });
    l.store.meet(['Bo', 'An'], 1_000_000 - 120_000);
    nav(l.root, 'Hồ sơ');
    const input = l.root.querySelector('.profile input') as HTMLInputElement;
    input.value = 'Anh';
    input.dispatchEvent(new Event('input'));
    (l.root.querySelectorAll('.swatch')[3] as HTMLElement).click(); // 0 is the "auto" one: this is colour 2
    expect(l.store.profile).toEqual({ name: 'Anh', color: 2 });
    nav(l.root, 'Cài đặt');
    expect(l.root.querySelector('.sheet')!.textContent).toContain('Độ nét');
    byText(l.root, 'Cao')!.click();
    expect(l.store.settings.quality).toBe('high');
    nav(l.root, 'Bạn bè');
    byText(l.root, 'Đóng')!.click();
    expect((l.root.querySelector('.sheet') as HTMLElement).style.display).toBe('none');
    nav(l.root, 'Bạn bè');
    expect(l.root.textContent).toContain('Bo');
    expect(l.root.textContent).toContain('2 phút trước');
    expect(l.root.textContent).not.toContain('An ·'); // the player themself is not a friend
  });
});
