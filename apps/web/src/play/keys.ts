import type { PlayerInput } from '@starlight/sim';
import type { Tool } from './hands';

/** Keyboard, mouse and pointer lock, gathered into one state. */
export class Keys {
  readonly down = new Set<string>();
  dx = 0;
  dy = 0;
  wheel = 0;
  left = false;
  right = false;
  locked = false;
  /** Thumb stick: right and ahead, each -1..1. */
  readonly stick = { x: 0, y: 0 };
  /** Played with fingers, so there is no mouse to lock. */
  touch = false;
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
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      // Keyboards on glass name the key but not its place.
      const code = e.code || e.key;
      if (typing && code !== 'Escape' && code !== 'Enter') return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code) && !typing) e.preventDefault();
      if ((e.ctrlKey || e.metaKey) && e.code !== 'KeyC') return;
      if (!e.repeat) this.onKey(code, e);
      if (!this.blocked()) this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.clear());
    document.addEventListener('mousemove', (e) => {
      if (!this.locked || this.touch) return;
      // Some browsers report one huge jump when the lock starts.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    document.addEventListener('mousedown', (e) => {
      if (!this.locked || this.touch) return;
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
      if (this.locked) this.wheel += Math.sign(e.deltaY);
    }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.clear();
      this.onLock(this.locked);
    });
  }
  /** A key pressed by a button on the screen. */
  press(code: string, shift = false): void {
    this.onKey(code, new KeyboardEvent('keydown', { code, shiftKey: shift }));
    if (!this.blocked()) this.down.add(code);
  }
  lock(): void {
    if (this.touch) {
      this.locked = true;
      return this.onLock(true);
    }
    // Chrome refuses a new lock for about a second after Esc; the pause screen stays up in that case.
    const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
    r?.catch?.(() => this.onLock(false));
  }
  unlock(): void {
    if (this.touch) {
      this.locked = false;
      this.clear();
      return this.onLock(false);
    }
    if (document.pointerLockElement) document.exitPointerLock();
  }
  clear(): void {
    this.down.clear();
    this.left = this.right = false;
  }
  held(...codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }
}

/** What keys and stick ask of the body, for a look that way. Nothing but the look counts while something else has the focus. */
export function steer(k: Keys, on: boolean, look: { yaw: number; pitch: number }, tool: Tool['t'], roped: boolean | 'line', lamp = false): PlayerInput {
  const f = on ? (k.held('KeyW', 'ArrowUp') ? 1 : 0) - (k.held('KeyS', 'ArrowDown') ? 1 : 0) || k.stick.y : 0;
  const r = on ? (k.held('KeyD', 'ArrowRight') ? 1 : 0) - (k.held('KeyA', 'ArrowLeft') ? 1 : 0) || k.stick.x : 0;
  const l = Math.max(1, Math.hypot(f, r));
  const { yaw, pitch } = look;
  const jump = on && k.held('Space');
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
