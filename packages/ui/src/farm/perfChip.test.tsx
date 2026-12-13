// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { createElement, createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { PerfChip } from './PerfChip';

afterEach(cleanup);

const canvas = (fps?: string) => {
  const root = document.createElement('div');
  const c = document.createElement('canvas');
  if (fps) c.dataset.fps = fps;
  root.append(c);
  const ref = createRef<HTMLElement>() as { current: HTMLElement };
  ref.current = root;
  return ref;
};

describe('FPS and ping', () => {
  it('shows the measured frame rate and, on a server, the round trip', () => {
    const { container } = render(createElement(PerfChip, { root: canvas('59.6'), ping: () => 12.4 }));
    expect(container.textContent).toBe('60 FPS12 ms');
  });
  it('has no ping offline and a dash before anything is measured', () => {
    const { container } = render(createElement(PerfChip, { root: canvas() }));
    expect(container.textContent).toBe('— FPS');
  });
});
