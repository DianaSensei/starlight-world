import { useState, type ReactNode } from 'react';
import { GFX_TIER_KEY, RENDER_QUALITIES, type RenderQuality } from '@starlight/runtime/quality';
import { chip, ON_FILL } from '../ItemTooltip';
import { DialogShell } from './DialogShell';
import { SmallButton } from './FarmHud';

/** The pause menu (Esc): the game, the settings and the controls, one tab each. H opens it on the controls. */
export type MenuTab = 'game' | 'settings' | 'controls';
const TABS: { id: MenuTab; name: string }[] = [
  { id: 'game', name: 'Trò chơi' },
  { id: 'settings', name: 'Cài đặt' },
  { id: 'controls', name: 'Điều khiển' },
];

export interface ScreenToggle {
  label: string;
  keys: string;
  on: boolean;
  set(on: boolean): void;
}

/** Keys first, a few words each: what a player looks up mid-game. */
export const CONTROLS: { title: string; rows: [string, string][] }[] = [
  {
    title: 'Di chuyển và hành động',
    rows: [
      ['W A S D · mũi tên · click', 'Đi lại'],
      ['E · Space · Enter', 'Làm việc ở ô đang chọn, nói chuyện'],
      ['Giữ E khi đi', 'Làm cả hàng ruộng'],
      ['Shift + hướng', 'Chọn ô ở xa bằng bàn phím'],
      ['1–9 · Q', 'Chọn / đổi hạt giống'],
      ['F', 'Ăn món hồi thể lực tốt nhất'],
    ],
  },
  {
    title: 'Chiến đấu (vùng hoang)',
    rows: [
      ['E', 'Đánh, giữ để chém liên hoàn'],
      ['1–8', 'Dùng kỹ năng'],
      ['X', 'Lăn né; né đúng lúc được thêm công'],
      ['R', 'Uống thuốc hồi máu'],
    ],
  },
  {
    title: 'Camera và bản đồ',
    rows: [
      ['Cuộn chuột', 'Phóng to, thu nhỏ'],
      ['Shift + Q / E · [ ]', 'Xoay camera'],
      ['M · Shift + M', 'Bản đồ toàn cảnh · bản đồ nhỏ'],
    ],
  },
  {
    title: 'Bảng',
    rows: [
      ['B · K · C', 'Túi đồ · xây dựng · nhân vật'],
      ['N · J · O', 'Sổ tay · nhật ký · sổ điều tra'],
      ['G · I · V', 'Mục tiêu · tình hình · đếm giờ'],
      ['L · Y · T', 'Đất nhà · phe phái · chợ người chơi'],
      ['/', 'Trò chuyện (chơi chung)'],
      ['Esc · H', 'Đóng hoặc menu · bảng này'],
      ['Ctrl + S · F3', 'Lưu ngay · FPS và ping'],
    ],
  },
  {
    title: 'Mẹo',
    rows: [
      ['Bị kẹt', 'Menu (Esc) → Thoát kẹt: về giữa làng'],
      ['Câu cá', 'E ở ao, chờ dấu “!” rồi bấm E; hoặc giăng lưới'],
      ['Chuồng', 'Cho ăn mỗi ngày, sáng hôm sau có trứng, sữa'],
      ['Thời tiết', 'Ăn món nóng hoặc mát, mặc đồ hợp mùa'],
      ['Hộp thoại', 'Kéo để dời; Tab chuyển nút'],
    ],
  },
];

const heading = { fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase', color: '#e9c46a', margin: '2px 0 6px' } as const;

function Item({ children, hint, onClick, primary }: { children: ReactNode; hint?: string; onClick(): void; primary?: boolean }) {
  return (
    <button type="button" data-primary={primary ? '' : undefined} onClick={onClick} style={{ ...chip, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, width: '100%', padding: '9px 12px', fontSize: 13.5, fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
      <span>{children}</span>
      {hint && <span style={{ fontSize: 11, color: '#8f8676' }}>{hint}</span>}
    </button>
  );
}

export function GameMenu(p: {
  tab: MenuTab;
  onTab(tab: MenuTab): void;
  onClose(): void;
  onSave(): void;
  /** Take the hero back to the middle of the village. */
  onUnstuck(): void;
  onJournal(): void;
  onTrade(): void;
  onTest(): void;
  onUpdate(): void;
  /** A newer version than the one running, when known. */
  latest?: string;
  onHost?(): void;
  onExit(): void;
  quality: RenderQuality;
  onQuality(q: RenderQuality): void;
  toggles: ScreenToggle[];
  onResetLayout(): void;
  footer: string;
}) {
  const [saved, setSaved] = useState(false);
  // The high graphics tier is read when the 3D world is built, so the switch is kept for the next load
  const [high, setHigh] = useState(() => {
    try {
      return localStorage.getItem(GFX_TIER_KEY) === 'high';
    } catch {
      return false;
    }
  });
  const [highChanged, setHighChanged] = useState(false);
  const toggleHigh = (): void => {
    const on = !high;
    try {
      localStorage.setItem(GFX_TIER_KEY, on ? 'high' : 'standard');
    } catch {
      // storage blocked: the switch only lasts as long as the menu
    }
    setHigh(on);
    setHighChanged(true);
  };
  return (
    <DialogShell center width={660} onClose={p.onClose} label="Menu">
      <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 14, height: 'min(440px, 70vh)' }}>
        <nav style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ color: '#ffd166', fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Tạm dừng</div>
          {TABS.map((t) => (
            <button key={t.id} type="button" aria-pressed={p.tab === t.id} onClick={() => p.onTab(t.id)} style={{ ...chip, background: p.tab === t.id ? ON_FILL : 'transparent', color: p.tab === t.id ? '#ffd166' : '#e8e2d4', padding: '9px 12px', fontSize: 13.5, fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
              {t.name}
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <SmallButton primary onClick={p.onClose}>
            Tiếp tục (Esc)
          </SmallButton>
        </nav>
        <div style={{ minWidth: 0, overflowY: 'auto', paddingRight: 4 }}>
          {p.tab === 'game' && (
            <div style={{ display: 'grid', gap: 6 }}>
              <Item onClick={p.onJournal} hint="J">
                Nhật ký
              </Item>
              <Item onClick={p.onTrade} hint="T">
                Chợ người chơi
              </Item>
              <Item onClick={() => (p.onSave(), setSaved(true))} hint="Ctrl + S">
                {saved ? 'Đã lưu ✓' : 'Lưu ngay'}
              </Item>
              <Item onClick={p.onUnstuck} hint="về giữa làng">
                Thoát kẹt
              </Item>
              <Item onClick={p.onUpdate} hint="U">
                {p.latest ? `Cập nhật lên ${p.latest}` : 'Kiểm tra cập nhật'}
              </Item>
              <Item onClick={p.onTest} hint="P">
                Thử nghiệm: tăng tốc thời gian
              </Item>
              {p.onHost && <Item onClick={p.onHost}>Chủ phòng: đặt lại máy chủ…</Item>}
              <Item onClick={p.onExit}>Lưu và thoát</Item>
              <div style={{ fontSize: 11, color: '#8f8676', marginTop: 6 }}>{p.footer}</div>
            </div>
          )}
          {p.tab === 'settings' && (
            <div>
              <div style={heading}>Đồ hoạ</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 14 }}>
                {RENDER_QUALITIES.map((q) => (
                  <SmallButton key={q.id} primary={p.quality === q.id} onClick={() => p.onQuality(q.id)}>
                    {p.quality === q.id ? `▸ ${q.name}` : q.name}
                  </SmallButton>
                ))}
              </div>
              <button type="button" role="switch" aria-checked={high} onClick={toggleHigh} style={{ ...chip, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '7px 12px', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', width: '100%', marginBottom: highChanged ? 4 : 14 }}>
                <span>
                  Đồ hoạ cao <span style={{ fontSize: 11, color: '#8f8676' }}>· tia nắng, bóng nét, nhiều đèn · cho máy mạnh</span>
                </span>
                <span style={{ minWidth: 34, textAlign: 'center', borderRadius: 9, padding: '1px 8px', fontSize: 11.5, fontWeight: 700, background: high ? '#3f7a4c' : '#4a4237', color: high ? '#eaffea' : '#bfb6a3' }}>{high ? 'Bật' : 'Tắt'}</span>
              </button>
              {highChanged && <div style={{ fontSize: 11.5, color: '#8f8676', marginBottom: 14 }}>Tải lại trang để áp dụng.</div>}
              <div style={heading}>Hiện trên màn hình</div>
              <div style={{ display: 'grid', gap: 4, marginBottom: 14 }}>
                {p.toggles.map((t) => (
                  <button key={t.label} type="button" role="switch" aria-checked={t.on} onClick={() => t.set(!t.on)} style={{ ...chip, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '7px 12px', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}>
                    <span>
                      {t.label} <span style={{ fontSize: 11, color: '#8f8676' }}>· {t.keys}</span>
                    </span>
                    <span style={{ minWidth: 34, textAlign: 'center', borderRadius: 9, padding: '1px 8px', fontSize: 11.5, fontWeight: 700, background: t.on ? '#3f7a4c' : '#4a4237', color: t.on ? '#eaffea' : '#bfb6a3' }}>{t.on ? 'Bật' : 'Tắt'}</span>
                  </button>
                ))}
              </div>
              <div style={heading}>Bố cục</div>
              <Item onClick={p.onResetLayout}>Đặt lại vị trí các bảng</Item>
            </div>
          )}
          {p.tab === 'controls' &&
            CONTROLS.map((g) => (
              <div key={g.title} style={{ marginBottom: 12 }}>
                <div style={heading}>{g.title}</div>
                {g.rows.map(([k, d]) => (
                  <div key={k} style={{ display: 'grid', gridTemplateColumns: '170px 1fr', gap: 10, padding: '3px 0', fontSize: 12.5, lineHeight: 1.45 }}>
                    <span style={{ color: '#ffd166' }}>{k}</span>
                    <span>{d}</span>
                  </div>
                ))}
              </div>
            ))}
        </div>
      </div>
    </DialogShell>
  );
}
