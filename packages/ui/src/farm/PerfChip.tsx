import { useEffect, useState, type RefObject } from 'react';
import { chip } from '../ItemTooltip';

const GOOD = '#7bd88f';
const FAIR = '#e9c46a';
const BAD = '#ff8a7a';
export const fpsColor = (fps: number) => (fps >= 50 ? GOOD : fps >= 30 ? FAIR : BAD);
export const pingColor = (ms: number) => (ms < 80 ? GOOD : ms < 200 ? FAIR : BAD);

/**
 * Frames per second and, in a server game, the round trip to the server: two
 * numbers, coloured by how good they are. The game canvas publishes its frame
 * count twice a second; `ping` is undefined offline and null before the first answer.
 */
export function PerfChip({ root, ping }: { root: RefObject<HTMLElement | null>; ping?: () => number | null }) {
  const [now, setNow] = useState<{ fps: number | null; ms: number | null; detail: string }>({ fps: null, ms: null, detail: '' });
  useEffect(() => {
    const read = () => {
      const d = root.current?.querySelector<HTMLCanvasElement>('canvas[data-fps]')?.dataset;
      const fps = d?.fps ? Math.round(Number(d.fps)) : null;
      const raw = ping?.() ?? null;
      setNow({ fps, ms: raw === null ? null : Math.round(raw), detail: d?.work ? `Xử lý ${d.work} ms mỗi khung · tỉ lệ vẽ ${d.scale}x` : '' });
    };
    read();
    const id = setInterval(read, 500);
    return () => clearInterval(id);
  }, [root, ping]);
  return (
    <div data-hud="perf" title={['F3 ẩn/hiện', now.detail].filter(Boolean).join(' · ')} style={{ ...chip, display: 'flex', gap: 8, alignItems: 'baseline', padding: '2px 8px', fontSize: 12, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
      <span style={{ color: now.fps === null ? '#8a8272' : fpsColor(now.fps) }}>
        <b>{now.fps ?? '—'}</b> FPS
      </span>
      {ping && (
        <span style={{ color: now.ms === null ? '#8a8272' : pingColor(now.ms) }}>
          <b>{now.ms ?? '—'}</b> ms
        </span>
      )}
    </div>
  );
}
