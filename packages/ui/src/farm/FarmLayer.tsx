import { Icon, type IconName } from './uiIcons';
import type { GearSlot } from '@starlight/content/content';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GameFx, SkillStatus } from '@starlight/runtime/GameCanvas';
import { nodeAt, type VillageState } from '@starlight/sim/village';
import { gateAt, pondAt } from '@starlight/sim/world/world';
import type { Vec2 } from '@starlight/sim/data/model';
import { chip, ON_FILL, panel } from '../ItemTooltip';
import { PLAYER_CARD_W, AutoFarmDialog, VitalsPanel, ClockBar, hoverHint, HoverHint, KeyCap, type Hint, LandDialog, SeedBar, WorkshopDialog } from './FarmHud';
import type { World } from '@starlight/sim/world/world';
import { CONTENT } from '@starlight/content/content';
import { dayIndexOf } from '@starlight/sim/clock';
import { useVillageState, type VillageApi } from './useVillage';
import { hasStatusAlerts } from './SocialHud';
import { BeaconDialog, BoardDialog, BuildDrawer, ChapterDialog, CharacterSheet, SkillBar, JournalDialog, NpcDialog, PenDialog, PlayerPanel, PondDialog, StatusPanel, TradeDialog } from './SocialHud';
import type { Trading } from './useTrading';
import { CodexDialog } from './Codex';
import { StoryScene } from './StoryScene';
import { InvestigationBook } from './InvestigationBook';
import { PuzzleDialog } from './PuzzleDialog';
import { FactionDialog } from './FactionDialog';
import { MiniMap } from './MiniMap';
import type { AutoFarmAction } from '@starlight/sim/autofarm';
import { FullMap } from './FullMap';
import { ItemCardLayer, useViewportWidth } from './ui';

/** Village life dialogs (residents, notice board, beacon, journal). */
export interface SocialProps {
  playerName: string;
  npc: { id: string; line: string } | null;
  onGift(npc: string, key: string): void;
  onDeliver(npc: string): void;
  onChoose(dialogue: string, node: string, choice: number): boolean;
  onTurnIn(npc: string): void;
  onClaimTask?(id: string): void;
  onCloseNpc(): void;
  onBuyItem(shop: string, item: string, qty: number): void;
  onBarter(offer: string): void;
  tradeOpen: boolean;
  trading: Trading;
  onOpenTrade(): void;
  onCloseTrade(): void;
  /** Pond dialog open for this pond node, or null. */
  pond: string | null;
  onPondManual(): void;
  onPondAuto(kind: 'autoFishStart' | 'autoFishCollect' | 'autoFishStop'): void;
  onClosePond(): void;
  onFillPond(): void;
  /** Pen dialog open for this pen id, or null. */
  pen: string | null;
  onPenAction(a: Parameters<Parameters<typeof PenDialog>[0]['onAction']>[0]): void;
  onClosePen(): void;
  boardOpen: boolean;
  onCloseBoard(): void;
  beaconOpen: boolean;
  onCloseBeacon(): void;
  journalOpen: boolean;
  onCloseJournal(): void;
  onToggleBook(): void;
  onFeedLira(item: string): void;
  factionOpen: boolean;
  onToggleFaction(): void;
  onFaction: { join(id: string): void; leave(): void; buy(item: string): void; claim(quest: string): void; learn(skill: string): void };
  /** Full-screen story scene (a dialogue id) and the investigation book / puzzle panels. */
  scene: string | null;
  onCloseScene(): void;
  bookOpen: boolean;
  onCloseBook(): void;
  puzzle: string | null;
  onOpenPuzzle(id: string): void;
  onTryPuzzle(id: string, answer: number[]): boolean;
  onClosePuzzle(): void;
}

interface Props {
  api: VillageApi;
  selectedSeed: string | null;
  onSelectSeed(id: string): void;
  hint: { tile: Vec2; x: number; y: number; keyboard?: boolean; monster?: { id?: string; kind?: 'chest'; name: string; hp: number; maxHp: number } } | null;
  onEquip(item: string): void;
  onUnequip(slot: GearSlot): void;
  onStorySeen(): void;
  onEnhance(item: string): void;
  onDismantle(item: string): void;
  onLearnSkill(skill: string): void;
  onSetHotbar(slot: number, skill: string | null): void;
  skillsRef: { current: Pick<GameFx, 'skillStatus' | 'useSkill' | 'dodge'> | null };
  onBuy(crop: string, qty: number): void;
  onSell(key: string, qty: number): void;
  landPlot: string | null;
  onLand(kind: 'rent' | 'buyLand' | 'payRent'): void;
  onCloseLand(): void;
  world: World;
  workshop: string | null;
  onQueue(recipe: string, qty: number): void;
  onCollect(): void;
  onUpgradeStation?(): void;
  onUpgradeTool?(tool: string): void;
  onCancelJob?(index: number): void;
  onCloseWorkshop(): void;
  onEat(key: string): void;
  social: SocialProps;
  showStatus: boolean;
  onToggleStatus(): void;
  showGoals: boolean;
  showMap: boolean;
  onToggleGoals(): void;
  bagOpen: boolean;
  onToggleBag(): void;
  sheetOpen: boolean;
  codexOpen: boolean;
  mapOpen: boolean;
  onToggleFullMap(): void;
  buildOpen: boolean;
  placing: string | null;
  /** Whether it fits where its ghost is drawn (from the canvas; null = no ghost yet). */
  placeCheck: { ok: boolean; reason: string } | null;
  onToggleBuild(): void;
  onStartPlacing(what: string | null): void;
  /** Turns what is being placed a quarter (R). */
  onTurnPlacing(): void;
  /** `confirmed`: the caller already asked (the workshop dialog has its own confirm). */
  onDemolish(what: string, id?: string, confirmed?: boolean): void;
  onToggleCodex(): void;
  onToggleSheet(): void;
  /** Turn the camera a quarter turn (-1 left, 1 right). */
  onRotate?(dir: 1 | -1): void;
  /** Fishing in progress: waiting for a bite, or a fish is on. */
  fishPhase: 'wait' | 'bite' | null;
  /** Status panel offset (moves down when the update pill is shown). */
  statusTop?: number;
  /** Test speed-up label for the clock bar, or undefined. */
  tuned?: string;
  /** Save / menu cluster: shown under the minimap. */
  topRight?: ReactNode;
  /** The auto-farm machine whose dialog is open (structure id). */
  machine: string | null;
  onMachine(a: AutoFarmAction): void;
  onCloseMachine(): void;
}

/**
 * Everything on screen that changes with the village clock. It subscribes to
 * the village store itself, so the per-second tick re-renders only this layer,
 * not the whole game screen.
 */
export function FarmLayer({ api, selectedSeed, onSelectSeed, hint, onBuy, onSell, landPlot, onLand, onCloseLand, world, workshop, onQueue, onCollect, onUpgradeStation, onUpgradeTool, onCancelJob, onCloseWorkshop, onEat, social, onEquip, onUnequip, onStorySeen, onEnhance, onDismantle, onLearnSkill, onSetHotbar, skillsRef, showStatus, onToggleStatus, showGoals, showMap, onToggleGoals, bagOpen, onToggleBag, sheetOpen, onToggleSheet, codexOpen, onToggleCodex, mapOpen, onToggleFullMap, buildOpen, placing, placeCheck, onToggleBuild, onStartPlacing, onTurnPlacing, onDemolish, fishPhase, tuned, topRight, machine, onMachine, onCloseMachine }: Props) {
  const v = useVillageState(api);
  const vw = useViewportWidth();
  const compact = vw < 1240;
  if (!v) return null;
  const at = (p: { x: number; y: number }) => !!hint && hint.tile.x === p.x && hint.tile.y === p.y;
  const npc = hint ? world.npcs.find((n) => !n.hidden && Math.hypot(n.x - hint.tile.x, n.y - hint.tile.y) < 0.8) : undefined;
  const res = npc ? CONTENT.residentById.get(npc.id) : undefined;
  const pond = hint ? pondAt(world, hint.tile.x, hint.tile.y) : undefined;
  const pondNode = pond ? nodeAt(v.nodes, pond.id, CONTENT) : undefined;
  const pondHint = (): Hint => {
    if (fishPhase === 'bite') return { act: 'Kéo cần!', info: 'cá đang cắn câu' };
    if (fishPhase === 'wait') return { info: 'Đang chờ cá cắn câu… nhấn khi phao hiện "!" (đi chỗ khác để thu cần)' };
    const rod = v.autoFish?.pond === pond?.id ? ` · giỏ ${Object.values(v.autoFish!.basket).reduce((a, n) => a + n, 0)}/${CONTENT.fishing.auto.basket}` : '';
    return { act: 'Ao cá', info: `${pondNode && pondNode.stock > 0 ? `còn ${pondNode.stock} con` : 'vắng cá'} · câu tay hoặc giăng lưới${rod}` };
  };
  const machineAt = hint ? v.structures.find((s) => s.kind === 'harvester' && s.x === hint.tile.x && s.y === hint.tile.y) : undefined;
  const penProp = hint ? world.props.find((p) => (p.kind === 'coop' || p.kind === 'barn') && hint.tile.x >= p.x && hint.tile.x < p.x + p.w && hint.tile.y >= p.y && hint.tile.y < p.y + p.h) : undefined;
  const penHint = (): Hint => {
    const def = CONTENT.penById.get(penProp!.id!)!;
    const pen = v.pens[def.id];
    if (!pen?.built) return { act: `Xây ${def.name}`, info: 'cần hàng rào, ván, vàng' };
    const day = dayIndexOf(v.gameMs, CONTENT.rules);
    const hungry = pen.animals.filter((a) => a.fedDay !== day).length;
    const waiting = pen.animals.reduce((a, x) => a + x.waiting, 0);
    return { act: `Mở ${def.name}`, info: `${pen.animals.length}/${def.capacity} con${hungry ? ` · ${hungry} đói` : ''}${waiting ? ` · ${waiting} sản phẩm` : ''}` };
  };
  const onWell = !!hint && (v.structures.some((s) => s.x === hint.tile.x && s.y === hint.tile.y && !!CONTENT.building.buildables[s.kind]?.waterRadius)
    || world.props.some((p) => p.kind === 'well' && !p.hidden && hint.tile.x >= p.x && hint.tile.x < p.x + p.w && hint.tile.y >= p.y && hint.tile.y < p.y + p.h));
  const gate = hint && !hint.monster ? gateAt(world, hint.tile.x, hint.tile.y) : undefined;
  const text: Hint | null = !hint
    ? null
    : hint.monster
      ? hint.monster.kind === 'chest'
        ? { act: `Mở ${hint.monster.name}`, info: `đứng sát rương · có vàng và vật phẩm ngẫu nhiên` }
        : { act: `Đánh ${hint.monster.name}`, info: hint.keyboard ? `${hint.monster.hp}/${hint.monster.maxHp} máu` : `${hint.monster.hp}/${hint.monster.maxHp} máu · rơi: ${dropText(hint.monster.id)} · lùi khi nó loé đỏ` }
      : gate && v.beacon.stage < gate.stage
        ? { info: `🔒 ${gate.label}` }
        : hint.tile.x === 35 && hint.tile.y === 5
          ? { info: 'Trại cũ của người đến trước' }
          : machineAt
      ? { act: 'Mở Máy trồng gặt', info: v.autoFarm?.[machineAt.id]?.on ? 'đang chạy' : 'đang tắt · nạp hạt giống rồi bật' }
      : penProp
      ? penHint()
      : pond
      ? pondHint()
      : res
      ? { act: `Nói chuyện với ${res.name}`, info: res.job }
      : onWell
      ? { act: 'Múc nước ở giếng', info: 'đổ đầy bình tưới' }
      : at(world.beacon)
        ? { act: 'Xem ngọn đèn cổ', info: 'nét khắc dưới nền đá' }
        : at(world.board)
          ? { act: 'Xem bảng tin', info: `${CONTENT.residents.filter((r) => v.npcs[r.id]?.request).length} việc nhờ hôm nay` }
          : (hoverHint(v, hint.tile.x, hint.tile.y, selectedSeed, world.nodes.filter((n) => n.type !== 'pond'), world.stations) ?? (hint.keyboard ? { act: 'Đi tới đây' } : null));
  return (
    <>
      <VitalsPanel v={v} name={social.playerName} compact={compact} onOpen={onToggleSheet} />
      <ClockBar v={v} tuned={tuned} compact={compact} />
      <ItemCardLayer v={v} />
      <SkillBarLive v={v} skillsRef={skillsRef} />
      {/* The goal chip and the status panel stack, so a chip that opens pushes the panel down instead of covering it. Each can be dragged. */}
      <div style={{ position: 'absolute', left: 12, top: vw < 720 ? 154 : 112, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start', pointerEvents: 'none' }}>
        {/* Switches for the two panels below, right where they appear. */}
        <div style={{ display: 'flex', gap: 6, width: PLAYER_CARD_W, pointerEvents: 'auto' }} data-hud="panels">
          <PanelToggle icon="target" label="Mục tiêu" k="G" on={showGoals} onClick={onToggleGoals} title={showGoals ? 'Ẩn mục tiêu (G)' : 'Hiện mục tiêu (G)'} />
          <PanelToggle icon="chart" label="Tình hình" k="I" on={showStatus} dot={!showStatus && hasStatusAlerts(v)} onClick={onToggleStatus} title={showStatus ? 'Ẩn bảng Tình hình (I)' : 'Hiện bảng Tình hình (I)'} />
        </div>
        {showGoals && <PlayerPanel v={v} world={world} poll={skillsRef as never} />}
        {/* Scrolls rather than reach down into the skill bar. */}
        {showStatus && (
          <div style={{ maxHeight: 'max(120px, calc(100vh - 380px))', overflowY: 'auto', pointerEvents: 'auto' }}>
            <StatusPanel v={v} compact={compact} />
          </div>
        )}
      </div>
      <SeedBar v={v} selected={selectedSeed} onSelect={onSelectSeed} onEat={onEat} onEquip={onEquip} open={bagOpen} onClose={onToggleBag} />
      {/* While placing, E puts the thing down: an action prompt here would say otherwise. */}
      {hint && text && !placing && <HoverHint hint={text} x={hint.x} y={hint.y} keyboard={!!hint.keyboard} />}
      {machine && <AutoFarmDialog v={v} id={machine} onAct={onMachine} onClose={onCloseMachine} />}
      {landPlot && <LandDialog v={v} plotId={landPlot} onAction={onLand} onClose={onCloseLand} />}
      {workshop && (
        <WorkshopDialog
          v={v}
          station={workshop}
          onQueue={onQueue}
          onCollect={onCollect}
          onUpgrade={onUpgradeStation}
          onCancel={onCancelJob}
          onClose={onCloseWorkshop}
          onDemolish={(() => {
            // The building behind this workshop: one the player built, or one that stood from the start.
            const built = v.structures.find((s) => s.kind === workshop);
            const start = world.props.find((p) => p.id === workshop && CONTENT.building.defaults?.[p.kind] && !(v.removedProps ?? []).includes(`${p.kind}@${p.x},${p.y}`));
            if (built) return () => (onDemolish(built.kind, built.id, true), onCloseWorkshop());
            if (start) return () => (onDemolish(start.kind, `prop:${start.kind}@${start.x},${start.y}`, true), onCloseWorkshop());
            return undefined;
          })()}
        />
      )}
      {social.npc && (
        <NpcDialog
          v={v}
          npc={social.npc.id}
          line={social.npc.line}
          onGift={(key) => social.onGift(social.npc!.id, key)}
          onDeliver={() => social.onDeliver(social.npc!.id)}
          onChoose={social.onChoose}
          onTurnIn={() => social.onTurnIn(social.npc!.id)}
          onBuy={social.onBuyItem}
          onBuySeed={onBuy}
          onSell={onSell}
          onBarter={social.onBarter}
          onLearnSkill={(skill) => onLearnSkill(skill)}
          onEnhance={onEnhance}
          onUpgradeTool={onUpgradeTool}
          onFeedLira={social.onFeedLira}
          onClose={social.onCloseNpc}
        />
      )}
      {social.boardOpen && <BoardDialog v={v} onDeliver={social.onDeliver} onClaim={social.onClaimTask} onTrade={social.onOpenTrade} onClose={social.onCloseBoard} />}
      {/* Bottom right: only the things that open a window, one at a time. The two beside the game come first. */}
      <div style={{ position: 'absolute', right: 12, bottom: 12, display: 'flex', gap: 4, zIndex: 8 }} data-hud="toolbar">
        <ToolButton icon="bag" label="Túi" k="B" on={bagOpen} onClick={onToggleBag} title={bagOpen ? 'Đóng túi đồ (B)' : 'Mở túi đồ (B)'} />
        <ToolButton icon="hammer" label="Xây" k="K" on={buildOpen || !!placing} onClick={onToggleBuild} title={buildOpen ? 'Đóng Xây dựng (K)' : 'Xây dựng (K)'} />
        <span aria-hidden style={{ width: 2, margin: '8px 3px', borderRadius: 1, background: '#8f867655' }} />
        <ToolButton icon="book" label="Sổ tay" k="N" on={codexOpen} onClick={onToggleCodex} title={codexOpen ? 'Đóng Sổ tay (N)' : 'Sổ tay vật phẩm, quái vật (N)'} />
        <ToolButton icon="flag" label="Phe" k="Y" on={social.factionOpen} onClick={social.onToggleFaction} title="Phe phái (Y)" />
        <ToolButton icon="search" label="Điều tra" k="O" on={social.bookOpen} onClick={social.onToggleBook} title="Sổ điều tra (O)" />
      </div>
      {buildOpen && <BuildDrawer v={v} starting={world.props.filter((p) => CONTENT.building.defaults?.[p.kind] && !(v.removedProps ?? []).includes(`${p.kind}@${p.x},${p.y}`)).map((p) => ({ id: `prop:${p.kind}@${p.x},${p.y}`, what: p.kind, label: CONTENT.building.defaults![p.kind].name, extra: `(${p.x}, ${p.y})` }))} placing={placing} onSelect={onStartPlacing} onDemolish={onDemolish} onTurn={onTurnPlacing} onClose={onToggleBuild} />}
      {placing && <PlacingBanner what={placing} reason={placeCheck} />}
      {showMap && <MiniMap v={v} world={world} poll={skillsRef as never}>{topRight}</MiniMap>}
      {mapOpen && <FullMap v={v} world={world} poll={skillsRef as never} onClose={onToggleFullMap} />}
      {codexOpen && <CodexDialog v={v} onClose={onToggleCodex} />}
      {sheetOpen && <CharacterSheet v={v} name={social.playerName} onClose={onToggleSheet} onEquip={onEquip} onUnequip={onUnequip} onSetHotbar={onSetHotbar} onEnhance={onEnhance} onDismantle={onDismantle} onSell={onSell} />}
      {v.story.unseen && <ChapterDialog v={v} onClose={onStorySeen} />}
      {social.pen && <PenDialog v={v} pen={social.pen} onAction={social.onPenAction} onClose={social.onClosePen} />}
      {social.pond && <PondDialog v={v} pond={social.pond} onManual={social.onPondManual} onAuto={social.onPondAuto} onFill={social.onFillPond} onClose={social.onClosePond} />}
      {social.tradeOpen && <TradeDialog v={v} trading={social.trading} onClose={social.onCloseTrade} />}
      {social.beaconOpen && <BeaconDialog v={v} onPuzzle={social.onOpenPuzzle} onClose={social.onCloseBeacon} />}
      {social.factionOpen && <FactionDialog v={v} actions={social.onFaction} onClose={social.onToggleFaction} />}
      {social.bookOpen && <InvestigationBook v={v} onClose={social.onCloseBook} />}
      {social.puzzle && <PuzzleDialog v={v} puzzle={social.puzzle} onTry={(a) => social.onTryPuzzle(social.puzzle!, a)} onClose={social.onClosePuzzle} />}
      {social.scene && <StoryScene key={social.scene} v={v} dialogue={social.scene} onChoose={social.onChoose} onClose={social.onCloseScene} />}
      {social.journalOpen && <JournalDialog v={v} onClose={social.onCloseJournal} />}
    </>
  );
}

/** Shows or hides a panel of the HUD: a slim chip with its key, lit while the panel is up. */
function PanelToggle({ icon, label, k, on, onClick, title, dot }: { icon: IconName; label: string; k: string; on: boolean; onClick(): void; title: string; dot?: boolean }) {
  return (
    <button type="button" onClick={onClick} title={title} aria-pressed={on} style={{ ...chip, flex: 1, minWidth: 0, height: 30, display: 'flex', alignItems: 'center', gap: 6, padding: '0 8px', fontFamily: 'inherit', fontSize: 12, cursor: 'pointer', color: on ? '#ffd166' : '#bfb6a3', background: on ? ON_FILL : chip.background }}>
      <Icon name={icon} size={15} color={on ? '#ffd166' : '#e8e2d4'} />
      <span style={{ marginRight: 'auto', whiteSpace: 'nowrap' }}>{label}</span>
      {dot && <span title="Có việc đang chờ" style={{ width: 8, height: 8, borderRadius: 4, background: '#ff5249' }} />}
      <span aria-hidden style={{ fontFamily: 'monospace', fontSize: 10, color: '#8f8676' }}>{k}</span>
    </button>
  );
}

function ToolButton({ icon, label, k, on, onClick, title, dot }: { icon: IconName; label: string; k: string; on: boolean; onClick(): void; title: string; dot?: boolean }) {
  // A narrow window keeps the icon and the key, and drops the word under it.
  const narrow = useViewportWidth() < 720;
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={on}
      style={{ ...chip, position: 'relative', width: narrow ? 40 : 56, height: narrow ? 42 : 52, display: 'grid', placeItems: 'center', alignContent: 'center', gap: 3, fontFamily: 'inherit', cursor: 'pointer', padding: 0, background: on ? ON_FILL : chip.background }}
    >
      <Icon name={icon} size={22} color={on ? '#ffd166' : '#e8e2d4'} />
      {!narrow && <span style={{ fontSize: 9.5, lineHeight: 1, color: on ? '#ffd166' : '#bfb6a3', whiteSpace: 'nowrap' }}>{label}</span>}
      {dot && <span title="Có việc đang chờ" style={{ position: 'absolute', right: 3, top: 3, width: 8, height: 8, borderRadius: 4, background: '#ff5249' }} />}
      <span style={{ position: 'absolute', left: 3, top: 2, fontFamily: 'monospace', fontSize: 9, lineHeight: 1, color: '#8f8676' }}>{k}</span>
    </button>
  );
}

/** Polls the canvas for cooldowns a few times a second (they change every frame; React need not). Notes when a cooldown ends, for the "ready" flash. */
function SkillBarLive({ v, skillsRef }: { v: VillageState; skillsRef: Props['skillsRef'] }) {
  const [status, setStatus] = useState<SkillStatus | null>(null);
  const readyAt = useRef<Record<string, number>>({});
  const prev = useRef<Record<string, number>>({});
  useEffect(() => {
    const id = setInterval(() => {
      const st = skillsRef.current?.skillStatus() ?? null;
      if (st) {
        const cds = { ...st.cd, dodge: st.dodgeCd };
        for (const [k, left] of Object.entries(cds)) if ((prev.current[k] ?? 0) > 0 && left <= 0) readyAt.current[k] = performance.now();
        prev.current = cds;
      }
      setStatus(st);
    }, 66);
    return () => clearInterval(id);
  }, [skillsRef]);
  return <SkillBar v={v} status={status} readyAt={readyAt.current} onUse={(id) => skillsRef.current?.useSkill(id)} onDodge={() => skillsRef.current?.dodge()} />;
}

/** "Nhựa chất nhờn 80% · Thảo dược 20%" for a monster's drop table. */
function dropText(id: string | undefined): string {
  const m = id ? CONTENT.combat.monsters[id] : undefined;
  if (!m) return '';
  return m.drops
    .slice()
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k, ch]) => `${CONTENT.goods.get(k)?.name ?? k} ${Math.round(ch * 100)}%`)
    .join(' · ');
}

/** Shown while placing a building: what, and the keys (state on screen, see UI_RULES). */
function PlacingBanner({ what, reason }: { what: string; reason: { ok: boolean; reason: string } | null }) {
  if (what === '__demolish') {
    return (
      <div style={{ position: 'absolute', left: '50%', top: 92, transform: 'translateX(-50%)', width: 'max-content', maxWidth: 'calc(100% - 24px)', flexWrap: 'wrap', justifyContent: 'center', ...panel, padding: '5px 12px', fontSize: 12, display: 'flex', gap: 8, alignItems: 'center', pointerEvents: 'none', zIndex: 5 }}>
        🧹 <b style={{ color: '#ff8a7a' }}>Dỡ nhanh</b> · bấm vào công trình (đỏ) để dỡ, trả lại 50% · <KeyCap>Esc</KeyCap> thôi
      </div>
    );
  }
  const name = CONTENT.penById.get(what)?.name ?? CONTENT.building.buildables[what]?.name ?? what;
  return (
    <div style={{ position: 'absolute', left: '50%', top: 92, transform: 'translateX(-50%)', width: 'max-content', maxWidth: 'calc(100% - 24px)', flexWrap: 'wrap', justifyContent: 'center', ...panel, padding: '5px 12px', fontSize: 12, display: 'flex', gap: 8, alignItems: 'center', pointerEvents: 'none', zIndex: 5 }}>
      🔨 Đặt <b style={{ color: '#ffd166' }}>{name}</b> · {reason ? (reason.ok ? <span style={{ color: '#7bd88f' }}>đặt được</span> : <span style={{ color: '#ff8a7a' }}>{reason.reason}</span>) : 'rê chuột lên đất'} · <KeyCap>E</KeyCap> / click đặt, giữ chuột kéo để đặt liền · <KeyCap>R</KeyCap> xoay · <KeyCap>Esc</KeyCap> thôi
    </div>
  );
}
