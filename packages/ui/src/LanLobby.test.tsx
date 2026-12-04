import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CONTENT } from '@starlight/content/content';
import { PROTOCOL_VERSION, type ServerMessage } from '@starlight/net-protocol';
import type { SocketLike } from '@starlight/client-net';
import { newVillage } from '@starlight/sim/village';
import { LanLobby } from './LanLobby';

class FakeSocket implements SocketLike {
  sent: any[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  send(d: string) { this.sent.push(JSON.parse(d)); }
  close() { this.onclose?.(); }
  push(m: ServerMessage) { this.onmessage?.({ data: JSON.stringify(m) }); }
}

afterEach(cleanup);

function mount() {
  const sock = new FakeSocket();
  let url = '';
  render(<LanLobby onBack={() => {}} createSocket={(u) => { url = u; return sock; }} initialUrl="ws://lan.test/ws" initialName="Mai" />);
  return { sock, url: () => url };
}

const state = () => ({ ...newVillage(CONTENT, [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }], 1, 0, []), gold: 123 });

describe('LanLobby', () => {
  it('connects, says hello, shows state and nearby players, and runs a command', async () => {
    const { sock, url } = mount();
    expect(screen.getByRole('status').textContent).toContain('Not connected');
    fireEvent.click(screen.getByText('Connect'));
    expect(url()).toBe('ws://lan.test/ws');
    act(() => (sock as any).onopen?.());
    expect(sock.sent[0]).toMatchObject({ t: 'hello', v: PROTOCOL_VERSION, name: 'Mai' });
    act(() => {
      sock.push({ t: 'welcome', v: PROTOCOL_VERSION, playerId: 'p1', tickMs: 1000 });
      sock.push({ t: 'snapshot', tick: 0, state: state() });
      sock.push({ t: 'presence', tick: 1, others: [{ id: 'b', name: 'Bao', x: 13, y: 14 }] });
    });
    expect(screen.getByRole('status').textContent).toContain('Connected as Mai');
    expect(screen.getByText(/123 gold/)).toBeTruthy();
    expect(screen.getByLabelText('Players nearby').textContent).toContain('Bao');

    fireEvent.click(screen.getByText('Till (0,0)'));
    const cmd = sock.sent.find((m) => m.t === 'cmd');
    expect(cmd.action).toEqual({ kind: 'till', x: 0, y: 0 });
    await act(async () => sock.push({ t: 'result', seq: cmd.seq, ok: true, events: [] }));
    expect(screen.getByText('till: ok')).toBeTruthy();

    fireEvent.click(screen.getByText('→'));
    expect(sock.sent.at(-1)).toMatchObject({ t: 'move', x: 13, y: 14 });
  });

  it('shows a refusal from the server', () => {
    const { sock } = mount();
    fireEvent.click(screen.getByText('Connect'));
    act(() => {
      (sock as any).onopen?.();
      sock.push({ t: 'error', code: 'room-full', message: 'room is full' });
    });
    expect(screen.getByRole('status').textContent).toContain('room is full');
  });

  it('keeps the connection open when Play hands it to the game screen', () => {
    const sock = new FakeSocket();
    let closed = false;
    sock.close = () => { closed = true; sock.onclose?.(); };
    let played: unknown = null;
    const { unmount } = render(<LanLobby onBack={() => {}} onPlay={(c) => { played = c; }} createSocket={() => sock} initialUrl="ws://lan.test/ws" initialName="Mai" />);
    fireEvent.click(screen.getByText('Connect'));
    act(() => (sock as any).onopen?.());
    act(() => {
      sock.push({ t: 'welcome', v: PROTOCOL_VERSION, playerId: 'p1', tickMs: 1000 });
      sock.push({ t: 'snapshot', tick: 0, state: state() });
    });
    fireEvent.click(screen.getByText('Play'));
    expect(played).not.toBeNull();
    unmount();
    expect(closed).toBe(false);
  });
});
