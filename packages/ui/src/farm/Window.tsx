import { type ButtonHTMLAttributes, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import type { VillageState } from '@starlight/sim/village';
import { GAME_MONO } from '../fonts';
import { panel } from '../ItemTooltip';
import { DialogShell } from './DialogShell';
import { itemInfo } from './itemInfo';
import { RARITY_COLOR, RARITY_NAME } from './rarity';
import { drawerPlace, ItemIcon, ItemSlot } from './ui';

/**
 * The one frame every in-game window uses: a title bar (icon, name, gold, ✕) over the body. Windows that are about
 * things (shops, workshops, gear) fill the body with a <Browser>: tiles on the left, the chosen one on the right.
 */

export const gold = '#ffd166';
const muted = '#b0a792';

/** The two window widths: a short list of actions, or cards beside a detail panel. */
export const WIDTH = { small: 460, large: 740 } as const;

/** An amount of gold: the number, a gap, the coin. Every price in the game is written with this. */
export function Coin({ n, sign }: { n: number | string; sign?: '+' | '-' }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32em', whiteSpace: 'nowrap', verticalAlign: 'baseline' }}>
      <span>
        {sign}
        {n}
      </span>
      <span role="img" aria-label="vàng" style={{ width: '0.8em', height: '0.8em', flex: 'none', borderRadius: '50%', background: 'radial-gradient(circle at 35% 35%, #fff0b8, #f0bd3c 55%, #b9831f)', boxShadow: 'inset 0 0 0 1px rgba(80,50,0,0.45)' }} />
    </span>
  );
}

/** The one tab bar: underlined, the same in every window that has sections. */
export function Tabs<T extends string>({ tabs, value, onChange, end, stack }: { tabs: { id: T; icon?: ReactNode; label: string; badge?: ReactNode }[]; value: T; onChange(id: T): void; end?: ReactNode; /** Icon over a short label, sharing the width. */ stack?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4, margin: '0 0 12px', borderBottom: '2px solid #3a342c' }}>
      <div role="tablist" style={{ display: 'flex', flexWrap: stack ? 'nowrap' : 'wrap', gap: stack ? 2 : 4, flex: stack ? 1 : undefined }}>
        {tabs.map((t) => {
          const on = value === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onChange(t.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 6, border: 'none', borderRadius: '8px 8px 0 0', borderBottom: `3px solid ${on ? gold : 'transparent'}`, marginBottom: -2, background: on ? '#3d321c' : 'transparent', color: on ? gold : '#cfc6b2', padding: '7px 12px', fontFamily: 'inherit', fontSize: 13, fontWeight: on ? 700 : 400, cursor: 'pointer', whiteSpace: 'nowrap', ...(stack ? { flex: 1, flexDirection: 'column', gap: 2, padding: '5px 0', fontSize: 10.5 } : null) }}
            >
              {t.icon !== undefined && <span aria-hidden>{t.icon}</span>}
              {t.label}
              {t.badge && <span style={{ color: '#ff9f6a', fontWeight: 700 }}>{t.badge}</span>}
            </button>
          );
        })}
      </div>
      {end && <span style={{ marginLeft: 'auto', paddingBottom: 4 }}>{end}</span>}
    </div>
  );
}

/** How tall a drawer can be: rows of cards that fit the window, and the height of the box under them. */
function drawerSize(height = window.innerHeight) {
  const rows = height >= 780 ? 4 : height >= 700 ? 3 : 2;
  return { rows, info: rows === 2 ? 104 : 132, search: rows > 2 };
}

/**
 * The panel that stays beside the game (bag, build): header, tabs, search, a page of cards, the chosen or pointed-at
 * thing underneath, then actions and the pager. Every part has a fixed height, so nothing moves under the pointer.
 */
export function Drawer<T extends string>({ hud, icon, title, right, closeKey, onClose, tabs, tab, onTab, cards, empty, info, footer }: {
  hud: string;
  icon: ReactNode;
  title: string;
  right?: ReactNode;
  closeKey: string;
  onClose?(): void;
  tabs: { id: T; icon: ReactNode; label: string }[];
  tab: T;
  onTab(id: T): void;
  /** The cards to show for what is typed in the search box (already filtered by the tab). */
  cards(needle: string): ReactNode[];
  empty: ReactNode;
  info: ReactNode;
  footer?: ReactNode;
}) {
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const size = drawerSize();
  const all = cards(size.search ? plain(q.trim()) : '');
  const per = 2 * size.rows;
  const pages = Math.max(1, Math.ceil(all.length / per));
  const at = Math.min(page, pages - 1);
  return (
    <div data-hud={hud} style={{ ...panel, position: 'absolute', ...drawerPlace(), width: 364, maxWidth: 'calc(100% - 24px)', padding: 10, boxSizing: 'border-box', zIndex: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
        <b style={{ fontSize: 14, color: gold, marginRight: 'auto' }}>
          <span aria-hidden>{icon}</span> {title}
        </b>
        {right}
        {onClose && (
          <button type="button" aria-label="Đóng" title={`Đóng (${closeKey})`} onClick={onClose} style={{ ...pageBtn(false), width: 28, height: 28, background: '#4a2f28' }}>
            ✕
          </button>
        )}
      </div>
      <div style={{ flex: 'none', marginBottom: -12 }}>
        <Tabs<T> stack tabs={tabs} value={tab} onChange={(id) => (onTab(id), setPage(0))} />
      </div>
      {size.search && <input aria-label="Tìm theo tên" placeholder="🔍 Tìm theo tên…" value={q} onChange={(e) => (setQ(e.target.value), setPage(0))} onKeyDown={(e) => e.stopPropagation()} style={{ flex: 'none', background: '#100e0b', border: 'none', borderRadius: 7, color: '#e8e2d4', fontFamily: 'inherit', fontSize: 12, padding: '5px 9px', outline: 'none', minWidth: 0 }} />}
      <div style={{ flex: 'none', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridTemplateRows: `repeat(${size.rows}, 54px)`, gap: 6 }}>
        {all.length === 0 && <span style={{ color: muted, fontSize: 12, gridColumn: '1 / -1' }}>{q.trim() ? 'Không thấy món nào tên như vậy.' : empty}</span>}
        {all.slice(at * per, (at + 1) * per)}
      </div>
      <div data-drawer-info="" style={{ flex: 'none', height: size.info, overflow: 'hidden', boxSizing: 'border-box', background: '#14110d', borderRadius: 10, padding: '8px 10px', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {info}
      </div>
      <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 6, fontFamily: GAME_MONO, fontSize: 11, color: '#bfb6a3', minHeight: 28 }}>
        <span style={{ marginRight: 'auto', minWidth: 0, display: 'flex', alignItems: 'center', gap: 6 }}>{footer}</span>
        <button type="button" aria-label="Trang trước" title="Trang trước" disabled={at === 0} onClick={() => setPage(at - 1)} style={{ ...pageBtn(at === 0), width: 28, height: 28 }}>‹</button>
        {at + 1}/{pages}
        <button type="button" aria-label="Trang sau" title="Trang sau" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} style={{ ...pageBtn(at >= pages - 1), width: 28, height: 28 }}>›</button>
      </div>
    </div>
  );
}

/** The sentence at the top of a section that says how it works. */
export function Hint({ children }: { children: ReactNode }) {
  return <div data-hint="" style={{ fontSize: 12, lineHeight: 1.5, color: muted, marginBottom: 10 }}>{children}</div>;
}

/** A small heading above a group of rows. */
export function Heading({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: 11, color: '#8a8272', textTransform: 'uppercase', letterSpacing: 0.8 }}>{children}</div>;
}

/** Label on the left, value on the right: every fact in a detail panel lines up like this. */
export function Line({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, fontSize: 12, lineHeight: 1.5 }}>
      <span style={{ color: muted, flex: 'none' }}>{label}</span>
      <span style={{ textAlign: 'right', minWidth: 0 }}>{children}</span>
    </div>
  );
}

/** Gold in a window's title bar. */
export function Purse({ value }: { value: number }) {
  return (
    <span style={{ color: gold, fontFamily: GAME_MONO, fontSize: 13, background: '#100e0b', borderRadius: 12, padding: '2px 10px', whiteSpace: 'nowrap' }}>
      <Coin n={value} />
    </span>
  );
}

export function GameWindow({
  icon,
  title,
  subtitle,
  right,
  width = 420,
  later,
  label,
  onClose,
  children,
}: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  width?: number;
  later?: boolean;
  label?: string;
  onClose(): void;
  children: ReactNode;
}) {
  return (
    <DialogShell width={width} later={later} onClose={onClose} label={label ?? (typeof title === 'string' ? title : undefined)}>
      {/* The bar stays put while a long body scrolls under it. */}
      <header style={{ position: 'sticky', top: -14, zIndex: 2, display: 'flex', alignItems: 'center', gap: 10, margin: '-14px -14px 10px', padding: '9px 12px', background: '#2a241c', borderBottom: '2px solid #5a4a28' }}>
        {icon && (
          <span aria-hidden style={{ width: 32, height: 32, flex: 'none', borderRadius: 9, background: '#14110d', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
            {icon}
          </span>
        )}
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', color: gold, fontSize: 15, fontWeight: 700, lineHeight: 1.25 }}>{title}</span>
          {subtitle && <span style={{ display: 'block', color: muted, fontSize: 11.5, lineHeight: 1.3 }}>{subtitle}</span>}
        </span>
        {right}
        <button
          type="button"
          data-close=""
          aria-label="Đóng"
          title="Đóng (Esc)"
          onClick={onClose}
          style={{ width: 28, height: 28, flex: 'none', padding: 0, border: 'none', borderRadius: 8, background: '#4a3228', color: '#f0d9cf', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}
        >
          ✕
        </button>
      </header>
      {children}
    </DialogShell>
  );
}

/** One thing in a browser: a tile (icon, count) or, in a list, a row with its name. */
export interface Entry {
  id: string;
  name: string;
  /** Item drawn in the tile; or give `icon`. */
  itemKey?: string;
  icon?: ReactNode;
  count?: number;
  corner?: string;
  cornerColor?: string;
  dim?: boolean;
  tint?: string;
  /** Second line and right-hand mark of a list row. */
  note?: ReactNode;
  mark?: ReactNode;
  /** Third line of a card: what it costs or fetches. */
  price?: ReactNode;
  priceColor?: string;
}

/** One thing to choose: the picture with its count, then the name with its price right under it. */
export function Card({ e, selected, ...rest }: { e: Omit<Entry, 'id'>; selected: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={e.name}
      title={e.name}
      aria-pressed={selected}
      {...rest}
      style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, height: 54, boxSizing: 'border-box', textAlign: 'left', border: `2px solid ${selected ? gold : 'transparent'}`, borderRadius: 10, background: selected ? '#3d321c' : '#231e17', color: '#e8e2d4', padding: 4, fontFamily: 'inherit', cursor: 'pointer' }}
    >
      <span style={{ position: 'relative', flex: 'none', width: 42, height: 42, borderRadius: 8, background: '#17130e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span aria-hidden style={{ display: 'flex', fontSize: 24, opacity: e.dim ? 0.45 : 1 }}>{e.icon ?? <ItemIcon k={e.itemKey!} size={30} />}</span>
        {e.corner && <span style={{ position: 'absolute', left: 2, top: 0, fontSize: 9, fontFamily: GAME_MONO, color: e.cornerColor ?? '#9a917f', textShadow: '0 1px 2px #000' }}>{e.corner}</span>}
        {!!e.count && <span style={{ position: 'absolute', right: -3, bottom: -3, fontSize: 10, lineHeight: 1.3, padding: '0 3px', borderRadius: 5, background: '#0d0b09', fontFamily: GAME_MONO }}>×{e.count}</span>}
      </span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 12.5, lineHeight: 1.25, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', color: e.dim ? '#8a8272' : undefined }}>{e.name}</span>
        {e.price !== undefined && <span style={{ fontSize: 12, fontFamily: GAME_MONO, color: e.priceColor ?? gold, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.price}</span>}
      </span>
    </button>
  );
}

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();

const pageBtn = (off: boolean): CSSProperties => ({ width: 26, height: 24, padding: 0, border: 'none', borderRadius: 6, background: '#2a241c', color: off ? '#4a4237' : '#e8e2d4', fontSize: 14, cursor: off ? 'default' : 'pointer', fontFamily: 'inherit' });

/**
 * Tiles (cards: icon beside name and price, or rows) on the left, a page at a time with a search box when they do not fit; the chosen one on the right.
 * Choosing from the keyboard moves focus to the panel's main button, so Enter twice does the usual thing.
 */
export function Browser({
  entries,
  detail,
  layout = 'grid',
  cols = layout === 'cards' ? 2 : 5,
  rows = layout === 'cards' ? 6 : 4,
  empty = 'Không có gì.',
  onQuick,
}: {
  entries: Entry[];
  detail(id: string): ReactNode;
  layout?: 'grid' | 'list' | 'cards';
  cols?: number;
  rows?: number;
  empty?: ReactNode;
  /** Double click on a card: the usual thing, one of it. */
  onQuick?(id: string): void;
}) {
  const [picked, setPicked] = useState<string>();
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const needle = plain(q.trim());
  const shown = needle ? entries.filter((e) => plain(e.name).includes(needle)) : entries;
  const perPage = layout === 'list' ? rows : cols * rows;
  const pages = Math.max(1, Math.ceil(shown.length / perPage));
  const at = Math.min(page, pages - 1);
  const onPage = shown.slice(at * perPage, (at + 1) * perPage);
  // What was chosen stays chosen across pages; once it is gone (sold, bought out) the first on the page takes over.
  const current = entries.some((e) => e.id === picked) ? picked! : onPage[0]?.id;
  const pick = (id: string, e: MouseEvent) => {
    setPicked(id);
    // A click made by a key has no click count.
    if (e.detail === 0) {
      const root = (e.currentTarget as HTMLElement).closest('[data-browser]');
      requestAnimationFrame(() => root?.querySelector<HTMLElement>('[data-detail] button[data-primary]:not([disabled])')?.focus());
    }
  };
  if (!entries.length) return <div style={{ fontSize: 13, color: muted, padding: '14px 4px' }}>{empty}</div>;
  return (
    <div data-browser="" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
      <div style={{ flex: layout === 'cards' ? '2 1 330px' : '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {entries.length > perPage && (
          <input
            aria-label="Tìm theo tên"
            placeholder="🔍 Tìm theo tên…"
            value={q}
            onChange={(e) => (setQ(e.target.value), setPage(0))}
            style={{ background: '#100e0b', border: 'none', borderRadius: 7, color: '#e8e2d4', fontFamily: 'inherit', fontSize: 12, padding: '5px 9px', outline: 'none', minWidth: 0 }}
          />
        )}
        {layout === 'cards' ? (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 6, alignContent: 'start' }}>
            {onPage.map((e) => (
              <Card key={e.id} e={e} selected={e.id === current} onClick={(ev) => pick(e.id, ev)} onDoubleClick={onQuick && (() => onQuick(e.id))} />
            ))}
          </div>
        ) : layout === 'grid' ? (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 4, alignContent: 'start' }}>
            {onPage.map((e) => (
              <ItemSlot
                key={e.id}
                height={48}
                title={e.name}
                selected={e.id === current}
                dim={e.dim}
                tint={e.tint}
                count={e.count}
                corner={e.corner}
                cornerColor={e.cornerColor}
                rarityKey={e.itemKey}
                onClick={(ev) => pick(e.id, ev)}
              >
                {e.icon ?? <ItemIcon k={e.itemKey!} size={24} />}
              </ItemSlot>
            ))}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 3, alignContent: 'start' }}>
            {onPage.map((e) => (
              <button
                key={e.id}
                type="button"
                aria-pressed={e.id === current}
                onClick={(ev) => pick(e.id, ev)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', border: 'none', borderLeft: `3px solid ${e.id === current ? gold : 'transparent'}`, borderRadius: 7, background: e.id === current ? '#4a3d22' : '#211c16', color: '#e8e2d4', padding: '6px 8px', fontSize: 12.5, fontFamily: 'inherit', cursor: 'pointer', opacity: e.dim ? 0.55 : 1 }}
              >
                <span aria-hidden style={{ width: 24, flex: 'none', textAlign: 'center' }}>{e.icon ?? (e.itemKey && <ItemIcon k={e.itemKey} size={18} />)}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.name}</span>
                  {e.note && <span style={{ display: 'block', color: muted, fontSize: 11 }}>{e.note}</span>}
                </span>
                {e.mark}
              </button>
            ))}
          </div>
        )}
        {shown.length === 0 && <div style={{ fontSize: 12, color: muted }}>Không thấy món nào tên như vậy.</div>}
        {pages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, marginTop: 'auto', fontFamily: GAME_MONO, fontSize: 11, color: '#bfb6a3' }}>
            <span style={{ marginRight: 'auto', color: '#8a8272' }}>{shown.length} mục</span>
            <button type="button" aria-label="Trang trước" title="Trang trước" disabled={at === 0} onClick={() => setPage(at - 1)} style={pageBtn(at === 0)}>‹</button>
            {at + 1}/{pages}
            <button type="button" aria-label="Trang sau" title="Trang sau" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} style={pageBtn(at >= pages - 1)}>›</button>
          </div>
        )}
      </div>
      <div data-detail="" style={{ flex: '1 1 220px', minWidth: 0, background: '#14110d', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {current !== undefined && detail(current)}
      </div>
    </div>
  );
}

/** The right-hand panel: what the thing is, then whatever the window adds, with its buttons at the bottom. */
export function Detail({
  v,
  itemKey,
  icon,
  title,
  kind,
  children,
  actions,
}: {
  v: VillageState;
  itemKey?: string;
  icon?: ReactNode;
  title?: ReactNode;
  kind?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const info = itemKey ? itemInfo(v, itemKey) : undefined;
  const color = info ? RARITY_COLOR[info.rarity] : '#e9c46a';
  // What it does and what it is for; where it comes from stays on the hover card and in the codex.
  const lines = info?.lines.filter((l) => ['Chỉ số', 'Hiệu ứng', 'Ăn', 'Hồi máu', 'Tác dụng', 'Cách dùng', 'Trạng thái', 'Nấu / làm', 'Thức ăn'].includes(l.label)) ?? [];
  return (
    <>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <span style={{ width: 54, height: 54, flex: 'none', borderRadius: 12, background: `radial-gradient(circle at 50% 40%, ${color}44, #0e0c0a 80%)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28 }}>
          {icon ?? (itemKey && <ItemIcon k={itemKey} size={32} />)}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', color, fontSize: 14, fontWeight: 700, lineHeight: 1.25 }}>
            {title ?? info?.name}
            {!!info?.stars && <span style={{ color: ['#d6d3cb', '#7cc4ff', '#ffd166'][info.stars - 1] }}> {'★'.repeat(info.stars)}</span>}
          </span>
          {(kind || info) && <span style={{ display: 'block', color: muted, fontSize: 11, marginTop: 2 }}>{kind ?? `${RARITY_NAME[info!.rarity]} · ${info!.kind}`}</span>}
        </span>
      </div>
      <div style={{ borderTop: '1px solid #2a2622' }} />
      {!kind && info && <Line label="Đang có">{info.have}</Line>}
      {lines.length > 0 && (
        <div style={{ fontSize: 12, lineHeight: 1.45 }}>
          {lines.map((l, i) => (
            // A material feeds dozens of recipes: two lines here, the rest in the tooltip.
            <div key={i} title={l.text} style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              <span style={{ color: '#8a8272' }}>{l.label}: </span>
              {l.text}
            </div>
          ))}
        </div>
      )}
      {children}
      {actions && <div data-actions="" style={{ marginTop: 6, display: 'grid', gap: 6 }}>{actions}</div>}
    </>
  );
}

/** How many: − n + and "tối đa". `max` 0 leaves it at one, with the action button saying why not. */
export function Stepper({ value, max, onChange }: { value: number; max: number; onChange(n: number): void }) {
  const set = (n: number) => onChange(Math.max(1, Math.min(n, Math.max(1, max))));
  const btn = (off: boolean): CSSProperties => ({ ...pageBtn(off), width: 'auto', minWidth: 30, height: 28, padding: '0 8px', fontSize: 13 });
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
      <button type="button" aria-label="Bớt một" disabled={value <= 1} onClick={() => set(value - 1)} style={btn(value <= 1)}>−</button>
      <b aria-label="Số lượng" style={{ fontFamily: GAME_MONO, minWidth: 34, textAlign: 'center', fontSize: 15 }}>{value}</b>
      <button type="button" aria-label="Thêm một" disabled={value >= max} onClick={() => set(value + 1)} style={btn(value >= max)}>+</button>
      <button type="button" disabled={value >= max} onClick={() => set(max)} style={btn(value >= max)}>Tối đa</button>
    </div>
  );
}

/** The panel's main button: full width, gold when it can be pressed. */
export function ActionButton({ children, onClick, disabled, secondary }: { children: ReactNode; onClick(): void; disabled?: boolean; secondary?: boolean }) {
  return (
    <button
      type="button"
      data-primary={secondary ? undefined : ''}
      disabled={disabled}
      onClick={onClick}
      style={{ width: '100%', border: 'none', borderRadius: 8, padding: '8px 10px', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: disabled ? 'default' : 'pointer', background: disabled ? '#2a241c' : secondary ? '#372f25' : '#8a6a22', color: disabled ? '#6b6458' : '#fff4dc' }}
    >
      {children}
    </button>
  );
}

/** One "have / need" line of a cost, green when there is enough. */
export function Need({ k, name, have, need }: { k?: string; name: string; have: number; need: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: have >= need ? '#9fe39a' : '#ff8a7a' }}>
      {k && <ItemIcon k={k} size={14} tip />}
      <span style={{ flex: 1, color: muted }}>{name}</span>
      <span style={{ fontFamily: GAME_MONO }}>
        {have}/{need}
      </span>
    </div>
  );
}
