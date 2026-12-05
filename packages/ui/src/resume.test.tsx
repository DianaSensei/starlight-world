// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { PROTOCOL_VERSION, type ServerMessage } from '@starlight/net-protocol';
import type { SocketLike } from '@starlight/client-net';
import { CONTENT } from '@starlight/content/content';
import { newVillage } from '@starlight/sim/village';
import { LanLobby, rememberedName } from './LanLobby';
import { readLastPlay, rememberPlay, skipResumeOnce, takeSkipResume } from './resume';

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

class FakeSocket implements SocketLike {
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  send() {}
  close() {}
  push(m: ServerMessage) { this.onmessage?.({ data: JSON.stringify(m) }); }
}

describe('resuming the last character', () => {
  it('remembers how you played, and leaving on purpose skips the resume once', () => {
    expect(readLastPlay()).toBeNull();
    rememberPlay({ mode: 'lan', url: 'ws://x/ws', name: 'Mai' });
    expect(readLastPlay()).toEqual({ mode: 'lan', url: 'ws://x/ws', name: 'Mai' });
    expect(takeSkipResume()).toBe(false);
    skipResumeOnce();
    expect(takeSkipResume()).toBe(true);
    expect(takeSkipResume()).toBe(false);
  });
  it('keeps the same LAN name between visits', () => {
    const a = rememberedName();
    expect(rememberedName()).toBe(a);
  });
  it('the lobby connects by itself and hands the client to the game when asked to resume', () => {
    const sock = new FakeSocket();
    const played: string[] = [];
    render(<LanLobby autoStart onBack={() => {}} createSocket={() => sock} initialUrl="ws://lan.test/ws" initialName="Mai" onPlay={(_c, name, url) => played.push(`${name}@${url}`)} />);
    act(() => sock.onopen?.());
    const state = newVillage(CONTENT, [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }], 1, 0, []);
    act(() => {
      sock.push({ t: 'welcome', v: PROTOCOL_VERSION, playerId: 'p1', tickMs: 1000 });
      sock.push({ t: 'snapshot', tick: 0, state });
    });
    expect(played).toEqual(['Mai@ws://lan.test/ws']);
  });
});
