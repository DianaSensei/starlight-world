import { TIERS, type Tier } from '../gfx/stage';
import { FEEL, FINGERS, SPEED, WIDE, type Settings } from '../play/store';
import { el, fill } from './dom';

export interface SettingsHost {
  settings: Settings;
  /** How the pictures come right now. */
  readonly pace: { readonly choice: boolean; readonly all: boolean; readonly tired: boolean; readonly beat: number; readonly ratio: number; readonly most: number; readonly lately: { rate: number; late: number } | null };
  /** Saves settings and applies what can change at once. */
  apply(): void;
}

/** Where a value sits on its slider, and back. */
export interface Scale {
  lo: number;
  hi: number;
  step: number;
  at(v: number): number;
  of(at: number): number;
}
const even = (lo: number, hi: number): Scale => ({ lo, hi, step: 0.01, at: (v) => v, of: (at) => at });
/** Speeds: the usual one in the middle, and every step the same share faster than the one before, so slow ones are as easy to find as fast ones. */
export const SPEEDS: Scale = { lo: -1, hi: 1, step: 0.0125, at: (v) => Math.log(v) / Math.log(SPEED), of: (at) => SPEED ** at };
const PART = even(0, 1);

type Row = keyof typeof FEEL | 'music' | 'sound';
const FEELS = Object.keys(FEEL) as (keyof typeof FEEL)[];
type Page = 'hand' | 'rest';
const PAGES: readonly (readonly [Page, string])[] = [['hand', FINGERS ? 'Điều khiển' : 'Chuột, camera, zoom'], ['rest', 'Hình, tiếng']];
/** Whoever comes back to try another number finds the page where it was. */
let open: Page = 'hand';

export function settingsRows(h: SettingsHost): HTMLElement {
  const s = h.settings;
  const again = el<'button'>('button.again', { onclick: () => {
    Object.assign(s, FEEL);
    for (const f of shown) f();
    changed();
  } }, 'Đặt lại');
  const usual = (): boolean => (again.disabled = FEELS.every((k) => Math.round(s[k] * 100) === FEEL[k] * 100));
  const changed = (): void => {
    usual();
    h.apply();
  };
  const shown: (() => void)[] = [];
  /** A slider, and its number to type. */
  const range = (label: string, k: Row, by: Scale, why = ''): Node[] => {
    const slide = el<'input'>('input', { id: `set-${k}`, type: 'range', min: String(by.lo), max: String(by.hi), step: String(by.step), oninput: () => take(by.of(Number(slide.value)), slide) });
    const exact = el<'input'>('input', { type: 'number', min: String(Math.round(by.of(by.lo) * 100)), max: String(Math.round(by.of(by.hi) * 100)), step: '1', 'aria-label': `${label}, phần trăm`, oninput: () => {
      // Half a number is none yet.
      if (exact.value && exact.checkValidity()) take(Number(exact.value) / 100, exact);
    }, onchange: () => {
      if (exact.value) take(Math.min(by.of(by.hi), Math.max(by.of(by.lo), Number(exact.value) / 100)));
      else show();
    } });
    const show = (from?: HTMLInputElement): void => {
      const text = String(Math.round(s[k] * 100));
      if (from !== slide) slide.value = String(by.at(s[k]));
      if (from !== exact) exact.value = text;
      slide.ariaValueText = `${text}%`;
    };
    const take = (v: number, from?: HTMLInputElement): void => {
      s[k] = Math.round(v * 100) / 100;
      show(from);
      changed();
    };
    shown.push(show);
    show();
    return [el('label', { htmlFor: slide.id, title: why }, label), el('div.amount', { title: why }, slide, exact, el('span.soft', '%'))];
  };
  const choice = <K extends 'flip' | 'raw' | 'slide'>(label: string, k: K, of: readonly (readonly [Settings[K], string])[]): Node[] => {
    const row = el('div.tabs');
    const draw = (): void => fill(row, ...of.map(([v, name]) => el(`button${s[k] === v ? '.on' : ''}`, { onclick: () => { s[k] = v; h.apply(); draw(); } }, name)));
    draw();
    return [el('span', label), row];
  };
  const tiers = el('div.tabs');
  const note = el('span.soft');
  const first = s.tier;
  const draw = (): void => {
    fill(tiers, ...(Object.keys(TIERS) as Tier[]).map((t) => el(`button${s.tier === t ? '.on' : ''}`, { onclick: () => { s.tier = t; h.apply(); note.textContent = t === first ? '' : 'Tải lại trang để áp dụng.'; draw(); } }, TIERS[t].name)));
  };
  draw();
  const beats = el('div.tabs');
  const why = el('span.soft');
  const beat = [el('span', 'Nhịp hình'), el('div', beats, why)];
  /** Only a fast screen has a choice, and how fast it is shows after a while. */
  const drawBeat = (): void => {
    const { all, tired, choice } = h.pace;
    const hertz = [120, 144, 165, 240, 360].reduce((a, b) => (Math.abs(1000 / b - h.pace.beat) < Math.abs(1000 / a - h.pace.beat) ? b : a));
    for (const x of beat) x.hidden = !choice;
    fill(beats, ...([[false, 'Nét, 60 hình/giây'], [true, `Mượt, ${hertz} hình/giây`]] as const).map(([v, name]) => el(`button${all === v ? '.on' : ''}`, { onclick: () => { s.fast = v; h.apply(); drawBeat(); } }, name)));
    why.textContent = !all ? '' : tired ? `Máy vẽ không kịp ${hertz} hình nên đang giữ 60. ${first === 'low' ? 'Cửa sổ nhỏ lại thì kịp hơn.' : 'Mức hình nhẹ hơn thì kịp.'}` : 'Hình bớt nét và tốn pin hơn. Vẽ không kịp thì tự về 60.';
  };
  /** From before this page was opened: while it is, the town stands still and is quickly drawn. */
  const { lately } = h.pace;
  const tell = (x: number, by = 0): string => x.toLocaleString('vi', { maximumFractionDigits: by });
  const seen = lately ? [el('span', 'Vừa rồi'), el('span.soft', `${tell(lately.rate)} hình/giây, ${tell(100 * lately.late, 1)} % đến trễ, độ nét ${tell((100 * h.pace.ratio) / h.pace.most)} %`)] : [];
  // Fingers on glass have neither a wheel nor a pointer.
  const speeds = FINGERS
    ? range('Vuốt để nhìn', 'pad', SPEEDS)
    : [...range('Chuột, rê một ngón', 'mouse', SPEEDS, 'Chuột, hoặc một ngón rê trên trackpad'), ...range('Vuốt hai ngón', 'pad', SPEEDS, 'Hai ngón trên trackpad'), ...range('Phím ← →', 'turn', SPEEDS)];
  const pages: Record<Page, HTMLElement> = {
    hand: el('div.set', ...speeds,
      ...range('Nhìn lên, xuống', 'tall', SPEEDS, 'So với nhìn ngang'),
      ...choice('Chiều lên, xuống', 'flip', [[false, 'Thuận'], [true, 'Đảo ngược']]),
      ...range('Độ nhạy zoom', 'zoom', SPEEDS, 'Con lăn, chụm hai ngón, phím − và ='),
      ...range('Độ êm khung nhìn', 'soft', PART, '0 là theo tay ngay; càng cao càng lướt êm và trễ hơn'),
      ...range('Góc nhìn rộng', 'wide', even(...WIDE)),
      ...range('Rung, giật khung hình', 'stir', PART, '0 là đứng yên: nổ không rung, chạm đất không nhún, chạy nhanh không giãn hình. Ai dễ say thì để 0'),
      ...(FINGERS ? [] : [...choice('Lăn, vuốt hai ngón', 'slide', [['auto', 'Tự nhận'], ['zoom', 'Xa, gần'], ['look', 'Xoay nhìn']]), ...choice('Gia tốc chuột', 'raw', [[false, 'Theo máy'], [true, 'Tắt']])])),
    rest: el('div.set', el('span', 'Hình ảnh'), el('div', tiers, note), ...beat, ...seen, ...range('Nhạc', 'music', PART), ...range('Âm thanh', 'sound', PART)),
  };
  const tabs = el('div.tabs');
  const turn = (to: Page): void => {
    open = to;
    fill(tabs, ...PAGES.map(([p, name]) => el(`button${p === to ? '.on' : ''}`, { onclick: () => turn(p) }, name)), to === 'hand' && again);
    for (const [p] of PAGES) pages[p].hidden = p !== to;
    drawBeat();
  };
  turn(open);
  usual();
  return el('div.sets', tabs, pages.hand, pages.rest);
}
