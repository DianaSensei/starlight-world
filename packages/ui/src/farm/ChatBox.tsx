import { useEffect, useRef, useState } from 'react';
import type { ChatLine, GameClient } from '@starlight/client-net';
import { MAX_CHAT_CHARS } from '@starlight/net-protocol';
import { chip, panel } from '../ItemTooltip';
import { isFormField } from './DialogShell';

/** Lines older than this fade from the corner while the box is closed (ms). */
export const CHAT_FADE_MS = 12_000;
/** Lines shown at most (closed / open). */
const SHOW_CLOSED = 5;
const SHOW_OPEN = 14;

/** Channels shown as tabs while the box is open: everything, players only, or system lines only (joins, announcements). */
const TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'say', label: 'Người chơi' },
  { id: 'sys', label: 'Hệ thống' },
] as const;
type Tab = (typeof TABS)[number]['id'];
const inTab = (l: ChatLine, tab: Tab) => tab === 'all' || (tab === 'sys') === (l.id === '');

/**
 * Text chat for games played on a server. `/` (or the little button) opens the line to type,
 * Enter sends and closes, Esc closes. Typing in the field is not a game key (the game ignores form fields),
 * and Esc here does not reach the pause menu. Text is shown as plain text by React: nothing sent by
 * another player is ever read as markup.
 */
export function ChatBox({ client, now = Date.now }: { client: GameClient; now?: () => number }) {
  const [log, setLog] = useState<readonly ChatLine[]>(client.chatLog);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [tick, setTick] = useState(0);
  const [tab, setTab] = useState<Tab>('all');
  const input = useRef<HTMLInputElement>(null);
  const me = client.snapshot.playerId;

  useEffect(() => client.subscribeChat(setLog), [client]);

  // `/` opens it from anywhere in the game (a window listener: the game's own key handler ignores `/`).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || isFormField(e.target)) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  // Re-render once a second while lines can still fade, so they disappear on time.
  useEffect(() => {
    if (open || !log.length) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [open, log]);
  void tick;

  const send = () => {
    const t = text.trim();
    if (t) client.sendChat(t);
    setText('');
    setOpen(false);
  };

  const t = now();
  const shown = open ? log.filter((l) => inTab(l, tab)).slice(-SHOW_OPEN) : log.filter((l) => t - l.at < CHAT_FADE_MS).slice(-SHOW_CLOSED);

  return (
    <div data-hud="chat" style={{ position: 'absolute', left: 12, bottom: 12, width: 'min(300px, calc(100% - 24px))', display: 'flex', flexDirection: 'column', gap: 4, zIndex: 6, pointerEvents: 'none' }}>
      {open && (
        <div role="tablist" aria-label="Kênh trò chuyện" style={{ display: 'flex', gap: 4, pointerEvents: 'auto' }}>
          {TABS.map((x) => (
            // mouse down must not take focus from the input, or the box would close before the click lands
            <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} onMouseDown={(e) => e.preventDefault()} onClick={() => setTab(x.id)} style={{ ...chip, background: tab === x.id ? '#5a4a28' : '#2a241c', color: tab === x.id ? '#ffe9a8' : '#bfb6a3', padding: '3px 9px', fontSize: 11.5, border: 'none', cursor: 'pointer' }}>
              {x.label}
            </button>
          ))}
        </div>
      )}
      {shown.length > 0 && (
        <div style={{ ...panel, background: open ? '#1b1713' : 'rgba(27,23,19,0.62)', padding: '6px 8px', fontSize: 12, lineHeight: 1.35, display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 200, overflow: 'hidden', pointerEvents: open ? 'auto' : 'none' }}>
          {shown.map((l) => (
            <div key={l.n} style={{ overflowWrap: 'anywhere', color: l.id === '' ? '#e0c068' : '#e8e2d4', fontStyle: l.id === '' ? 'italic' : 'normal' }}>
              {l.id !== '' && <b style={{ color: l.id === me ? '#9fd08a' : '#8fb8e8' }}>{l.name}: </b>}
              {l.text}
            </div>
          ))}
        </div>
      )}
      {open ? (
        <input
          ref={input}
          value={text}
          maxLength={MAX_CHAT_CHARS}
          placeholder="Nhập rồi Enter để gửi, Esc để đóng"
          aria-label="Trò chuyện"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') send();
            else if (e.key === 'Escape') {
              setText('');
              setOpen(false);
            }
          }}
          onBlur={() => setOpen(false)}
          style={{ ...chip, padding: '6px 10px', fontSize: 12, border: 'none', outline: 'none', width: '100%', boxSizing: 'border-box', pointerEvents: 'auto', userSelect: 'text' }}
        />
      ) : (
        <button
          type="button"
          title="Trò chuyện (phím /)"
          aria-label="Mở khung trò chuyện"
          onClick={() => setOpen(true)}
          style={{ ...chip, alignSelf: 'flex-start', padding: '3px 9px', fontSize: 12, border: 'none', cursor: 'pointer', pointerEvents: 'auto' }}
        >
          💬 /
        </button>
      )}
    </div>
  );
}
