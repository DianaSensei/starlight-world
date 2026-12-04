import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { CONTENT } from '@starlight/content/content';
import { newVillage } from '@starlight/sim/village';
import { PlayerPanel } from './SocialHud';

afterEach(cleanup);
// jsdom has no PointerEvent: a mouse event carries the same coordinates and button.
if (typeof window.PointerEvent === 'undefined') (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = class extends MouseEvent {} as typeof MouseEvent;

describe('goal chip', () => {
  it('opens on click to show how to do the task and the story so far', () => {
    const v = newVillage(CONTENT, [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }], 1, 0, []);
    const { container } = render(<PlayerPanel v={v} />);
    const chip = container.querySelector('[data-hud="goals"]') as HTMLElement;
    expect(chip.textContent).not.toContain('Cách làm');
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    // the open chip says how to do the task and the story so far, not what the keys are
    expect(chip.textContent).toContain('Cách làm');
    expect(chip.textContent).toContain(CONTENT.chapters[0].intro);
    expect(chip.textContent).not.toContain('Shift');
    expect(chip.textContent).not.toContain('H xem mọi phím');
    fireEvent.click(chip);
    expect(chip.textContent).not.toContain('Cách làm');
  });
});

describe('draggable HUD', () => {
  const v = () => newVillage(CONTENT, [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }], 1, 0, []);
  const drag = (el: HTMLElement, dx: number, dy: number) => {
    fireEvent.pointerDown(el, { clientX: 100, clientY: 100, button: 0, pointerId: 1 });
    fireEvent.pointerMove(el, { clientX: 100 + dx, clientY: 100 + dy, pointerId: 1 });
    fireEvent.pointerUp(el, { clientX: 100 + dx, clientY: 100 + dy, pointerId: 1 });
  };

  it('moves the goal chip, saves the place, and the drag does not toggle it', () => {
    localStorage.clear();
    const { container, unmount } = render(<PlayerPanel v={v()} />);
    const chip = container.querySelector('[data-hud="goals"]') as HTMLElement;
    drag(chip, 30, 40);
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-expanded')).toBe('false');
    expect(JSON.parse(localStorage.getItem('starlight-world:hud:goals') ?? 'null')).toEqual({ x: 30, y: 40 });
    expect(chip.style.transform).toBe('translate(30px, 40px)');
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    unmount();
    // a new visit (leaving the game, a reconnect) finds it where it was left
    const again = render(<PlayerPanel v={v()} />);
    expect((again.container.querySelector('[data-hud="goals"]') as HTMLElement).style.transform).toBe('translate(30px, 40px)');
  });

  it('a press without movement is still a click, and a double-click puts the chip back', () => {
    localStorage.setItem('starlight-world:hud:goals', JSON.stringify({ x: 50, y: 20 }));
    const { container } = render(<PlayerPanel v={v()} />);
    const chip = container.querySelector('[data-hud="goals"]') as HTMLElement;
    drag(chip, 1, 1);
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    fireEvent.doubleClick(chip);
    expect(chip.style.transform).toBe('');
    expect(localStorage.getItem('starlight-world:hud:goals')).toBeNull();
  });
});
