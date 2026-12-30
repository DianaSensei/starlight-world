import type { PlayerInput } from '@starlight/sim';
import { Hand } from './hand';
import type { Tool } from './hands';
import { PINCH, Scroll, type Slide } from './scroll';

/** So far in one event between small ones is a fault of the browser and not of the hand, px. */
const LEAP = 400;
const SMALL = 40;
/** The arrows turn the view as a mouse would that goes so fast, px a second: slowly at first, to aim, then round quickly. */
const SPIN = { from: 190, to: 1250, gain: 3.4 };
/** Keys that do what a wheel does, for hands that have none: a step a press, and held down so many a second after a moment, s. */
const OUT = ['Minus', 'NumpadSubtract'];
const IN = ['Equal', 'NumpadAdd'];
const ZOOM = { after: 0.32, rate: 9 };
/** Once Esc has given the mouse back, Chrome does not take it again for 1.25 s, ms. */
const AGAIN = 1300;

/** Keyboard, mouse, trackpad and pointer lock, gathered into one state. */
export class Keys {
  readonly down = new Set<string>();
  /** Went down since somebody asked: a quick tap is over before the next picture. */
  private readonly taps = new Set<string>();
  /** How far the view is to turn, px of a mouse. */
  dx = 0;
  dy = 0;
  /** Steps of a wheel, above 0 towards the player; a pinch gives fractions. */
  wheel = 0;
  /** The same from two fingers on glass, which have buttons for everything else a wheel does. */
  pinch = 0;
  left = false;
  right = false;
  locked = false;
  /** Thumb stick: right and ahead, each -1..1. */
  readonly stick = { x: 0, y: 0 };
  /** Played with fingers, so there is no mouse to lock. */
  touch = false;
  /** A mouse without the acceleration the system adds, from the next lock on. */
  raw = false;
  /** What a wheel and two fingers on a trackpad do. */
  slide: Slide = 'auto';
  /** How much of what it does each of them turns the view: mouse, two fingers or a thumb, arrows. */
  readonly speed = { mouse: 1, pad: 1, turn: 1 };
  readonly scroll = new Scroll();
  /** What mouse and trackpad have done and no picture has shown yet. */
  private readonly hand = new Hand();
  /** In a seat the arrows steer; on foot they turn the view. */
  drives = false;
  private last = 0;
  private leap: { x: number; y: number } | null = null;
  private fresh = true;
  private rate = 0;
  private zooms = 0;
  private ctrl = false;
  /** When the mouse was last given back, ms, and the wait until it can be asked for again. */
  private freed = -AGAIN;
  private waits: ReturnType<typeof setTimeout> | undefined;
  /** Runs once per key press. */
  onKey: (code: string, e: KeyboardEvent) => void = () => {};
  onLeft: () => void = () => {};
  onRight: () => void = () => {};
  onMiddle: () => void = () => {};
  onLock: (on: boolean) => void = () => {};
  /** Game controls are ignored while a panel or a text field has the focus. */
  blocked: () => boolean = () => false;

  constructor(private readonly canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      this.ctrl = e.ctrlKey;
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      // Keyboards on glass name the key but not its place.
      const code = e.code || e.key;
      if (typing && code !== 'Escape' && code !== 'Enter') return;
      if ((['Tab', 'Space'].includes(e.code) || e.code.startsWith('Arrow')) && !typing) e.preventDefault();
      if ((e.ctrlKey || e.metaKey) && e.code !== 'KeyC') return;
      if (!e.repeat) this.onKey(code, e);
      if (this.blocked()) return;
      this.sink(e.code);
      if (this.locked && !e.repeat) this.wheel += Number(OUT.includes(e.code)) - Number(IN.includes(e.code));
    });
    window.addEventListener('keyup', (e) => {
      this.ctrl = e.ctrlKey;
      this.down.delete(e.code);
    });
    window.addEventListener('blur', () => this.clear());
    document.addEventListener('mousemove', (e) => {
      if (this.locked && !this.touch) this.move(e.movementX, e.movementY, e.timeStamp);
    });
    document.addEventListener('mousedown', (e) => {
      if (!this.locked || this.touch) return;
      this.scroll.stop();
      if (e.button === 0) {
        this.left = true;
        this.onLeft();
      } else if (e.button === 2) {
        this.right = true;
        this.onRight();
      } else if (e.button === 1) {
        e.preventDefault();
        this.onMiddle();
      }
    });
    document.addEventListener('mouseup', (e) => {
      if (this.touch) return;
      if (e.button === 0) this.left = false;
      if (e.button === 2) this.right = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => {
      // Else a pinch would enlarge the page, and two fingers sideways would leave it.
      if (this.locked || e.ctrlKey) e.preventDefault();
      if (!this.locked) return;
      const s = this.scroll.read(e, e.timeStamp, this.slide, this.ctrl);
      this.wheel += s.steps;
      if (s.x || s.y) this.hand.push(e.timeStamp, s.x * this.speed.pad, s.y * this.speed.pad);
    }, { passive: false });
    // Safari tells of a pinch in its own way: how much larger than at its start.
    let wide = 1;
    window.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      wide = 1;
    });
    window.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      const { scale } = e as Event & { scale: number };
      if (this.locked && scale > 0) this.wheel -= (Math.log(scale / wide) * 100) / PINCH;
      wide = scale;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      this.settle();
      if (!this.locked) {
        this.freed = performance.now();
        this.clear();
      }
      this.fresh = true;
      this.leap = null;
      // A list that was swiped through still runs out.
      this.scroll.stop();
      this.onLock(this.locked);
    });
  }
  /** The mouse has gone so far, px, and that was known at `t`, ms. */
  move(x: number, y: number, t = 0): void {
    // Some browsers report one huge leap when the lock starts, others now and then.
    if (this.fresh) return void (this.fresh = false);
    const { leap, last } = this;
    const k = this.speed.mouse;
    const far = (this.last = Math.hypot(x, y));
    this.leap = null;
    if (far > LEAP && last < SMALL && !leap) return void (this.leap = { x, y });
    // After a real flick the hand goes on the same way.
    if (leap && far > SMALL && x * leap.x + y * leap.y > 0) this.hand.push(t, leap.x * k, leap.y * k);
    this.hand.push(t, x * k, y * k);
  }
  /** Before a picture of the time `t`, ms: what of it the hand has done by then. */
  gather(t: number): void {
    const { x, y } = this.hand.take(t);
    this.dx += x;
    this.dy += y;
  }
  /** What held keys do to the view, once a frame. */
  hold(dt: number): void {
    const out = Number(OUT.some((k) => this.down.has(k))) - Number(IN.some((k) => this.down.has(k)));
    this.zooms = out ? (Math.sign(this.zooms) === out ? this.zooms : 0) + out * dt : 0;
    if (Math.abs(this.zooms) > ZOOM.after) this.wheel += out * ZOOM.rate * dt;
    const way = this.drives ? 0 : Number(this.down.has('ArrowRight')) - Number(this.down.has('ArrowLeft'));
    if (way && Math.sign(this.rate) === way) this.rate += (way * SPIN.to - this.rate) * Math.min(1, dt * SPIN.gain);
    else this.rate = way * SPIN.from;
    this.dx += this.rate * dt * this.speed.turn;
  }
  private sink(code: string): void {
    if (!this.down.has(code)) this.taps.add(code);
    this.down.add(code);
  }
  /** A key pressed by a button on the screen. */
  press(code: string, shift = false): void {
    this.onKey(code, new KeyboardEvent('keydown', { code, shiftKey: shift }));
    if (!this.blocked()) this.sink(code);
  }
  /** `last`: refused once more, the pause screen comes back. */
  lock(last = false): void {
    if (this.touch) {
      this.locked = true;
      return this.onLock(true);
    }
    const ask = (o?: { unadjustedMovement: boolean }): Promise<void> | undefined => this.canvas.requestPointerLock(o) as unknown as Promise<void> | undefined;
    const r = this.raw ? ask({ unadjustedMovement: true })?.catch?.((e: DOMException) => (e.name === 'NotSupportedError' ? ask() : Promise.reject(e))) : ask();
    r?.catch?.(() => {
      const rest = this.freed + AGAIN - performance.now();
      if (last || rest <= 0 || navigator.userActivation?.isActive === false) return this.free();
      // Somebody who clicks right after Esc plays on at once, with the mouse as it is. The lock follows when it is to be had.
      this.settle();
      this.waits = setTimeout(() => this.lock(true), rest);
      this.canvas.style.cursor = 'none';
      this.locked = true;
      this.onLock(true);
    });
  }
  unlock(): void {
    if (this.touch || this.waits) return this.free();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  /** Gives back a mouse that was never locked. */
  private free(): void {
    this.settle();
    this.locked = false;
    this.clear();
    this.onLock(false);
  }
  private settle(): void {
    clearTimeout(this.waits);
    this.waits = undefined;
    this.canvas.style.cursor = '';
  }
  clear(): void {
    this.down.clear();
    this.taps.clear();
    this.hand.drop();
    this.left = this.right = this.ctrl = false;
  }
  /** Whether a key is down, or was for less than a picture since this was asked last. */
  tapped(code: string): boolean {
    return this.taps.delete(code) || this.down.has(code);
  }
  held(...codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }
}

/** What keys and stick ask of the body, for a look that way. Nothing but the look counts while something else has the focus. */
export function steer(k: Keys, on: boolean, look: { yaw: number; pitch: number }, tool: Tool['t'], roped: boolean | 'line', lamp = false): PlayerInput {
  const f = on ? (k.held('KeyW', 'ArrowUp') ? 1 : 0) - (k.held('KeyS', 'ArrowDown') ? 1 : 0) || k.stick.y : 0;
  const side = (key: string, arrow: string): number => Number(k.held(key) || (k.drives && k.held(arrow)));
  const r = on ? side('KeyD', 'ArrowRight') - side('KeyA', 'ArrowLeft') || k.stick.x : 0;
  const l = Math.max(1, Math.hypot(f, r));
  const { yaw, pitch } = look;
  const jump = k.tapped('Space') && on;
  const low = on && k.held('KeyC');
  // With the line of a kite in the hands one button of the mouse winds it in and the other one lets it out.
  const line = on && roped === 'line';
  return {
    mx: (Math.sin(yaw) * f - Math.cos(yaw) * r) / l,
    mz: (Math.cos(yaw) * f + Math.sin(yaw) * r) / l,
    yaw,
    pitch,
    jump,
    // A thumb rests at the rim of its stick; with a candle in the hand that must not blow it out.
    run: k.held('ShiftLeft', 'ShiftRight') || (!lamp && Math.hypot(k.stick.x, k.stick.y) > 0.96),
    slow: on && (roped ? k.held('KeyT') || (line && k.right) : tool !== 'none' && (low || (k.left && tool === 'part'))),
    roll: (low || (line && k.left)) && tool === 'none',
    drive: { fwd: f, turn: r, act: jump ? 1 : 0, down: low ? 1 : 0 },
  };
}
