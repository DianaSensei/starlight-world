// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createBrowserSdk, PlatformProvider } from '@starlight/platform';
import { LocalSaveRepository } from '@starlight/save/localRepository';
import { newSave } from '@starlight/sim/data/model';
import { VillageRpg } from './VillageRpg';

// The 3D game is not what is under test.
vi.mock('./GameScreen', () => ({ GameScreen: () => createElement('div', null, 'IN THE GAME') }));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const open = () => render(createElement(PlatformProvider, { sdk: createBrowserSdk() }, createElement(VillageRpg)));
const saveCharacter = async () => {
  const sdk = createBrowserSdk();
  await new LocalSaveRepository(sdk.storage).save(newSave('Kay', { x: 12, y: 14 }));
};

describe('opening the game', () => {
  it('shows the menu the first time, and remembers the mode you pick', async () => {
    await saveCharacter();
    open();
    fireEvent.click(await screen.findByText('Offline'));
    await waitFor(() => expect(screen.getByText('IN THE GAME')).toBeTruthy());
    expect(localStorage.getItem('starlight-world:lastMode')).toBe('"offline"');
  });

  it('goes straight back into the last mode and character, with no menu', async () => {
    await saveCharacter();
    localStorage.setItem('starlight-world:lastMode', '"offline"');
    open();
    await waitFor(() => expect(screen.getByText('IN THE GAME')).toBeTruthy());
    expect(screen.queryByText('LAN co-op (experimental)')).toBeNull();
  });
});
