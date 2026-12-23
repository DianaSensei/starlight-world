import type { Mirror } from '@starlight/net';
import { ahead, hourAt, SEASONS, WEATHER_KINDS, WEATHERS, type Command, type TownState, type WeatherKind } from '@starlight/sim';
import { el, fill, show, text } from './dom';

const CLOUD = '<path d="M6 14.5a3.6 3.6 0 0 1 .3-7.2 5 5 0 0 1 9.4 1 3.2 3.2 0 0 1-.4 6.2z" fill="#dfe4ff"/>';
const line = (d: string, c: string, w = 1.7): string => `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
const dots = (at: [number, number][], r = 1.15): string => at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`).join('');
const SUN = `<circle cx="10" cy="10" r="4" fill="#ffc233"/>${line('M10 2v2M10 16v2M2 10h2M16 10h2M4.4 4.4l1.4 1.4M14.2 14.2l1.4 1.4M15.6 4.4l-1.4 1.4M5.8 14.2l-1.4 1.4', '#ffc233')}`;
const MOON = '<path d="M14.8 12.6A6.6 6.6 0 0 1 8 3.4a6.8 6.8 0 1 0 6.8 9.2z" fill="#ffe9a8"/>';
const high = `<g transform="translate(0 -3)">${CLOUD}</g>`;
/** Drawn here rather than loaded, so they stay sharp at any size. */
const SKIES: Record<WeatherKind, string> = {
  clear: SUN,
  cloudy: `<circle cx="13.5" cy="6.6" r="3.6" fill="#ffc233"/><g transform="translate(-1 1.5)">${CLOUD}</g>`,
  mist: line('M3 6h9M15 6h2M5 10h12M3 14h3M9 14h8', '#cfd6f5', 2),
  wind: line('M2.5 8h9.2a2.3 2.3 0 1 0-2.2-3M2.5 11.5h12.3a2.3 2.3 0 1 1-2.2 3.1M2.5 15h5', '#bfe6ee'),
  rain: high + line('M6.6 13.6l-1 3M10.4 13.6l-1 3M14.2 13.6l-1 3', '#76c2ff'),
  storm: `${high}<path d="M11.4 10.4l-3.6 4.4h2.4l-1.4 3.9 4.2-5h-2.5z" fill="#ffc233"/>`,
  snow: high + dots([[6.4, 14.4], [10, 16.6], [13.6, 14.4]]),
  blizzard: line('M2.5 5h11M4.5 9.4h12.5M2.5 13.8h9', '#bcd4ff') + dots([[16.6, 4.6], [3, 9.6], [14.8, 14], [7.6, 17], [9.4, 1.8]], 1.25),
};
const petals = Array.from({ length: 5 }, (_, i) => `<ellipse cx="10" cy="5.6" rx="2.6" ry="3.5" fill="#ff9fc0" transform="rotate(${i * 72} 10 10)"/>`).join('');
const YEAR = [
  `${petals}<circle cx="10" cy="10" r="1.8" fill="#ffe27a"/>`,
  `<path d="M3.6 16.4C3 8 8 3.4 16.6 3.6 17 12 12 17 3.6 16.4z" fill="#69cf62"/>${line('M4 16l7.6-7.6', '#2f8a3c', 1.4)}`,
  `<path d="M10 1.8l2 3.5 2.6-1-.5 3.6 3.9.4-2.6 3 1.5 2.5-4.4.1L10.700 15H9.300l-1.800-1.100-4.400-.1 1.500-2.500-2.600-3 3.900-.4-.5-3.600 2.600 1z" fill="#ff8f35"/>${line('M10 8v10', '#b4521c', 1.4)}`,
  line('M10 2v16M3 6l14 8M17 6L3 14M8 3.400l2 1.800 2-1.800M8 16.600l2-1.800 2 1.800', '#cfeaff', 1.5),
] as const;

const drawn = (svg: string, name: string): HTMLElement => {
  const e = el('span.sky', { title: name });
  e.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${svg}</svg>`;
  return e;
};
export const weatherIcon = (k: WeatherKind, night = false): HTMLElement => drawn(k === 'clear' && night ? MOON : SKIES[k], k === 'clear' && night ? 'Đêm trong' : WEATHERS[k]);
export const seasonIcon = (i: number): HTMLElement => drawn(YEAR[i], SEASONS[i]);

const HERALD = [
  'Anh đào nở. Sáng sớm có sương, chiều hay mưa nhỏ.',
  'Nắng gắt, chiều hay có giông. Trà đá bán chạy.',
  'Lá vàng rơi. Gió lớn đẩy thuyền buồm và đèn lồng bay đi xa hơn.',
  'Tuyết phủ khắp phố, mặt đất trơn hơn. Nhớ mang trà nóng.',
] as const;
const WARNING: Partial<Record<WeatherKind, string>> = {
  storm: 'Sắp có giông. Sét đánh vào khối kim loại cao nhất.',
  blizzard: 'Sắp có bão tuyết. Tìm mái che hoặc chuẩn bị món nóng.',
};
export const seasonNow = (m: Mirror): number => m.sky.season.indexOf(Math.max(...m.sky.season));

/** Season, weather and what comes next, beside the clock. */
export class SkyPill {
  private readonly name = el('span');
  private readonly next = el('span.soft.num');
  private readonly signs = el('span.signs');
  readonly root = el('div.pill.skies', this.signs, this.name, this.next);
  onNote: (kind: 'info' | 'story', text: string, more?: string) => void = () => {};
  private wait = 0;
  private key = '';
  private season = -1;
  private warned = -1e9;

  frame(m: Mirror, dt: number): void {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.5;
    const s = seasonNow(m);
    const hour = hourAt(m.shown);
    const night = hour < 5.7 || hour > 18.6;
    const key = `${s}${m.sky.kind}${night}`;
    if (key !== this.key) {
      this.key = key;
      fill(this.signs, seasonIcon(s), weatherIcon(m.sky.kind, night));
      text(this.name, m.sky.kind === 'clear' ? SEASONS[s] : WEATHERS[m.sky.kind]);
    }
    if (this.season >= 0 && s !== this.season) this.onNote('story', `${SEASONS[s]} đã về`, HERALD[s]);
    this.season = s;
    const a = ahead(m.shown, m.town?.wish);
    // Half an hour of the town is half a minute; nobody plans further than three hours on.
    const soon = a && a.in < 180;
    show(this.next, !!soon);
    if (!soon) return;
    const at = Math.round(((hour + a.in / 60) % 24) * 6) / 6;
    const what = a.kind ? (a.kind === 'clear' ? 'tạnh' : WEATHERS[a.kind].toLowerCase()) : SEASONS[a.season ?? 0].toLowerCase();
    text(this.next, `${what} lúc ${Math.floor(at) % 24}:${String(Math.round((at % 1) * 60)).padStart(2, '0')}`);
    const warn = a.kind && WARNING[a.kind];
    if (warn && a.in < 45 && Math.abs(m.shown - this.warned) > 120) {
      this.warned = m.shown;
      this.onNote('info', warn);
    }
  }
}

/** Sandbox: rows of buttons that call any season and any weather. */
export function skyBox(t: TownState, send: (c: Command) => void): HTMLElement {
  const wish = { ...t.wish };
  const box = el('div.card.wishes');
  const set = (k: Partial<typeof wish>): void => {
    Object.assign(wish, k);
    send({ c: 'sky', ...(wish.season !== undefined && { season: wish.season }), ...(wish.kind && { kind: wish.kind }) });
    draw();
  };
  const draw = (): void => fill(box,
    el('h3', 'Gọi mùa và thời tiết'),
    el('div.tabs', el(`button${wish.season === undefined ? '.on' : ''}`, { onclick: () => set({ season: undefined }) }, 'Theo lịch'), ...SEASONS.map((n, i) => el(`button${wish.season === i ? '.on' : ''}`, { onclick: () => set({ season: i }) }, seasonIcon(i), n))),
    el('div.tabs', el(`button${wish.kind ? '' : '.on'}`, { onclick: () => set({ kind: undefined }) }, 'Theo lịch'), ...WEATHER_KINDS.map((k) => el(`button${wish.kind === k ? '.on' : ''}`, { onclick: () => set({ kind: k }) }, weatherIcon(k), WEATHERS[k]))));
  draw();
  return box;
}
