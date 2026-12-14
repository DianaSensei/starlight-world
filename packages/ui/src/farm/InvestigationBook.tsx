/**
 * The investigation book (key J): one tab per mystery. A counted mystery (the chronicle) always shows n/total
 * with its unfound slots blank; the others list the clues found and a hint for the next one.
 * Below sit the three things your choices have added up to: what Lira was taught, what you left behind, who trusts you.
 */
import { KeyCap } from './FarmHud';
import { CONTENT as C } from '@starlight/content/content';
import type { VillageState } from '@starlight/sim/village';
import { Browser, GameWindow, WIDTH } from './Window';

export const foundCount = (v: VillageState, mystery: string): number => (C.investigation.mysteries.find((m) => m.id === mystery)?.clues ?? []).filter((c) => v.clues?.[c.id] !== undefined).length;

export function InvestigationBook({ v, onClose }: { v: VillageState; onClose(): void }) {
  const all = C.investigation.mysteries;
  if (!all.length) return null;
  const totalOf = (m: (typeof all)[number]) => m.total ?? m.clues.length;
  const found = all.reduce((a, m) => a + foundCount(v, m.id), 0);
  /** One mystery: what it asks, then a line per clue, found or still hidden. */
  const detail = (id: string) => {
    const m = all.find((x) => x.id === id)!;
    const line = { background: '#211c16', borderRadius: 8, padding: '6px 10px', fontSize: 12.5, lineHeight: 1.5 };
    return (
      <>
        <b style={{ color: '#ffd166', fontSize: 14 }}>{m.title}</b>
        <div style={{ fontSize: 12, color: '#9a917f', lineHeight: 1.5 }}>{m.intro}</div>
        <div style={{ display: 'grid', gap: 4 }}>
          {m.clues.map((c) => {
            const has = v.clues?.[c.id] !== undefined;
            return (
              <div key={c.id} style={{ ...line, color: has ? '#f1e6c8' : '#7a7264' }}>
                {has ? c.text : `? ${c.hint ?? 'Chưa tìm thấy.'}`}
              </div>
            );
          })}
          {Array.from({ length: Math.max(0, totalOf(m) - m.clues.length) }, (_, i) => (
            <div key={`blank${i}`} style={{ ...line, color: '#5a5444' }}>
              ▢ Chưa tìm thấy mảnh nào ở đây
            </div>
          ))}
        </div>
      </>
    );
  };
  const extra = [
    v.story.values && Object.keys(v.story.values).length > 0 && `Điều bạn dạy Lira: ${Object.entries(v.story.values).map(([k, n]) => `${k} ${n}`).join(' · ')}`,
    v.story.flags?.rook_met === 'help' && 'Đồng hành: Rook (+15% vàng khi hạ quái, ném dao vào quái gần bạn mỗi 5 giây)',
    v.story.rep && Object.keys(v.story.rep).length > 0 && `Danh tiếng: ${Object.entries(v.story.rep).map(([k, n]) => `${k} ${n}`).join(' · ')}`,
  ].filter(Boolean) as string[];
  return (
    <GameWindow icon="🔎" title="Sổ điều tra" subtitle={`Đã tìm ${found}/${all.reduce((a, m) => a + totalOf(m), 0)} mảnh`} right={<KeyCap>O</KeyCap>} width={WIDTH.large} onClose={onClose}>
      <Browser
        layout="list"
        rows={8}
        entries={all.map((m) => {
          const got = foundCount(v, m.id);
          return { id: m.id, name: m.title, icon: got >= totalOf(m) ? '✓' : got ? '🔎' : '▢', dim: !got, mark: <span style={{ fontSize: 11, color: got ? '#9fe39a' : '#8a8272' }}>{got}/{totalOf(m)}</span> };
        })}
        detail={detail}
      />
      {extra.length > 0 && (
        <div style={{ marginTop: 10, display: 'grid', gap: 3, fontSize: 12, color: '#c8bfa8' }}>
          {extra.map((t) => (
            <div key={t}>{t}</div>
          ))}
        </div>
      )}
    </GameWindow>
  );
}
