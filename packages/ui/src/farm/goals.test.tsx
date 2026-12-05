import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { CONTENT } from '@starlight/content/content';
import { newVillage } from '@starlight/sim/village';
import { PlayerPanel } from './SocialHud';
import { resetHudPlaces } from './useDraggable';

afterEach(cleanup);
// jsdom has no PointerEvent: a mouse event carries the same coordinates and button.
if (typeof window.PointerEvent === 'undefined') (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = class extends MouseEvent {} as typeof MouseEvent;

const arrow = (c: HTMLElement) => c.querySelector('button[aria-expanded]') as HTMLButtonElement;

describe('goal chip', () => {
  it('opens with its arrow button to show the whole goal and how to act; clicking the text does not hide it', () => {
    const v = newVillage(CONTENT, [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }], 1, 0, []);
    const { container } = render(<PlayerPanel v={v} />);
    const chip = container.querySelector('[data-hud="goals"]') as HTMLElement;
    expect(chip.textContent).not.toContain('Cách làm');
    fireEvent.click(arrow(chip));
    expect(arrow(chip).getAttribute('aria-expanded')).toBe('true');
    // The open chip tells the story and how to do the step, not the key bindings.
    expect(chip.textContent).toContain(CONTENT.tutorialIntro.slice(0, 30));
    expect(chip.textContent).toContain('Cách làm');
    expect(chip.textContent).not.toContain('Shift');
    fireEvent.click(chip);
    expect(chip.textContent).toContain('Cách làm');
    fireEvent.click(arrow(chip));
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
    expect(arrow(chip).getAttribute('aria-expanded')).toBe('false');
    expect(JSON.parse(localStorage.getItem('starlight-world:hud:goals') ?? 'null')).toEqual({ x: 30, y: 40 });
    expect(chip.style.transform).toBe('translate(30px, 40px)');
    fireEvent.click(arrow(chip));
    expect(arrow(chip).getAttribute('aria-expanded')).toBe('true');
    unmount();
    // a new visit (leaving the game, a reconnect) finds it where it was left
    const again = render(<PlayerPanel v={v()} />);
    expect((again.container.querySelector('[data-hud="goals"]') as HTMLElement).style.transform).toBe('translate(30px, 40px)');
  });

  it('a press on the arrow without movement is still a click, and a double-click puts the chip back', () => {
    localStorage.setItem('starlight-world:hud:goals', JSON.stringify({ x: 50, y: 20 }));
    const { container } = render(<PlayerPanel v={v()} />);
    const chip = container.querySelector('[data-hud="goals"]') as HTMLElement;
    drag(arrow(chip), 1, 1);
    fireEvent.click(arrow(chip));
    expect(arrow(chip).getAttribute('aria-expanded')).toBe('true');
    fireEvent.doubleClick(chip);
    expect(chip.style.transform).toBe('');
    expect(localStorage.getItem('starlight-world:hud:goals')).toBeNull();
  });

  it('"reset places" puts every panel back at once and forgets the saved places, but not other settings', () => {
    localStorage.clear();
    localStorage.setItem('starlight-world:hud:goals', JSON.stringify({ x: 50, y: 20 }));
    localStorage.setItem('starlight-world:hud:minimap', JSON.stringify({ x: 5, y: 5 }));
    localStorage.setItem('starlight-world:zoom', '3');
    const { container } = render(<PlayerPanel v={v()} />);
    const chip = container.querySelector('[data-hud="goals"]') as HTMLElement;
    expect(chip.style.transform).toBe('translate(50px, 20px)');
    act(() => resetHudPlaces());
    expect(chip.style.transform).toBe('');
    expect(localStorage.getItem('starlight-world:hud:goals')).toBeNull();
    expect(localStorage.getItem('starlight-world:hud:minimap')).toBeNull();
    expect(localStorage.getItem('starlight-world:zoom')).toBe('3');
  });
});
