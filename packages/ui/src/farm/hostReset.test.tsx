import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ClientSnapshot, GameClient } from '@starlight/client-net';
import { HostResetDialog, ResetBanner } from './HostReset';

afterEach(cleanup);

function fake(patch: Partial<ClientSnapshot> = {}) {
  const snapshot = { status: 'online', error: null, playerId: 'p', state: null, me: null, host: true, reset: null, ...patch } as ClientSnapshot;
  const client = { snapshot, subscribe: () => () => {}, requestReset: vi.fn(), cancelReset: vi.fn() };
  return { client, c: client as unknown as GameClient };
}

describe('HostResetDialog', () => {
  it('lists what is deleted and kept, and only sends after the word is typed', () => {
    const { client, c } = fake();
    const { container } = render(<HostResetDialog client={c} onClose={() => {}} />);
    expect(container.textContent).toContain('Sẽ bị xoá');
    expect(container.textContent).toContain('Được giữ lại');
    expect(container.textContent).toContain('sao lưu');
    fireEvent.click(screen.getByText('Chưa xác nhận'));
    expect(client.requestReset).not.toHaveBeenCalled();
    fireEvent.change(screen.getByPlaceholderText('RESET'), { target: { value: 'reset' } });
    fireEvent.click(screen.getByText(/Đặt lại sau 15 giây/));
    expect(client.requestReset).toHaveBeenCalledWith('world');
  });

  it('switching to reset-all shows that characters are deleted', () => {
    const { client, c } = fake();
    const { container } = render(<HostResetDialog client={c} onClose={() => {}} />);
    fireEvent.click(screen.getByText(/Đặt lại tất cả/));
    expect(container.textContent).toContain('Mọi nhân vật, cả người đang online');
    fireEvent.change(screen.getByPlaceholderText('RESET'), { target: { value: 'RESET' } });
    fireEvent.click(screen.getByText(/Đặt lại sau 15 giây/));
    expect(client.requestReset).toHaveBeenCalledWith('all');
  });

  it('offers to cancel while a reset is pending', () => {
    const { client, c } = fake({ reset: { at: 5000, scope: 'world', by: 'Mai' } });
    render(<HostResetDialog client={c} onClose={() => {}} />);
    fireEvent.click(screen.getByText('Huỷ việc đặt lại'));
    expect(client.cancelReset).toHaveBeenCalled();
  });
});

describe('ResetBanner', () => {
  it('shows nothing without a reset, the countdown for players, a cancel button only for the host', () => {
    expect(render(<ResetBanner client={fake().c} now={() => 0} />).container.textContent).toBe('');
    cleanup();
    const pending = { at: 7000, scope: 'world' as const, by: 'Mai' };
    const player = render(<ResetBanner client={fake({ host: false, reset: pending }).c} now={() => 0} />);
    expect(player.container.textContent).toContain('sau 7 giây');
    expect(screen.queryByText('Huỷ')).toBeNull();
    cleanup();
    render(<ResetBanner client={fake({ host: true, reset: pending }).c} now={() => 0} />);
    expect(screen.getByText('Huỷ')).toBeTruthy();
  });
});
