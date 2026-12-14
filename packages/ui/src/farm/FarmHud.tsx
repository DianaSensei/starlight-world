import { Icon, type IconName } from './uiIcons';
import { fmtMinutes, fmtMinutesShort } from '@starlight/sim/duration';
import { maxHp } from '@starlight/sim/combat';
import { portraitUrl } from './portraitUrl';
import { TREE_NAME, treeSpecies } from '@starlight/runtime/treeSpecies';
import { currentFace, onFaceChange } from '@starlight/runtime/faceStore';
import { useDraggable } from './useDraggable';
import { useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { GAME_MONO } from '../fonts';
import { CLIMATE, exposure } from '@starlight/sim/climate';
import { hazardToday, hazardTomorrow } from '@starlight/sim/hazards';
import { chip, panel } from '../ItemTooltip';
import { itemInfo } from './itemInfo';
import { Drawer, Card, ActionButton, Browser, Coin, Detail, GameWindow, Line, Need, Purse, Stepper, WIDTH } from './Window';
import { pad2, timeOf } from '@starlight/sim/clock';
import { CONTENT, type CropDef } from '@starlight/content/content';
import type { NodeSpot } from '@starlight/sim/village';
import type { StationSpot } from '@starlight/sim/world/world';
import {
  canPlantNow,
  characterLevel,
  nodeAt,
  countInput,
  stationSlots,
  stationQueueCap,
  landPrice,
  plotAt,
  rentOf,
  rentOwed,
  itemName,
  itemValue,
  nodeRegenLeftMs,
  skillLevel,
  minutesLeft,
  seedKey,
  staminaCost,
  suggestAction,
  tileAt,
  weatherToday,
  rainAreasToday,
  FERTILIZE,
  type VillageState,
} from '@starlight/sim/village';
import { toolStamina, whenOk } from '@starlight/sim/shops';
import { canCapacity, canLeft } from '@starlight/sim/watercan';
import { emptyAutoFarm, machinePlot, plotCounts, STEP_MS, type AutoFarmAction } from '@starlight/sim/autofarm';
import { ItemIcon, PagedList, useViewportWidth } from './ui';

const C = CONTENT;
const mono = GAME_MONO;
const SKY: Record<string, [string, string]> = { sun: ['☀', 'Nắng'], cloudy: ['☁', 'Nhiều mây'], rain: ['☂', 'Mưa'] };
const STATION_ICON: Record<string, string> = { kitchen: '🍳', workbench: '🪚', forge: '🔨' };
export const STAR_COLOR = ['#d6d3cb', '#7cc4ff', '#ffd166'];

/** Day, clock and weather, top centre. Health, stamina and gold are in the vitals panel (top left). */
/** `tuned`: test speed-up label, shown while any tuning is on. */
export function ClockBar({ v, tuned, compact }: { v: VillageState; tuned?: string; compact?: boolean }) {
  const drag = useDraggable('clock');
  // A narrow window has no room for the player panel, the clock and the minimap on one row: the clock drops under the player panel.
  const width = useViewportWidth();
  const narrow = width < 720;
  // Centred only when that clears the player card; otherwise it starts just after the card.
  const beside = !narrow && width < 920;
  const t = timeOf(v.gameMs, C.rules);
  const w = weatherToday(v, C);
  const rainElsewhere = w.sky === 'rain' && !rainAreasToday(v, C).has('village');
  const [icon, label] = rainElsewhere ? ['⛅', w.severe === 'blizzard' ? 'Bão tuyết ở vùng khác' : w.severe === 'storm' ? 'Giông ở vùng khác' : 'Mưa ở vùng khác'] : w.severe === 'storm' ? ['⛈', 'Giông bão: sấm sét, gió giật'] : w.severe === 'blizzard' ? ['🌨', 'Bão tuyết: lạnh buốt, tầm nhìn xa kém'] : SKY[w.sky];
  const ex = exposure(v, C);
  const hzToday = hazardToday(v, C);
  const hzNext = hazardTomorrow(v, C);
  const tempColor = ex.deficit > 0 ? '#7cc4ff' : ex.excess > 0 ? '#ff8a6a' : '#9fe39a';
  const tempTip = `Nhiệt độ ${ex.temp.toFixed(1)}°C ở ${C.world.regions.find((r) => r.id === ex.area)?.name ?? 'làng'} · chống lạnh +${ex.warm}° · chống nóng +${ex.cool}° · thoải mái ${CLIMATE.comfort[0]}–${CLIMATE.comfort[1]}°${ex.deficit > 0 ? ` · THIẾU ẤM ${ex.deficit.toFixed(0)}° (hao thể lực)` : ex.excess > 0 ? ` · QUÁ NÓNG ${ex.excess.toFixed(0)}° (hao thể lực)` : ''}`;
  const hz = hzToday ?? hzNext;
  const skyLabel = `${label}${w.fogNight ? ' · sương đêm' : ''}`;
  return (
    <div
      ref={drag.ref}
      {...drag.handle}
      title="Kéo để dời · nhấp đúp để đặt lại"
      style={{ ...chip, ...drag.style, position: 'absolute', left: narrow ? 12 : beside ? PLAYER_CARD_W + 20 : '50%', top: narrow ? 112 : 12, transform: `${narrow || beside ? '' : 'translateX(-50%)'}${drag.style.transform ? ` ${drag.style.transform}` : ''}`, padding: '0 14px', height: 34, display: 'flex', gap: compact ? 9 : 14, alignItems: 'center', fontSize: 13, whiteSpace: 'nowrap', pointerEvents: 'auto', ...drag.handle.style }}
      data-hud="clock"
    >
      <span title={`Ngày ${t.day}`}>📅 <b style={{ color: '#ffd166' }}>{t.day}</b></span>
      <span title={`${C.rules.time.seasonNames[t.season]}, ngày ${t.dayOfSeason}/${C.rules.time.daysPerSeason}`}>🌸 {compact ? C.rules.time.seasonNames[t.season] : `${C.rules.time.seasonNames[t.season]} ${t.dayOfSeason}/${C.rules.time.daysPerSeason}`}</span>
      <span style={{ fontFamily: mono, fontSize: 16, fontWeight: 700, color: t.night > 0.5 ? '#a9b8ff' : '#fff3c4' }}>
        {pad2(t.hour)}:{pad2(t.minute)}
      </span>
      <span title={skyLabel}>{icon}</span>
      <span title={tempTip} style={{ color: tempColor, fontFamily: mono }}>
        🌡{Math.round(ex.temp)}°
      </span>
      {hz && (
        <span title={hzToday ? `${hzToday.name} hôm nay: ${hzToday.text}` : `Dự báo ngày mai: ${hzNext!.name}. ${hzNext!.text}`} style={{ color: hzToday ? '#ff8a6a' : '#ffd166' }}>
          {hzToday ? hz.icon : `⚠${hz.icon}`}
        </span>
      )}
      {tuned && (
        <span style={{ color: '#7cc4ff', fontFamily: mono }} title="Đang bật chế độ thử nghiệm (P)">
          »{tuned}
        </span>
      )}
    </div>
  );
}

/** One stat bar: its icon, then the bar with the numbers inside. */
function VitalBar({ icon, value, max, color, warn, title }: { icon: IconName; value: number; max: number; color: string; warn?: string; title: string }) {
  const frac = Math.max(0, Math.min(1, value / max));
  const fill = frac < 0.3 && warn ? warn : color;
  return (
    <span title={title} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
      <Icon name={icon} size={14} color={fill} />
      <span style={{ position: 'relative', flex: 1, height: 16, background: '#0d0b09', borderRadius: 4, overflow: 'hidden' }}>
        <span style={{ display: 'block', height: '100%', width: `${frac * 100}%`, background: fill, transition: 'width 250ms ease-out' }} />
        <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: mono, fontSize: 11, fontWeight: 700, color: '#fff', textShadow: '0 1px 0 #000, 1px 0 0 #000, -1px 0 0 #000, 0 -1px 0 #000' }}>
          {Math.floor(value)}/{max}
        </span>
      </span>
    </span>
  );
}

/** Width of the player card; the goal card under it matches. */
export const PLAYER_CARD_W = 264;

/**
 * Top left: the player card. Portrait with the level on it (click: character
 * sheet), name and gold, then health, stamina and water. Hard statuses show
 * under the portrait.
 */
export function VitalsPanel({ v, name, onOpen }: { v: VillageState; name: string; compact?: boolean; onOpen?(): void }) {
  const drag = useDraggable('vitals');
  const hpMax = maxHp(v, C);
  const photo = useSyncExternalStore(onFaceChange, currentFace);
  const face = photo ?? portraitUrl();
  const ex = exposure(v, C);
  const hz = hazardToday(v, C);
  const status: { icon: string; tip: string }[] = [];
  if (ex.deficit > 0) status.push({ icon: '❄', tip: `Quá lạnh: thiếu ấm ${ex.deficit.toFixed(0)}°, thể lực hồi chậm` });
  if (ex.excess > 0) status.push({ icon: '🔥', tip: `Quá nóng: ${ex.excess.toFixed(0)}° vượt mức, thể lực hồi chậm` });
  if (hz) status.push({ icon: hz.icon, tip: `${hz.name}: ${hz.text}` });
  if (v.combat.hp < hpMax * 0.3) status.push({ icon: '🩸', tip: 'Máu thấp: R uống thuốc' });
  return (
    <div ref={drag.ref} {...drag.handle} title="Kéo để dời · nhấp đúp để đặt lại" style={{ ...chip, ...drag.style, position: 'absolute', left: 12, top: 12, width: PLAYER_CARD_W, padding: 8, boxSizing: 'border-box', display: 'grid', gridTemplateColumns: '60px 1fr', gap: 8, alignItems: 'start', pointerEvents: 'auto', ...drag.handle.style }} data-hud="vitals">
      <div style={{ display: 'grid', gap: 3, justifyItems: 'center' }}>
        <button
          type="button"
          onClick={onOpen}
          title="Nhân vật, kỹ năng (C)"
          style={{ ...chip, position: 'relative', width: 60, height: 60, padding: 0, cursor: 'pointer', overflow: 'hidden', pointerEvents: 'auto', background: '#27323f' }}
        >
          {face && <img src={face} alt="" draggable={false} style={{ width: 56, height: 56, ...(photo ? null : { imageRendering: 'pixelated' as const }), display: 'block', margin: '0 auto' }} />}
          <span title="Cấp nhân vật" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: 'rgba(13,11,9,0.82)', fontFamily: mono, fontSize: 10.5, fontWeight: 700, color: '#ffd166', lineHeight: '14px' }}>
            Lv {characterLevel(v, C)}
          </span>
        </button>
        <span style={{ display: 'flex', gap: 3, flexWrap: 'wrap', justifyContent: 'center', pointerEvents: 'auto' }}>
          {status.map((s, i) => (
            <span key={i} title={s.tip} style={{ fontSize: 14, lineHeight: 1 }}>
              {s.icon}
            </span>
          ))}
        </span>
      </div>
      <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, whiteSpace: 'nowrap', gap: 6 }}>
          <b style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</b>
          <span title="Vàng" style={{ color: '#ffd166', fontFamily: mono, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 3 }}>
            <Icon name="coin" size={14} />
            {v.gold}
          </span>
        </div>
        <VitalBar icon="heart" value={v.combat.hp} max={hpMax} color="#d9453f" warn="#ff3b3b" title="Máu: hồi dần; R uống thuốc" />
        <VitalBar icon="bolt" value={v.stamina} max={C.rules.stamina.max} color="#3fae5f" title="Thể lực: hồi dần; ăn để hồi nhanh (F)" />
        {canCapacity(C) > 0 && <VitalBar icon="drop" value={canLeft(v, C)} max={canCapacity(C)} color="#4aa3e0" warn="#7a8794" title="Bình tưới: mỗi ô tưới tốn một lần; ra giếng kéo nước để đầy lại" />}
      </div>
    </div>
  );
}

/**
 * The bag (B or the 🎒 button, bottom left): what can be planted — seed
 * slots with their number key, fertilizer — and every item held, as a grid
 * of icons with counts. Food slots eat on click. Closed, the button still
 * shows the selected seed.
 */
export function SeedBar({
  v,
  selected,
  onSelect,
  onEat,
  onEquip,
  open,
  onClose,
}: {
  v: VillageState;
  selected: string | null;
  onSelect(id: string): void;
  onEat(key: string): void;
  onEquip(key: string): void;
  open: boolean;
  onClose(): void;
}) {
  const inSeason = C.crops.filter((c) => canPlantNow(v, c, C));
  const fertKey = C.shopRules.fertilizer.item;
  const plantables: { id: string; key: string; count: number; title: string; color?: CropDef }[] = [
    ...C.crops
      .filter((c) => (v.items[seedKey(c.id)] ?? 0) > 0 || canPlantNow(v, c, C))
      .map((c) => ({
        id: c.id,
        key: seedKey(c.id),
        count: v.items[seedKey(c.id)] ?? 0,
        title: canPlantNow(v, c, C) ? `Hạt ${c.name} · ${fmtMinutes(c.growMinutes)} · bán ${c.sellPrice}` : `Hạt ${c.name} · chỉ gieo vào mùa ${c.seasons.map((x) => C.rules.time.seasonNames[x]).join(', ')}`,
        color: c,
      })),
    ...((v.items[fertKey] ?? 0) > 0 ? [{ id: FERTILIZE, key: fertKey, count: v.items[fertKey], title: C.shopRules.fertilizer.text }] : []),
  ];
  const hotkey = (id: string) => {
    const i = id === FERTILIZE ? inSeason.length : inSeason.findIndex((c) => c.id === id);
    return i >= 0 && i < 9 ? String(i + 1) : '';
  };
  const goods = Object.entries(v.items)
    .filter(([k, n]) => n > 0 && !k.startsWith('seed:') && k !== fertKey)
    .sort(([a], [b]) => a.localeCompare(b));
  const sel = plantables.find((p) => p.id === selected);
  const offSeason = C.crops.filter((c) => (v.items[seedKey(c.id)] ?? 0) > 0 && !canPlantNow(v, c, C));
  const [tab, setTab] = useState<string>('all');
  const [picked, setPicked] = useState<string>();
  // Below the cards: what was clicked, else the seed in hand, else the first thing carried.
  const held = picked && ((v.items[picked] ?? 0) > 0 || plantables.some((p) => p.key === picked)) ? picked : (sel?.key ?? goods[0]?.[0] ?? plantables[0]?.key);
  const heldPlant = plantables.find((p) => p.key === held);
  const heldGood = held ? C.goods.get(held) : undefined;
  const info = held ? itemInfo(v, held) : undefined;
  const usablePlant = (id: string) => id === FERTILIZE || inSeason.some((c) => c.id === id);
  const plantCard = (p: (typeof plantables)[number]) => {
    const usable = usablePlant(p.id);
    const key = hotkey(p.id);
    const state = !usable ? '🔒 trái mùa' : !p.count ? 'hết hạt' : selected === p.id ? '✓ đang cầm' : key ? `phím ${key}` : '';
    return (
      <Card
        key={p.key}
        e={{ name: itemName(p.key, C), itemKey: p.key, count: p.count, dim: !usable || !p.count, price: state || undefined, priceColor: selected === p.id && usable ? '#9fe39a' : '#9a917f' }}
        selected={held === p.key}
        title={p.title}
        onClick={() => {
          setPicked(p.key);
          if (usable) onSelect(p.id);
        }}
      />
    );
  };
  /** A click shows the thing below; a double click eats food or puts gear on. */
  const goodCard = ([k, n]: [string, number]) => {
    const g = C.goods.get(k);
    const stars = k.startsWith('crop:') ? Number(k.split(':')[2]) : 0;
    const line = g?.stamina ? `+${g.stamina} thể lực` : sellable(k) ? <Coin n={itemValue(k, C)} /> : g?.gear ? 'mặc được' : undefined;
    return (
      <Card
        key={k}
        e={{ name: itemName(k, C), itemKey: k, count: n, corner: stars ? '★'.repeat(stars) : '', cornerColor: stars ? STAR_COLOR[stars - 1] : undefined, price: line, priceColor: g?.stamina ? '#9fe39a' : '#bfb6a3' }}
        selected={held === k}
        onClick={() => setPicked(k)}
        onDoubleClick={g?.stamina ? () => onEat(k) : g?.gear ? () => onEquip(k) : undefined}
      />
    );
  };
  const cards = (needle: string) => {
    const group = GROUPS.find((g) => g.id === tab);
    const match = (k: string) => !needle || plainName(itemName(k, C)).includes(needle);
    const seeds = tab === 'all' || tab === 'seed' ? plantables.filter((p) => match(p.key) && (tab === 'seed' || p.count > 0)).map(plantCard) : [];
    const rest = tab === 'seed' ? [] : goods.filter(([k]) => (tab === 'all' || group!.match(k)) && match(k)).map(goodCard);
    return [...seeds, ...rest];
  };
  return (
    <>
      {!open && sel && (
        <div style={{ ...panel, position: 'absolute', right: 12, bottom: 72, padding: '3px 8px', fontSize: 11, display: 'flex', gap: 6, alignItems: 'center', pointerEvents: 'none' }}>
          {sel.color ? <Dot c={sel.color} /> : '🌿'} {sel.color ? sel.color.name : 'Phân bón'} <span style={{ fontFamily: mono, color: '#bfb6a3' }}>×{sel.count}</span>
        </div>
      )}
      {open && (
        <Drawer
          hud="bag"
          icon="🎒"
          title="Túi đồ"
          right={<Purse value={v.gold} />}
          closeKey="B"
          onClose={onClose}
          tabs={TABS}
          tab={tab}
          onTab={setTab}
          cards={cards}
          empty={tab === 'all' ? 'Chưa có gì. Thu hoạch, chặt cây, đập đá, câu cá để có đồ.' : 'Chưa có món nào.'}
          footer={
            tab === 'seed' ? (
              <span title={offSeason.length ? `Trái mùa: ${offSeason.map((c) => c.name).join(', ')}` : undefined}>
                <KeyCap>1–9</KeyCap> chọn · <KeyCap>Q</KeyCap> đổi
              </span>
            ) : undefined
          }
          info={
            held && info ? (
              <>
                <div>
                  <b style={{ color: '#ffd166' }}>{info.name}</b> <span style={{ color: '#8a8272' }}>{info.kind} · có {v.items[held] ?? 0}</span>
                </div>
                <div style={{ color: '#bfb6a3', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>
                  {heldPlant ? heldPlant.title : info.lines.filter((l) => ['Chỉ số', 'Hiệu ứng', 'Ăn', 'Hồi máu', 'Tác dụng', 'Cách dùng', 'Nấu / làm', 'Thức ăn'].includes(l.label)).map((l) => `${l.label}: ${l.text}`).join(' · ')}
                </div>
                <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
                  <span style={{ marginRight: 'auto', color: '#bfb6a3' }}>{sellable(held) && <>Bán ở chợ ~<Coin n={itemValue(held, C)} /></>}</span>
                  {heldGood?.stamina ? (
                    <SmallButton primary disabled={!v.items[held]} onClick={() => onEat(held)}>Ăn</SmallButton>
                  ) : heldGood?.gear ? (
                    <SmallButton primary onClick={() => onEquip(held)}>Mặc / cầm</SmallButton>
                  ) : heldPlant ? (
                    <SmallButton primary disabled={selected === heldPlant.id || !usablePlant(heldPlant.id)} onClick={() => onSelect(heldPlant.id)}>
                      {!usablePlant(heldPlant.id) ? '🔒 Trái mùa' : selected === heldPlant.id ? '✓ Đang cầm' : heldPlant.id === FERTILIZE ? 'Cầm phân bón' : 'Cầm để gieo'}
                    </SmallButton>
                  ) : null}
                </div>
              </>
            ) : (
              <span style={{ color: '#8a8272' }}>Túi đang trống.</span>
            )
          }
        />
      )}
    </>
  );
}

/** Lower case without accents, to match what is typed. */
const plainName = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();

/** Bag groups, in order; the first whose `match` fits an item takes it. */
const GROUPS: { id: string; icon: string; label: string; match(k: string): boolean }[] = [
  { id: 'prod', icon: '🧺', label: 'Sản vật', match: (k) => k.startsWith('crop:') || k.startsWith('fish:') || k.startsWith('animal:') },
  { id: 'food', icon: '🍲', label: 'Món ăn', match: (k) => k.startsWith('food:') },
  { id: 'mat', icon: '🪵', label: 'Vật liệu', match: (k) => k.startsWith('res:') || k.startsWith('mat:') || k.startsWith('farm:') || k.startsWith('tool:') },
  { id: 'gear', icon: '⚔️', label: 'Trang bị', match: (k) => k.startsWith('gear:') },
];
const TABS = [{ id: 'all', icon: '🎒', label: 'Tất cả' }, { id: 'seed', icon: '🌱', label: 'Hạt' }, ...GROUPS.map((g) => ({ id: g.id, icon: g.icon, label: g.label }))];

function Dot({ c, size = 10 }: { c: CropDef; size?: number }) {
  return <span style={{ width: size, height: size, borderRadius: size / 2, background: c.color, boxShadow: `0 0 0 2px ${c.leaf}`, display: 'inline-block' }} />;
}

/** What acting on a tile would do: `act` is done by E / click, `info` is detail. */
export interface Hint {
  act?: string;
  info?: string;
}

/** What E / a click on this tile would do: plot tile, resource node or workshop. */
export function hoverHint(v: VillageState, x: number, y: number, selected: string | null, nodes: NodeSpot[] = [], stations: StationSpot[] = []): Hint | null {
  const spot = nodes.find((n) => n.x === x && n.y === y);
  if (spot) {
    const n = nodeAt(v.nodes, spot.id, C);
    const def = n && C.nodeTypes[n.type];
    if (!n || !def) return null;
    if (n.stock < 1) return { info: `${def.name} đã cạn · mọc lại sau ${fmtMinutes(nodeRegenLeftMs(n, C) / 60_000)}` };
    return {
      act: ({ wood: `Chặt ${TREE_NAME[treeSpecies(x, y)]}`, ash: 'Thu tro (cây khô)', stone: 'Đập đá', ore: 'Đào quặng', herb: 'Hái thảo dược', grain: 'Gặt lúa dại' } as Record<string, string>)[n.type] ?? def.name,
      info: `còn ${n.stock}/${def.stock} · −${toolStamina(v, `gather:${n.type}`, def.stamina, C)} thể lực${n.exhausted ? ' · đang hồi chậm vì khai thác cạn' : ''}`,
    };
  }
  const station = stations.find((st) => st.x === x && st.y === y);
  if (station) {
    const st = v.stations[station.id];
    const def = C.stations.get(station.id);
    if (!st || !def) return null;
    if (Object.keys(st.output).length) return { act: `Lấy thành phẩm · ${def.name}` };
    if (st.queue.length) return { act: `Mở ${def.name}`, info: `đang làm ${st.queue.length}/${def.queue} việc · còn ${fmtMinutes(st.queue[0].leftMs / 60_000)}` };
    return { act: `Mở ${def.name}`, info: 'đặt việc nấu / làm đồ' };
  }
  const plot = plotAt(v, x, y);
  if (plot?.tenure === 'none') return { act: 'Xem mảnh đất', info: `trống ${plot.w}×${plot.h} · thuê ${rentOf(plot, C)}/mùa · mua ${landPrice(v, C)}` };
  const t = tileAt(v, x, y);
  if (!t) return null;
  const a = suggestAction(v, x, y, selected, C);
  if (plot?.locked && a?.kind !== 'harvest') return { act: 'Trả nợ tiền thuê', info: `đất bị khoá: nợ ${rentOwed(v, plot, C)} vàng` };
  const cost = (k: Parameters<typeof staminaCost>[0]) => `−${staminaCost(k, C, v)} thể lực`;
  const fert = t.fert ? ' · đã bón phân' : '';
  const left = (watered: boolean) => fmtMinutes(minutesLeft(t.crop!, watered, C) / (t.fert ? 1 + C.shopRules.fertilizer.speedBonus : 1));
  if (a?.kind === 'till') return { act: 'Cuốc đất', info: cost('till') };
  if (a?.kind === 'fertilize') return { act: 'Bón phân', info: `cây lớn nhanh ${Math.round(C.shopRules.fertilizer.speedBonus * 100)}%, dễ ra sao · ${cost('fertilize')}` };
  if (a?.kind === 'plant') {
    const def = C.cropById.get(a.crop)!;
    const have = v.items[seedKey(def.id)] ?? 0;
    if (have && !canPlantNow(v, def, C)) {
      const names = def.seasons.map((i) => C.rules.time.seasonNames[i]).join(', ');
      return { info: `${def.name} chỉ gieo được vào mùa ${names} — chọn hạt khác (phím 1–9)` };
    }
    return have ? { act: `Gieo ${def.name}`, info: `${fmtMinutes(def.growMinutes)} · ${cost('plant')}${fert}` } : { info: `Hết hạt ${def.name} — mua ở chỗ Pell, hoặc chọn hạt khác (1–9)` };
  }
  if (a?.kind === 'harvest') return { act: `Thu hoạch ${C.cropById.get(t.crop!.id)!.name}`, info: cost('harvest') };
  if (a?.kind === 'water') return { act: 'Tưới nước', info: `nhanh hơn ${Math.round(C.rules.farming.waterSpeedBonus * 100)}% hôm nay · còn ${left(false)} · ${cost('water')}` };
  if (t.crop) return { info: `${C.cropById.get(t.crop.id)!.name} · còn ${left(t.watered)}${t.watered ? ' · đã tưới' : ''}${fert}` };
  if (selected === FERTILIZE && t.fert) return { info: 'Đã bón phân · chọn hạt để gieo (phím 1–9)' };
  return { info: 'Đất đã cuốc · chọn hạt giống để gieo (phím 1–9 hoặc Q)' };
}

/**
 * The prompt next to the target: a key badge for what E (keyboard) or a click
 * (mouse) will do, then the detail. Info-only hints have no badge.
 */
export function HoverHint({ hint, x, y, keyboard }: { hint: Hint; x: number; y: number; keyboard: boolean }) {
  // Past the middle of the screen the hint opens to the left of the pointer, so long ones are never cut off at the edge.
  const flip = !keyboard && typeof window !== 'undefined' && x > window.innerWidth * 0.5;
  return (
    <div
      style={{
        ...panel,
        position: 'absolute',
        ...(flip ? { right: window.innerWidth - x + 16 } : { left: keyboard ? x : x + 16 }),
        top: keyboard ? y : y + 14,
        transform: keyboard ? 'translate(-50%, -100%)' : undefined,
        padding: '4px 8px',
        fontSize: 12,
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
        zIndex: 5,
        display: 'flex',
        gap: 6,
        alignItems: 'center',
      }}
    >
      {hint.act && <KeyCap>{keyboard ? 'E' : 'Click'}</KeyCap>}
      {hint.act && <b style={{ color: '#fff3c4', fontWeight: 600 }}>{hint.act}</b>}
      {hint.info && <span style={{ color: hint.act ? '#bfb6a3' : '#e8e2d4' }}>{hint.info}</span>}
    </div>
  );
}

/** A key drawn as a keycap, for prompts and help. */
export function KeyCap({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        display: 'inline-block',
        minWidth: 14,
        padding: '0 5px',
        border: 'none',
        borderRadius: 5,
        background: '#3d352a',
        color: '#ffd166',
        fontFamily: mono,
        fontSize: 11,
        lineHeight: '15px',
        textAlign: 'center',
      }}
    >
      {children}
    </span>
  );
}

/** Old Pell's stall: buy seeds in season, sell the harvest at base prices. */
/** What Mira buys at the market: everything with a price (produce, food, materials). */
export const sellable = (key: string) => /^(crop|food|res|mat|fish|animal|gear):/.test(key);

export function SmallButton({ children, onClick, disabled, primary, title }: { children: ReactNode; onClick(): void; disabled?: boolean; primary?: boolean; title?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      data-primary={primary ? '' : undefined}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        background: focused ? '#5a4a28' : primary ? '#4a3d22' : '#372f25',
        border: 'none',
        borderRadius: 7,
        outline: 'none',
        color: disabled ? '#6b6458' : '#e8e2d4',
        padding: '5px 12px',
        fontSize: 12.5,
        minHeight: 26,
        whiteSpace: 'nowrap',
        cursor: disabled ? 'default' : 'pointer',
        fontFamily: 'inherit',
      }}
    >
      {children}
    </button>
  );
}

/**
 * The auto-farm machine: a clear ON/OFF switch, the crop it plants, the seeds and fertilizer loaded into it,
 * and what its plot is doing. It plants while seeds last, waits, harvests, and stops by itself when they run out.
 */
export function AutoFarmDialog({ v, id, onAct, onClose }: { v: VillageState; id: string; onAct(a: AutoFarmAction): void; onClose(): void }) {
  const at = machinePlot(v, id, C);
  const st = v.autoFarm?.[id] ?? emptyAutoFarm();
  const counts = plotCounts(v, id, C);
  const fertKey = C.shopRules.fertilizer.item;
  const bagSeeds = st.seed ? (v.items[seedKey(st.seed)] ?? 0) : 0;
  const bagFert = v.items[fertKey] ?? 0;
  const crop = st.seed ? C.cropById.get(st.seed) : undefined;
  const status = !at
    ? 'Máy phải đứng trong mảnh đất bạn thuê hoặc mua.'
    : st.on
      ? `Đang chạy: ${counts.ripe} chín · ${counts.growing} đang lớn · ${counts.empty} ô trống`
      : st.seeds === 0 && counts.growing + counts.ripe === 0 && st.seed
        ? 'Đã dừng: hết hạt giống. Nạp thêm rồi bật lại.'
        : 'Đang tắt.';
  const loader = (what: 'seed' | 'fert', label: string, inMachine: number, inBag: number, enabled: boolean) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 0', borderBottom: '1px solid #2a2622', fontSize: 13 }}>
      <span style={{ flex: 1 }}>
        {label} <b style={{ fontFamily: mono }}>{inMachine}</b> <span style={{ color: '#8a8272', fontSize: 11 }}>trong máy · túi {inBag}</span>
      </span>
      {[-10, -1, 1, 10].map((q) => (
        <SmallButton key={q} disabled={!enabled || (q < 0 ? inMachine < 1 : inBag < 1)} onClick={() => onAct({ kind: 'autoLoad', id, what, qty: q })}>
          {q > 0 ? `+${q}` : q}
        </SmallButton>
      ))}
    </div>
  );
  return (
    <GameWindow
      icon="🧑‍🌾"
      title="Máy trồng gặt"
      width={440}
      onClose={onClose}
      right={
        <button
          type="button"
          role="switch"
          aria-checked={st.on}
          onClick={() => onAct({ kind: 'autoPower', id, on: !st.on })}
          title={st.on ? 'Bấm để tắt máy' : 'Bấm để bật máy'}
          style={{ border: 'none', borderRadius: 16, padding: '5px 16px', fontFamily: 'inherit', fontSize: 13, fontWeight: 800, cursor: 'pointer', background: st.on ? '#2f8f4e' : '#4a4237', color: st.on ? '#eaffef' : '#bfb6a3' }}
        >
          {st.on ? '● ĐANG BẬT' : '○ ĐANG TẮT'}
        </button>
      }
    >
      <div style={{ fontSize: 12, color: st.on ? '#7bd88f' : '#bfb6a3', marginBottom: 8 }}>{status}</div>
      <div style={{ fontSize: 11, color: '#bfb6a3', margin: '4px 0 2px' }}>LOẠI HẠT ĐỂ TRỒNG {crop && <b style={{ color: '#ffd166' }}>· {crop.name}</b>}</div>
      <PagedList
        items={C.crops}
        text={(c) => c.name}
        perPage={4}
        render={(c) => {
          const ok = canPlantNow(v, c, C);
          const have = v.items[seedKey(c.id)] ?? 0;
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', fontSize: 12.5, opacity: ok ? 1 : 0.55 }}>
              <ItemIcon k={seedKey(c.id)} size={14} />
              <span style={{ flex: 1 }}>
                {c.name} <span style={{ color: '#8a8272' }}>· {fmtMinutes(c.growMinutes)} · túi {have}{ok ? '' : ' · trái mùa'}</span>
              </span>
              <SmallButton primary={st.seed === c.id} onClick={() => onAct({ kind: 'autoSeed', id, crop: c.id })}>
                {st.seed === c.id ? '✓ Đang chọn' : 'Chọn'}
              </SmallButton>
            </div>
          );
        }}
      />
      {loader('seed', '🌱 Hạt giống', st.seeds, bagSeeds, !!st.seed)}
      {loader('fert', '🧪 Phân bón', st.fert, bagFert, true)}
      <div style={{ fontSize: 11, color: '#8a8272', marginTop: 8 }}>
        Mỗi ~{STEP_MS / 1000}s máy làm một việc (gặt, hoặc cuốc và gieo một ô), không tốn thể lực. Hết hạt: máy gặt nốt cây đang lớn rồi tự tắt. Gỡ máy ở bảng Xây dựng (K).
      </div>
      <div style={{ textAlign: 'right', marginTop: 8 }}>
      </div>
    </GameWindow>
  );
}

/** A workshop: recipes to queue, the running queue with progress, goods to collect. */
export function WorkshopDialog({
  v,
  station,
  onQueue,
  onCollect,
  onUpgrade,
  onCancel,
  onClose,
  onDemolish,
}: {
  v: VillageState;
  station: string;
  onQueue(recipe: string, qty: number): void;
  onCollect(): void;
  onUpgrade?(): void;
  onCancel?(index: number): void;
  onClose(): void;
  /** Pull the building down (a part of the cost comes back); absent when it cannot be. */
  onDemolish?(): void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [qty, setQty] = useState(1);
  const def = C.stations.get(station);
  const st = v.stations[station];
  if (!def || !st) return null;
  const output = Object.entries(st.output);
  const slots = stationSlots(v, station, C);
  const cap = stationQueueCap(v, station, C);
  const space = cap - st.queue.length;
  const nextUp = def.upgrades?.[st.level ?? 0];
  const row: CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', borderBottom: '1px solid #2a2622', fontSize: 13 };
  const waiting = st.queue.slice(slots);
  const makeable = (rc: { inputs: Record<string, number> }) => Math.min(...Object.entries(rc.inputs).map(([k, n]) => Math.floor(countInput(v.items, k) / n)));
  return (
    <GameWindow
      icon={STATION_ICON[station] ?? '⚒'}
      title={def.name}
      label="Xưởng"
      subtitle={`${C.skills.names[def.skill]} cấp ${skillLevel(v.skills[def.skill], C)} · ${st.queue.length}/${cap} việc · ${slots} ô làm cùng lúc`}
      right={<Purse value={v.gold} />}
      width={WIDTH.large}
      onClose={onClose}
    >
      {/* Slots side by side: a number, what it is making and how long is left. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 6 }}>
        {Array.from({ length: slots }, (_, i) => {
          const job = st.queue[i];
          const rc = job ? C.recipeById.get(job.recipe) : undefined;
          const pct = job && rc ? (1 - job.leftMs / (rc.minutes * 60_000)) * 100 : 0;
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4, minWidth: 0, height: 36, padding: '0 8px', borderRadius: 8, background: job ? '#2c2618' : '#221e19', fontSize: 12.5 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span style={{ color: '#8a8272', fontFamily: mono, fontSize: 11 }}>{i + 1}</span>
                {job && rc ? (
                  <>
                    <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <ItemIcon k={rc.output} size={14} /> {itemName(rc.output, C)}
                    </span>
                    <span style={{ fontFamily: mono, fontSize: 11, color: '#bfb6a3' }}>{fmtMinutesShort(job.leftMs / 60_000)}</span>
                  </>
                ) : (
                  <span style={{ color: '#5d564a', fontSize: 11.5 }}>trống</span>
                )}
              </span>
              {job && rc && (
                <span style={{ display: 'block', height: 4, borderRadius: 2, background: '#15120f', overflow: 'hidden' }}>
                  <span style={{ display: 'block', height: '100%', width: `${pct}%`, background: '#ffd166', transition: 'width 900ms linear' }} />
                </span>
              )}
            </div>
          );
        })}
      </div>
      {waiting.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 6, fontSize: 11, color: '#bfb6a3' }}>
          <span title="Việc đang chờ có ô trống. Bấm một mục để huỷ và lấy lại nguyên liệu.">⏳ Chờ ({waiting.length})</span>
          {waiting.slice(0, 16).map((j, i) => (
            <button key={i} type="button" disabled={!onCancel} onClick={() => onCancel?.(slots + i)} title={`Huỷ ${itemName(C.recipeById.get(j.recipe)!.output, C)} và lấy lại nguyên liệu`} style={{ background: '#372f25', border: 'none', color: '#d6d3cb', borderRadius: 6, fontSize: 11, padding: '1px 6px', cursor: 'pointer', fontFamily: 'inherit' }}>
              <ItemIcon k={C.recipeById.get(j.recipe)!.output} size={11} /> ✕
            </button>
          ))}
          {waiting.length > 16 && <span>+{waiting.length - 16}</span>}
        </div>
      )}
      {output.length > 0 && (
        <div style={{ ...row, background: 'rgba(47,158,68,0.12)', padding: '6px 8px', margin: '6px 0' }}>
          <span style={{ flex: 1 }}>Thành phẩm: {output.map(([k, n]) => `${itemName(k, C)} ×${n}`).join(', ')}</span>
          <SmallButton primary onClick={onCollect}>
            Lấy hết
          </SmallButton>
        </div>
      )}
      {onUpgrade && (
        <div style={{ ...row, margin: '6px 0 0' }}>
          <span style={{ flex: 1, fontSize: 12 }}>
            {nextUp ? (
              <>
                Nâng cấp xưởng: <b>+1 ô làm song song</b>, +4 chỗ chờ{' '}
                <span style={{ color: '#9a917f' }}>
                  · <Coin n={nextUp.gold} /> · {Object.entries(nextUp.items ?? {}).map(([k, n]) => `${itemName(k, C)} ${countInput(v.items, k)}/${n}`).join(' · ')}
                </span>
              </>
            ) : (
              <span style={{ color: '#ffd166' }}>Xưởng đã nâng cấp tối đa ({slots} ô).</span>
            )}
          </span>
          {nextUp && (
            <SmallButton onClick={onUpgrade} disabled={v.gold < nextUp.gold || Object.entries(nextUp.items ?? {}).some(([k, n]) => countInput(v.items, k) < n)}>
              Nâng cấp
            </SmallButton>
          )}
        </div>
      )}
      <div style={{ marginTop: 10 }}>
        <Browser
          layout="cards"
          rows={5}
          entries={C.recipes
            .filter((rc) => rc.station === station && whenOk(v, rc.when, C))
            .map((rc) => {
              const can = makeable(rc);
              return { id: rc.id, name: C.goods.get(rc.output)?.name ?? '', itemKey: rc.output, count: v.items[rc.output] ?? 0, dim: can < 1, price: can < 1 ? 'thiếu liệu' : `làm được ${can}`, priceColor: can < 1 ? '#8a8272' : '#9fe39a' };
            })}
          detail={(id) => {
            const rc = C.recipeById.get(id)!;
            const out = C.goods.get(rc.output);
            const canMake = Math.min(space, makeable(rc));
            const n = Math.min(qty, Math.max(1, canMake));
            return (
              <Detail
                v={v}
                itemKey={rc.output}
                title={`${out?.name}${rc.outputQty && rc.outputQty > 1 ? ` ×${rc.outputQty}` : ''}`}
                actions={
                  <>
                    <Stepper value={n} max={canMake} onChange={setQty} />
                    <ActionButton disabled={canMake < 1} onClick={() => onQueue(rc.id, n)}>
                      {space < 1 ? 'Hết chỗ chờ' : canMake < 1 ? 'Thiếu nguyên liệu' : `Làm ${n}`}
                    </ActionButton>
                  </>
                }
              >
                <div style={{ display: 'grid', gap: 3 }}>
                  {Object.entries(rc.inputs).map(([k, need]) => (
                    <Need key={k} k={k} name={itemName(k, C)} have={countInput(v.items, k)} need={need * n} />
                  ))}
                </div>
                <Line label="Mỗi mẻ mất">{fmtMinutes(rc.minutes)}</Line>
                {out?.stamina ? <Line label="Hồi thể lực">+{out.stamina}</Line> : null}
              </Detail>
            );
          }}
        />
      </div>
      <div style={{ fontSize: 11, color: '#9a917f', marginTop: 6 }}>Xưởng làm trong lúc bạn chơi; tắt game thì mọi thứ dừng lại, mở lại chạy tiếp.</div>
          {onDemolish && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, paddingTop: 6, borderTop: '1px solid #2a2622', fontSize: 11.5, color: '#9a917f' }}>
          <span style={{ flex: 1 }}>
            {st.queue.length > 0 || output.length > 0 ? 'Gỡ bỏ: hoàn tất và lấy hết thành phẩm trước.' : `Gỡ bỏ ${def.name}: trả lại ${Math.round(C.building.refund * 100)}% vật liệu.`}
          </span>
          {confirming ? (
            <>
              <SmallButton primary onClick={onDemolish}>Gỡ luôn</SmallButton>
              <SmallButton onClick={() => setConfirming(false)}>Thôi</SmallButton>
            </>
          ) : (
            <SmallButton disabled={st.queue.length > 0 || output.length > 0} onClick={() => setConfirming(true)}>🧱 Gỡ bỏ</SmallButton>
          )}
        </div>
      )}
    </GameWindow>
  );
}

/** One plot's tenure: rent, buy, or pay off rent owed. */
export function LandDialog({ v, plotId, onAction, onClose }: { v: VillageState; plotId: string; onAction(kind: 'rent' | 'buyLand' | 'payRent'): void; onClose(): void }) {
  const p = v.plots.find((x) => x.id === plotId);
  if (!p) return null;
  const t = timeOf(v.gameMs, C.rules);
  const daysLeft = C.rules.time.daysPerSeason - t.dayOfSeason + 1;
  const rent = rentOf(p, C);
  const owed = rentOwed(v, p, C);
  const price = landPrice(v, C) + owed;
  const name = p.starter ? 'Ruộng nhà' : `Đất ${p.w}×${p.h}`;
  const status = p.tenure === 'own' ? 'Đã mua · không phải trả tiền thuê' : p.tenure === 'rent' ? (p.locked ? `Bị khoá · nợ ${owed} vàng` : `Đang thuê · ${rent} vàng/mùa · kỳ tới sau ${daysLeft} ngày`) : 'Đất trống';
  return (
    <GameWindow icon="🏡" title={name} label="Đất" right={<Purse value={v.gold} />} width={380} onClose={onClose}>
      <div style={{ fontSize: 13, marginBottom: 10, color: p.locked ? '#ff8a7a' : '#e8e2d4' }}>{status}</div>
      <div style={{ fontSize: 11, color: '#9a917f', marginBottom: 10, lineHeight: 1.6 }}>
        Thuê: trả mỗi mùa, tự trừ đầu mùa. Thiếu tiền thì đất bị khoá (vẫn thu hoạch được) cho tới khi trả nợ.
        <br />
        Mua: trả một lần, giữ vĩnh viễn. Mỗi mảnh mua sau đắt hơn.
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        {p.tenure === 'none' && (
          <SmallButton onClick={() => onAction('rent')} disabled={v.gold < rent}>
            Thuê mùa này −{rent}
          </SmallButton>
        )}
        {owed > 0 && (
          <SmallButton onClick={() => onAction('payRent')} disabled={v.gold < owed}>
            Trả nợ −{owed}
          </SmallButton>
        )}
        {p.tenure !== 'own' && (
          <SmallButton onClick={() => onAction('buyLand')} disabled={v.gold < price}>
            Mua −{price}
          </SmallButton>
        )}
      </div>
    </GameWindow>
  );
}
