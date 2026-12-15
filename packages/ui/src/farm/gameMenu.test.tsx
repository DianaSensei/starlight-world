// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameMenu } from './GameMenu';

afterEach(cleanup);

const nothing = () => {};
const props = { onClose: nothing, onSave: nothing, onJournal: nothing, onTrade: nothing, onTest: nothing, onExit: nothing, onResetLayout: nothing, footer: '', toggles: [], onTab: nothing };

describe('the pause menu', () => {
  it('turns a screen element off from the settings tab', () => {
    const set = vi.fn();
    const ui = render(createElement(GameMenu, { ...props, tab: 'settings', toggles: [{ label: 'FPS và ping', keys: 'F3', on: true, set }] }));
    fireEvent.click(ui.getByRole('switch', { name: /FPS/ }));
    expect(set).toHaveBeenCalledWith(false);
  });
  it('keeps the chosen graphics tier for the next load', () => {
    localStorage.removeItem('starlight-world:quality-tier');
    localStorage.removeItem('starlight-world:gfx');
    const ui = render(createElement(GameMenu, { ...props, tab: 'settings' }));
    fireEvent.click(ui.getByRole('button', { name: 'Cao' }));
    expect(localStorage.getItem('starlight-world:quality-tier')).toBe('high');
    expect(ui.queryByText(/Tải lại trang/)).not.toBeNull();
    localStorage.removeItem('starlight-world:quality-tier');
  });
  it('offers the host tools only to the host', () => {
    expect(render(createElement(GameMenu, { ...props, tab: 'game' })).queryByText(/Chủ phòng/)).toBeNull();
    cleanup();
    expect(render(createElement(GameMenu, { ...props, tab: 'game', onHost: nothing })).queryByText(/Chủ phòng/)).not.toBeNull();
  });
});
