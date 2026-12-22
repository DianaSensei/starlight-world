/** Keyboard, mouse and pointer lock, gathered into one state. */
export class Keys {
  readonly down = new Set<string>();
  dx = 0;
  dy = 0;
  wheel = 0;
  left = false;
  right = false;
  locked = false;
  /** Runs once per key press. */
  onKey: (code: string, e: KeyboardEvent) => void = () => {};
  onLeft: () => void = () => {};
  onRight: () => void = () => {};
  onLock: (on: boolean) => void = () => {};
  /** Game controls are ignored while a panel or a text field has the focus. */
  blocked: () => boolean = () => false;

  constructor(private readonly canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (typing && e.code !== 'Escape' && e.code !== 'Enter') return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code) && !typing) e.preventDefault();
      if ((e.ctrlKey || e.metaKey) && e.code !== 'KeyC') return;
      if (!e.repeat) this.onKey(e.code, e);
      if (!this.blocked()) this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.clear());
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      // Some browsers report one huge jump when the lock starts.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    document.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) {
        this.left = true;
        this.onLeft();
      } else if (e.button === 2) {
        this.right = true;
        this.onRight();
      }
    });
    document.addEventListener('mouseup', (e) => {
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
  lock(): void {
    // Chrome refuses a new lock for about a second after Esc; the pause screen stays up in that case.
    const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
    r?.catch?.(() => this.onLock(false));
  }
  unlock(): void {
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
