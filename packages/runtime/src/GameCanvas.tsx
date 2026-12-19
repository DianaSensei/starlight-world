import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { roundRectPath } from './roundRect';
import { GAME_MONO } from '@starlight/ui/fonts';
import type { Vec2 } from '@starlight/sim/data/model';
import { ACCEL, advancePhase, approachSpeed, arrivalSpeed, DECEL, IDLE_SPEED, MAX_SPEED, settlePhase } from './anim/motion';
import { MonsterField, type Monster, type MonsterEnv } from '@starlight/sim/world/monsters';
import { screenAngle } from './combatFx';
import type { PoseKind } from './renderer';
import { markClean, markLive, resetGuard, startGuard } from './crashGuard';
import { Scene3D } from './world3d/scene';
import { ELEV_PX, setElevation, setViewAngle, setZoom, setViewPivot } from '@starlight/sim/world/iso';
import { isoProjection } from './view';
import { CAMERA_MODE_KEY, cameraMode, cameraModeFrom, mouseSens, setCameraMode } from './camera';
import { phase } from './phaseTimes';
import { easeAngle, headingDir, keysToTile, nextLockTarget, yawLooking } from './thirdPerson';
import { elevationAt, hasHills, slopeAlong } from '@starlight/sim/world/terrain';
import { applyWorldState, canBuildAt, placement } from '@starlight/sim/world/building';
import { footprint as footprintOf } from '@starlight/sim/building';
import { ambientRng } from '@starlight/sim/rng';
import { pickNodeSpot } from '@starlight/sim/world/nodeSpots';
import { sweep } from '@starlight/sim/world/sweep';
import { ChestField, type Chest } from './chests';
import { CONTENT } from '@starlight/content/content';
import { ROOK_EVERY, ROOK_RANGE, ROOK_SHARE, SKILL_TARGET_RANGE, bossAvailable, skillWeaponNeed, weaponKind, damageDealt, damageTaken, effectSum, scaleSkill, skillLevelOf } from '@starlight/sim/combat';
import { ELEMENT, elementOf } from './bossFx';
import { FxQueue, NO_FX, playSkillFx } from './skillFx';
import { WEAPON_HIT, hitFx, monsterHitStyle } from './hitFx';
import { BASIC_ATTACK, SKILL_LOOK } from './skillLook';
import { LEGACY_GFX_KEY, QUALITY_TIER_KEY, nativeScale, liteByDefault, qualityProfile, qualityTierFrom, setLiteMode, setQualityTier } from './quality';
import { convexHull, Renderer, type FrameState, type PlayerView } from './renderer';
import { plotAt } from '@starlight/sim/village';
import { adjacentWalkable, escapeSpot, findPath, movable, nearestOpen, walkable, pushOut, type Npc, type World } from '@starlight/sim/world/world';
import { pickFront, pickHull, onTree, type Hull } from './bodyPick';
import { chooseNpc, neighbourTarget } from './focusRules';
import { BODY_GAP, giveRoom, npcAtTile, stepNpcs } from './npcMotion';

/** Effects the React layer can trigger in the canvas (level-up text, potion heal…). */
/** What the hotbar needs every few frames. */
export interface SkillStatus {
  inWilds: boolean;
  cd: Record<string, number>;
  guard: number;
  rally: number;
  invuln: number;
  /** Parry window and haste (frenzy) seconds left. */
  parry: number;
  haste: number;
  /** Health share (0–1) of the monster a skill would hit now, or null. */
  targetHp: number | null;
  x: number;
  y: number;
  dodgeCd: number;
  combo: number;
  comboLeft: number;
  lastCast: { id: string; at: number };
  fail: { id: string; reason: string; at: number };
  /** Where the wanderer faces (a tile direction), for the map arrow. */
  dir: { x: number; y: number };
  /** Living monsters and the chests lying about, for the maps. */
  mon: { x: number; y: number; boss: boolean }[];
  chests: { x: number; y: number; tier: string }[];
}

export interface GameFx {
  floatText(text: string, color: string, big?: boolean): void;
  /** Keyboard free cursor (Shift + direction): moves one tile in screen direction. */
  moveCursor(dx: number, dy: number): void;
  /** Hides the free cursor; returns whether one was shown. */
  clearCursor(): boolean;
  /** Fishing float on a water tile (null hides it); `bite` shows that a fish is on. */
  setBobber(b: { x: number; y: number; bite: boolean } | null): void;
  /** Uses a combat skill (hotbar key). */
  useSkill(id: string): void;
  /** For the hotbar: where the player is, cooldowns and buffs left (seconds). */
  skillStatus(): SkillStatus;
  /** The roll (X). */
  dodge(): void;
  /** Turns the view a quarter turn (Shift + Q / E): +1 clockwise, −1 the other way. Only with the 3D world. */
  rotateView(dir: 1 | -1): void;
  /** Zoom the camera by a step (positive = closer); 0 resets. 3D only. */
  zoomBy(step: number): void;
  /** Tab in the 3D view: locks onto the monster the camera looks at; pressed again, the next one; with none in range, lets go. */
  lockOn(): void;
  /** Gives the mouse back (a window opened): the pointer is freed, the mouse-look stays switched on for later. */
  /** A window is open (true) or closed (false): while open the mouse is a plain cursor. */
  setUiOpen(open: boolean): void;
  /** The 3D view is loaded and the mouse can be taken. */
  lookReady(): boolean;
  /** Take the mouse for looking round; call it from a click or key press (the browser demands a gesture). */
  engageLook(): void;
  /** Puts the player at a tile (fainting carries you home); monsters calm down. */
  teleport(x: number, y: number): void;
  /** Puts the hero back where the server says it is, after a refused move: no calm, no new route, the fight goes on. */
  correct(x: number, y: number): void;
}

/** What the keyboard target is when it is a monster (for the prompt). */
export interface MonsterHint {
  /** Monster id, or the chest's tier. */
  id?: string;
  kind?: 'chest';
  name: string;
  hp: number;
  maxHp: number;
}

interface Props {
  world: World;
  initialPos: Vec2;
  /** Keys currently held (WASD / arrows), owned by the parent so it controls focus. */
  keysRef: MutableRefObject<Set<string>>;
  /** Countdown labels over crops, workshops and bare nodes. */
  showTimers?: boolean;
  /** Filled in by the canvas while mounted. */
  fxRef?: MutableRefObject<GameFx | null>;
  /** Farm + clock to draw; read every frame, so updates need no re-render. */
  farmRef?: MutableRefObject<FrameState['farm'] | null>;
  /** Other players in a shared world, smoothed; read every frame. Absent offline. */
  othersRef?: MutableRefObject<FrameState['others'] | null>;
  /** Your own name, shown over the hero. */
  playerName?: string;
  /** A plot tile, resource node or workshop was clicked and the player is now next to it. */
  /** A tile was clicked or reached; returns the move to play if something was really done to it. */
  onFarmTile?(tile: Vec2): 'dig' | 'pick' | void;
  /**
   * A timed gather job on a node: `start` returns the job's length (ok false = refused, already explained);
   * the hero works for that long (progress bar, looping work pose) and then `finish` completes it.
   * Walking away, Esc or clicking the node again calls `cancel`, which spends and yields nothing.
   */
  onGather?: { start(node: string): { ok: true; durMs: number } | { ok: false }; finish(node: string): void; cancel(): void };
  /** Whether a tile holds something to interact with besides plot tiles (nodes, workshops). */
  isInteractive?(tile: Vec2): boolean;
  /** The tile under the mouse changed (null = left the canvas). */
  onHoverTile?(tile: Vec2 | null, screen: { x: number; y: number } | null, keyboard?: boolean, monster?: MonsterHint): void;
  /** A monster's swing landed. */
  onHurt?(monster: string, guard: number, mult?: number): void;
  /** A combat skill was triggered: pay for it in the engine; false = refused. */
  onSkill?(skill: string): boolean;
  /** Building: what is being placed (a pen id or buildable id), or null. */
  placing?: string | null;
  /** Whether the thing being placed fits where its ghost is drawn (null = no ghost). Sent when it changes. */
  onPlaceCheck?(check: { ok: boolean; reason: string } | null): void;
  /** E / click while placing: put it with its top-left corner at (x, y). */
  onPlace?(what: string, x: number, y: number): void;
  /** The player saw new map cells (fog of war). */
  onExplore?(cells: number[]): void;
  /** A node that is due back has a new spot. */
  onPlaceNode?(node: string, x: number, y: number): void;
  /** The roll was used: pay for it in the engine; false = refused. */
  onDodge?(): boolean;
  /** A chest was opened (tier). */
  onChest?(tier: string): void;
  /** A monster was defeated by the player. */
  onDefeat?(monster: string): void;
  /** The player reached a named story place. */
  onVisit?(place: string): void;
  /** Called about 5 times a second with the live position while the game runs (for a server to follow along). */
  onPosition?(pos: Vec2): void;
  onMoved(pos: Vec2): void;
  onTalk(npc: Npc): void;
  /** The resident the player is talking to now (their dialog or story scene is open): they wait instead of walking on. */
  talkingTo?: string | null;
}

/** How tall each workshop's model stands (as built in world3d/props.ts), for pointing at it; others count as 1.6. */
const BUILDING_HEIGHT: Partial<Record<string, number>> = { anvil: 0.7, workbench: 0.95, kiln: 1.2, sawmill: 1.3, stove: 1.35, forge: 1.7, mill: 2.2, board: 1.5, beacon: 2.75, well: 1.9, coop: 1.3, barn: 1.9 };
/** How much of its footprint a model really fills, where that is well under all of it (so it does not take clicks from a neighbour). */
const BUILDING_FILL: Partial<Record<string, number>> = { well: 0.65 };

/**
 * The game view: owns the frame loop and the player's live position. React
 * state is only touched on discrete events (stopped moving, picked up loot,
 * talked to someone) so a 60 fps loop never re-renders the React tree.
 */
export function GameCanvas({ world, initialPos, keysRef, showTimers = true, fxRef, farmRef, othersRef, playerName, onPosition, onFarmTile, isInteractive, onHoverTile, onMoved, onTalk, talkingTo, onHurt, onDefeat, onVisit, onSkill, onChest, onPlaceNode, placing, onPlace, onPlaceCheck, onExplore, onDodge, onGather }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const host3dRef = useRef<HTMLDivElement>(null);
  /** null: the 3D world is up. '': loading. Anything else: why it is not running. */
  const [cover, setCover] = useState<string | null>('');
  const retryRef = useRef<() => void>(() => {});
  // Latest props for the loop without restarting it.
  const live = useRef({ onGather, onPosition, onMoved, onTalk, talkingTo, showTimers, onFarmTile, onHoverTile, isInteractive, onHurt, onDefeat, onVisit, onSkill, onChest, onPlaceNode, placing, onPlace, onPlaceCheck, onExplore, onDodge });
  live.current = { onGather, onPosition, onMoved, onTalk, talkingTo, showTimers, onFarmTile, onHoverTile, isInteractive, onHurt, onDefeat, onVisit, onSkill, onChest, onPlaceNode, placing, onPlace, onPlaceCheck, onExplore, onDodge };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const field = new MonsterField(world, CONTENT.combat.monsters, CONTENT.combat.zones, ambientRng);
    let lastCell = { c: -1, r: -1 };
    let lastExploreAt = 0;
    const asked = new Set<number>();
    const chests = new ChestField(world, CONTENT.combat.chests);
    let focusMonster: Monster | null = null;
    let focusChest: Chest | null = null;
    /** Where the placement ghost sits: the free cursor, else the mouse, else the tile in front. */
    const ghostTile = (): Vec2 | null => cursor ?? (kbMode ? aim : hover);
    /** Place at a given tile (drag-painting paths, fences, flowers, ponds…). */
    const placeAtTile = (t: Vec2): void => {
      const what = live.current.placing;
      if (what && farmRef?.current) live.current.onPlace?.(what, t.x, t.y);
    };
    let painting: { last: Vec2; moved: boolean } | null = null;
    /** The verdict last sent with onPlaceCheck, as 'ok|reason'. */
    let shownCheck = '';
    const reportCheck = (check: { ok: boolean; reason: string } | null): void => {
      const key = check ? `${check.ok}|${check.reason}` : '';
      if (key !== shownCheck) (shownCheck = key), live.current.onPlaceCheck?.(check);
    };
    const tryPlace = (): boolean => {
      const what = live.current.placing;
      const farm = farmRef?.current;
      const t = ghostTile();
      if (!what || !farm || !t) return false;
      live.current.onPlace?.(what, t.x, t.y);
      return true;
    };
    const openChest = (c: Chest) => {
      chests.remove(c);
      renderer.floatText(CONTENT.combat.chests.tiers[c.tier]?.name ?? 'Rương', '#ffd166', c);
      live.current.onChest?.(c.tier);
    };
    let attackCd = 0;
    let rookCd = 4;
    /** The monster being fought: clicked or struck, it stays the target (walked up to and swung at) until it dies or you do something else. */
    let attackTarget: Monster | null = null;
    /** Seconds until the path to a moving target is worked out again. */
    let chaseT = 0;
    /** A target that gets this far is let go. */
    const LOCK_RANGE = 10;
    const visited = new Set<string>();
    /** Close enough to hit a monster. */
    const BASE_RANGE = 2.1;
    let HIT_RANGE = BASE_RANGE;
    /** A monster this close is chased down when you press attack with nothing in reach. */
    const SEEK_RANGE = 4.6;
    /** A monster chasing you this close means you are in a fight. */
    const ENGAGED_RANGE = 6;
    const engaged = () => field.list.some((m) => m.state !== 'dead' && m.state !== 'idle' && Math.hypot(m.x - player.x, m.y - player.y) < ENGAGED_RANGE);
    // Combat state: skill cooldowns, buffs, the combo chain, the roll, hit-stop (a freeze of a few frames on impact).
    const cd: Record<string, number> = {};
    const buff = { guard: 0, guardReduce: 0, rally: 0, rallyMult: 1, invuln: 0, parry: 0, parryMult: 1.5, haste: 0, hasteMult: 1, slow: 0, burn: 0, burnKind: '', burnTick: 0 };
    const combo = { n: 0, t: 0 };
    let dodgeCd = 0;
    /** The body's current action, for the animation: swing/thrust/spin/smash (attacks), roll, hurt, cast. */
    const pose = { kind: 'none' as PoseKind, t: 0, dur: 0.2, ang: 0, flip: 1 as 1 | -1, tool: undefined as string | undefined, skill: undefined as string | undefined };
    /** Things the skills schedule for a moment later (the flurry of a combo, a rain of arrows). */
    const fxQueue = new FxQueue();
    const setPose = (kind: PoseKind, dur: number, ang = 0, flip: 1 | -1 = 1) => {
      pose.kind = kind;
      pose.t = 0;
      pose.dur = dur;
      pose.ang = ang;
      pose.flip = flip;
      pose.tool = undefined;
      pose.skill = undefined;
    };
    const weaponType = () => {
      const k = farmRef?.current?.village.combat.equip.weapon;
      return (k && CONTENT.goods.get(k)?.gear?.type) || 'fist';
    };
    let hitStop = 0;
    /** Dev builds: game time runs at this share of real time (for screenshots of short effects). */
    let devSlow = 1;
    let lastCast = { id: '', at: 0 };
    let fail = { id: '', reason: '', at: 0 };
    /** A burst of velocity (tiles/s) that fades: lunges, rolls, dashes and knockback. */
    const imp = { x: 0, y: 0 };
    const impulse = (dx: number, dy: number, distance: number) => {
      const l = Math.hypot(dx, dy) || 1;
      const v0 = distance * 10; // it decays at e^(-10 t): total distance = v0 / 10
      imp.x = (dx / l) * v0;
      imp.y = (dy / l) * v0;
    };
    const failWith = (id: string, reason: string) => {
      const now = performance.now();
      // The slot shakes every time; the floating text only once in a while (it would pile up).
      if (reason !== fail.reason || now - fail.at > 900) renderer.floatText(reason, '#ff9f8a', player);
      fail = { id, reason, at: now };
    };
    /**
     * Screen-aligned key steps (up is (-1,-1), right is (+1,-1)) turned into a tile direction for the view in use. The iso view turns by
     * its own angle; the 3D camera by its yaw, so W walks the way the camera looks, S the way it came from, A and D to its sides.
     */
    const unrotateKeys = (a: number, b: number): Vec2 => {
      const f = cameraMode() === '3d' ? renderer.scene3d?.cameraForward() : null;
      if (!f) return isoProjection.unrotateDelta(a, b);
      return keysToTile(f, a, b);
    };
    /** The direction the player is heading or facing, as a tile vector. */
    const heading = (): Vec2 => {
      const keys = keysRef.current;
      let kx = 0;
      let ky = 0;
      if (keys.has('w') || keys.has('arrowup')) (kx -= 1), (ky -= 1);
      if (keys.has('s') || keys.has('arrowdown')) (kx += 1), (ky += 1);
      if (keys.has('a') || keys.has('arrowleft')) (kx -= 1), (ky += 1);
      if (keys.has('d') || keys.has('arrowright')) (kx += 1), (ky -= 1);
      ({ x: kx, y: ky } = unrotateKeys(kx, ky));
      if (kx || ky) return { x: kx, y: ky };
      return { x: dir.x || 1, y: dir.y || 1 };
    };
    const COLORS = { gold: '#ffe9a3', orange: '#ffb347', blue: '#8fd3ff', white: '#ffffff', red: '#ff6b5b', green: '#7bd88f' };
    /** A monster died: only zone monsters give rewards (summoned ones are just gone). */
    const defeated = (m: Monster) => {
      if (!m.owner) live.current.onDefeat?.(m.kind);
    };
    /** What the monsters ask of the game: damage to the player, effects, deaths. */
    const monsterEnv: MonsterEnv = {
      get night() {
        return renderer.night > 0.5;
      },
      bossAvailable: (k) => {
        const v = farmRef?.current?.village;
        return !!v && bossAvailable(v, k, CONTENT);
      },
      onBurnKill: (m) => defeated(m),
      onEvent: (kind, m, atk, at) => {
        const fx = renderer.cfx;
        const big = !!CONTENT.combat.monsters[m.kind].boss;
        const el = elementOf(atk);
        const col = el?.hex ?? '#ff8a5b';
        if (kind === 'fire') fx.pop(m, el?.hex ?? '#c9a8ff', 0.8);
        else if (kind === 'slam') {
          const r = (atk?.radius ?? 1.5) + 0.2;
          fx.ring(m, r, col, 0.45);
          fx.shock(m, r + 0.8, col, big ? 0.85 : 0.65);
          fx.burst(m, el?.glow ?? '#c9b18a', big ? 14 : 8, 110, 40, 0.5, 2.4);
          fx.kick(big ? 6 : 3);
        } else if (kind === 'swing') fx.pop(m, el?.glow ?? '#ffd0c0', 0.7);
        else if (kind === 'leap' || kind === 'dash') fx.burst(m, el?.glow ?? '#d8d2c0', 6, 60, 30, 0.35, 2);
        else if (kind === 'blast') {
          // A marker bursts: a flash and a ring on the spot, grit or sparks thrown up, a light shake for the big ones.
          const p = at ?? m;
          fx.pop(p, el?.glow ?? '#fff', 1.3);
          fx.ring(p, (atk?.radius ?? 1.4) + 0.3, col, 0.4);
          fx.burst(p, col, 9, 90, 70, 0.5, 2.4);
          if (atk?.fx === 'rock') fx.burst(p, '#8a7a66', 6, 60, 90, 0.6, 3);
          fx.kick(2.5);
        } else if (kind === 'nova') {
          fx.ring(m, 2.2, col, 0.5);
          fx.burst(m, el?.glow ?? '#fff', 12, 120, 40, 0.5, 2.4);
          fx.kick(5);
        } else if (kind === 'cone') {
          // A breath: a crescent sent out along the aim and a trail of sparks down its length.
          const dx = m.ax - m.x;
          const dy = m.ay - m.y;
          const l = Math.hypot(dx, dy) || 1;
          const reach = atk?.radius ?? 4;
          fx.wave(m, dx, dy, reach, col, 0.4);
          for (let i = 1; i <= 4; i++) fx.burst({ x: m.x + (dx / l) * (reach * i) / 4, y: m.y + (dy / l) * (reach * i) / 4 }, i % 2 ? col : el?.glow ?? '#fff', 7, 80, 30, 0.45, 2.6);
          fx.kick(4);
        } else if (kind === 'roar') {
          if (atk) fx.pop(m, el?.glow ?? '#fff', 1);
          else {
            // A boss notices you: it roars (shake, a ring, a short flash).
            fx.ring(m, 3.2, '#ffd9a0', 0.8);
            fx.kick(7);
            fx.white = Math.max(fx.white, 0.25);
            renderer.floatText('Gầm!', '#ffd9a0', m, true);
          }
        } else if (kind === 'summon') {
          fx.ring(m, 2.2, '#b48cff', 0.6);
          renderer.floatText('Triệu hồi!', '#c9a8ff', m, true);
        } else if (kind === 'enrage') {
          const last = m.stage > 1;
          fx.ring(m, last ? 4.5 : 3, '#ff3b3b', 0.7);
          fx.kick(last ? 10 : 8);
          fx.white = last ? 0.9 : 0.6;
          renderer.floatText(last ? 'Cuồng nộ!' : 'Nổi điên!', '#ff5a4a', m, true);
        } else if (kind === 'stagger') {
          fx.pop(m, '#ffe9a3', 1.1);
          renderer.floatText('Choáng!', '#ffe9a3', m);
        }
      },
      onHit: (m, mult, atk, tick, ranged) => {
        const v = farmRef?.current?.village;
        if (!v) return;
        const fx = renderer.cfx;
        // One beat of damage from standing in a pool: quiet (no shake or freeze), a roll or a parry window still saves you.
        if (tick) {
          if (buff.invuln > 0) return;
          const g = buff.guard > 0 ? buff.guardReduce : 0;
          const dmg = Math.max(1, Math.round(damageTaken(v, m.kind, CONTENT) * mult * (1 - g)));
          renderer.floatText(`-${dmg}`, elementOf(atk)?.hex ?? '#ff6b5b', player);
          fx.burst(player, elementOf(atk)?.hex ?? '#ff6b5b', 4, 50, 40);
          fx.hurt = Math.max(fx.hurt, 0.25);
          if (atk?.status === 'slow') buff.slow = Math.max(buff.slow, 1);
          live.current.onHurt?.(m.kind, g, mult);
          return;
        }
        // A parry turns a blow back on whoever threw it; a bolt or a burst is only blocked, since its thrower may be far away.
        if (buff.parry > 0) {
          buff.parry = 0;
          renderer.floatText(ranged ? 'Đỡ được!' : 'Phản đòn!', '#ffe9a3', player, true);
          fx.ring(player, 1.6, '#ffe9a3', 0.45);
          fx.kick(5);
          hitStop = Math.max(hitStop, 0.09);
          if (!ranged && m.state !== 'dead') {
            m.stun = Math.max(m.stun, 1.5);
            m.state = 'chase';
            m.atk = null;
            strike(m, buff.parryMult, '#ffe9a3', { heavy: true, force: 7 });
          }
          return;
        }
        // Rolling through a blow: no damage, and a short reward for the timing.
        if (buff.invuln > 0) {
          renderer.floatText('Né hoàn hảo!', '#9fd3f0', player, true);
          fx.pop(player, '#9fd3f0', 1.1);
          if (buff.rally < 2.5) (buff.rally = 2.5), (buff.rallyMult = Math.max(buff.rallyMult, 1.3));
          hitStop = Math.max(hitStop, 0.05);
          return;
        }
        if (Math.random() < effectSum(v, 'dodge', CONTENT)) return renderer.floatText('Né!', '#9fd3f0', player);
        const thorns = effectSum(v, 'thorns', CONTENT);
        // Thorns prick only a body that touched you, not the caster of a bolt or a burst.
        if (thorns && !ranged && m.state !== 'dead' && field.hit(m, thorns, player, 3, { env: monsterEnv })) defeated(m);
        else if (thorns && !ranged) renderer.floatText(`Phản ${thorns}`, '#ffb347', m);
        const g = buff.guard > 0 ? buff.guardReduce : 0;
        const dmg = Math.max(1, Math.round(damageTaken(v, m.kind, CONTENT) * mult * (1 - g)));
        // Feedback: a heavier flash and shake for a harder blow (the hero is never shoved); the shield shows what it absorbed.
        const boss = CONTENT.combat.monsters[m.kind].boss;
        renderer.floatText(g > 0 ? `Chặn −${dmg}` : `-${dmg}`, g > 0 ? '#9fd3f0' : '#ff6b5b', player, true);
        fx.hurt = Math.max(fx.hurt, g > 0 ? 0.35 : 1);
        fx.kick((g > 0 ? 1.5 : boss ? 5 : 2.5) * Math.min(1.6, mult));
        fx.burst(player, g > 0 ? '#bfe6ff' : '#ff6b5b', 10, 90, 50);
        hitStop = Math.max(hitStop, boss ? 0.09 : 0.06);
        // A blow mid-swing does not cut the swing off (in a melee the attack would never be seen); only a crushing one does.
        const acting = pose.kind !== 'none' && pose.kind !== 'hurt';
        if (!acting || (!g && mult >= 1.5)) {
          setPose('hurt', 0.3, screenAngle(m.x - player.x, m.y - player.y));
          pose.skill = g > 0 ? '_block' : mult >= 1.5 || boss ? '_heavy' : undefined; // picks the hit clip: block, stagger or flinch
        }
        // The blow shows on the hero: the attacker's claws, slam or element, a ring on the ground.
        hitFx(fx, player, m, { style: monsterHitStyle(atk?.type ?? m.atk?.type), color: g > 0 ? '#bfe6ff' : elementOf(atk)?.hex ?? '#ff6b5b', big: boss || mult >= 1.5 });
        fx.ring(player, g > 0 ? 1.1 : 1.4, g > 0 ? '#9fd3f0' : '#ff4d3b', 0.3, 0.2, false);
        live.current.onHurt?.(m.kind, g, mult);
        // What the attack leaves on you: a burn that keeps biting, or a chill that slows your steps.
        if (atk?.status === 'burn') {
          buff.burn = Math.max(buff.burn, atk.statusSec ?? 3);
          buff.burnKind = m.kind;
          if (buff.burnTick <= 0) buff.burnTick = 1;
          renderer.floatText('Cháy!', ELEMENT.fire.hex, player);
        } else if (atk?.status === 'slow') {
          buff.slow = Math.max(buff.slow, atk.statusSec ?? 2);
          renderer.floatText(atk.fx === 'poison' ? 'Dính nhầy!' : 'Chậm!', elementOf(atk)?.hex ?? '#7fd0ff', player);
        }
      },
    };
    let lastStruck: Monster | null = null;
    /** With the mouse, the marked target: the one you are walking up to, the one under the pointer, else the last one you hit. */
    const mouseTarget = (): Monster | null => {
      const near = lastStruck && lastStruck.state !== 'dead' && Math.hypot(lastStruck.x - player.x, lastStruck.y - player.y) < 4 ? lastStruck : null;
      return attackTarget ?? (hover ? field.at(hover) : null) ?? near;
    };
    /** One blow lands: damage, impact effects, shake and a hit-stop scaled to how hard it was. */
    const strike = (m: Monster, mult: number, color = COLORS.white, opts: { force?: number; heavy?: boolean; bleed?: boolean } = {}) => {
      const v = farmRef?.current?.village;
      if (!v || m.state === 'dead') return;
      const mdef = CONTENT.combat.monsters[m.kind];
      // Accuracy offsets the monster's evade.
      if (Math.random() < Math.max(0, (mdef.evade ?? 0) - effectSum(v, 'accuracy', CONTENT))) {
        renderer.floatText('Trượt!', '#c9d3dd', m);
        renderer.cfx.pop(m, '#c9d3dd', 0.6);
        return;
      }
      const crit = Math.random() < effectSum(v, 'crit', CONTENT);
      const critMult = 2 + effectSum(v, 'critDmg', CONTENT);
      const dmg = Math.max(1, Math.round(damageDealt(v, m.kind, CONTENT) * mult * (buff.rally > 0 ? buff.rallyMult : 1) * (crit ? critMult : 1)));
      const bleedChance = effectSum(v, 'bleed', CONTENT);
      const bleeding = !!opts.bleed || (!!bleedChance && Math.random() < bleedChance);
      lastStruck = m;
      const killed = field.hit(m, dmg, player, (opts.force ?? 4.5 + mult * 1.5) * (1 + effectSum(v, 'knock', CONTENT)), { bleed: bleeding ? Math.max(1, Math.round(dmg * 0.25)) : 0, env: monsterEnv });
      if (bleeding && !killed) renderer.floatText('Chảy máu', '#ff4d4d', m);
      const big = crit || opts.heavy || dmg >= 20;
      renderer.floatText(crit ? `Chí mạng! ${dmg}` : String(dmg), killed ? '#ffd166' : crit ? '#ff9f43' : color, m, big);
      const fx = renderer.cfx;
      fx.burst(m, crit ? COLORS.orange : color, crit || opts.heavy ? 12 : 6, 100 + mult * 20, 50);
      fx.pop(m, crit ? COLORS.orange : COLORS.gold, crit || opts.heavy ? 1.3 : 0.9);
      // The mark of the weapon in hand where the blow lands (a boss shrugs off the shove but flashes bigger).
      hitFx(fx, m, player, { style: WEAPON_HIT[weaponType()] ?? 'slash', color: crit ? COLORS.orange : color, big: crit || opts.heavy || !!mdef.boss });
      fx.kick(0.8 + (crit ? 1 : 0) + (opts.heavy ? 1 : 0) + (killed ? 1.5 : 0));
      hitStop = Math.max(hitStop, 0.035 + (crit ? 0.03 : 0) + (opts.heavy ? 0.03 : 0) + (killed ? 0.05 : 0));
      if (killed && CONTENT.combat.monsters[m.kind].boss) fx.white = 0.6;
      const burn = effectSum(v, 'burn', CONTENT);
      if (burn && !killed) (m.burn = burn), (m.burnT = 4);
      if (killed) {
        fx.ring(m, 1.6, COLORS.gold, 0.45);
        fx.burst(m, COLORS.gold, 16, 140, 90, 0.7, 2.6);
        defeated(m);
      }
    };
    /** An attack pressed during the cooldown fires the moment it ends (input buffer). */
    let buffered = 0;
    const attack = (m: Monster) => {
      if (m.state === 'dead') return;
      if (attackCd > 0) {
        if (attackCd < 0.2) buffered = 0.25; // pressed just before ready: keep it
        return;
      }
      {
        const v0 = farmRef?.current?.village;
        attackCd = CONTENT.combat.attackCooldown / Math.max(0.4, 1 + (v0 ? effectSum(v0, 'speed', CONTENT) : 0) + (buff.haste > 0 ? buff.hasteMult - 1 : 0));
      }
      // Combo: swings in quick succession chain; the last one hits harder and shakes the screen.
      const cfg = CONTENT.combat.combo;
      combo.n = combo.t > 0 ? Math.min(cfg.hits, combo.n + 1) : 1;
      combo.t = cfg.window;
      const last = combo.n === cfg.hits;
      const mult = cfg.mult[combo.n - 1];
      const lx = m.x - player.x;
      const ly = m.y - player.y;
      face(lx, ly);
      const ang = screenAngle(lx, ly);
      // Each swing of the chain comes from the other side.
      const flip = combo.n % 2 ? 1 : -1;
      const wk = weaponType();
      setPose(wk === 'spear' || wk === 'dagger' ? 'thrust' : wk === 'hammer' ? 'smash' : 'swing', BASIC_ATTACK[wk]?.dur ?? 0.34, ang, flip as 1 | -1);
      // Each weapon leaves its own mark: a bow and a staff shoot, a spear and a dagger stab, hands strike, blades and hammers sweep.
      if (wk === 'bow') renderer.cfx.streak(player, m, last ? '#f4ffd6' : '#d9f0b0', 0.14);
      else if (wk === 'staff') (renderer.cfx.streak(player, m, last ? '#ffd18a' : '#ff9f43', 0.18), renderer.cfx.pop(m, '#fff0cf', 0.7));
      else if (wk === 'spear' || wk === 'dagger') renderer.cfx.streak({ x: player.x + (m.x - player.x) * 0.2, y: player.y + (m.y - player.y) * 0.2 }, m, last ? COLORS.orange : '#e8f4ff', 0.12);
      else if (wk === 'fist') renderer.cfx.pop({ x: m.x + (Math.random() - 0.5) * 0.3, y: m.y + (Math.random() - 0.5) * 0.3 }, last ? COLORS.orange : '#ffe9a3', last ? 1.1 : 0.7);
      else renderer.cfx.arc(player, ang + flip * 0.25, last ? 34 : 26, last ? COLORS.orange : COLORS.gold, last ? 0.26 : 0.2, last ? 3.1 : 2.3, last ? 7 : 5);
      strike(m, mult, last ? COLORS.orange : COLORS.white, { heavy: last, force: (last ? 8 : 4.5) * (buff.haste > 0 ? 1.4 : 1) });
    };
    /** Why a skill cannot be used now, or null. Chosen target is returned through `out`. */
    const useSkill = (id: string) => {
      const base = CONTENT.combat.skills[id];
      const v = farmRef?.current?.village;
      if (!base || !v || !v.combat.learned.includes(id)) return;
      const sk = scaleSkill(base, skillLevelOf(v, id)); // the level makes it stronger, longer and quicker to come back
      if ((cd[id] ?? 0) > 0) return failWith(id, `${sk.name}: còn ${Math.ceil(cd[id])}s`);
      const near = (r: number) => field.list.filter((m) => m.state !== 'dead' && Math.hypot(m.x - player.x, m.y - player.y) <= r);
      const need = skillWeaponNeed(base, weaponKind(v, CONTENT), CONTENT);
      if (need) return failWith(id, need);
      const reach = sk.range ?? SKILL_TARGET_RANGE;
      const locked = attackTarget && attackTarget.state !== 'dead' && Math.hypot(attackTarget.x - player.x, attackTarget.y - player.y) <= reach + 0.5 ? attackTarget : null;
      const target = locked ? locked : focusMonster && Math.hypot(focusMonster.x - player.x, focusMonster.y - player.y) <= reach + 0.5 ? focusMonster : field.nearest(player, reach);
      const needsTarget = sk.effect === 'strike' || sk.effect === 'stun' || sk.effect === 'rend' || sk.effect === 'execute' || sk.effect === 'rain';
      if (needsTarget && !target) return failWith(id, sk.range ? `Không có mục tiêu trong ${sk.range} ô` : 'Không có mục tiêu gần');
      if ((sk.effect === 'sweep' || sk.effect === 'quake') && !near(sk.radius ?? 2).length) return failWith(id, 'Không có quái trong tầm');
      if (sk.effect === 'execute' && target && target.hp / target.maxHp > (sk.below ?? 0.4)) return failWith(id, `Mục tiêu còn quá khỏe (dưới ${Math.round((sk.below ?? 0.4) * 100)}% máu)`);
      if (!live.current.onSkill?.(id)) return failWith(id, 'Không đủ thể lực');
      cd[id] = sk.cooldown;
      lastCast = { id, at: performance.now() };
      const mult = sk.mult ?? 1;
      // A skill with its own look draws it here; the generic effects of its kind below are then muted.
      const aim = target ? { x: target.x - player.x, y: target.y - player.y } : { ...heading() };
      const aimLen = Math.hypot(aim.x, aim.y) || 1;
      const custom = playSkillFx(id, { fx: renderer.cfx, q: fxQueue, p: { x: player.x, y: player.y }, t: target ? { x: target.x, y: target.y } : null, u: { x: aim.x / aimLen, y: aim.y / aimLen }, r: sk.radius ?? sk.tiles ?? 2 });
      const fx = custom ? NO_FX : renderer.cfx;
      {
        const tgt = target ? screenAngle(target.x - player.x, target.y - player.y) : screenAngle(heading().x, heading().y);
        const k = sk.effect;
        if (k === 'strike' || k === 'rend' || k === 'execute' || k === 'wave') setPose('swing', 0.32, tgt, 1);
        else if (k === 'lunge' || k === 'dash') setPose('thrust', 0.35, tgt);
        else if (k === 'sweep') setPose('spin', 0.45, 0);
        else if (k === 'rain') setPose('cast', 0.5, tgt);
        else if (k === 'quake' || k === 'stun') setPose('smash', 0.45, tgt);
        else setPose('cast', 0.5, 0);
        // Its own body move: a clip of its own (see skillLook.ts) over its own length.
        const look = SKILL_LOOK[id];
        if (look) {
          setPose(look.pose, look.dur, tgt, 1);
          pose.skill = id;
        }
      }
      switch (sk.effect) {
        case 'strike': {
          const lx = target!.x - player.x;
          const ly = target!.y - player.y;
          face(lx, ly);
          const ang = screenAngle(lx, ly);
          fx.arc(player, ang, 40, COLORS.orange, 0.3, 3.6, 9);
          fx.ring(target!, 1.5, COLORS.orange, 0.4);
          fx.kick(3);
          strike(target!, mult, COLORS.orange, { heavy: true, force: 10 });
          if (sk.burn && target!.state !== 'dead') (target!.burn = sk.burn), (target!.burnT = 4);
          break;
        }
        case 'rain': {
          // Shots fall in a ring around the target: every monster inside is hit.
          const tx = target!.x;
          const ty = target!.y;
          face(tx - player.x, ty - player.y);
          const r = sk.radius ?? 3;
          fx.ring({ x: tx, y: ty }, r + 0.3, '#9bd37a', 0.5, 0.4);
          for (let i = 0; i < 9; i++) fx.streak({ x: tx + (Math.random() - 0.5) * 2 * r, y: ty + (Math.random() - 0.5) * 2 * r - 3 }, { x: tx + (Math.random() - 0.5) * 2 * r, y: ty + (Math.random() - 0.5) * 2 * r }, '#d9f0b0', 0.3);
          fx.kick(3);
          for (const m of field.list) if (m.state !== 'dead' && Math.hypot(m.x - tx, m.y - ty) <= r) strike(m, mult, '#9bd37a', { heavy: true, force: 6 });
          break;
        }
        case 'stun': {
          face(target!.x - player.x, target!.y - player.y);
          target!.stun = sk.seconds ?? 2;
          fx.ring(target!, 1.8, COLORS.blue, 0.5);
          fx.burst(target!, COLORS.blue, 10, 80, 60);
          renderer.floatText('Choáng!', COLORS.blue, target!, true);
          strike(target!, mult, COLORS.blue, { heavy: true, force: 3 });
          break;
        }
        case 'rend': {
          const lx = target!.x - player.x;
          const ly = target!.y - player.y;
          face(lx, ly);
          fx.arc(player, screenAngle(lx, ly), 36, '#ff4d4d', 0.28, 3.2, 8);
          strike(target!, mult, '#ff6b6b', { heavy: true, force: 5, bleed: true });
          break;
        }
        case 'execute': {
          const lx = target!.x - player.x;
          const ly = target!.y - player.y;
          face(lx, ly);
          fx.arc(player, screenAngle(lx, ly), 44, '#ffd1d1', 0.34, 3.6, 10);
          fx.ring(target!, 1.8, '#ff3b3b', 0.5);
          strike(target!, mult, '#ff9b9b', { heavy: true, force: 9 });
          break;
        }
        case 'quake': {
          const r = sk.radius ?? 2.6;
          fx.ring(player, r + 0.3, '#c9b18a', 0.5, 0.4);
          fx.ring(player, r * 0.6, '#ffb347', 0.35, 0.4);
          fx.burst(player, '#b8a27c', 18, 140, 50, 0.6, 3);
          fx.kick(8);
          hitStop = Math.max(hitStop, 0.08);
          for (const m of near(r)) {
            m.stun = Math.max(m.stun, sk.seconds ?? 1.2);
            strike(m, mult, '#ffb347', { heavy: true, force: 10 });
          }
          break;
        }
        case 'lunge': {
          const h = heading();
          const l = Math.hypot(h.x, h.y) || 1;
          const ux = h.x / l;
          const uy = h.y / l;
          const tiles = sk.tiles ?? 4;
          face(ux, uy);
          fx.streak(player, { x: player.x + ux * tiles, y: player.y + uy * tiles }, '#bfe6ff', 0.35);
          fx.arc(player, screenAngle(ux, uy), 36, COLORS.blue, 0.3, 3.2, 8);
          buff.invuln = Math.max(buff.invuln, 0.5);
          impulse(ux, uy, tiles);
          for (const m of field.list) {
            if (m.state === 'dead') continue;
            const rx = m.x - player.x;
            const ry = m.y - player.y;
            const along = rx * ux + ry * uy;
            const side = Math.abs(rx * -uy + ry * ux);
            if (along > -0.3 && along <= tiles + 0.8 && side < 1.1) strike(m, mult, '#bfe6ff', { heavy: true, force: 6 });
          }
          break;
        }
        case 'parry':
          buff.parry = sk.seconds ?? 0.7;
          buff.parryMult = mult;
          fx.ring(player, 1.3, '#ffe9a3', 0.35);
          renderer.floatText('Giữ thế!', '#ffe9a3', player);
          break;
        case 'frenzy':
          buff.haste = sk.seconds ?? 6;
          buff.hasteMult = mult;
          fx.ring(player, 1.6, '#ffd166', 0.5);
          fx.burst(player, '#ffd166', 14, 80, 80, 0.7);
          renderer.floatText(`Đánh nhanh +${Math.round((mult - 1) * 100)}%`, '#ffd166', player, true);
          break;
        case 'sweep': {
          const r = sk.radius ?? 2;
          fx.ring(player, r + 0.4, COLORS.orange, 0.42, 0.4);
          fx.arc(player, 0, 30, COLORS.gold, 0.3, Math.PI * 2, 8);
          fx.kick(4);
          for (const m of near(r)) {
            strike(m, mult, COLORS.orange, { heavy: true, force: 9 });
            if (sk.seconds && m.state !== 'dead') m.stun = Math.max(m.stun, sk.seconds);
          }
          break;
        }
        case 'wave': {
          const h = heading();
          const l = Math.hypot(h.x, h.y) || 1;
          const ux = h.x / l;
          const uy = h.y / l;
          face(ux, uy);
          const len = sk.radius ?? 4;
          fx.wave(player, ux, uy, len + 0.5, '#9ab8ff', 0.4);
          for (let i = 1; i <= len; i++) fx.burst({ x: player.x + ux * i, y: player.y + uy * i }, '#bcd0ff', 3, 50, 30, 0.5);
          fx.kick(3);
          for (const m of field.list) {
            if (m.state === 'dead') continue;
            const rx = m.x - player.x;
            const ry = m.y - player.y;
            const along = rx * ux + ry * uy;
            const side = Math.abs(rx * -uy + ry * ux);
            if (along > 0 && along <= len + 0.5 && side < 1) strike(m, mult, '#b8c8ff', { heavy: true, force: 8 });
          }
          break;
        }
        case 'dash': {
          const h = heading();
          const l = Math.hypot(h.x, h.y) || 1;
          const tiles = sk.tiles ?? 3;
          const to = { x: player.x + (h.x / l) * tiles, y: player.y + (h.y / l) * tiles };
          impulse(h.x, h.y, tiles);
          buff.invuln = Math.max(buff.invuln, 0.45);
          fx.streak(player, to, COLORS.blue, 0.3);
          fx.burst(player, '#c9b99a', 8, 60, 30, 0.5, 3);
          renderer.floatText('Lướt!', COLORS.blue, player);
          break;
        }
        case 'guard':
          buff.guard = sk.seconds ?? 4;
          buff.guardReduce = sk.reduce ?? 0.5;
          fx.ring(player, 1.4, COLORS.blue, 0.45);
          fx.burst(player, '#bfe6ff', 10, 60, 50);
          renderer.floatText(`Thủ thế −${Math.round((sk.reduce ?? 0.5) * 100)}% sát thương`, COLORS.blue, player);
          break;
        case 'rally':
          buff.rally = sk.seconds ?? 8;
          buff.rallyMult = mult;
          fx.ring(player, 1.6, COLORS.orange, 0.5);
          fx.burst(player, COLORS.orange, 14, 80, 90, 0.7);
          fx.kick(2);
          renderer.floatText(`Tăng công +${Math.round((mult - 1) * 100)}%`, COLORS.orange, player, true);
          break;
        case 'heal':
          fx.ring(player, 1.3, COLORS.green, 0.5);
          fx.burst(player, COLORS.green, 14, 30, 110, 0.9);
          renderer.floatText(`+${sk.hp} máu`, '#ff8a8a', player, true);
          break;
      }
    };
    /** The roll (X): a quick step in the heading with a window where nothing can hurt you. */
    const dodge = () => {
      const c = CONTENT.combat.dodge;
      if (dodgeCd > 0) return failWith('dodge', `Né: còn ${dodgeCd.toFixed(1)}s`);
      if (!live.current.onDodge?.()) return failWith('dodge', 'Không đủ thể lực để lăn');
      dodgeCd = c.cooldown;
      const h = heading();
      const l = Math.hypot(h.x, h.y) || 1;
      impulse(h.x, h.y, c.distance);
      buff.invuln = Math.max(buff.invuln, c.iframes);
      setPose('roll', Math.max(0.3, c.iframes + 0.05), 0, player.facing);
      player.path = [];
      renderer.cfx.streak(player, { x: player.x + (h.x / l) * c.distance, y: player.y + (h.y / l) * c.distance }, '#cfe8ff', 0.28);
      renderer.cfx.burst(player, '#c9b99a', 8, 70, 30, 0.5, 3);
    };
    const player: PlayerView & { path: Vec2[]; talkTo: Npc | null; farmTarget: Vec2 | null } = {
      ...nearestOpen(world, { x: initialPos.x, y: initialPos.y }),
      moving: false,
      speed: 0,
      phase: 0,
      facing: 1,
      heading: Math.PI / 4,
      path: [],
      talkTo: null,
      farmTarget: null,
    };
    /** Close enough to work a plot tile without stepping on it. */
    const REACH = 1.5;
    /** Close enough to talk to a resident. */
    const TALK_RANGE = 2.2;
    const isFarmTile = (t: Vec2) =>
      (!!farmRef?.current && plotAt(farmRef.current.village, t.x, t.y) !== null) || !!live.current.isInteractive?.(t);
    /** Velocity for keyboard movement (tiles/s), eased toward the input direction. */
    const vel = { x: 0, y: 0 };
    let hover: Vec2 | null = null;
    let target: Vec2 | null = null;
    /** Puts the hero somewhere else at once (fainting, "Thoát kẹt", stepping out of something built over them). */
    const jumpTo = (x: number, y: number) => {
      player.x = x;
      player.y = y;
      player.path = [];
      player.farmTarget = null;
      player.talkTo = null;
      attackTarget = null;
      target = null;
      vel.x = vel.y = imp.x = imp.y = 0;
      field.calm();
      live.current.onMoved({ x, y });
    };
    /** Last direction walked on the grid; the keyboard target is the tile in front. */
    const dir = { x: 1, y: 1 };
    /** True after keyboard input, false after mouse input: shows the keyboard target. */
    let kbMode = false;
    let focus: Vec2 | null = null;
    let focusNpc: Npc | null = null;
    let focusKey = '';
    let interactHeld = false;
    /** Free keyboard cursor (Shift + direction), like pointing with the mouse. */
    let cursor: Vec2 | null = null;
    /** Tile directly in front of the player (shown faintly in keyboard mode). */
    let aim: Vec2 | null = null;
    let reported = { x: 0, y: 0, at: 0 };
    let bobber: { x: number; y: number; bite: boolean } | null = null;
    let lastActedKey = '';
    /** Plot tiles swept by a mouse drag, worked in order. */
    let queue: Vec2[] = [];
    let drag: { tiles: Vec2[]; moved: boolean } | null = null;
    let suppressClick = false;
    const isPlot = (t: Vec2) => !!farmRef?.current && plotAt(farmRef.current.village, t.x, t.y) !== null;
    let size = { w: 0, h: 0 };
    let raf = 0;
    let shownCover: string | null = '';
    let last = performance.now();
    let time = 0;
    let posTimer = 0;
    const NO_LOOT: ReadonlySet<string> = new Set();

    const overlayScale = () => Math.min(qualityProfile().maxDpr, nativeScale(window.devicePixelRatio || 1));
    const renderer = new Renderer(world);
    renderer.build(overlayScale());
    // Real sprite sheets (if any are registered) replace placeholder art once decoded.
    let disposed = false;
    // The game is drawn in 3D only. Until the world is up, or if it cannot be, a cover says so: there is no flat fallback.
    let scene3d: Scene3D | null = null;
    const host3d = host3dRef.current;
    let creating3d = false;
    let err3d = '';
    /** Failed builds in a row: a GPU that drops its context mid-load is tried again a few times, slower each time, before the game gives up. */
    let failed3d = 0;
    const guardStore = (() => {
      try {
        return localStorage;
      } catch {
        return null;
      }
    })();
    // the high graphics tier: ?gfx=high|standard in the address, else the settings switch (off unless turned on)
    try {
      setQualityTier(qualityTierFrom(location.search, guardStore?.getItem(QUALITY_TIER_KEY) ?? null, guardStore?.getItem(LEGACY_GFX_KEY) ?? null));
      setCameraMode(cameraModeFrom(location.search, guardStore?.getItem(CAMERA_MODE_KEY) ?? null));
    } catch {
      // no location or storage: the standard tier and the 2.5D camera
    }
    // ?3d=force in the address: forget past page deaths and build 3D now.
    try {
      if (guardStore && new URLSearchParams(location.search).get('3d') === 'force') resetGuard(guardStore);
    } catch {
      // no location: nothing to force
    }
    if (guardStore) {
      const g = startGuard(guardStore, Date.now());
      // A browser that kills the page for memory and reloads it would build the same heavy scene again: build it with the memory-hungry extras off.
      let override: string | null = null;
      try {
        override = localStorage.getItem('starlight-world:3d-quality');
      } catch {
        // storage blocked
      }
      setLiteMode(g.deaths >= 1 || liteByDefault(navigator.userAgent, override));
      if (g.deaths >= 1) window.setTimeout(() => renderer.floatText('Trang vừa bị trình duyệt tải lại vì hết bộ nhớ — đang dùng đồ hoạ tiết kiệm bộ nhớ', '#ffd166', player, true), 1500);
    }
    const onPageHide = () => {
      if (guardStore) markClean(guardStore);
    };
    window.addEventListener('pagehide', onPageHide);
    /** Builds the 3D world; if the GPU drops its context later (a driver reset, too many tabs), covers the screen and builds it again when the browser gives the context back. */
    const start3d = (): void => {
      if (guardStore) markLive(guardStore, Date.now());
      creating3d = true;
      err3d = '';
      renderer.lost3d = '';
      Scene3D.create(host3d!, world)
        .then((sc) => {
          creating3d = false;
          failed3d = 0;
          if (disposed) return sc.destroy();
          scene3d = sc;
          renderer.scene3d = sc;
          renderer.setViewProjection(sc.projection());
          const canvas3d = sc.canvas;
          canvas3d.addEventListener('webglcontextlost', (e) => {
            e.preventDefault(); // ask the browser to give the context back
            if (scene3d !== sc) return;
            renderer.scene3d = null;
            scene3d = null;
            renderer.setViewProjection(isoProjection);
            renderer.lost3d = 'card đồ hoạ vừa ngắt 3D';
          });
          canvas3d.addEventListener('webglcontextrestored', () => {
            if (disposed || scene3d || creating3d) return;
            try {
              sc.destroy();
            } catch {
              // the old scene's GPU objects are gone with the context
            }
            start3d();
          });
        })
        .catch((e) => {
          creating3d = false;
          err3d = String((e as Error)?.message ?? e).slice(0, 90);
          console.warn('[starlight-world] 3D unavailable', e);
          const wait = [4000, 10_000, 25_000][failed3d++];
          if (!disposed && wait !== undefined && /context/i.test(err3d)) window.setTimeout(() => !disposed && !scene3d && !creating3d && start3d(), wait);
        });
    };
    /** The cover's retry button: drops what is left of a broken scene and builds a fresh one. */
    retryRef.current = () => {
      if (disposed || creating3d) return;
      try {
        scene3d?.destroy();
      } catch {
        // already broken
      }
      scene3d = null;
      renderer.scene3d = null;
      renderer.setViewProjection(isoProjection);
      failed3d = 0;
      start3d();
    };
    if (host3d) start3d();
    else err3d = 'không có chỗ để dựng cảnh';
    if (fxRef) {
      fxRef.current = {
        floatText: (text, color, big) => renderer.floatText(text, color, player, big),
        rotateView: (d) => {
          if (!renderer.scene3d) return renderer.floatText('Cảnh 3D đang khởi động, thử lại sau vài giây', '#ffd166', player);
          if (cameraMode() === '3d') renderer.scene3d.rotateCamera((d * Math.PI) / 2);
          else viewTarget += d;
        },
        lockOn: () => {
          const fwd = cameraMode() === '3d' ? renderer.scene3d?.cameraForward() : null;
          if (!fwd) return;
          const next = nextLockTarget(player, fwd, field.list.filter((m) => m.state !== 'dead' && !m.owner), LOCK_RANGE, lockTarget);
          lockTarget = next;
          if (next) renderer.floatText('Khóa mục tiêu', '#ffd166', next);
          else renderer.floatText('Không có quái trong tầm', '#bfb6a3', player);
        },
        lookReady: () => canLook(),
        engageLook: () => {
          if (canLook()) engageLook();
        },
        setUiOpen: (open) => {
          uiOpen = open;
          if (open) releaseLook();
        },
        zoomBy: (s) => {
          if (!renderer.scene3d) return;
          zoomGoal = s === 0 ? 1 : Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(zoomGoal * 1.2 ** s * 100) / 100));
          try {
            localStorage.setItem('starlight-world:zoom', String(zoomGoal));
          } catch {
            /* no storage */
          }
        },
        moveCursor: (dxIn, dyIn) => {
          // The arrow keys are screen-aligned: turn them into tile steps for the current view.
          const r = unrotateKeys(dxIn, dyIn);
          const dx = Math.round(r.x);
          const dy = Math.round(r.y);
          kbMode = true;
          const from = cursor ?? aim ?? { x: Math.round(player.x), y: Math.round(player.y) };
          cursor = { x: Math.max(0, Math.min(world.width - 1, from.x + dx)), y: Math.max(0, Math.min(world.height - 1, from.y + dy)) };
          focusKey = ''; // force a fresh hint
        },
        setBobber: (b) => {
          bobber = b;
        },
        useSkill,
        dodge,
        skillStatus: () => ({ inWilds: player.x >= world.wildsX - 1, cd: { ...cd }, guard: buff.guard, rally: buff.rally, invuln: buff.invuln, parry: buff.parry, haste: buff.haste, targetHp: (() => { const t = focusMonster ?? field.nearest(player, 3.8); return t ? t.hp / t.maxHp : null; })(), x: player.x, y: player.y, dodgeCd, combo: combo.t > 0 ? combo.n : 0, comboLeft: combo.t, lastCast, fail, dir: { x: dir.x, y: dir.y }, mon: field.list.filter((m) => m.state !== 'dead' && !m.owner && Math.hypot(m.x - player.x, m.y - player.y) < 32).map((m) => ({ x: m.x, y: m.y, boss: !!CONTENT.combat.monsters[m.kind].boss })), chests: chests.list.map((c) => ({ x: c.x, y: c.y, tier: c.tier })) }),
        teleport: (x, y) => jumpTo(x, y),
        correct: (x, y) => {
          player.x = x;
          player.y = y;
          player.path = [];
          vel.x = vel.y = imp.x = imp.y = 0;
        },
        clearCursor: () => {
          const had = cursor !== null;
          cursor = null;
          focusKey = '';
          return had;
        },
      };
    }
    const stats = { fps: 0, frames: 0, acc: 0, work: 0 };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      size = { w: r.width, h: r.height };
      canvas.width = Math.max(1, Math.round(r.width * renderer.scale));
      canvas.height = Math.max(1, Math.round(r.height * renderer.scale));
      // Sprites are pre-scaled; blits are 1:1, smoothing only matters for particles.
      ctx.imageSmoothingEnabled = true;
      // The 3D canvas keeps to its pixel budget when the window grows.
      try {
        scene3d?.resize();
      } catch {
        // not built yet, or just lost its context
      }
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const propById = new Map<string, (typeof world.props)[number]>();
    /** Mouse position → tile under it, using the renderer's camera. */
    /** The resident or monster whose body is under the pointer in the last tileAt() call (null when none). */
    let pickedNpc: Npc | null = null;
    let pickedMon: Monster | null = null;
    /** Screen y of the picked body's feet: a tree or rock standing nearer the camera outranks it. */
    let pickedDepth = -Infinity;
    /** Bodies are tall: point at a resident's or monster's head, chest or feet and you get them, not the ground behind. The nearest to the camera wins. */
    const pickBodies = (mx: number, my: number): void => {
      const zz = isoProjection.zoom();
      const proj = (x: number, y: number) => renderer.tileToView(x, y);
      const front = pickFront<{ npc?: Npc; mon?: Monster }>(
        [
          ...field.list.filter((m) => m.state !== 'dead').map((m) => ({ item: { mon: m }, x: m.x, y: m.y, halfW: 26, up: 54 })),
          ...world.npcs.filter((n) => !n.hidden).map((n) => ({ item: { npc: n }, x: n.x, y: n.y, halfW: 22, up: 52 })),
        ],
        proj,
        mx,
        my,
        zz,
      );
      pickedNpc = front?.item.npc ?? null;
      pickedMon = front?.item.mon ?? null;
      pickedDepth = front?.depth ?? -Infinity;
    };
    const tileAt = (e: MouseEvent): Vec2 => {
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      pickBodies(mx, my);
      const bodyTile = (): Vec2 | null => (pickedNpc ? { x: Math.round(pickedNpc.x), y: Math.round(pickedNpc.y) } : pickedMon ? { x: Math.round(pickedMon.x), y: Math.round(pickedMon.y) } : null);
      // Trees, rocks, ore and herbs are tall: pointing at the crown or the boulder picks that node, not the ground tile behind it.
      if (renderer.scene3d) {
        const vil = farmRef?.current?.village;
        let best: { x: number; y: number; depth: number } | null = null;
        if (propById.size !== world.props.length) for (const q of world.props) if (q.id) propById.set(q.id, q);
        const around = renderer.screenToTile(mx, my);
        for (const n of world.nodes) {
          if (n.type === 'pond') continue;
          if (Math.abs(n.x - around.x) > 9 || Math.abs(n.y - around.y) > 9) continue; // far from the pointer: skip the costlier tests
          const prop = propById.get(n.id);
          if (!prop || prop.hidden || (vil && (vil.nodes[n.id]?.stock ?? 1) < 1)) continue;
          const v = renderer.tileToView(n.x, n.y);
          const zz = isoProjection.zoom();
          const [halfW0, up0] = n.type === 'wood' || n.type === 'ash' ? [46, 125] : n.type === 'herb' || n.type === 'grain' ? [24, 36] : [34, 52];
          // A tree model is hit where it is drawn (their sizes differ a lot); other nodes by a box.
          const shape = n.type === 'wood' || n.type === 'ash' ? renderer.scene3d.treeShape(prop) : null;
          const unit = ELEV_PX * zz;
          if (shape ? !onTree(mx - v.x, v.y - my, shape.h * unit, shape.r * unit) : Math.abs(mx - v.x) > halfW0 * zz || my < v.y - up0 * zz || my > v.y + 10 * zz) continue;
          if (!best || v.y > best.depth) best = { x: n.x, y: n.y, depth: v.y };
        }
        // A tree or rock nearer the camera than the resident or monster under the pointer hides it, so it is the one picked;
        // otherwise (they stand in front of it) the body wins.
        if (best && (pickedNpc || pickedMon) && best.depth <= pickedDepth) best = null;
        else if (best) (pickedNpc = null), (pickedMon = null);
        const body = bodyTile();
        if (body) return body;
        if (best) return { x: best.x, y: best.y };
        // Buildings and fixtures: pointing at any part of one (its footprint or its raised body) picks it.
        // The auto-farm machine stands among the crops: pointing at its body picks it, not the tile behind it.
        // Farm soil wins over a building beside it: its raised body would cover the tiles behind.
        const under = renderer.screenToTile(mx, my);
        const onSoil = world.parcels.some((q) => Math.round(under.x) >= q.x0 && Math.round(under.x) < q.x0 + q.w && Math.round(under.y) >= q.y0 && Math.round(under.y) < q.y0 + q.h);
        const inPlot = (q: { x: number; y: number }) => world.structures.some((m) => m.x === q.x && m.y === q.y && CONTENT.building.buildables[m.kind]?.inPlot);
        const bodies = [
          ...world.stations.map((q) => [...world.props, ...world.structures].find((b) => b.x === q.x && b.y === q.y)),
          // A pen not yet built is only a faint outline on the ground: it is not raised.
          ...world.props.filter((q) => q.kind === 'board' || q.kind === 'beacon' || q.kind === 'well' || ((q.kind === 'coop' || q.kind === 'barn') && !!q.id && !!vil?.pens[q.id]?.built)),
          ...world.structures.filter((q) => { const b = CONTENT.building.buildables[q.kind]; return b?.inPlot || b?.waterRadius; }),
        ];
        const hulls: Hull<Vec2>[] = [];
        for (const body of bodies) {
          if (!body || body.hidden || (onSoil && !inPlot(body))) continue;
          if (Math.abs(body.x - under.x) > 9 || Math.abs(body.y - under.y) > 9) continue;
          const lift = (BUILDING_HEIGHT[body.kind] ?? 1.6) * ELEV_PX * isoProjection.zoom();
          const pts: Vec2[] = [];
          let depth = -Infinity;
          const fill = BUILDING_FILL[body.kind] ?? 1;
          const mid = { x: body.x + (body.w - 1) / 2, y: body.y + (body.h - 1) / 2 };
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            const g = renderer.tileToView(mid.x + (sx * body.w * fill) / 2, mid.y + (sy * body.h * fill) / 2);
            pts.push(g, { x: g.x, y: g.y - lift });
            depth = Math.max(depth, g.y);
          }
          const hull: Hull<Vec2> = { item: { x: body.x, y: body.y }, pts: convexHull(pts), depth };
          // A pen turns see-through while the hero is behind it: then only its ground takes the pointer.
          if (body.kind === 'coop' || body.kind === 'barn') {
            const me = renderer.tileToView(player.x, player.y);
            if (me.y < depth && pickHull([hull], me.x, me.y - 20 * isoProjection.zoom())) continue;
          }
          hulls.push(hull);
        }
        const hit = pickHull(hulls, mx, my);
        if (hit) return hit;
      }
      const bodyOnly = bodyTile();
      if (bodyOnly) return bodyOnly;
      const t = renderer.screenToTile(mx, my);
      return { x: Math.round(t.x), y: Math.round(t.y) };
    };

    /** The timed gather job the hero is working, or null (see Props.onGather). */
    let job: { id: string; kind: PoseKind; tool: string; x: number; y: number; from: Vec2; t0: number; dur: number } | null = null;
    const endJob = (cancelled: boolean): void => {
      if (!job) return;
      const j = job;
      job = null;
      pose.kind = 'none';
      if (cancelled) live.current.onGather?.cancel();
      else live.current.onGather?.finish(j.id);
    };

    /** Works a tile: a resource starts a gather job; otherwise the farm layer acts and the body follows what it did. */
    const touch = (t: Vec2): void => {
      const n = world.nodes.find((q) => q.x === t.x && q.y === t.y);
      const gather = live.current.onGather;
      const workKind = n ? ({ wood: 'chop', ash: 'chop', stone: 'mine', ore: 'mine', herb: 'pick', grain: 'pick' } as Record<string, PoseKind>)[n.type] : undefined;
      if (n && gather && workKind) {
        // Tapping the node being worked stops the job.
        if (job) {
          const same = job.id === n.id;
          endJob(true);
          if (same) return;
        }
        const r = gather.start(n.id);
        if (!r.ok) return;
        face(t.x - player.x, t.y - player.y);
        job = { id: n.id, kind: workKind, tool: ({ chop: 'axe', mine: 'pickaxe', pick: '' } as Record<string, string>)[workKind], x: t.x, y: t.y, from: { x: player.x, y: player.y }, t0: performance.now(), dur: r.durMs };
        return;
      }
      const done = live.current.onFarmTile?.(t);
      if (done) {
        face(t.x - player.x, t.y - player.y);
        setPose(done, done === 'dig' ? 0.75 : 0.6, 0, 1);
        pose.tool = done === 'dig' ? 'hoe' : '';
      }
    };

    /** Work a plot tile / node / workshop: right away if in reach, else walk over first. */
    const goFarm = (t: Vec2): void => {
      player.talkTo = null;
      if (Math.hypot(t.x - player.x, t.y - player.y) <= REACH) {
        player.path = [];
        player.farmTarget = null;
        touch(t);
        nextQueued();
        return;
      }
      // Plot tiles can be walked on; trees, rocks and workshops are approached from beside.
      const dest = walkable(world, t.x, t.y) ? t : adjacentWalkable(world, t, player);
      const path = dest && findPath(world, player, dest);
      if (!path) return nextQueued();
      player.path = path;
      player.farmTarget = t;
      target = dest;
      renderer.clickAt(t);
    };
    /** After one dragged tile is worked, move on to the next. */
    const nextQueued = () => {
      const t = queue.shift();
      if (t) goFarm(t);
    };

    /** True when the pointer is over a HUD panel (minimap, status…): those sit above the canvas and must not steer the hero. */
    const overHud = (e: MouseEvent): boolean => {
      const host = canvas.parentElement?.parentElement ?? document;
      for (const el of Array.from(host.querySelectorAll<HTMLElement>('[data-hud]'))) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return true;
      }
      return false;
    };
    let orbitDrag: { x: number; y: number } | null = null;
    // Third-person controls (3D camera): the mouse looks round once the pointer is captured, the left button acts (like E),
    // Tab locks onto a monster, and the camera swings behind the hero on a walk by click.
    let lookEnabled = true; // Alt switches the mouse-look off (a free cursor, clicks as before) and on again
    let uiOpen = false; // a window is open: leave the cursor alone
    let looking = false; // the pointer is captured by the canvas
    let lastLookAt = -1e9;
    let lockTarget: Monster | null = null;
    const canLook = (): boolean => cameraMode() === '3d' && !!renderer.scene3d && !live.current.placing && !uiOpen;
    const engageLook = (): void => {
      try {
        const r = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
        r?.catch?.(() => undefined);
      } catch {
        /* the browser refused (no gesture, or an iframe): the mouse stays free */
      }
    };
    const releaseLook = (): void => {
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    };
    const onLockChange = (): void => {
      looking = document.pointerLockElement === canvas;
      if (looking) {
        hover = null;
        live.current.onHoverTile?.(null, null);
        keysRef.current.delete('e');
      }
    };
    document.addEventListener('pointerlockchange', onLockChange);
    // Hold Alt (Option on a Mac) to get the cursor back for menus and clicks; let go and the mouse looks round again.
    const altDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Alt' || e.repeat || !canLook()) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) return;
      e.preventDefault();
      lookEnabled = false;
      releaseLook();
    };
    const altUp = (): void => {
      if (lookEnabled) return;
      lookEnabled = true;
      // Chrome lets a page take the pointer back right after it gave it up itself; if it refuses, the next click does it.
      if (canLook()) engageLook();
    };
    const onAlt = altDown;
    window.addEventListener('keydown', onAlt);
    // A key press counts as a gesture to the browser: take the mouse on the first key (WASD) too, so no click is needed.
    const onAnyKey = (e: KeyboardEvent): void => {
      if (looking || !lookEnabled || e.key === 'Alt' || e.key === 'Escape' || e.ctrlKey || e.metaKey || !canLook()) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) return;
      engageLook();
    };
    window.addEventListener('keydown', onAnyKey);
    window.addEventListener('keyup', (e) => e.key === 'Alt' && altUp());
    window.addEventListener('blur', altUp);
    const onContextMenu = (e: MouseEvent): void => {
      if (cameraMode() === '3d') e.preventDefault(); // right-drag orbits the 3D camera instead of opening the menu
    };
    const onMove = (e: MouseEvent) => {
      if (looking && renderer.scene3d) {
        const k = mouseSens();
        renderer.scene3d.rotateCamera(-e.movementX * 0.0035 * k);
        renderer.scene3d.tiltCamera(e.movementY * 0.0028 * k);
        lastLookAt = performance.now();
        return;
      }
      if (orbitDrag && renderer.scene3d) {
        const dx = e.clientX - orbitDrag.x;
        const dy = e.clientY - orbitDrag.y;
        orbitDrag = { x: e.clientX, y: e.clientY };
        renderer.scene3d.rotateCamera(-dx * 0.006);
        renderer.scene3d.tiltCamera(dy * 0.004);
        suppressClick = true;
        return;
      }
      if (overHud(e)) {
        if (hover) (hover = null), live.current.onHoverTile?.(null, null);
        return;
      }
      const t = tileAt(e);
      const r = canvas.getBoundingClientRect();
      if (kbMode) {
        kbMode = false;
        hover = null; // re-report the mouse tile below
      }
      if (!hover || hover.x !== t.x || hover.y !== t.y) live.current.onHoverTile?.(t, { x: e.clientX - r.left, y: e.clientY - r.top }, false);
      hover = t;
      // Placing with the button held: paint along the tiles swept over (the first tile too).
      if (painting && e.buttons & 1 && live.current.placing && live.current.placing !== '__demolish' && (painting.last.x !== t.x || painting.last.y !== t.y)) {
        if (!painting.moved) placeAtTile(painting.last);
        placeAtTile(t);
        painting.moved = true;
        painting.last = t;
        suppressClick = true;
      }
      // Dragging across the field: collect each plot tile swept over.
      if (drag && e.buttons & 1 && isPlot(t) && !drag.tiles.some((q) => q.x === t.x && q.y === t.y)) {
        drag.tiles.push(t);
        drag.moved = true;
      }
    };
    const onDown = (e: MouseEvent) => {
      if (looking && e.button === 0) {
        // Captured pointer: the left button acts like E (hits what is in front or locked, talks, works the tile), held it keeps going.
        e.preventDefault();
        keysRef.current.add('tap');
        keysRef.current.add('e');
        return;
      }
      if (e.button === 0 && lookEnabled && !looking && canLook() && !overHud(e)) {
        e.preventDefault();
        suppressClick = true;
        engageLook();
        return;
      }
      if (e.button === 2 && lookEnabled && !looking && canLook() && !overHud(e)) {
        e.preventDefault();
        suppressClick = true;
        engageLook();
        return;
      }
      if (e.button === 2 && cameraMode() === '3d' && renderer.scene3d) {
        e.preventDefault();
        orbitDrag = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.button !== 0 || overHud(e)) return;
      kbMode = false;
      const t = tileAt(e);
      painting = live.current.placing ? { last: t, moved: false } : null;
      drag = !live.current.placing && isPlot(t) && !npcAtTile(world, t) ? { tiles: [t], moved: false } : null;
    };
    const onUp = (e: MouseEvent) => {
      if (e.button === 0) keysRef.current.delete('e');
      if (e.button === 2) orbitDrag = null;
      painting = null;
      if (drag?.moved) {
        // A sweep, not a click: work every tile in the order swept.
        suppressClick = true;
        queue = drag.tiles;
        player.farmTarget = null;
        nextQueued();
      }
      drag = null;
    };
    const onLeave = () => {
      hover = null;
      // A dialog opening under a resting mouse fires mouseleave; the keyboard
      // prompt (target, fishing) must stay.
      if (!kbMode) live.current.onHoverTile?.(null, null);
    };
    const onClick = (e: MouseEvent) => {
      if (looking) return;
      if (overHud(e)) return;
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      queue = [];
      kbMode = false;
      if (live.current.placing) {
        hover = tileAt(e);
        kbMode = false;
        tryPlace();
        return;
      }
      const t = tileAt(e);
      // A monster under the click: it becomes the target. In a fight a click that just misses one still means it, not the
      // ground, the crop or the neighbour beside it.
      const fighting = engaged() || !!attackTarget;
      const mon = pickedMon ?? field.at(t) ?? (fighting ? field.nearest(t, 1.2) : null);
      attackTarget = null;
      if (mon) {
        player.farmTarget = null;
        player.talkTo = null;
        if (Math.hypot(mon.x - player.x, mon.y - player.y) <= HIT_RANGE) {
          player.path = [];
          target = null;
          attackTarget = mon;
          attack(mon);
          return;
        }
        const dest = adjacentWalkable(world, { x: Math.round(mon.x), y: Math.round(mon.y) }, player);
        const path = dest && findPath(world, player, dest);
        if (path) (player.path = path), (attackTarget = mon), (target = dest);
        return;
      }
      // Residents walk around: a click near one talks to them, before anything else.
      // In a fight only a click right on somebody talks to them.
      const npc = pickedNpc ?? (fighting ? null : npcAtTile(world, t));
      if (npc) {
        player.farmTarget = null;
        const at = { x: Math.round(npc.x), y: Math.round(npc.y) };
        if (Math.hypot(npc.x - player.x, npc.y - player.y) <= TALK_RANGE) {
          player.path = [];
          player.talkTo = null;
          live.current.onTalk(npc);
          return;
        }
        const dest = adjacentWalkable(world, at, player);
        const path = dest && findPath(world, player, dest);
        if (!path) return;
        player.path = path;
        player.talkTo = npc;
        target = dest;
        renderer.clickAt(dest);
        return;
      }
      if (!fighting && isFarmTile(t)) return goFarm(t);
      player.farmTarget = null;
      player.talkTo = null;
      // A click on something solid walks to the open ground beside it, instead of doing nothing.
      const dest = walkable(world, t.x, t.y) ? t : nearestOpen(world, t);
      const path = findPath(world, player, dest);
      if (!path) return;
      player.path = path;
      target = dest;
      renderer.clickAt(dest);
    };
    // Dragging a building from the build panel onto the map: the ghost follows, dropping places it.
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('text/x-build')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      const t = tileAt(e as unknown as MouseEvent);
      if (!hover || hover.x !== t.x || hover.y !== t.y) hover = t;
    };
    const onDrop = (e: DragEvent) => {
      const what = e.dataTransfer?.getData('text/x-build');
      if (!what) return;
      e.preventDefault();
      const t = tileAt(e as unknown as MouseEvent);
      hover = t;
      if (farmRef?.current) live.current.onPlace?.(what, t.x, t.y);
    };
    canvas.addEventListener('dragover', onDragOver);
    canvas.addEventListener('drop', onDrop);
    const onWheel = (e: WheelEvent): void => {
      if (!renderer.scene3d) return;
      e.preventDefault();
      // A mouse notch is about 100 px; a trackpad swipe sends dozens of small events (and a resting finger sends stray ones). One step per event made the zoom lurch to its limit and back, so the step follows the distance scrolled.
      const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      if (Math.abs(px) < 2) return;
      fxRef?.current?.zoomBy(Math.max(-1, Math.min(1, -px / 100)));
    };
    const onEsc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') endJob(true);
    };
    window.addEventListener('keydown', onEsc);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseleave', onLeave);
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('mousedown', onDown);
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('mouseup', onUp);

    const ok = (x: number, y: number) => movable(world, Math.round(x), Math.round(y));

    /**
     * Keyboard target, by fixed rules (also listed in the H help):
     *  1. a free cursor (Shift + direction) targets its tile;
     *  2. else a resident within reach;
     *  3. else the tile directly in front of you (the direction you last
     *     walked), if there is something to do there;
     *  4. else the plot tile you stand on;
     *  5. else nothing — the faint outline shows where you face.
     */
    const updateFocus = () => {
      const px = Math.round(player.x);
      const py = Math.round(player.y);
      aim = { x: px + dir.x, y: py + dir.y };
      let npc: Npc | null = null;
      let tile: Vec2 | null = null;
      // A monster within reach comes first: it is the one thing that will not wait.
      const marked = attackTarget && attackTarget.state !== 'dead' && Math.hypot(attackTarget.x - player.x, attackTarget.y - player.y) <= HIT_RANGE + 0.3 ? attackTarget : null;
      focusMonster = cursor ? field.at(cursor) : marked ?? field.nearest(player, HIT_RANGE + 0.3);
      // In a fight the action key is for fighting: no neighbour, chest, tree or rock takes it.
      const fighting = !cursor && !focusMonster && (engaged() || !!attackTarget);
      focusChest = focusMonster || fighting ? null : cursor ? chests.nearest(cursor, 0.8) : chests.nearest(player, 1.8);
      if (focusMonster) {
        tile = { x: Math.round(focusMonster.x), y: Math.round(focusMonster.y) };
      } else if (focusChest) {
        tile = { x: Math.round(focusChest.x), y: Math.round(focusChest.y) };
      } else if (cursor) {
        npc = npcAtTile(world, cursor);
        tile = cursor;
      } else if (!fighting) {
        npc = chooseNpc(world.npcs, player, dir, isFarmTile(aim));
        if (npc) tile = { x: Math.round(npc.x), y: Math.round(npc.y) };
        else if (isFarmTile(aim)) tile = aim;
        else if (isPlot({ x: px, y: py })) tile = { x: px, y: py };
        else tile = neighbourTarget({ x: px, y: py }, dir, (t) => !!live.current.isInteractive?.(t));
      }
      focusNpc = npc;
      focus = tile;
      const key = (cursor ? 'cur:' : '') + (focusMonster ? `mon:${focusMonster.id}:${Math.ceil(focusMonster.hp)}` : focusChest ? `chest:${focusChest.id}` : npc ? `npc:${npc.id}` : tile ? `${tile.x},${tile.y}` : '');
      if (key !== focusKey) {
        focusKey = key;
        if (kbMode) reportFocus();
      }
    };
    /** Keyboard mode: the hover hint follows the target instead of the mouse. */
    const reportFocus = () => {
      // A monster names itself over its health bar: a hint box there would cover the thing you are fighting.
      if (!focus || focusMonster) return live.current.onHoverTile?.(null, null);
      const p = renderer.tileToView(focus.x, focus.y);
      reported = { x: p.x, y: p.y, at: performance.now() };
      const ch = focusChest;
      const mh = ch ? { id: ch.tier, kind: 'chest' as const, name: CONTENT.combat.chests.tiers[ch.tier]?.name ?? 'Rương', hp: 0, maxHp: 0 } : undefined;
      live.current.onHoverTile?.(focus, { x: p.x, y: p.y - 50 }, true, mh);
    };
    const interact = () => {
      if (tryPlace()) return;
      lastActedKey = focusKey;
      queue = [];
      player.path = [];
      player.farmTarget = null;
      player.talkTo = null;
      target = null;
      if (focusMonster) {
        attackTarget = focusMonster;
        attack(focusMonster);
      } else if (focusChest && Math.hypot(focusChest.x - player.x, focusChest.y - player.y) <= 2.2) {
        openChest(focusChest);
      } else if (cursor) {
        // Like a click on the cursor's tile: walk there if needed, then act.
        const t = cursor;
        const npc = focusNpc;
        if (npc) {
          if (Math.hypot(npc.x - player.x, npc.y - player.y) <= TALK_RANGE) live.current.onTalk(npc);
          else {
            const dest = adjacentWalkable(world, { x: Math.round(npc.x), y: Math.round(npc.y) }, player);
            const path = dest && findPath(world, player, dest);
            if (path) (player.path = path), (player.talkTo = npc), (target = dest);
          }
        } else if (isFarmTile(t)) goFarm(t);
        else {
          const path = findPath(world, player, t);
          if (path) (player.path = path), (target = t);
        }
      } else if (focusNpc) live.current.onTalk(focusNpc);
      else if (focus) touch(focus);
      // The tile changed state (tilled → planted…): refresh its hint.
      if (kbMode) reportFocus();
    };
    /** Turn only on a clear sideways component, so straight up/down moves do not flicker. */
    const face = (dx: number, dy: number) => {
      const side = isoProjection.sideOf(dx, dy);
      if (Math.abs(side) > 0.15 * Math.hypot(dx, dy)) player.facing = side > 0 ? 1 : -1;
      if (dx || dy) player.heading = Math.atan2(dx, dy);
    };

    // View turning (Shift + Q / E): the angle eases to the next quarter turn.
    setViewPivot((world.width - 1) / 2, (world.height - 1) / 2);
    setElevation(hasHills ? elevationAt : null);
    setViewAngle(0);
    const ZOOM_MIN = 0.6;
    const ZOOM_MAX = 4; // close enough to look a building over; each step is 1.2x, so near and far feel alike
    let zoomGoal = 1;
    try {
      const z = Number(localStorage.getItem('starlight-world:zoom'));
      if (z >= ZOOM_MIN && z <= ZOOM_MAX) zoomGoal = z;
    } catch {
      /* no storage */
    }
    setZoom(1);
    let viewTarget = 0;
    let viewAng = 0;
    // A turn is a timed ease-in-out (smootherstep), not a chase: it starts and stops gently and always takes the same time.
    const TURN_SECONDS = 1.0;
    let turnFrom = 0;
    let turnGoal = 0;
    let turnT = 1;
    const updateView = (dt: number) => {
      if (renderer.scene3d) {
        if (cameraMode() === '3d') {
          renderer.scene3d.setCameraZoom(zoomGoal);
        } else {
          const cur = isoProjection.zoom();
          if (Math.abs(cur - zoomGoal) > 0.001) setZoom(cur + (zoomGoal - cur) * Math.min(1, dt * 10));
          else if (cur !== zoomGoal) setZoom(zoomGoal);
        }
      } else if (isoProjection.zoom() !== 1) setZoom(1);
      if (!renderer.scene3d && viewTarget !== 0) viewTarget = 0; // nothing to turn yet
      const goal = (viewTarget * Math.PI) / 2;
      if (goal !== turnGoal) {
        turnFrom = viewAng;
        turnGoal = goal;
        turnT = 0;
      }
      if (turnT >= 1) return;
      turnT = Math.min(1, turnT + Math.min(dt, 0.05) / TURN_SECONDS);
      const u = turnT * turnT * turnT * (turnT * (turnT * 6 - 15) + 10);
      viewAng = turnFrom + (turnGoal - turnFrom) * u;
      if (turnT >= 1) {
        viewAng = turnGoal;
        if (Math.abs(viewTarget) >= 4) {
          viewTarget -= Math.sign(viewTarget) * 4;
          viewAng = (viewTarget * Math.PI) / 2;
          turnGoal = viewAng;
        }
      }
      setViewAngle(viewAng);
    };

    /** Speed factor from what the hero stands on: paved paths and bridges are faster than bare ground; the village's cobbled road a little. */
    /** Z toggles a slow walk (half speed), for picking a way through crowded spots. */
    let walkMode = false;
    const footing = (): number => {
      const tx = Math.round(player.x);
      const ty = Math.round(player.y);
      const st = world.structures.find((q) => q.x === tx && q.y === ty);
      const def = st && CONTENT.building.buildables[st.kind];
      // Uphill is slower, downhill a little faster.
      const slope = hasHills ? Math.max(0.65, Math.min(1.25, 1 - 0.55 * slopeAlong(player.x, player.y, dir.x, dir.y))) : 1;
      // Chilled or stuck in a pool (a boss's slow): slower on foot.
      const chill = (buff.slow > 0 ? 0.6 : 1) * (walkMode ? 0.5 : 1);
      if (def?.speed) return def.speed * slope * chill;
      return (world.ground[ty]?.[tx] === 'stone' ? 1.1 : 1) * slope * chill;
    };

    // Dev builds only: a handle for staging a fight (tests and screenshots): `__starlight.fight('ember_drake', 'breath')`.
    if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) {
      (window as unknown as { __starlight?: unknown }).__starlight = {
        field,
        player,
        buff,
        cfx: renderer.cfx,
        slow(n: number) {
          devSlow = n;
        },
        /** Sets the time of day (hour 0-24) on the current day, for screenshots that must compare like with like. */
        clock(hour: number, season = 0) {
          const v = farmRef?.current?.village;
          const rules = farmRef?.current?.content.rules;
          if (!v || !rules) return;
          const perMs = (24 * 60) / (rules.time.dayRealMinutes * 60_000);
          v.gameMs = (hour * 60 - rules.time.startHour * 60 + season * rules.time.daysPerSeason * 1440) / perMs;
        },
        /** Holds this weapon (a gear key, or null) without going through the rules. */
        equip(key: string | null) {
          const v = farmRef?.current?.village;
          if (v) v.combat.equip.weapon = key;
        },
        /** The hero's blow lands on the nearest monster (for screenshots of the hit effect). */
        hitIt() {
          const t = field.nearest(player, 9);
          if (t) strike(t, 1, COLORS.white, { heavy: true });
        },
        /** The nearest monster's blow lands on the hero. */
        hitMe(mult = 1) {
          const t = field.nearest(player, 9);
          if (t) monsterEnv.onHit(t, mult, undefined, false);
        },
        /** Plays the body move and effects of a skill on the nearest monster, without its rules (for screenshots). */
        look(id: string) {
          const look = SKILL_LOOK[id];
          const t = field.nearest(player, 9);
          const aim = t ? { x: t.x - player.x, y: t.y - player.y } : { ...heading() };
          const l = Math.hypot(aim.x, aim.y) || 1;
          if (look) {
            face(aim.x, aim.y);
            setPose(look.pose, look.dur, screenAngle(aim.x, aim.y), 1);
            pose.skill = id;
          }
          return playSkillFx(id, { fx: renderer.cfx, q: fxQueue, p: { x: player.x, y: player.y }, t: t ? { x: t.x, y: t.y } : null, u: { x: aim.x / l, y: aim.y / l }, r: CONTENT.combat.skills[id]?.radius ?? CONTENT.combat.skills[id]?.tiles ?? 2 });
        },
        /** Puts the hero 5 tiles from a fresh boss, which starts winding up the attack with this id. */
        fight(kind: string, attack?: string, dx = 5, dy = 0) {
          const m = field.spawnAt(kind, player.x + dx, player.y + dy);
          if (m && attack) {
            const def = CONTENT.combat.monsters[kind];
            const list = [...def.attacks]; for (let st = def.enrage; st; st = st.then) list.push(...st.attacks);
            const a = list.find((x) => x.id === attack);
            if (a) { m.state = 'windup'; m.atk = a; m.wt = m.t = a.windup; m.ax = player.x; m.ay = player.y; }
          }
          return m;
        },
      };
    }
    const step = (dt: number) => {
      updateView(dt);
      const wasMoving = player.moving;
      const fv = farmRef?.current?.village;
      world.openStage = fv?.beacon.stage ?? 0;
      world.flags = fv?.story.flags;
      attackCd = Math.max(0, attackCd - dt);
      if (pose.kind !== 'none' && (pose.t += dt) >= pose.dur) pose.kind = 'none';
      if (job) {
        const elapsed = performance.now() - job.t0;
        if (Math.hypot(player.x - job.from.x, player.y - job.from.y) > 0.35 || player.path.length) endJob(true);
        else if (elapsed >= job.dur) endJob(false);
        else {
          // The work pose loops for the whole job.
          pose.kind = job.kind;
          pose.dur = 0.9;
          pose.t = (elapsed / 1000) % 0.9;
          pose.tool = job.tool;
        }
      }
      HIT_RANGE = BASE_RANGE + (fv ? effectSum(fv, 'range', CONTENT) : 0);
      if (buffered > 0) {
        buffered -= dt;
        if (attackCd === 0) {
          buffered = 0;
          const t = focusMonster ?? field.nearest(player, HIT_RANGE);
          if (t) attack(t);
        }
      }
      for (const k of Object.keys(cd)) cd[k] = Math.max(0, cd[k] - dt);
      combo.t = Math.max(0, combo.t - dt);
      dodgeCd = Math.max(0, dodgeCd - dt);
      buff.guard = Math.max(0, buff.guard - dt);
      buff.rally = Math.max(0, buff.rally - dt);
      buff.parry = Math.max(0, buff.parry - dt);
      buff.haste = Math.max(0, buff.haste - dt);
      buff.invuln = Math.max(0, buff.invuln - dt);
      buff.slow = Math.max(0, buff.slow - dt);
      fxQueue.update(dt);
      if (buff.burn > 0) {
        // Burning: a small bite every second until it burns out (a roll through water is not modelled; it just ends).
        buff.burn = Math.max(0, buff.burn - dt);
        buff.burnTick -= dt;
        if (buff.burnTick <= 0) {
          buff.burnTick = 1;
          renderer.cfx.burst(player, ELEMENT.fire.hex, 5, 50, 60, 0.5, 2);
          live.current.onHurt?.(buff.burnKind, 0, 0.12);
        }
      }
      const startX = player.x;
      const startY = player.y;
      const keys = keysRef.current;
      // Screen-aligned WASD on an isometric grid: "up" is −x −y.
      let kx = 0;
      let ky = 0;
      if (keys.has('w') || keys.has('arrowup')) (kx -= 1), (ky -= 1);
      if (keys.has('s') || keys.has('arrowdown')) (kx += 1), (ky += 1);
      if (keys.has('a') || keys.has('arrowleft')) (kx -= 1), (ky += 1);
      if (keys.has('d') || keys.has('arrowright')) (kx += 1), (ky -= 1);
      ({ x: kx, y: ky } = unrotateKeys(kx, ky));

      if (kx || ky || (!player.path.length && (vel.x || vel.y))) {
        if (kx || ky) {
          player.path = [];
          player.talkTo = null;
          player.farmTarget = null;
          target = null;
          queue = [];
          kbMode = true;
          cursor = null;
          dir.x = Math.sign(kx);
          dir.y = Math.sign(ky);
        }
        // Steer the velocity toward the input: accelerate, turn in an arc,
        // and glide to a stop on release instead of snapping.
        const len = Math.hypot(kx, ky) || 1;
        const wantX = (kx / len) * MAX_SPEED * footing();
        const wantY = (ky / len) * MAX_SPEED * footing();
        const dvx = wantX - vel.x;
        const dvy = wantY - vel.y;
        const dl = Math.hypot(dvx, dvy);
        const maxDv = (kx || ky ? ACCEL : DECEL) * dt;
        if (dl <= maxDv) {
          vel.x = wantX;
          vel.y = wantY;
        } else {
          vel.x += (dvx / dl) * maxDv;
          vel.y += (dvy / dl) * maxDv;
        }
        const nx = player.x + vel.x * dt;
        const ny = player.y + vel.y * dt;
        if (ok(nx, ny)) (player.x = nx), (player.y = ny);
        else if (ok(nx, player.y)) (player.x = nx), (vel.y = 0);
        else if (ok(player.x, ny)) (player.y = ny), (vel.x = 0);
        else vel.x = vel.y = 0;
        player.speed = Math.hypot(vel.x, vel.y);
        if (player.speed < 0.05) vel.x = vel.y = player.speed = 0;
        // Third person: the hero turns smoothly to the way it walks (W is where the camera looks); 2.5D faces it at once.
        if (cameraMode() === '3d' && renderer.scene3d && (kx || ky)) {
          const goal = Math.atan2(kx, ky);
          player.heading = easeAngle(player.heading ?? goal, goal, dt, 16);
        } else if (kx || ky) face(kx, ky);
      } else if (player.path.length) {
        // Follow the path: accelerate out, cap speed by the distance left so
        // the arrival eases out, carry leftover movement across tiles.
        let remaining = Math.hypot(player.path[0].x - player.x, player.path[0].y - player.y);
        for (let i = 1; i < player.path.length; i++) {
          remaining += Math.hypot(player.path[i].x - player.path[i - 1].x, player.path[i].y - player.path[i - 1].y);
        }
        player.speed = approachSpeed(player.speed, Math.min(MAX_SPEED * footing(), Math.max(0.6, arrivalSpeed(remaining))), dt);
        let move = player.speed * dt;
        const ft = player.farmTarget;
        if (ft && Math.hypot(ft.x - player.x, ft.y - player.y) <= REACH - 0.3) {
          // Close enough: stop short of the tile and work it.
          player.path = [];
          player.speed = 0;
          player.farmTarget = null;
          target = null;
          touch(ft);
          move = 0;
          nextQueued();
        }
        while (move > 0 && player.path.length) {
          const next = player.path[0];
          const dx = next.x - player.x;
          const dy = next.y - player.y;
          const dist = Math.hypot(dx, dy);
          face(dx, dy);
          if (dist > 0.01) (dir.x = Math.sign(Math.round(dx / dist))), (dir.y = Math.sign(Math.round(dy / dist)));
          if (dist <= move) {
            player.x = next.x;
            player.y = next.y;
            player.path.shift();
            move -= dist;
          } else {
            player.x += (dx / dist) * move;
            player.y += (dy / dist) * move;
            move = 0;
          }
        }
        if (!player.path.length) {
          player.speed = 0;
          target = null;
          if (player.farmTarget) {
            const ft = player.farmTarget;
            player.farmTarget = null;
            touch(ft);
            nextQueued();
          }
          const npc = player.talkTo;
          player.talkTo = null;
          if (npc) {
            // They may have walked on while we came over: follow once more if so.
            if (Math.hypot(npc.x - player.x, npc.y - player.y) <= TALK_RANGE) live.current.onTalk(npc);
            else {
              const dest = adjacentWalkable(world, { x: Math.round(npc.x), y: Math.round(npc.y) }, player);
              const path = dest && findPath(world, player, dest);
              if (path?.length) {
                player.path = path;
                player.talkTo = npc;
                target = dest;
              }
            }
          }
        }
      } else {
        player.speed = 0;
      }

      // Third-person camera: a locked monster draws the camera round to face it; on a walk by click the camera swings behind
      // the hero once the mouse has been still a moment (WASD steps leave the view where the player put it).
      if (cameraMode() === '3d' && renderer.scene3d) {
        if (lockTarget && (lockTarget.state === 'dead' || Math.hypot(lockTarget.x - player.x, lockTarget.y - player.y) > LOCK_RANGE * 1.4)) lockTarget = null;
        if (lockTarget) {
          renderer.scene3d.steerCamera(yawLooking(lockTarget.x - player.x, lockTarget.y - player.y), dt, 4.5);
        } else if (player.path.length && player.speed > IDLE_SPEED && performance.now() - lastLookAt > 1500) {
          const h = headingDir(player.heading ?? 0);
          renderer.scene3d.steerCamera(yawLooking(h.x, h.y), dt, 1.8);
        }
        // Standing still, the hero turns with the camera too, so the view is always straight along the hero's face.
        if (!player.path.length && !attackTarget && !job && !kx && !ky && !player.speed) {
          const f = renderer.scene3d.cameraForward();
          if (f) player.heading = easeAngle(player.heading ?? Math.atan2(f.x, f.y), Math.atan2(f.x, f.y), dt, 8);
        }
      } else lockTarget = null;

      // Nobody is drawn through anybody: the hero keeps a body's width from residents and other players.
      {
        const around = [...world.npcs.filter((n) => !n.hidden), ...(othersRef?.current ?? [])];
        // A walk whose next step is where somebody stands ends there (or goes on to the step after).
        while (player.path.length && around.some((o) => Math.hypot(o.x - player.path[0].x, o.y - player.path[0].y) < BODY_GAP)) player.path.shift();
        giveRoom(world, player, around);
      }
      // The body has width: it keeps off trunks and walls, and slides round the corners it clips.
      {
        const bx = player.x;
        const by = player.y;
        if (pushOut(world, player) && player.speed) {
          const px = player.x - bx;
          const py = player.y - by;
          const pl = Math.hypot(px, py);
          if (!player.path.length && (vel.x || vel.y) && pl > 1e-6) {
            // Walking with the keys: lose only the part of the velocity that runs into the obstacle, so the hero slides along it.
            const into = (vel.x * px + vel.y * py) / pl;
            if (into < 0) (vel.x -= (into * px) / pl), (vel.y -= (into * py) / pl);
            player.speed = Math.hypot(vel.x, vel.y);
          } else player.speed = Math.min(player.speed, Math.hypot(player.x - startX, player.y - startY) / Math.max(dt, 1e-3));
        }
      }

      // Walk cycle follows distance travelled; on stopping, finish the step.
      const moved = Math.hypot(player.x - startX, player.y - startY);
      if (moved > 0) player.phase = advancePhase(player.phase, moved);
      if (player.speed <= IDLE_SPEED) player.phase = settlePhase(player.phase, dt);
      player.moving = player.speed > IDLE_SPEED;

      // Impulses (lunge, roll, dash, knockback): slide along, stopping at walls, fading fast.
      if (imp.x || imp.y) {
        sweep(player, imp, dt, ok);
        pushOut(world, player);
        const k = Math.exp(-dt * 10);
        imp.x *= k;
        imp.y *= k;
        if (Math.abs(imp.x) + Math.abs(imp.y) < 0.2) imp.x = imp.y = 0;
        player.speed = Math.max(player.speed, Math.hypot(imp.x, imp.y) * 0.5);
      }
      const farm = farmRef?.current;
      if (farm) {
        // Resource nodes that vanished / came back: keep the map in step, and place the ones due back.
        if (applyWorldState(world, farm.village)) {
          renderer.refreshNodes();
        }
        // Something solid appeared where the hero stands (a building, a tree grown back, a save from an older map): step out of it.
        if (!movable(world, Math.round(player.x), Math.round(player.y))) {
          const to = escapeSpot(world, player);
          jumpTo(to.x, to.y);
        }
        for (const [id, n] of Object.entries(farm.village.nodes)) {
          if (!n.place) continue;
          const at = pickNodeSpot(world, farm.village, id, player, ambientRng);
          if (at) live.current.onPlaceNode?.(id, at.x, at.y);
        }
      }
      if (farm) {
        // Fog of war: the cells around the player become known (reported at most once a second).
        const cell = 8;
        const cols = Math.ceil(world.width / cell);
        const rows = Math.ceil(world.height / cell);
        const pc = Math.floor(player.x / cell);
        const pr = Math.floor(player.y / cell);
        if (pc !== lastCell.c || pr !== lastCell.r || performance.now() - lastExploreAt > 1500) {
          const fresh: number[] = [];
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
            const c = pc + dc;
            const r = pr + dr;
            if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
            const i = r * cols + c;
            if (farm.village.explored[i] !== '1' && !asked.has(i)) fresh.push(i);
          }
          lastCell = { c: pc, r: pr };
          lastExploreAt = performance.now();
          if (fresh.length) {
            for (const i of fresh) asked.add(i);
            live.current.onExplore?.(fresh);
          }
        }
      }
      if (farm) stepNpcs(world, farm.content, farm.village.gameMs, player, dt, farm.village, live.current.talkingTo);
      if (farm) {
        chests.update(dt, player);
        field.update(dt, player, monsterEnv);
        // Rook, if you hid him in the forest, throws a knife at what comes near you every few seconds.
        rookCd -= dt;
        if (rookCd <= 0 && fv?.story.flags?.rook_met === 'help') {
          let target: Monster | null = null;
          let best = ROOK_RANGE;
          for (const m of field.list) {
            if (m.owner || m.state === 'dead') continue;
            const dd = Math.hypot(m.x - player.x, m.y - player.y);
            if (dd < best) (target = m), (best = dd);
          }
          if (target) {
            rookCd = ROOK_EVERY;
            const dmg = Math.max(1, Math.round(damageDealt(fv, target.kind, CONTENT) * ROOK_SHARE));
            const killed = field.hit(target, dmg, player, 0, { env: monsterEnv });
            renderer.floatText(`Rook ${dmg}`, '#b8d8a0', target);
            renderer.cfx.pop(target, '#b8d8a0', 0.8);
            if (killed) defeated(target);
          } else rookCd = 0.5;
        }
        for (const pl of world.places) {
          const near = Math.hypot(pl.x - player.x, pl.y - player.y) <= pl.r;
          if (near && !visited.has(pl.id)) {
            visited.add(pl.id);
            live.current.onVisit?.(pl.id);
          } else if (!near) visited.delete(pl.id);
        }
      }
      if (attackTarget) {
        const m = attackTarget;
        const d = Math.hypot(m.x - player.x, m.y - player.y);
        const steering = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((k) => keys.has(k));
        chaseT -= dt;
        if (m.state === 'dead' || d > LOCK_RANGE || steering || live.current.placing) attackTarget = null;
        else if (d <= HIT_RANGE) {
          if (player.path.length) (player.path = []), (target = null);
          face(m.x - player.x, m.y - player.y);
          if (attackCd <= 0) attack(m);
        } else if (!imp.x && !imp.y && (chaseT <= 0 || !player.path.length)) {
          // It moved off: follow it.
          chaseT = 0.3;
          const dest = adjacentWalkable(world, { x: Math.round(m.x), y: Math.round(m.y) }, player);
          const path = dest && findPath(world, player, dest);
          if (path) (player.path = path), (target = dest);
          else attackTarget = null;
        }
      }
      updateFocus();
      // E / Space / Enter: act on the target. Held while walking along a row,
      // it works each new plot tile stepped in front of (like a mouse sweep).
      if (keys.delete('x')) dodge();
      if (keys.delete('z')) walkMode = !walkMode;
      const tap = keys.delete('tap');
      const down = tap || keys.has('e') || keys.has(' ') || keys.has('enter');
      if (down) kbMode = true;
      // With a monster locked (Tab) the action is a blow at it: walk up and swing, like a click on it.
      if (down && lockTarget && !live.current.placing && !attackTarget) {
        attackTarget = lockTarget;
        player.path = [];
        target = null;
      }
      if (down && (focus || focusNpc)) {
        if (!interactHeld || tap) interact();
        else if (focusMonster) attack(focusMonster); // held: keep swinging
        else if (!cursor && !focusNpc && focus && focusKey !== lastActedKey && isPlot(focus)) interact();
      }
      // Attack with nothing in reach: in the wilds the player walks up to the nearest monster.
      if (down && !focus && !focusNpc && !live.current.placing && (player.x >= world.wildsX - 1 || engaged()) && attackCd <= 0) {
        const m = attackTarget ?? field.nearest(player, SEEK_RANGE);
        if (m) {
          face(m.x - player.x, m.y - player.y);
          // Walk up to it like a click would (no lunge, no jump), then strike.
          const dest = adjacentWalkable(world, { x: Math.round(m.x), y: Math.round(m.y) }, player);
          const path = dest && findPath(world, player, dest);
          if (path) (player.path = path), (attackTarget = m), (target = dest);
        }
      }
      interactHeld = down;
      if (wasMoving && !player.moving) {
        live.current.onMoved({ x: Math.round(player.x * 100) / 100, y: Math.round(player.y * 100) / 100 });
      }
    };

    // A frame that throws must not fail silently (the world just stops moving, as seen in Safari): show the message so it can be reported.
    let errBox: HTMLDivElement | null = null;
    let errCount = 0;
    const reportFrameError = (e: unknown): void => {
      errCount++;
      if (errCount === 1) console.error('[starlight-world] frame error', e);
      const err = e as Error;
      const line = `${err?.name ?? 'Error'}: ${String(err?.message ?? e).slice(0, 140)} @ ${String(err?.stack ?? '').split('\n').find((l) => /\.(tsx?|js):/.test(l))?.trim().slice(-90) ?? ''}`;
      if (!errBox) {
        errBox = document.createElement('div');
        errBox.dataset.hud = 'frame-error';
        errBox.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;max-width:92vw;padding:6px 10px;background:rgba(120,20,20,0.92);color:#ffe9e0;font:11px/1.35 ui-monospace,monospace;border-radius:6px;pointer-events:none';
        document.body.appendChild(errBox);
      }
      errBox.textContent = `Lỗi khi vẽ khung hình (x${errCount}): ${line}`;
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      try {
        frameInner(now);
      } catch (e) {
        reportFrameError(e);
      }
    };
    const frameInner = (now: number): void => {
      const intervalMs = now - last;
      const dt = Math.min(0.05, intervalMs / 1000);
      last = now;
      // Do no work while the window is hidden or this tool is not on screen.
      if (document.visibilityState === 'hidden' || size.w === 0) return;
      const t0 = performance.now();
      time += dt;
      // Hit-stop: gameplay nearly freezes for a few frames on a heavy blow; effects and the camera keep running.
      const gdt = (hitStop > 0 ? dt * 0.06 : dt) * devSlow;
      hitStop = Math.max(0, hitStop - dt * 2.5); // hit-stop freezes for a much shorter moment
      step(gdt);
      posTimer += dt;
      if (posTimer >= 0.1) {
        posTimer = 0;
        live.current.onPosition?.({ x: player.x, y: player.y });
      }
      if (kbMode && focus) {
        // The camera follows the player: keep the prompt on its tile.
        const p = renderer.tileToView(focus.x, focus.y);
        if (Math.hypot(p.x - reported.x, p.y - reported.y) > 3 && now - reported.at > 80) reportFocus();
      }
      // What the cover over the game says: loading, the reason 3D is not running, or nothing.
      const cover = renderer.scene3d ? null : creating3d ? '' : renderer.lost3d || err3d || 'không rõ lý do';
      if (cover !== shownCover) setCover((shownCover = cover));
      phase('renderer', () =>
        renderer.render(ctx, { weapon: weaponType(), ghost: (() => {
        const what = live.current.placing;
        const t = ghostTile();
        const farm2 = farmRef?.current;
        if (what === '__demolish') {
          // Demolish mode: the building under the pointer shows red.
          const b = t && [...world.props, ...world.structures].find((p) => !p.hidden && p.kind !== 'tree' && (CONTENT.building.defaults?.[p.kind] || p.id?.startsWith('struct:') || p.kind === 'coop' || p.kind === 'barn') && t.x >= p.x && t.x < p.x + p.w && t.y >= p.y && t.y < p.y + p.h);
          return b ? { what: b.kind, x: b.x, y: b.y, w: b.w, h: b.h, ok: false, mark: true } : null;
        }
        const f = what ? footprintOf(what, CONTENT, placement.rot) : null;
        if (!what || !t || !f || !farm2) return reportCheck(null), null;
        // The banner shows this same verdict, so it can never disagree with the ghost's colour.
        const check = canBuildAt(world, farm2.village, what, t.x, t.y, placement.rot);
        reportCheck(check);
        return { what, x: t.x, y: t.y, w: f.w, h: f.h, ok: check.ok, turn: placement.rot };
      })(), chests: chests.list, focusChest: kbMode ? focusChest : null, monsters: field.list, projectiles: field.bolts, hazards: field.hazards, buffs: { guard: buff.guard, rally: buff.rally, invuln: buff.invuln, parry: buff.parry, haste: buff.haste }, work: job ? { x: job.x, y: job.y, p: Math.min(1, (performance.now() - job.t0) / job.dur) } : undefined, pose: pose.kind === 'none' ? undefined : { kind: pose.kind, k: Math.min(1, pose.t / pose.dur), ang: pose.ang, flip: pose.flip, weapon: pose.tool ?? weaponType(), dur: pose.dur, skill: pose.skill }, focusMonster: kbMode ? focusMonster : mouseTarget(), world, player, lootTaken: NO_LOOT, hover: kbMode ? null : hover, target: attackTarget ? null : target, focus: kbMode && !focusMonster ? focus : null, cursor: kbMode ? cursor : null, aim: kbMode && !cursor && !focusMonster && !engaged() ? aim : null, timers: live.current.showTimers, bobber, queue: drag?.moved ? drag.tiles : queue, time, dt, farm: farmRef?.current ?? undefined, others: othersRef?.current ?? undefined, playerName }, size.w, size.h)
      );
      const work = performance.now() - t0;

      // `canvas.dataset.forceScale` (settable from DevTools) pins the render
      // scale for profiling; otherwise adapt. A long gap (tab switch,
      // breakpoint) says nothing about render cost, so it is ignored.
      // `canvas.dataset.spawn = "wolf"` (DevTools / tests) drops a monster 3 tiles ahead of the player.
      if (canvas.dataset.spawn) {
        const h = heading();
        const l = Math.hypot(h.x, h.y) || 1;
        for (const k of canvas.dataset.spawn.split(',')) field.spawnAt(k, player.x + (h.x / l) * 3, player.y + (h.y / l) * 3);
        delete canvas.dataset.spawn;
      }
      // `canvas.dataset.chest = "gold,silver,wood"` does the same for chests.
      if (canvas.dataset.chest) {
        const h = heading();
        const l = Math.hypot(h.x, h.y) || 1;
        canvas.dataset.chest.split(',').forEach((tier, i) => chests.list.push({ id: 9000 + chests.list.length + i, tier, x: player.x + (h.x / l) * 3 + i * 1.3, y: player.y + (h.y / l) * 3 - i * 1.3, life: 60, age: 1 }));
        delete canvas.dataset.chest;
      }
      const forced = Number(canvas.dataset.forceScale) || overlayScale();
      if (renderer.scale !== forced) {
        renderer.build(forced);
        resize();
      }

      stats.frames++;
      stats.acc += intervalMs;
      stats.work += work;
      if (stats.acc >= 500) {
        stats.fps = (stats.frames * 1000) / stats.acc;
        (canvas.dataset as DOMStringMap).fps = stats.fps.toFixed(1);
        (canvas.dataset as DOMStringMap).work = (stats.work / stats.frames).toFixed(2);
        (canvas.dataset as DOMStringMap).scale = String(renderer.scale);
        // Camera centre in world px: lets automated tests map tiles to screen points.
        (canvas.dataset as DOMStringMap).cam = `${Math.round(renderer.cam.x)},${Math.round(renderer.cam.y)}`;
        stats.frames = 0;
        stats.acc = 0;
        stats.work = 0;
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      window.removeEventListener('pagehide', onPageHide);
      onPageHide();
      renderer.scene3d = null;
      renderer.setViewProjection(isoProjection);
      scene3d?.destroy();
      setViewAngle(0);
      setZoom(1);
      window.removeEventListener('keydown', onEsc);
      endJob(true);
      canvas.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerlockchange', onLockChange);
      window.removeEventListener('keydown', onAlt);
      window.removeEventListener('keydown', onAnyKey);
      releaseLook();
      if (fxRef) fxRef.current = null;
      errBox?.remove();
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('mousemove', onMove);
      canvas.removeEventListener('mouseleave', onLeave);
      canvas.removeEventListener('click', onClick);
      setElevation(null);
      canvas.removeEventListener('mousedown', onDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('mouseup', onUp);
      canvas.removeEventListener('dragover', onDragOver);
      canvas.removeEventListener('drop', onDrop);
      // Remember where the player stood even if they were mid-walk.
      live.current.onMoved({ x: Math.round(player.x * 100) / 100, y: Math.round(player.y * 100) / 100 });
    };
    // initialPos is read once per mount; the parent remounts (key) to teleport.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, keysRef]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={host3dRef} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#1a2716' }} />
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', cursor: 'pointer' }} />
      {cover !== null && (
        <div role="status" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center', background: '#1a2716', color: '#e8e2d4', fontSize: 14, letterSpacing: 1 }}>
          {cover === '' ? (
            'Đang tải thế giới…'
          ) : (
            <>
              <div>Không chạy được 3D: {cover}</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" onClick={() => retryRef.current()}>Thử lại</button>
                <button type="button" onClick={() => location.reload()}>Tải lại trang</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
