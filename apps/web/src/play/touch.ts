import { el, fill, icon, show } from '../ui/dom';
import type { Keys } from './keys';
import { PINCH } from './scroll';

/** Keys shown in tips, and the key they stand for. */
const CODES: Record<string, string> = { E: 'KeyE', 'Giữ E': 'KeyE', R: 'KeyR', G: 'KeyG', T: 'KeyT', M: 'KeyM', F: 'KeyF', X: 'KeyX', Y: 'KeyY', Z: 'KeyZ', K: 'KeyK', V: 'KeyV', O: 'KeyO', I: 'KeyI', 'Giữ T': 'KeyT', Space: 'Space', '1': 'Digit1', '2': 'Digit2' };
/** `Chart`: M also buys what a drawing lacks, which has a button of its own. */
const MENU: [code: string, name: string][] = [['KeyQ', 'Linh kiện'], ['KeyB', 'Bản vẽ'], ['Tab', 'Túi'], ['KeyJ', 'Đơn'], ['KeyX', 'Nối'], ['Chart', 'Bản đồ'], ['KeyU', 'Thừng'], ['KeyL', 'Chỉ'], ['KeyO', 'Máy ảnh'], ['KeyI', 'Câu cá'], ['Enter', 'Trò chuyện'], ['Escape', 'Dừng']];
/** The row is full, so these are pictures. */
const PICTURES: Record<string, string> = { KeyO: 'j_snap', KeyI: 'c_bob', Chart: 'j_isle' };
/** A speech bubble with three dots in it. */
const WORDS = '<svg viewBox="0 0 24 24" width="23" height="23"><path d="M5 3.5h14a3 3 0 0 1 3 3v7.5a3 3 0 0 1-3 3h-7l-5.5 4.2V17H5a3 3 0 0 1-3-3V6.5a3 3 0 0 1 3-3Z" fill="#fff"/><g fill="#1a1d42"><circle cx="7.5" cy="10.3" r="1.5"/><circle cx="12" cy="10.3" r="1.5"/><circle cx="16.5" cy="10.3" r="1.5"/></g></svg>';
/** A quick tap still holds the key this long, ms, so the game sees it. */
const TAP = 90;
/** How far the thumb moves for a full step, px. */
const THROW = 52;
/** A thumb has less room than a mouse. */
const SWEEP = 2.3;
/** Fingers closer than this do not tell how far apart they are, px. */
const CLOSE = 24;

interface Finger {
  id: number;
  x: number;
  y: number;
}
const fingerOf = (e: PointerEvent): Finger => ({ id: e.pointerId, x: e.clientX, y: e.clientY });

/** Thumbs instead of keys: a stick on the left, looking on the right, and a button for every hint on screen. */
export class Touch {
  readonly root = el('div.pads', { hidden: true });
  private readonly knob = el('i');
  private readonly ring = el('div.stick', { hidden: true }, this.knob);
  private readonly acts = el('div.acts');
  private stick: Finger | null = null;
  private eye: Finger | null = null;
  /** A second finger beside the one that looks: the two zoom. */
  private mate: Finger | null = null;
  private readonly down = new Map<number, () => void>();
  /** What is written on the buttons that thumbs are on. */
  private readonly names = new Map<number, string>();
  private actKey = '';
  /** Pointing things out needs somebody to point them out to, and so does talking. */
  private readonly point: HTMLElement;
  private readonly words: HTMLElement;

  constructor(private readonly keys: Keys) {
    const walk = el('div.walk', { onpointerdown: (e: PointerEvent) => this.grip(e) });
    const look = el('div.look', { onpointerdown: (e: PointerEvent) => {
      // The first finger on the glass: whatever else is still remembered was lifted without a word.
      if (e.isPrimary) this.eye = this.mate = null;
      if (this.eye && !this.down.has(this.eye.id)) this.mate = fingerOf(e);
      else this.eye = fingerOf(e);
    } });
    const pads = MENU.map(([code, name]) => this.button(name, () => this.keys.press(code)));
    MENU.forEach(([code, name], i) => {
      if (!PICTURES[code]) return;
      pads[i].title = name;
      pads[i].replaceChildren(icon(PICTURES[code]));
    });
    [this.point, this.words] = ['KeyL', 'Enter'].map((key) => pads[MENU.findIndex(([code]) => code === key)]);
    this.words.title = 'Trò chuyện';
    this.words.innerHTML = WORDS;
    this.words.classList.add('words');
    this.root.append(look, walk, this.ring, el('div.menu-pads', ...pads), this.acts);
    // No click follows a touch here, or it would land on the panel that just opened.
    this.root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    window.addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, (e) => this.up(e as PointerEvent));
  }

  private grip(e: PointerEvent): void {
    this.stick = fingerOf(e);
    this.ring.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    this.knob.style.transform = '';
    show(this.ring, true);
  }
  private move(e: PointerEvent): void {
    const { eye, mate } = this;
    const one = eye && mate && [eye, mate].find((f) => f.id === e.pointerId);
    if (one) {
      const apart = (): number => Math.max(CLOSE, Math.hypot(eye.x - mate.x, eye.y - mate.y));
      const was = apart();
      Object.assign(one, fingerOf(e));
      this.keys.pinch -= (Math.log(apart() / was) * 100) / PINCH;
    } else if (this.eye?.id === e.pointerId) {
      const k = SWEEP * this.keys.speed.pad;
      this.keys.dx += (e.clientX - this.eye.x) * k;
      this.keys.dy += (e.clientY - this.eye.y) * k;
      this.eye.x = e.clientX;
      this.eye.y = e.clientY;
    } else if (this.stick?.id === e.pointerId) {
      const x = (e.clientX - this.stick.x) / THROW;
      const y = (e.clientY - this.stick.y) / THROW;
      const l = Math.max(1, Math.hypot(x, y));
      this.keys.stick.x = Math.abs(x) < 0.14 ? 0 : x / l;
      this.keys.stick.y = Math.abs(y) < 0.14 ? 0 : -y / l;
      this.knob.style.transform = `translate(${(x / l) * THROW}px, ${(y / l) * THROW}px)`;
    }
  }
  private up(e: PointerEvent): void {
    this.down.get(e.pointerId)?.();
    this.down.delete(e.pointerId);
    // The finger that stays goes on looking from where it is.
    if (this.eye?.id === e.pointerId) [this.eye, this.mate] = [this.mate, null];
    if (this.mate?.id === e.pointerId) this.mate = null;
    if (this.stick?.id === e.pointerId) this.drop();
  }
  private drop(): void {
    this.stick = null;
    this.keys.stick.x = this.keys.stick.y = 0;
    show(this.ring, false);
  }

  /** `press` runs at once and returns what to do when the thumb lifts. */
  private button(name: string, press: (e: PointerEvent) => (() => void) | void, cls = ''): HTMLElement {
    return el(`button${cls}`, { onpointerdown: (e: PointerEvent) => {
      e.preventDefault();
      const end = press(e);
      const t = performance.now();
      this.names.set(e.pointerId, name);
      if (end) this.down.set(e.pointerId, () => void setTimeout(end, Math.max(0, TAP - (performance.now() - t))));
    } }, name);
  }
  private forKey(key: string, name: string, cls: string): HTMLElement[] {
    const { keys } = this;
    if (key === 'Lăn chuột') {
      const [up, down] = name.includes('/') ? name.split('/') : ['Nâng', 'Hạ'];
      return [this.button(up, () => void (keys.wheel -= 1)), this.button(down, () => void (keys.wheel += 1))];
    }
    if (key === 'Chuột trái' || key === 'Giữ chuột trái') return [this.button(name, (e) => {
      // The same thumb goes on aiming while it holds the button.
      [this.eye, this.mate] = [fingerOf(e), null];
      keys.left = true;
      keys.onLeft();
      return () => (keys.left = false);
    }, cls)];
    if (key === 'Chuột phải') return [this.button(name, () => keys.onRight())];
    if (key === 'Giữ chuột phải') return [this.button(name, () => {
      keys.right = true;
      return () => (keys.right = false);
    }, cls)];
    const shift = key.startsWith('Shift ');
    const code = CODES[shift ? key.slice(6) : key] ?? '';
    return code ? [this.button(name, () => {
      keys.press(code, shift);
      return () => keys.down.delete(code);
    }, cls)] : [];
  }

  /** So many lines have come that nobody has looked at. */
  unread(n: number): void {
    this.words.classList.toggle('new', n > 0);
  }
  /** `big`: names of the two large buttons, the lower one first. */
  frame(on: boolean, hints: readonly [string, string][], seated: boolean, mates: boolean, big: readonly [string, string] = seated ? ['Xuống', 'Lên'] : ['Lăn', 'Nhảy']): void {
    show(this.root, on);
    show(this.point, mates);
    show(this.words, mates);
    if (!on) {
      if (this.stick) this.drop();
      this.eye = this.mate = null;
      return;
    }
    const key = JSON.stringify([seated, hints, big]);
    if (key === this.actKey) return;
    // Nor does the button under an aiming thumb change its name.
    if (this.eye && this.down.has(this.eye.id)) return;
    // And one that is held and still there stays held: the others wait for the thumb to lift.
    const still = (name = ''): boolean => big.includes(name) || hints.some(([, n]) => n === name);
    if (this.down.size && [...this.down.keys()].every((id) => still(this.names.get(id)))) return;
    this.actKey = key;
    // With a single thing to do its button is the one that stands out.
    this.root.classList.toggle('one', !big[0]);
    // A button that goes away can no longer be let go of.
    for (const end of this.down.values()) end();
    this.down.clear();
    const hold = (name: string, code: string): HTMLElement => this.button(name, () => {
      this.keys.press(code);
      return () => this.keys.down.delete(code);
    }, '.jump');
    fill(this.acts, el('div.hints', ...hints.flatMap(([k, n], i) => this.forKey(k, n, i ? '' : '.main'))), el('div.big', big[0] ? hold(big[0], 'KeyC') : null, hold(big[1], 'Space')));
  }
}
