import { useEffect, useState } from 'react';
import type { ClientSnapshot, GameClient } from '@starlight/client-net';
import { RESET_CONFIRM_WORD, RESET_WARNING_MS, type ResetScope } from '@starlight/net-protocol';
import { chip, panel } from '../ItemTooltip';
import { DialogShell } from './DialogShell';
import { SmallButton } from './FarmHud';

/** The client's snapshot, kept in React state (the host flag and the pending reset live there). */
export function useClientSnapshot(client: GameClient): ClientSnapshot {
  const [snap, setSnap] = useState(client.snapshot);
  useEffect(() => {
    setSnap(client.snapshot);
    return client.subscribe(setSnap);
  }, [client]);
  return snap;
}

/** What each kind of reset deletes and keeps, said plainly before the host confirms. */
export const RESET_OPTIONS: ReadonlyArray<{ scope: ResetScope; title: string; deletes: string[]; keeps: string[] }> = [
  {
    scope: 'world',
    title: 'Đặt lại thế giới chung',
    deletes: ['Tài nguyên chung (cây, đá, quặng mọc lại từ đầu)', 'Chợ chung, đèn hiệu, đồ trang trí đã dỡ hoặc dựng', 'Đồng hồ ngày, mùa và thời tiết quay về ngày đầu'],
    keeps: ['Mọi nhân vật: nông trại, túi đồ, cấp độ, vàng, tiến trình cốt truyện', 'Tên người chơi và khoá nhân vật', 'Cài đặt máy chủ'],
  },
  {
    scope: 'all',
    title: 'Đặt lại tất cả (làm mới hoàn toàn)',
    deletes: ['Mọi thứ của "thế giới chung" ở trên', 'Mọi nhân vật, cả người đang online lẫn đã lưu: nông trại, túi đồ, cấp độ, cốt truyện', 'Mọi người chơi quay về điểm xuất hiện với nhân vật mới'],
    keeps: ['Cài đặt máy chủ', 'Bản sao lưu vừa tạo (xem bên dưới)'],
  },
];

/**
 * Host only: pick what to reset, read what is deleted and kept, type the confirmation word.
 * The server checks again that the connection really is the host's; this is only the way in.
 */
export function HostResetDialog({ client, onClose }: { client: GameClient; onClose: () => void }) {
  const snap = useClientSnapshot(client);
  const [scope, setScope] = useState<ResetScope>('world');
  const [typed, setTyped] = useState('');
  const opt = RESET_OPTIONS.find((o) => o.scope === scope)!;
  const ready = typed.trim().toUpperCase() === RESET_CONFIRM_WORD;
  const pending = snap.reset;
  return (
    <DialogShell center width={420} onClose={onClose} label="Đặt lại máy chủ">
      <div style={{ color: '#ff8a7a', fontSize: 15, marginBottom: 8 }}>Đặt lại máy chủ</div>
      {pending ? (
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ fontSize: 13, color: '#e8dfc9' }}>Đang chờ đặt lại, mọi người chơi đã được báo.</div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <SmallButton onClick={onClose}>Đóng</SmallButton>
            <SmallButton primary onClick={() => client.cancelReset()}>Huỷ việc đặt lại</SmallButton>
          </div>
        </div>
      ) : (
        <>
          <div role="radiogroup" aria-label="Phạm vi" style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
            {RESET_OPTIONS.map((o) => (
              <button key={o.scope} type="button" role="radio" aria-checked={scope === o.scope} onClick={() => setScope(o.scope)} style={{ ...chip, textAlign: 'left', padding: '6px 10px', cursor: 'pointer', borderColor: scope === o.scope ? '#ffd166' : undefined, color: scope === o.scope ? '#ffd166' : '#e8dfc9' }}>
                {scope === o.scope ? '◉' : '○'} {o.title}
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gap: 8, fontSize: 12.5, lineHeight: 1.45 }}>
            <div>
              <div style={{ color: '#ff8a7a' }}>Sẽ bị xoá</div>
              <ul style={{ margin: '2px 0 0', paddingLeft: 18 }}>{opt.deletes.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            <div>
              <div style={{ color: '#9be07a' }}>Được giữ lại</div>
              <ul style={{ margin: '2px 0 0', paddingLeft: 18 }}>{opt.keeps.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            <div style={{ color: '#bfb6a3' }}>
              Trước khi xoá, máy chủ tự sao lưu toàn bộ dữ liệu vào thư mục <code>backups</code> cạnh dữ liệu (giữ 10 bản gần nhất). Mọi người chơi được báo trước {Math.round(RESET_WARNING_MS / 1000)} giây và bạn có thể huỷ trong lúc đếm ngược.
            </div>
          </div>
          <label style={{ display: 'grid', gap: 4, marginTop: 10, fontSize: 12.5 }}>
            Gõ {RESET_CONFIRM_WORD} để xác nhận
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={RESET_CONFIRM_WORD} autoComplete="off" spellCheck={false} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #5a4f3a', background: '#1b1710', color: '#e8dfc9', font: 'inherit' }} />
          </label>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
            <SmallButton onClick={onClose}>Thôi (Esc)</SmallButton>
            <SmallButton primary onClick={() => ready && client.requestReset(scope)} title={ready ? undefined : `Gõ ${RESET_CONFIRM_WORD} trước`}>
              {ready ? 'Đặt lại sau 15 giây' : 'Chưa xác nhận'}
            </SmallButton>
          </div>
        </>
      )}
    </DialogShell>
  );
}

/** A countdown shown to everyone while a reset is pending; the host gets a cancel button. */
export function ResetBanner({ client, now = Date.now }: { client: GameClient; now?: () => number }) {
  const snap = useClientSnapshot(client);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!snap.reset) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [snap.reset]);
  if (!snap.reset) return null;
  const left = Math.max(0, Math.ceil((snap.reset.at - now()) / 1000));
  return (
    <div role="alert" data-hud="reset-banner" style={{ ...panel, position: 'absolute', left: '50%', top: 56, transform: 'translateX(-50%)', padding: '8px 14px', fontSize: 13, display: 'flex', gap: 10, alignItems: 'center', zIndex: 6, borderColor: '#ff8a7a' }}>
      <span>⚠ Máy chủ sẽ đặt lại {snap.reset.scope === 'all' ? 'tất cả (cả nhân vật)' : 'thế giới chung'} sau {left} giây. Hãy lưu những gì cần làm.</span>
      {snap.host && <SmallButton onClick={() => client.cancelReset()}>Huỷ</SmallButton>}
    </div>
  );
}
