import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { CONTENT } from '@starlight/content/content';
import { newVillage } from '@starlight/sim/village';
import { PlayerPanel } from './SocialHud';

afterEach(cleanup);

describe('goal chip', () => {
  it('opens on click to show the whole goal and how to act', () => {
    const v = newVillage(CONTENT, [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }], 1, 0, []);
    const { container } = render(<PlayerPanel v={v} />);
    const chip = container.querySelector('[data-hud="goals"]') as HTMLElement;
    expect(chip.textContent).not.toContain('Cách làm');
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    // The open chip tells the story and how to do the step, not the key bindings.
    expect(chip.textContent).toContain(CONTENT.tutorialIntro.slice(0, 30));
    expect(chip.textContent).toContain('Cách làm');
    expect(chip.textContent).not.toContain('Shift');
    fireEvent.click(chip);
    expect(chip.textContent).not.toContain('Cách làm');
  });
});
