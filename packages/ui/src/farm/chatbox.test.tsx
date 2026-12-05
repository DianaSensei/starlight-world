import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { ChatLine, GameClient } from '@starlight/client-net';
import { ChatBox } from './ChatBox';

afterEach(cleanup);

function fakeClient() {
  let log: readonly ChatLine[] = [];
  const subs = new Set<(l: readonly ChatLine[]) => void>();
  const sent: string[] = [];
  const client = {
    get chatLog() {
      return log;
    },
    snapshot: { playerId: 'me' },
    subscribeChat: (fn: (l: readonly ChatLine[]) => void) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    sendChat: (t: string) => sent.push(t),
  } as unknown as GameClient;
  let n = 0;
  const say = (id: string, name: string, text: string, at = 0) => {
    log = [...log, { n: ++n, id, name, text, at }];
    act(() => subs.forEach((f) => f(log)));
  };
  return { client, sent, say };
}

describe('ChatBox', () => {
  it('shows lines as plain text (never markup) with the sender name', () => {
    const { client, say } = fakeClient();
    const { container } = render(<ChatBox client={client} now={() => 0} />);
    say('p2', 'Lan', '<img src=x onerror=alert(1)> hi');
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('Lan: <img src=x onerror=alert(1)> hi');
  });

  it('opens with / or the button, sends on Enter and closes, Esc closes without sending', () => {
    const { client, sent } = fakeClient();
    const { container, getByLabelText } = render(<ChatBox client={client} now={() => 0} />);
    expect(container.querySelector('input')).toBeNull();
    fireEvent.keyDown(window, { key: '/' });
    const box = getByLabelText('Trò chuyện') as HTMLInputElement;
    fireEvent.change(box, { target: { value: '  xin chào ' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(sent).toEqual(['xin chào']);
    expect(container.querySelector('input')).toBeNull();

    fireEvent.click(getByLabelText('Mở khung trò chuyện'));
    const again = getByLabelText('Trò chuyện') as HTMLInputElement;
    fireEvent.change(again, { target: { value: 'bỏ' } });
    fireEvent.keyDown(again, { key: 'Escape' });
    expect(sent).toEqual(['xin chào']);
    expect(container.querySelector('input')).toBeNull();
  });

  it('does not open on / while typing in another field, and typing keys do not reach the game', () => {
    const { client } = fakeClient();
    const outer = vi.fn();
    const { container, getByLabelText } = render(
      <div onKeyDown={outer}>
        <input aria-label="other" />
        <ChatBox client={client} now={() => 0} />
      </div>,
    );
    fireEvent.keyDown(getByLabelText('other'), { key: '/' });
    expect(container.querySelector('input[aria-label="Trò chuyện"]')).toBeNull();
    fireEvent.keyDown(window, { key: '/' });
    outer.mockClear();
    fireEvent.keyDown(getByLabelText('Trò chuyện'), { key: 'w' });
    expect(outer).not.toHaveBeenCalled();
  });

  it('fades old lines while closed but keeps them when opened', () => {
    const { client, say } = fakeClient();
    let t = 0;
    const { container, getByLabelText } = render(<ChatBox client={client} now={() => t} />);
    say('p2', 'Lan', 'cũ', 0);
    expect(container.textContent).toContain('cũ');
    t = 60_000;
    say('p2', 'Lan', 'mới', 60_000);
    expect(container.textContent).not.toContain('cũ');
    fireEvent.click(getByLabelText('Mở khung trò chuyện'));
    expect(container.textContent).toContain('cũ');
  });

  it('channel tabs filter the open box: players only, system only, all', () => {
    const { client, say } = fakeClient();
    const { container, getByText, queryByText } = render(<ChatBox client={client} now={() => 0} />);
    say('p2', 'Lan', 'chào cả nhà');
    say('', '', 'Kim vào làng');
    expect(container.querySelector('[role="tablist"]')).toBeNull();
    fireEvent.keyDown(window, { key: '/' });
    fireEvent.click(getByText('Người chơi'));
    expect(queryByText(/chào cả nhà/)).not.toBeNull();
    expect(queryByText(/Kim vào làng/)).toBeNull();
    fireEvent.click(getByText('Hệ thống'));
    expect(queryByText(/chào cả nhà/)).toBeNull();
    expect(queryByText(/Kim vào làng/)).not.toBeNull();
    fireEvent.click(getByText('Tất cả'));
    expect(queryByText(/chào cả nhà/)).not.toBeNull();
    expect(queryByText(/Kim vào làng/)).not.toBeNull();
  });
});
