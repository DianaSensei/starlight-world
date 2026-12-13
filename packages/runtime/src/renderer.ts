import { fmtMinutesShort } from '@starlight/sim/duration';
import type { Hazard, Monster } from '@starlight/sim/world/monsters';
import { ELEMENT, drawHazards, elementOf } from './bossFx';
import { realHeightOf } from './world3d/people';
import { roundRectPath } from './roundRect';
import type { Chest } from './chests';
import { CombatFx } from './combatFx';
import type { Scene3D } from './world3d/scene';
import { maxHp } from '@starlight/sim/combat';
import { questNpc } from '@starlight/sim/quests';
import type { Vec2 } from '@starlight/sim/data/model';
import { GAME_MONO } from '@starlight/ui/fonts';
import { advanceTweens, easeInQuad, easeOutBack, easeOutCubic, lerp, progress, type Tween } from './anim/easing';
import { IDLE_SPEED } from './anim/motion';
import { dayIndexOf, timeOf } from '@starlight/sim/clock';
import { CONTENT, type AttackElement, type Content } from '@starlight/content/content';
import { minutesLeft, nodeAt, nodeRegenLeftMs, rainAreasToday, weatherToday, type VillageState } from '@starlight/sim/village';
import { areaAt } from '@starlight/sim/weather';
import { parcelUnlockStage } from '@starlight/sim/social';
import { TAG_GAP, headAnchorY } from './tagAnchor';
import { ELEV_PX, TILE_H, TILE_W, getViewAngle, getZoom, groundHeight, screenToTile, sideOf, tileToScreen, unrotateDelta } from '@starlight/sim/world/iso';
import { ITEM_DEFS, RARITY_COLOR } from '@starlight/sim/world/items';
import { ParticlePool, PType } from './particles';
import { isStepping, otherLook, stepOtherMotion, type OtherMotion, type OtherPlayer } from './others';
import {
  beamSprite,
  gemSprite,
  glowSprite,
  hash2,
  makeCanvas,
  propArt,
  rainSprite,
  talkSprite,
  signSprite,
  readySprite,
  shadowSprite,
  type Palette,
  type Sprite,
} from './sprites';
import type { World } from '@starlight/sim/world/world';

/**
 * Everything drawn flat over the 3D world (names, bubbles, marks on tiles, loot
 * beams, effects, floating text) and the per-frame hand-over of people and
 * monsters to the 3D scene. The world itself is never drawn here.
 *
 * Coordinates: "world px" = tileToScreen() output (CSS pixels, camera-free).
 */

export type PoseKind = 'none' | 'swing' | 'thrust' | 'spin' | 'smash' | 'roll' | 'hurt' | 'cast' | 'chop' | 'mine' | 'dig' | 'pick';

export interface PlayerView {
  /** The way the figure faces, as an angle in tile space (atan2(dx, dy)); only the 3D figure uses it. */
  heading?: number;
  x: number;
  y: number;
  moving: boolean;
  /** Current speed, tiles/s. */
  speed: number;
  /** Walk-cycle phase 0..1, advanced by distance travelled (anim/motion.ts). */
  phase: number;
  facing: 1 | -1;
}

export interface FrameState {
  /** Type of the wielded weapon (sword, dagger, spear, hammer, blade), for the 3D figure. */
  weapon?: string;
  world: World;
  player: PlayerView;
  lootTaken: ReadonlySet<string>;
  hover: Vec2 | null;
  target: Vec2 | null;
  time: number;
  dt: number;
  /** Keyboard target: the tile E / Space / Enter acts on (null when using the mouse). */
  focus?: Vec2 | null;
  /** Keyboard free cursor (Shift + direction). */
  cursor?: Vec2 | null;
  /** Tile directly in front of the player (keyboard mode), drawn faintly. */
  aim?: Vec2 | null;
  /** Fishing float on a water tile; `bite` = a fish is on, reel in now. */
  bobber?: { x: number; y: number; bite: boolean } | null;
  /** Countdown labels over growing crops, busy workshops and bare trees/rocks. */
  timers?: boolean;
  /** Plot tiles swept by a mouse drag, worked one after another. */
  queue?: readonly Vec2[];
  /** The player's farm and the world clock (absent before the village loads). */
  farm?: { village: VillageState; content: Content };
  /** Monsters in the wilds (game/monsters.ts). */
  monsters?: readonly Monster[];
  /** Building placement preview: the thing's footprint at a tile, green if it fits. */
  ghost?: { what: string; x: number; y: number; w: number; h: number; ok: boolean } | null;
  /** Treasure chests in the wilds (game/chests.ts). */
  chests?: readonly Chest[];
  /** Bolts in flight (monsters' ranged attacks). */
  projectiles?: readonly { x: number; y: number; atk?: { fx?: string } }[];
  /** What the bosses have left on the ground: markers, rings, pools (sim/world/monsters.ts). */
  hazards?: readonly Hazard[];
  /** The player's combat buffs (seconds left) and roll invulnerability. */
  buffs?: { guard: number; rally: number; invuln: number; parry?: number; haste?: number };
  /** The body's current action (a swing, a roll, a flinch…) and how far along it is (0–1). */
  pose?: { kind: PoseKind; k: number; ang: number; flip: 1 | -1; weapon: string; dur?: number; skill?: string };
  focusChest?: Chest | null;
  /** The monster the keyboard target points at. */
  focusMonster?: Monster | null;
  /** Other players in a shared world (online), already smoothed. Absent offline. */
  others?: readonly OtherPlayer[];
  /** Your own name, shown over the hero. */
  playerName?: string;
  /** The timed gather job being worked (progress 0–1), drawn as a bar over the hero. */
  work?: { x: number; y: number; p: number };
}

/** Sky state derived from the world clock and weather each frame. */
interface Env {
  night: number;
  rain: boolean;
  cloudy: boolean;
  fog: boolean;
  /** Blizzard here: snow instead of rain, and a white-out. */
  snow: boolean;
  /** 0 spring … 3 winter. */
  season: number;
  /** Thunderstorm here: lightning. */
  storm: boolean;
}



const PLAYER: Palette = {
  skin: '#f1c9a5',
  hair: '#e8742a',
  tunic: '#c9a227',
  pants: '#4a3b2a',
  boots: '#3a2416',
  cape: '#2f6b3a',
  sword: true,
  scarf: '#b3412e',
  trim: '#8a5a1e',
};

/** How each kind of monster attack looks while it winds up: colour of the danger area and a sign over its head. */
const ATTACK_STYLE: Record<string, { rgb: string; icon: string; name: string }> = {
  swing: { rgb: '255,70,50', icon: '⚔', name: 'Vồ' },
  slam: { rgb: '255,150,40', icon: '💥', name: 'Đập đất' },
  pounce: { rgb: '255,215,60', icon: '⤴', name: 'Nhảy chồm' },
  charge: { rgb: '255,60,170', icon: '➤', name: 'Lao tới' },
  bolt: { rgb: '170,130,255', icon: '✦', name: 'Bắn' },
  volley: { rgb: '170,130,255', icon: '✦✦', name: 'Bắn loạt' },
  summon: { rgb: '140,90,255', icon: '☠', name: 'Triệu hồi' },
  rain: { rgb: '255,120,60', icon: '☄', name: 'Mưa đòn' },
  line: { rgb: '255,150,60', icon: '⇶', name: 'Nứt đất' },
  nova: { rgb: '255,200,80', icon: '◎', name: 'Sóng chấn' },
  cone: { rgb: '255,110,40', icon: '◣', name: 'Phun' },
};

const NPC_PALETTES: Record<string, Palette> = {
  smith: { skin: '#e2b08a', hair: '#c4532b', tunic: '#8b5a3c', pants: '#3b2c22', boots: '#2a1a10', beard: true, apron: true, build: 'broad', prop: 'hammer', headband: '#c0392b' },
  healer: { skin: '#f4d3b5', hair: '#e9c46a', tunic: '#ece6d6', pants: '#d8d0bc', boots: '#8a6a3a', hat: 'hood', hatColor: '#3d6fb5', staff: true, robe: true, trim: '#3d6fb5' },
  farmer: { skin: '#d9a77c', hair: '#6b4a2a', tunic: '#a68b5b', pants: '#5a4630', boots: '#3a2a1c', hat: 'straw', prop: 'hoe', scarf: '#b3412e' },
  merchant: { skin: '#e8b994', hair: '#2b1d14', tunic: '#7a3e6a', pants: '#3f2a3a', boots: '#2a1a10', prop: 'satchel', trim: '#e0b04a' },
  guard: { skin: '#f1c9a5', hair: '#3b2a1e', tunic: '#5a6b7d', pants: '#3b2c22', boots: '#2a1a10', helmet: 'iron', prop: 'spear', shield: true, trim: '#aab1bd' },
  herbalist: { skin: '#e9c4a2', hair: '#1f1a17', tunic: '#5f8a4a', pants: '#4a5a3a', boots: '#3a2a1c', prop: 'basket', scarf: '#d9c28a', headband: '#e9c46a' },
  hermit: { skin: '#cfa883', hair: '#cfd2c4', tunic: '#4f6a4a', pants: '#3f4f38', boots: '#2a2a1c', build: 'stooped', robe: true, prop: 'cane', longBeard: true, hat: 'hood', hatColor: '#3f5a3a' },
  builder: { skin: '#d6a47c', hair: '#6b4a2a', tunic: '#8a6a3a', pants: '#4a3b2a', boots: '#2a1a10', build: 'broad', prop: 'hammer', headband: '#c9a227', apron: true },
  hunter: { skin: '#e2b08a', hair: '#3b2a1e', tunic: '#4f6a3a', pants: '#3b2c22', boots: '#2a1a10', hat: 'hood', hatColor: '#3f5a3a', cape: '#5a3a22', prop: 'spear' },
  fisher: { skin: '#d9a77c', hair: '#c9a64a', tunic: '#3d6fb5', pants: '#3b4a5a', boots: '#2a1a10', hat: 'straw', prop: 'basket', scarf: '#e0b04a' },
  miner: { skin: '#d6a47c', hair: '#8a3a1a', tunic: '#7a5a3a', pants: '#4a3b2a', boots: '#2a1a10', build: 'broad', helmet: 'mining', prop: 'pickaxe', beard: true },
  baker: { skin: '#f0cba8', hair: '#8a5a3a', tunic: '#e8d8b8', pants: '#8a6a4a', boots: '#3a2a1c', apron: true, scarf: '#d9a05a', prop: 'basket' },
  lira: { skin: '#e8b994', hair: '#5a3a22', tunic: '#9a6a3a', pants: '#4a3b2a', boots: '#2a1a10', prop: 'basket', scarf: '#c9a227' },
  zeph: { skin: '#cfa883', hair: '#cfd2c4', tunic: '#4a4a6a', pants: '#3a3a4a', boots: '#2a2a2a', build: 'stooped', robe: true, prop: 'cane', longBeard: true, hat: 'hood', hatColor: '#3a3a5a' },
  valdor: { skin: '#e2b08a', hair: '#2b1d14', tunic: '#6a2a2a', pants: '#3b2c22', boots: '#2a1a10', helmet: 'iron', prop: 'spear', shield: true, trim: '#c9a227' },
  rook: { skin: '#d9a77c', hair: '#2b1d14', tunic: '#4a5a4a', pants: '#3b2c22', boots: '#2a1a10', hat: 'hood', hatColor: '#3a4a3a', prop: 'basket', scarf: '#c9a64a' },
  veyra: { skin: '#9fcf9a', hair: '#2f5a3a', tunic: '#2f5a3a', pants: '#24472e', boots: '#1a2a1a', hat: 'hood', hatColor: '#24472e', staff: true, robe: true, trim: '#8fd08a' },
  neris: { skin: '#9fbfa0', hair: '#2a4a3a', tunic: '#4a6a5a', pants: '#2a3a3a', boots: '#1a2a2a', hat: 'hood', hatColor: '#3a5a4a', prop: 'basket', scarf: '#8fd0b0' },
  naiya: { skin: '#a8c8d8', hair: '#6a9a8a', tunic: '#3a5a7a', pants: '#2a4a6a', boots: '#1a2a3a', hat: 'hood', hatColor: '#2a4a6a', staff: true, robe: true, trim: '#8fc0e0' },
  hen: { skin: '#f4e4c8', hair: '#d9a05a', tunic: '#f0e0b0', pants: '#d9c28a', boots: '#d9a05a', hat: 'hood', hatColor: '#d9a05a' },
  frog: { skin: '#7fc07f', hair: '#2a5a2a', tunic: '#4a8a4a', pants: '#3a6a3a', boots: '#2a5a2a', hat: 'hood', hatColor: '#3a6a3a' },
  skadira: { skin: '#e4eef8', hair: '#f0f4ff', tunic: '#bcd4e8', pants: '#9ab8d8', boots: '#6a88a8', hat: 'hood', hatColor: '#9ab8d8', staff: true, robe: true, trim: '#e8f4ff' },
  ordun: { skin: '#8a8e96', hair: '#5a5e66', tunic: '#6a6e76', pants: '#4a4e56', boots: '#3a3e46', build: 'broad', longBeard: true, prop: 'hammer' },
  kalrath: { skin: '#c8603a', hair: '#e0602a', tunic: '#8a2a1a', pants: '#5a1a10', boots: '#3a1008', build: 'broad', hat: 'hood', hatColor: '#5a1a10', robe: true, trim: '#e8a050' },
  sahrem: { skin: '#b0502a', hair: '#1f3a6a', tunic: '#1f3a6a', pants: '#3a2a10', boots: '#3a1008', build: 'broad', hat: 'hood', hatColor: '#1f3a6a', robe: true, trim: '#e8c050' },
  statue: { skin: '#9a9ea8', hair: '#6a6e76', tunic: '#8a8e96', pants: '#6a6e76', boots: '#4a4e56', build: 'broad' },
  isolde: { skin: '#f4e4e0', hair: '#e8e4f0', tunic: '#d8d4e8', pants: '#b8b4c8', boots: '#8a8aa8', hat: 'hood', hatColor: '#c8c0e0', staff: true, robe: true, trim: '#b8a8e8' },
  nomad: { skin: '#c99a6a', hair: '#3b2a1e', tunic: '#c8a870', pants: '#7a5a3a', boots: '#3a2a1c', hat: 'hood', hatColor: '#c8a870', robe: true, prop: 'cane', scarf: '#a85a3a' },
};

/** Gem flying from the ground into the player after a pickup. */
interface PickupFx {
  wx: number;
  wy: number;
  rarity: string;
  rarityIndex: number;
}

/** Text rising over the player ("+40 XP", "Level 2!"). */
interface FloatFx {
  sprite: Sprite;
  wx: number;
  wy: number;
}

interface BubbleState {
  /** 0..1, eased into the bubble's scale. */
  shown: number;
  facing: 1 | -1;
}

/** Talk bubbles pop in when the player comes this close (tiles). */
const NOTICE_RANGE = 3.5;

interface Drawable {
  depth: number;
  kind: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13; // 0 prop, 2 npc, 3 loot, 4 player, 5 crop, 7 monster, 9 chest, 11 bolt, 12 other player, 13 hazards
  index: number;
}


interface StaticProp {
  sprite: Sprite;
  /** Resource node or workshop id, for state-dependent drawing. */
  id?: string;
  /** Resource node currently away from the map. */
  hidden?: boolean;
  /** Shadow drawn live (things that move or come and go do not get a baked one): half-axes in px and x offset. */
  liveShadow?: { rx: number; ry: number; dx: number };
  wx: number;
  wy: number;
  depth: number;
  /** Bounding box in world px for culling. */
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Live shadow for props that come and go or move (resource nodes, pens); others are baked into the ground. */
function shadowOf(p: { kind: string; id?: string }): { rx: number; ry: number; dx: number } | undefined {
  if (!p.id) return undefined;
  if (p.kind === 'tree') return { rx: 34, ry: 14, dx: 22 };
  if (p.kind === 'rock' || p.kind === 'ore' || p.kind === 'bush') return { rx: 18, ry: 7, dx: 8 };
  if (p.kind === 'coop' || p.kind === 'barn') return { rx: 46, ry: 20, dx: 14 };
  return undefined;
}

export class Renderer {
  scale = 1;
  readonly particles = new ParticlePool(700);
  /** Camera centre in world px (smoothed toward the player). */
  cam = { x: 0, y: 0 };
  private camReady = false;
  private lastView = 0;
  private lastZoom = 1;

  private props: StaticProp[] = [];
  private ghostArt = new Map<string, ReturnType<typeof propArt>>();
  private chimneys: Vec2[] = [];
  private forges: Vec2[] = [];
  /** World px of the beacon's brazier (null if the map has no beacon). */
  private beaconFlame: Vec2 | null = null;
  /** The 3D world, once it is up: ground, props and light come from it, and sprites stand in it as billboards. */
  scene3d: Scene3D | null = null;
  private render3dFails = 0;
  /** Why the 3D world was given up mid-game, for the cover screen; cleared by the next build. */
  lost3d = '';
  /** Walk state of other players, by id. */
  private otherMotion = new Map<string, OtherMotion>();
  private pickups: Tween<PickupFx>[] = [];
  private floats: Tween<FloatFx>[] = [];
  private clicks: Tween<Vec2>[] = [];
  private labels = new Map<string, Sprite>();
  private occ: { x: number; y: number; w: number; h: number; H: number }[] = [];
  private occKey = '';
  private env: Env = { night: 0, rain: false, cloudy: false, fog: false, snow: false, storm: false, season: 0 };
  private lightning = 0;
  private nextBolt = 6;
  private rainAreas = new Set<string>();
  private sky: 'sun' | 'cloudy' | 'rain' = 'sun';
  private bubbles = new Map<string, BubbleState>();
  private fx!: {
    shadowSmall: Sprite;
    spark: Sprite;
    smoke: Sprite;
    mote: Sprite;
    snow: Sprite;
    dust: Sprite;
    sparkle: Sprite[];
    beams: Record<string, Sprite>;
    gems: Record<string, Sprite>;
    ring: Sprite;
    talk: Sprite;
    talkQuest: Sprite;
    sign: Sprite;
    ready: Sprite;
    rain: Sprite;
  };
  private drawables: Drawable[] = [];
  private emit = { smoke: 0, spark: 0, dust: 0, sparkle: 0, beacon: 0 };
  private viewW = 0;
  private viewH = 0;

  constructor(private readonly world: World) {}

  /** (Re)builds every cache at `scale` device px per CSS px. */
  build(scale: number): void {
    this.scale = scale;
    this.buildProps();
    this.buildFx();
  }

  // ── Cache building ──────────────────────────────────────────────────────

  /** Moves / hides resource-node props after the map changed (see nodeSpots.ts). */
  refreshNodes(): void {
    const { world, scale } = this;
    world.props.forEach((wp, i) => {
      const p = this.props[i];
      if (!p || !wp.id || !p.liveShadow) return;
      p.hidden = !!wp.hidden;
      const base = tileToScreen(wp.x, wp.y);
      const dx = base.x - p.wx;
      const dy = base.y - p.wy;
      if (!dx && !dy) return;
      p.wx = base.x;
      p.wy = base.y;
      p.depth = wp.x + wp.y;
      p.minX += dx;
      p.maxX += dx;
      p.minY += dy;
      p.maxY += dy;
      void scale;
    });
  }

  private buildProps(): void {
    const { world, scale } = this;
    const fenceAt = new Set(world.props.filter((p) => p.kind === 'fence').map((p) => `${p.x},${p.y}`));
    const cache = new Map<string, ReturnType<typeof propArt>>();
    this.props = [];
    this.chimneys = [];
    this.forges = [];
    this.beaconFlame = null;
    for (const p of world.props) {
      let dirs: { x: boolean; y: boolean } | undefined;
      let key: string;
      if (p.kind === 'fence') {
        dirs = {
          x: fenceAt.has(`${p.x - 1},${p.y}`) || fenceAt.has(`${p.x + 1},${p.y}`),
          y: fenceAt.has(`${p.x},${p.y - 1}`) || fenceAt.has(`${p.x},${p.y + 1}`),
        };
        key = `fence${dirs.x}${dirs.y}`;
      } else if (p.kind === 'house') {
        key = `${p.kind}${p.x},${p.y}`; // unique art per instance
      } else if (p.kind === 'tree' || p.kind === 'rock' || p.kind === 'ore' || p.kind === 'bush' || p.kind === 'deadtree') {
        // Hundreds of these on a big map: a handful of variants, drawn once each.
        key = `${p.kind}#${Math.floor(hash2(p.x * 3 + 1, p.y * 7 + 2) * 6)}`;
      } else {
        key = p.kind;
      }
      let art = cache.get(key);
      if (!art) {
        art = propArt(scale, p, dirs);
        cache.set(key, art);
      }
      const base = tileToScreen(p.x + (p.w - 1) / 2, p.y + (p.h - 1) / 2);
      const s = art.sprite;
      this.props.push({
        sprite: s,
        id: p.id,
        wx: base.x,
        wy: base.y,
        depth: p.x + p.w - 1 + p.y + p.h - 1,
        liveShadow: shadowOf(p),
        minX: base.x - s.ax / scale - 8,
        minY: base.y - s.ay / scale,
        maxX: base.x + (s.canvas.width - s.ax) / scale + 8,
        maxY: base.y + (s.canvas.height - s.ay) / scale,
      });
      if (art.chimney) this.chimneys.push({ x: base.x + art.chimney.x, y: base.y + art.chimney.y });
      if (art.fire) this.forges.push({ x: base.x + art.fire.x, y: base.y + art.fire.y });
      if (art.flame) this.beaconFlame = { x: base.x + art.flame.x, y: base.y + art.flame.y };
    }
  }

  private buildFx(): void {
    const s = this.scale;
    const beams: Record<string, Sprite> = {};
    const gems: Record<string, Sprite> = {};
    for (const [rarity, color] of Object.entries(RARITY_COLOR)) {
      beams[rarity] = beamSprite(s, color, rarity === 'mythic' ? 150 : rarity === 'epic' ? 110 : rarity === 'rare' ? 80 : 50);
      gems[rarity] = gemSprite(s, color);
    }
    const ringCanvas = makeCanvas(40 * s, 22 * s);
    const rc = ringCanvas.getContext('2d')!;
    rc.scale(s, s);
    rc.strokeStyle = '#8df58d';
    rc.lineWidth = 2;
    rc.beginPath();
    rc.ellipse(20, 11, 17, 8.5, 0, 0, Math.PI * 2);
    rc.stroke();
    rc.strokeStyle = 'rgba(141,245,141,0.35)';
    rc.lineWidth = 4;
    rc.stroke();
    this.fx = {
      shadowSmall: shadowSprite(s, 10, 5),
      spark: glowSprite(s, 4, '#ffd27a', 0.3),
      smoke: glowSprite(s, 10, '#9a948c', 0.2),
      snow: glowSprite(s, 3, '#ffffff', 0.7),
      mote: glowSprite(s, 6, '#e8ff9a', 0.15),
      dust: glowSprite(s, 6, '#b8a47e', 0.2),
      sparkle: Object.values(RARITY_COLOR).map((c) => glowSprite(s, 5, c, 0.3)),
      beams,
      gems,
      ring: { canvas: ringCanvas, ax: Math.round(20 * s), ay: Math.round(11 * s) },
      talk: talkSprite(s),
      talkQuest: talkSprite(s, true),
      sign: signSprite(s),
      ready: readySprite(s),
      rain: rainSprite(s),
    };
  }

  // ── Per frame ───────────────────────────────────────────────────────────

  /** CSS-pixel point on the canvas → fractional tile, using the current camera. */
  screenToTile(cx: number, cy: number): Vec2 {
    return screenToTile(cx - this.viewW / 2 + this.cam.x, cy - this.viewH / 2 + this.cam.y);
  }

  /** Tile → CSS-pixel point on the canvas, using the current camera (inverse of screenToTile). */
  tileToView(x: number, y: number): Vec2 {
    const s = tileToScreen(x, y);
    return { x: s.x - this.cam.x + this.viewW / 2, y: s.y - this.cam.y + this.viewH / 2 };
  }

  /** Loot picked up at `tile`: the gem hops up, then flies into the player. */
  pickup(tile: Vec2, defId: string): void {
    const s = tileToScreen(tile.x, tile.y);
    const rarity = ITEM_DEFS[defId]?.rarity ?? 'common';
    this.pickups.push({ t: 0, duration: 0.6, data: { wx: s.x, wy: s.y, rarity, rarityIndex: rarityIndex(defId) } });
  }

  /** Resolution text sprites are baked at: the render scale, but never so small the text turns to mush (pixel style). */
  private get textScale(): number {
    return this.scale < 1 ? 0.85 : this.scale;
  }

  /** Combat effects (slashes, rings, sparks, shake); the game loop adds to it. */
  readonly cfx = new CombatFx();
  /** 0 by day, 1 at full night (from the last frame). */
  get night(): number {
    return this.env.night;
  }

  /** Floating text over the player. Pre-rendered once, then just blitted. */
  /** Pre-rendered float-text sprites by text + colour (damage numbers repeat a lot). */
  private floatCache = new Map<string, { canvas: HTMLCanvasElement; ax: number; ay: number }>();

  /**
   * What a floating text is, from its words, so each kind reads at a glance:
   * damage you deal (big, plain, a crit bigger and orange), damage you take (big and red),
   * health (green), gold (gold on a dark pill), items (on a pill), stamina and status words.
   */
  private floatStyle(text: string, color: string, big: boolean): { size: number; fill: string; stroke: number; pill: string | null } {
    if (/^Chí mạng/.test(text)) return { size: 27, fill: '#ff9f43', stroke: 5, pill: null };
    if (/^(Chặn )?[-−]\d+/.test(text)) return { size: big ? 26 : 22, fill: text.startsWith('Chặn') ? '#9fd3f0' : '#ff5249', stroke: 5, pill: null };
    if (/^\d+$/.test(text)) return { size: big ? 26 : 19, fill: color, stroke: 4, pill: null };
    if (/^\+\d+ máu/.test(text)) return { size: 19, fill: '#5eea84', stroke: 4, pill: null };
    if (/vàng/.test(text) && text.startsWith('+')) return { size: 16, fill: '#ffd54a', stroke: 0, pill: 'rgba(40,30,8,0.82)' };
    if (/thể lực/.test(text) && text.startsWith('+')) return { size: 13, fill: '#7bd88f', stroke: 0, pill: 'rgba(10,28,14,0.8)' };
    if (text.startsWith('+')) return { size: 14, fill: color, stroke: 0, pill: 'rgba(14,12,10,0.82)' };
    return { size: big ? 19 : 14, fill: color, stroke: 0, pill: 'rgba(14,12,10,0.78)' };
  }

  floatText(text: string, color: string, at: Vec2, big = false): void {
    const S = this.textScale;
    const st = this.floatStyle(text, color, big);
    const ck = `${S}|${st.fill}|${st.size}|${st.pill ?? ''}|${text}`;
    let sprite = this.floatCache.get(ck);
    if (!sprite) {
      const font = `800 ${st.size}px ${GAME_MONO}`;
      const probe = makeCanvas(1, 1).getContext('2d')!;
      probe.font = font;
      const tw = Math.ceil(probe.measureText(text).width);
      const padX = st.pill ? 8 : 5;
      const w = tw + padX * 2 + 2;
      const hgt = Math.round(st.size * 1.5) + (st.pill ? 4 : 2);
      const c = makeCanvas(w * S, hgt * S);
      const ctx = c.getContext('2d')!;
      ctx.scale(S, S);
      if (st.pill) {
        ctx.fillStyle = st.pill;
        ctx.beginPath();
        roundRectPath(ctx, 1, 1, w - 2, hgt - 2, (hgt - 2) / 2);
        ctx.fill();
      }
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      if (st.stroke) {
        ctx.lineWidth = st.stroke;
        ctx.strokeStyle = 'rgba(8,6,4,0.95)';
        ctx.strokeText(text, w / 2, hgt / 2 + 1);
      }
      ctx.fillStyle = st.fill;
      ctx.fillText(text, w / 2, hgt / 2 + 1);
      sprite = { canvas: c, ax: Math.round((w / 2) * S), ay: Math.round((hgt / 2) * S) };
      if (this.floatCache.size > 160) this.floatCache.clear();
      this.floatCache.set(ck, sprite);
    }
    const s = tileToScreen(at.x, at.y);
    // Stack texts that arrive together instead of overlapping.
    const stack = this.floats.filter((f) => f.t < 0.25).length;
    this.floats.push({ t: -stack * 0.18, duration: 1.3, data: { sprite, wx: s.x, wy: s.y - 74 } });
  }

  /** Expanding ring where the player clicked to move. */
  clickAt(tile: Vec2): void {
    this.clicks.push({ t: 0, duration: 0.45, data: { ...tile } });
  }

  /** Burst of sparkles where loot was picked up. */
  burst(tile: Vec2, rarityIndex: number): void {
    const s = tileToScreen(tile.x, tile.y);
    this.burstAt(s.x, s.y, 10, rarityIndex);
  }

  private burstAt(wx: number, wy: number, z: number, rarityIndex: number): void {
    const s = { x: wx, y: wy };
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 30 + Math.random() * 60;
      this.particles.spawn(PType.Sparkle, s.x, s.y, z, Math.cos(a) * v, Math.sin(a) * v * 0.5, 40 + Math.random() * 60, 0.6 + Math.random() * 0.5, 1, rarityIndex);
    }
  }

  private updateEnv(st: FrameState): void {
    if (!st.farm) return;
    const { village, content } = st.farm;
    const t = timeOf(village.gameMs, content.rules);
    const w = weatherToday(village, content);
    // Rain falls on some areas only: it rains here when the area under the player is one of them.
    const areas = rainAreasToday(village, content);
    const here = areaAt(st.world.regionAt, st.world.width, st.player.x, st.player.y);
    const wet = w.sky === 'rain' && areas.has(here);
    this.env = { night: t.night, rain: wet && w.severe !== 'blizzard', cloudy: w.sky !== 'sun', fog: w.fogNight && t.night > 0.2, snow: wet && w.severe === 'blizzard', storm: wet && w.severe === 'storm', season: t.season };
    this.rainAreas = areas;
    this.sky = w.sky;
  }

  private emitParticles(st: FrameState): void {
    const { dt } = st;
    const p = this.particles;
    const e = this.emit;
    // Rain: drops start above the view and fall onto it.
    if (this.env.rain) {
      const n = Math.min(24, Math.round(dt * 150 * (this.viewW * this.viewH) / 1_000_000));
      for (let i = 0; i < n; i++) {
        p.spawn(PType.Rain, this.cam.x + (Math.random() - 0.5) * (this.viewW + 80), this.cam.y + (Math.random() - 0.5) * this.viewH, 260 + Math.random() * 80, -60, 0, -700, 1, 1);
      }
    }
    // Blizzard: dense swirling snow.
    if (this.env.snow) {
      const n = Math.min(40, Math.round(dt * 260 * (this.viewW * this.viewH) / 1_000_000));
      for (let i = 0; i < n; i++) {
        p.spawn(PType.Snow, this.cam.x + (Math.random() - 0.3) * (this.viewW + 160), this.cam.y + (Math.random() - 0.5) * this.viewH, 240 + Math.random() * 120, 40, 0, -90 - Math.random() * 60, 2, 1);
      }
    }
    // Thunderstorm: now and then a flash (two quick pulses) lights the whole scene.
    if (this.env.storm) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.lightning = 1;
        this.nextBolt = 5 + Math.random() * 10;
      }
    }
    this.lightning = Math.max(0, this.lightning - dt * 3.2);
    // Night fog drifting in from the wilds.
    if (this.env.fog && p.countOf(PType.Fog) < 7 && Math.random() < dt * 2) {
      p.spawn(PType.Fog, this.cam.x + (Math.random() - 0.6) * this.viewW, this.cam.y + (Math.random() - 0.5) * this.viewH, 6, 0, 0, 0, 12 + Math.random() * 6, 6 + Math.random() * 3);
    }
    e.smoke += dt;
    while (e.smoke > 0.35) {
      e.smoke -= 0.35;
      for (const c of this.chimneys) {
        p.spawn(PType.Smoke, c.x + (Math.random() - 0.5) * 4, c.y, 0, 3 + Math.random() * 3, 0, 16 + Math.random() * 8, 2.4, 0.35 + Math.random() * 0.15);
      }
    }
    e.spark += dt;
    while (e.spark > 0.12) {
      e.spark -= 0.12;
      for (const f of this.forges) {
        if (Math.random() < 0.6) {
          p.spawn(PType.Spark, f.x, f.y + 6, 4, (Math.random() - 0.3) * 50, (Math.random() - 0.2) * 20, 60 + Math.random() * 60, 0.7 + Math.random() * 0.5, 1);
        }
      }
    }
    // The lit beacon: a steady column of sparks, taller once the mirror is up.
    const lit = st.farm?.village.beacon.stage ?? 0;
    if (lit > 0 && this.beaconFlame) {
      e.beacon += dt;
      const every = lit > 1 ? 0.03 : 0.05;
      while (e.beacon > every) {
        e.beacon -= every;
        const f = this.beaconFlame;
        p.spawn(PType.Spark, f.x + (Math.random() - 0.5) * 14, f.y + 4, 2, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 6, 50 + Math.random() * (lit > 1 ? 90 : 50), 0.6 + Math.random() * 0.6, 1.3);
      }
    }
    // Glints on pond water.
    for (const pd of st.world.ponds) {
      if (Math.random() < dt * 1.5 * pd.w * pd.h * 0.25) {
        const s = tileToScreen(pd.x0 + Math.random() * pd.w - 0.5, pd.y0 + Math.random() * pd.h - 0.5);
        p.spawn(PType.Sparkle, s.x, s.y, 1, 0, 0, 2, 0.8, 0.45, 0);
      }
    }
    // Ambient fireflies around the camera.
    if (p.countOf(PType.Mote) < 8 + this.env.night * 26 && Math.random() < dt * (3 + this.env.night * 10)) {
      p.spawn(
        PType.Mote,
        this.cam.x + (Math.random() - 0.5) * this.viewW,
        this.cam.y + (Math.random() - 0.5) * this.viewH,
        10 + Math.random() * 40,
        0,
        0,
        0,
        4 + Math.random() * 4,
        0.6 + Math.random() * 0.6,
      );
    }
    // Footstep dust.
    if (st.player.moving) {
      e.dust += dt;
      while (e.dust > 0.09) {
        e.dust -= 0.09;
        const s = tileToScreen(st.player.x, st.player.y);
        p.spawn(PType.Dust, s.x + (Math.random() - 0.5) * 8, s.y + 2, 0, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 8, 4, 0.5, 0.5);
      }
    }
    // Loot sparkles rising through the beam.
    e.sparkle += dt;
    while (e.sparkle > 0.25) {
      e.sparkle -= 0.25;
      for (const l of st.world.loot) {
        if (st.lootTaken.has(l.id)) continue;
        const s = tileToScreen(l.x, l.y);
        const ri = rarityIndex(l.defId);
        p.spawn(PType.Sparkle, s.x + (Math.random() - 0.5) * 10, s.y, 4, 0, 0, 30 + Math.random() * 20, 1.2, 0.8, ri);
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, st: FrameState, cssW: number, cssH: number): void {
    this.viewW = cssW;
    this.viewH = cssH;
    const S = this.scale;

    // Smoothed camera, pixel-snapped in device space.
    const target = tileToScreen(st.player.x, st.player.y);
    target.y -= 20;
    if (!this.camReady) {
      this.cam = { ...target };
      this.camReady = true;
    } else {
      // While the view turns, the camera sticks to the player so the world swings around them.
      const turning = getViewAngle() !== this.lastView || getZoom() !== this.lastZoom;
      const k = turning ? 1 : 1 - Math.exp(-st.dt * 8);
      this.cam.x += (target.x - this.cam.x) * k;
      this.cam.y += (target.y - this.cam.y) * k;
    }
    this.lastView = getViewAngle();
    this.lastZoom = getZoom();
    this.cfx.update(st.dt);
    const sh = this.cfx.shakeOffset();
    const ox = Math.round((cssW / 2 - this.cam.x + sh.x) * S);
    const oy = Math.round((cssH / 2 - this.cam.y + sh.y) * S);
    const X = (wx: number) => Math.round(wx * S) + ox;
    const Y = (wy: number) => Math.round(wy * S) + oy;
    const view = {
      minX: this.cam.x - cssW / 2 - 8,
      maxX: this.cam.x + cssW / 2 + 8,
      minY: this.cam.y - cssH / 2 - 8,
      maxY: this.cam.y + cssH / 2 + 8,
    };

    this.updateEnv(st);
    this.emitParticles(st);
    this.particles.update(st.dt, st.time);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const devW = ctx.canvas.width;
    const devH = ctx.canvas.height;

    // 1. The world itself is 3D; this canvas only holds what floats over it. With no 3D there is nothing to show (GameCanvas covers the screen).
    ctx.clearRect(0, 0, devW, devH);
    const sc3 = this.scene3d;
    if (!sc3) return;
    sc3.begin();
    sc3.update(st.farm?.village, st.farm?.content);

    // 2a. The player's plot: boundary, tilled soil (dry or wet).
    if (st.farm) this.drawPlot(ctx, X, Y, st.farm.village, st.farm.content);

    // 2. Ground-level overlays: hover tile, move target, dust.
    if (st.hover) {
      // A workshop is a whole building: show all of its footprint as the thing that will open, not one tile of it.
      const stn = st.world.stations.find((q) => q.x === st.hover!.x && q.y === st.hover!.y);
      const body = stn && [...st.world.props, ...st.world.structures].find((q) => q.x === stn.x && q.y === stn.y);
      if (body) this.fillFootprint(ctx, X, Y, body, 'rgba(255,209,102,0.22)', '#ffd166');
      else this.strokeTile(ctx, X, Y, st.hover, st.world.blocked[st.hover.y]?.[st.hover.x] ? 'rgba(255,120,120,0.7)' : 'rgba(255,255,255,0.6)');
    }
    if (st.queue) for (const q of st.queue) this.strokeTile(ctx, X, Y, q, 'rgba(255,209,102,0.55)', 0.8);
    if (st.aim && !(st.focus && st.focus.x === st.aim.x && st.focus.y === st.aim.y)) this.strokeTile(ctx, X, Y, st.aim, 'rgba(255,255,255,0.35)', 0.85);
    if (st.cursor) {
      const k = 0.5 + 0.5 * Math.sin(st.time * 6);
      this.strokeTile(ctx, X, Y, st.cursor, `rgba(120,220,255,${0.7 + k * 0.3})`, 1);
      this.strokeTile(ctx, X, Y, st.cursor, 'rgba(120,220,255,0.3)', 0.6);
    }
    if (st.focus && !st.cursor) {
      // A dotted line from the player's feet to the target: which tile E acts on.
      const a = tileToScreen(st.player.x, st.player.y);
      const b = tileToScreen(st.focus.x, st.focus.y);
      ctx.save();
      ctx.setLineDash([2 * this.scale, 4 * this.scale]);
      ctx.strokeStyle = 'rgba(255,209,102,0.6)';
      ctx.lineWidth = 1.5 * this.scale;
      ctx.beginPath();
      ctx.moveTo(X(a.x), Y(a.y));
      ctx.lineTo(X(b.x), Y(b.y));
      ctx.stroke();
      ctx.restore();
    }
    if (st.focus && !st.cursor) {
      const k = 0.5 + 0.5 * Math.sin(st.time * 6);
      this.strokeTile(ctx, X, Y, st.focus, `rgba(255,209,102,${0.65 + k * 0.35})`, 0.92 + k * 0.08);
      this.strokeTile(ctx, X, Y, st.focus, 'rgba(255,209,102,0.25)', 0.7);
    }
    if (st.target) {
      const pulse = 0.75 + 0.25 * Math.sin(st.time * 8);
      this.strokeTile(ctx, X, Y, st.target, `rgba(141,245,141,${pulse})`, 0.6);
    }
    advanceTweens(this.clicks, st.dt);
    for (const c of this.clicks) {
      const t = progress(c);
      this.strokeTile(ctx, X, Y, c.data, `rgba(141,245,141,${(1 - t) * 0.9})`, lerp(0.3, 1.1, easeOutCubic(t)));
    }
    this.drawParticles(ctx, X, Y, view, true);

    // 3. Everything standing on the ground, depth sorted.
    const list = this.drawables;
    list.length = 0;
    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];
      if (p.hidden || p.maxX < view.minX || p.minX > view.maxX || p.maxY < view.minY || p.minY > view.maxY) continue;
      list.push({ depth: p.depth, kind: 0, index: i });
    }
    st.world.npcs.forEach((n, i) => n.hidden || list.push({ depth: n.x + n.y + 0.01, kind: 2, index: i }));
    st.others?.forEach((o, i) => list.push({ depth: o.x + o.y + 0.005, kind: 12, index: i }));
    if (this.otherMotion.size && (!st.others || this.otherMotion.size > st.others.length + 8)) {
      const here = new Set(st.others?.map((o) => o.id));
      for (const id of [...this.otherMotion.keys()]) if (!here.has(id)) this.otherMotion.delete(id);
    }
    st.world.loot.forEach((l, i) => {
      if (!st.lootTaken.has(l.id)) list.push({ depth: l.x + l.y - 0.05, kind: 3, index: i });
    });
    if (st.farm) {
      // index = plot * 1000 + tile, decoded when drawn.
      st.farm.village.plots.forEach((p, pi) =>
        p.tiles.forEach((t, i) => {
          if (t.crop) list.push({ depth: p.x0 + (i % p.w) + p.y0 + Math.floor(i / p.w) - 0.1, kind: 5, index: pi * 1000 + i });
        }),
      );
    }
    st.monsters?.forEach((m, i) => list.push({ depth: m.x + m.y + 0.03, kind: 7, index: i }));
    st.projectiles?.forEach((p, i) => list.push({ depth: p.x + p.y + 0.04, kind: 11, index: i }));
    if (st.hazards?.length) list.push({ depth: -1e5, kind: 13, index: 0 }); // on the ground, under everything standing on it
    st.chests?.forEach((c, i) => list.push({ depth: c.x + c.y + 0.02, kind: 9, index: i }));
    list.push({ depth: st.player.x + st.player.y + 0.02, kind: 4, index: 0 });
    list.sort((a, b) => a.depth - b.depth);

    for (const d of list) {
      switch (d.kind) {
        case 0: {
          const p = this.props[d.index];
          const station = p.id && st.farm ? st.farm.village.stations[p.id] : undefined;
          if (station) this.drawStationBadge(ctx, station, X(p.wx), Y(p.wy), st);
          break;
        }
        case 2: {
          const n = st.world.npcs[d.index];
          const s = tileToScreen(n.x, n.y);
          const b = this.bubbles.get(n.id) ?? { shown: 0, facing: -1 as const };
          // Notice the player: turn toward them and pop the talk bubble in.
          const near = Math.hypot(st.player.x - n.x, st.player.y - n.y) < NOTICE_RANGE;
          if (near) b.facing = sideOf(st.player.x - n.x, st.player.y - n.y) >= 0 ? 1 : -1;
          b.shown = Math.max(0, Math.min(1, b.shown + (near ? 1 : -1) * st.dt * 3.5));
          this.bubbles.set(n.id, b);
          const bx = X(s.x);
          const by = Y(s.y);
          if (!near && n.facing) b.facing = n.facing;
          const stepping = !!n.moving || (n.phase !== undefined && n.phase !== 0 && n.phase !== 0.5 && n.phase !== 1);
          sc3.character(`npc:${n.id}`, `${n.id}:${sc3.styleKey(n.id)}`, sc3.human({ who: n.id, pal: NPC_PALETTES[n.id] ?? { skin: '#f1c9a5', hair: n.hair, tunic: n.body, pants: '#3b2c22', boots: '#2a1a10' } }), n.x, n.y, { time: st.time + n.id.length, moving: stepping, phase: n.phase ?? 0, speed: stepping ? 1.7 : 0, extra: near ? 1 : 0 }, { look: near ? { x: st.player.x, y: st.player.y } : null });
          // Speech bubble: small and faint at a distance, pops to full size up close.
          // The resident the current goal is about gets a bigger gold "!" that stays bright from afar.
          const wanted = st.farm ? questNpc(st.farm.village, st.farm.content) === n.id : false;
          const k = (0.55 + 0.45 * easeOutBack(b.shown)) * (wanted ? 1.3 : 1);
          const head = realHeightOf(n.id);
          const my = this.headY(by, (wanted ? 22 : 16) + Math.sin(st.time * (wanted ? 4.5 : 3) + n.y) * (wanted ? 5 : 3) + b.shown * 4, head);
          ctx.globalAlpha = wanted ? 1 : 0.55 + 0.45 * b.shown;
          this.blitScaled(ctx, wanted ? this.fx.talkQuest : this.fx.talk, bx, my, k);
          ctx.globalAlpha = 1;
          this.nameTag(ctx, n.name, bx, this.headY(by, 0, head), '#ffe3a3');
          break;
        }
        case 3: {
          const l = st.world.loot[d.index];
          const s = tileToScreen(l.x, l.y);
          const rarity = ITEM_DEFS[l.defId]?.rarity ?? 'common';
          const bx = X(s.x);
          const by = Y(s.y);
          const pulse = 0.5 + 0.5 * Math.sin(st.time * 3 + l.x);
          this.blit(ctx, this.fx.shadowSmall, bx, by);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.35 + pulse * 0.3;
          this.blit(ctx, this.fx.beams[rarity], bx, by);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          this.blit(ctx, this.fx.gems[rarity], bx, by - Math.round((16 + pulse * 4) * S));
          break;
        }
        case 5: {
          const plot = st.farm!.village.plots[Math.floor(d.index / 1000)];
          const ti = d.index % 1000;
          const t = plot.tiles[ti];
          const def = st.farm!.content.cropById.get(t.crop!.id);
          if (!def) break;
          const x = plot.x0 + (ti % plot.w);
          const y = plot.y0 + Math.floor(ti / plot.w);
          const s = tileToScreen(x, y);
          const g = t.crop!.growth;
          const stage = g >= 1 ? 3 : Math.min(2, Math.floor(g * 3));
          if (stage === 3 && Math.sin(st.time * 1.3 + x * 2.1 + y * 1.3) > 0.97) {
            this.particles.spawn(PType.Sparkle, s.x + (Math.random() - 0.5) * 12, s.y - 6, 18, 0, 0, 20, 0.7, 0.7, 0);
          }
          break;
        }
        case 7: {
          const m = st.monsters![d.index];
          const sp = tileToScreen(m.x, m.y);
          ctx.globalAlpha = m.state === 'dead' ? Math.max(0, m.t / 0.6) : 1;
          if (m.state === 'windup' && m.atk) this.drawTelegraph(ctx, m, X, Y, st.time);
          const mscale = st.farm?.content.combat.monsters[m.kind].scale ?? 1;
          {
            const mdef = st.farm?.content.combat.monsters[m.kind];
            const aiming = m.state === 'windup' || m.state === 'act';
            // A slime is a dome with a face on one side: turned away it looks like a broken model, so it keeps facing the camera's half.
            const eye = (mdef?.sprite ?? m.kind) === 'slime' ? unrotateDelta(1, 1) : null;
            sc3.character(`mon:${m.id}`, `${m.kind}:${sc3.monsterSig(m.kind)}`, sc3.monster(m.kind, mdef?.sprite ?? m.kind, mscale), m.x, m.y, { time: st.time + m.id, moving: m.state === 'chase' || m.state === 'act' || m.state === 'recover' && m.kx !== 0, phase: m.phase / 4, speed: 1, state: m.state, atk: m.atk?.type, flash: m.hitT > 0 ? 'hit' : (m.state === 'windup' || (m.state === 'act' && m.atk?.type === 'charge')) && Math.floor(st.time * 4) % 2 === 0 ? 'wind' : 'none' }, { look: aiming ? { x: m.ax, y: m.ay } : m.state === 'dead' || m.state === 'idle' ? null : { x: st.player.x, y: st.player.y }, shadow: 0.45 * Math.max(1, mscale * 0.9), lift: m.state === 'act' && m.atk?.type === 'pounce' ? Math.sin((1 - Math.max(0, m.t) / 0.18) * Math.PI) * 0.8 : 0, scale: m.state === 'dead' ? Math.max(0.01, m.t / 0.6) : 1, face: eye ? { yaw: Math.atan2(eye.x, eye.y), spread: Math.PI / 4 } : undefined });
          }
          ctx.globalAlpha = 1;
          if (m.state === 'dead') break;
          if (m.stun > 0) {
            // Stars circling over a stunned monster.
            ctx.fillStyle = '#9fd3f0';
            for (let i = 0; i < 3; i++) {
              const a = st.time * 5 + (i * Math.PI * 2) / 3;
              const sx = X(sp.x) + Math.cos(a) * 12 * S;
              const sy = Y(sp.y) - ((m.kind === 'wraith' ? 50 : 38) * (st.farm?.content.combat.monsters[m.kind].scale ?? 1) + Math.sin(a) * 3) * S;
              ctx.fillRect(sx - 2 * S, sy - 2 * S, 4 * S, 4 * S);
            }
          }
          if (m.burnT > 0 && Math.random() < 0.35) this.cfx.burst({ x: m.x, y: m.y }, '#ff9a3c', 1, 25, 70, 0.4, 2);
          const def = st.farm?.content.combat.monsters[m.kind];
          // Fixed rest-pose height (never the animated bounds), grown with the zoom like the model, plus a constant gap.
          const top = ((def?.boss ? 104 : m.kind === 'wraith' ? 52 : 36) * (def?.scale && !def.boss ? def.scale : def?.boss ? Math.max(1, (def.scale ?? 1) * 0.75) : 1) * getZoom() + TAG_GAP) * S;
          const focused = st.focusMonster === m;
          if (m.hp < m.maxHp || focused || def?.boss) {
            const w = (def?.boss ? 60 : 28) * S;
            const bx = X(sp.x) - w / 2;
            const by = Y(sp.y) - top;
            ctx.fillStyle = 'rgba(10,6,6,0.85)';
            ctx.fillRect(bx - S, by - S, w + 2 * S, 5 * S);
            ctx.fillStyle = m.enraged ? '#ff7a2a' : '#e04848';
            ctx.fillRect(bx, by, w * Math.max(0, m.hp / m.maxHp), 3 * S);
            if (m.bleedT > 0) {
              ctx.fillStyle = '#ff2d2d';
              ctx.fillRect(bx, by + 4 * S, w * Math.min(1, m.bleedT / 4), S);
            }
          }
          if (focused) this.strokeTile(ctx, X, Y, { x: Math.round(m.x), y: Math.round(m.y) }, 'rgba(255,110,90,0.9)');
          if (m.state === 'stagger') {
            ctx.font = `bold ${12 * this.textScale}px ${GAME_MONO}`;
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffe9a3';
            ctx.fillText('✦', X(sp.x), Y(sp.y) - top - 6 * S);
          }
          if (m.state === 'windup') {
            ctx.font = `bold ${14 * this.textScale}px ${GAME_MONO}`;
            ctx.textAlign = 'center';
            const style = ATTACK_STYLE[m.atk?.type ?? 'swing'] ?? ATTACK_STYLE.swing;
            ctx.fillStyle = `rgb(${elementOf(m.atk)?.rgb ?? style.rgb})`;
            ctx.strokeStyle = 'rgba(10,6,6,0.9)';
            ctx.lineWidth = 3 * S;
            const label = `${style.icon} ${m.atk?.name ?? style.name}`;
            ctx.strokeText(label, X(sp.x), Y(sp.y) - top - 8 * S);
            ctx.fillText(label, X(sp.x), Y(sp.y) - top - 8 * S);
          }
          break;
        }
        case 13: {
          drawHazards(ctx, st.hazards!, X, Y, S, st.time);
          break;
        }
        case 11: {
          const b = st.projectiles![d.index];
          const el = b.atk?.fx ? ELEMENT[b.atk.fx as AttackElement] : undefined;
          const sp = tileToScreen(b.x, b.y);
          const x = X(sp.x);
          const y = Y(sp.y) - 18 * S;
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(x, y, 0, x, y, 11 * S);
          g.addColorStop(0, 'rgba(255,255,255,0.95)');
          g.addColorStop(0.35, el ? `rgba(${el.rgb},0.85)` : 'rgba(180,140,255,0.8)');
          g.addColorStop(1, el ? `rgba(${el.rgb},0)` : 'rgba(120,80,220,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, 11 * S, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          break;
        }
        case 9: {
          const c = st.chests![d.index];
          if (st.focusChest === c) this.strokeTile(ctx, X, Y, { x: Math.round(c.x), y: Math.round(c.y) }, 'rgba(255,220,120,0.95)');
          break;
        }
        case 12: {
          const o = st.others![d.index];
          const s = tileToScreen(o.x, o.y);
          const bx = X(s.x);
          const by = Y(s.y);
          const m = stepOtherMotion(this.otherMotion.get(o.id), o.x, o.y, st.dt);
          this.otherMotion.set(o.id, m);
          const look = otherLook(o.id);
          const stepping = isStepping(m);
          sc3.character(`other:${o.id}`, `other:${sc3.styleKey('player')}`, sc3.human({ who: 'player', pal: { ...PLAYER, cape: look.tunic, scarf: look.tunic } }), o.x, o.y, { time: st.time, moving: stepping, phase: m.phase, speed: m.speed }, { heading: m.heading });
          // A coloured ring under the feet tells players apart, and the name floats above.
          ctx.save();
          ctx.globalAlpha = 0.8;
          ctx.strokeStyle = look.ring;
          ctx.lineWidth = 2 * S;
          ctx.beginPath();
          ctx.ellipse(bx, by, 18 * S, 8 * S, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
          this.nameTag(ctx, o.name, bx, this.headY(by, 0), '#f4ecd8');
          if (o.say) this.speechBubble(ctx, o.say, bx, this.headY(by, 14));
          ctx.restore();
          break;
        }
        case 4: {
          const pl = st.player;
          const s = tileToScreen(pl.x, pl.y);
          const bx = X(s.x);
          const by = Y(s.y);
          this.blit(ctx, this.fx.ring, bx, by);
          const stepping = pl.speed > IDLE_SPEED || (pl.phase !== 0 && pl.phase !== 0.5);
          this.poseBody(st, stepping);
          const guard = st.buffs?.guard ?? 0;
          const rally = st.buffs?.rally ?? 0;
          if (guard > 0) {
            // A shield bubble that shimmers, and blinks out in its last second.
            const fade = guard < 1 ? (Math.floor(st.time * 10) % 2 ? 0.4 : 1) : 1;
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.28 * fade;
            ctx.fillStyle = '#7ec8ff';
            ctx.beginPath();
            ctx.ellipse(bx, by - 14 * S, 17 * S, 22 * S, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = (0.7 + 0.2 * Math.sin(st.time * 6)) * fade;
            ctx.strokeStyle = '#bfe6ff';
            ctx.lineWidth = 1.6 * S;
            ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
          }
          if (rally > 0) {
            // A warm aura at the feet and embers rising off the wanderer.
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.35 + 0.15 * Math.sin(st.time * 7);
            ctx.strokeStyle = '#ffb347';
            ctx.lineWidth = 2.2 * S;
            ctx.beginPath();
            ctx.ellipse(bx, by, 20 * S, 9 * S, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
            if (Math.random() < 0.3) this.cfx.burst({ x: pl.x, y: pl.y }, '#ffb347', 1, 18, 60, 0.6, 2.2);
          }
          if (st.playerName) this.nameTag(ctx, st.playerName, bx, this.headY(by, 0), '#9fe3c0');
          if (st.work) this.workBar(ctx, bx, this.headY(by, 16), st.work.p);
          break;
        }
      }
    }

    {
      sc3.syncFarm(st.farm?.village, st.farm?.content, st.chests, st.time);
      const g = screenToTile(this.cam.x, this.cam.y);
      const world3 = st.world;
      sc3.setSky(this.sky === 'rain' ? (this.env.storm ? 0.95 : 0.75) : this.sky === 'cloudy' ? 0.5 : 0.1, (x, z) => (this.sky === 'rain' && this.rainAreas.has(areaAt(world3.regionAt, world3.width, x, z)) ? 1 : 0));
      // The ground shows the weather: wet and puddles in rain, snow in a blizzard (a dusting all winter), light pools in clear daytime.
      sc3.setGroundWeather({ wet: this.env.rain ? 1 : 0, snow: this.env.snow ? 1 : this.env.season === 3 ? 0.45 : 0, sun: this.sky === 'sun' ? Math.max(0, 1 - this.env.night * 2.2) : 0 });
      sc3.setSeason(this.env.season);
      sc3.working = st.work ?? null;
      try {
        sc3.render(g.x, g.y, cssW, cssH, this.env.night, this.env.rain ? 1 : 0, st.time, getViewAngle());
        this.render3dFails = 0;
      } catch (e) {
        // A 3D frame that keeps failing leaves an empty world under the HUD: after a few in a row, give the scene up and say so.
        if (++this.render3dFails >= 20) {
          console.warn('[starlight-world] 3D rendering keeps failing', e);
          this.scene3d = null;
          this.render3dFails = 0;
          this.lost3d = String((e as Error)?.message ?? e).slice(0, 90);
        }
      }
    }

    // 3b. Sky: darken for night and bad weather with one multiply fill, so
    // the lights drawn next stay bright against it.
    const env = this.env;
    if (env.snow) {
      // White-out: the blizzard thickens the air.
      ctx.fillStyle = 'rgba(214,228,250,0.1)';
      ctx.fillRect(0, 0, devW, devH);
    }
    if (this.lightning > 0.02) {
      const pulse = this.lightning > 0.6 ? 1 : this.lightning > 0.4 ? 0.2 : 0.7 * this.lightning;
      ctx.fillStyle = `rgba(235,240,255,${(0.28 * pulse * this.lightning).toFixed(3)})`;
      ctx.fillRect(0, 0, devW, devH);
    }
    // 5. Tweened effects over everything.
    // A hung rod's float near the pond's front edge.
    const rod = st.farm?.village.autoFish;
    const rodPond = rod && st.world.ponds.find((p) => p.id === rod.pond);
    if (rodPond) this.drawBobber(ctx, X, Y, st, { x: rodPond.x0, y: rodPond.y0 + rodPond.h - 1, bite: false });
    if (st.bobber) this.drawBobber(ctx, X, Y, st, st.bobber);
    if (st.timers && st.farm) this.drawTimers(ctx, X, Y, st);
    if (st.ghost) this.drawGhost(ctx, X, Y, st.ghost);
    // Combat effects: slashes, rings, waves, sparks.
    this.cfx.draw(ctx, X, Y, S);
    this.drawPickups(ctx, X, Y, st);
    this.drawFloats(ctx, X, Y, st);

    // 6. Airborne particles: smoke, sparks, fireflies, sparkles.
    this.drawParticles(ctx, X, Y, view, false);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // 7. Screen overlays: red when hurt or close to death.
    const vv = st.farm?.village;
    const low = vv && st.farm ? Math.max(0, 1 - (vv.combat.hp / maxHp(vv, st.farm.content)) / 0.3) : 0;
    this.cfx.drawOverlay(ctx, devW, devH, vv && vv.combat.hp < maxHp(vv, st.farm!.content) * 0.3 ? low : 0, st.time);
  }


  /** Tall buildings and cliffs, as footprints with a height in tiles: the 2D overlays hide behind them. */
  private occluderList(): { x: number; y: number; w: number; h: number; H: number }[] {
    const key = `${this.world.structSig}|${this.world.props.length}`;
    if (this.occKey === key) return this.occ;
    const HEIGHT: Partial<Record<string, number>> = { house: 3.4, barn: 3, coop: 2.1, forge: 2.4, sawmill: 2.4, kiln: 2.4, mill: 2.8, smokehouse: 2.4, dairy: 2.4, harvester: 2 };
    this.occ = [];
    for (const p of [...this.world.props, ...this.world.structures]) {
      const H = p.kind === 'cliff' ? (p.tier ?? 1) * 0.9 + 0.2 : HEIGHT[p.kind];
      if (H) this.occ.push({ x: p.x, y: p.y, w: p.w, h: p.h, H });
    }
    this.occKey = key;
    return this.occ;
  }

  /** Whether a point (a tile, `lift` tiles up) is hidden from the camera behind a building or cliff. */
  private hiddenBehind(tx: number, ty: number, lift = 0): boolean {
    const a = getViewAngle();
    const ux = (Math.cos(a) + Math.sin(a)) / Math.SQRT2;
    const uy = (Math.cos(a) - Math.sin(a)) / Math.SQRT2;
    const base = groundHeight(tx, ty) + lift;
    for (const o of this.occluderList()) {
      if (tx < o.x - 8 || tx > o.x + o.w + 8 || ty < o.y - 8 || ty > o.y + o.h + 8) continue;
      const top = o.H + groundHeight(o.x + (o.w - 1) / 2, o.y + (o.h - 1) / 2);
      for (let t = 0.3; t <= 7; t += 0.3) {
        const px = tx + ux * t;
        const py = ty + uy * t;
        if (px >= o.x - 0.5 && px < o.x + o.w - 0.5 && py >= o.y - 0.5 && py < o.y + o.h - 0.5 && base + 0.577 * t < top) return true;
      }
    }
    return false;
  }

  /** Clips later drawing so it does not show through the silhouettes of buildings that stand in front of (tx, ty). Pair with ctx.restore(). */
  private clipBehindBuildings(ctx: CanvasRenderingContext2D, X: (n: number) => number, Y: (n: number) => number, tx: number, ty: number): void {
    ctx.save();
    const here = tileToScreen(tx, ty).y;
    const polys: Vec2[][] = [];
    for (const o of this.occluderList()) {
      const c = tileToScreen(o.x + (o.w - 1) / 2, o.y + (o.h - 1) / 2);
      if (c.y <= here || Math.abs(o.x - tx) > 14 || Math.abs(o.y - ty) > 14) continue;
      const pts: Vec2[] = [];
      for (const [cx, cy] of [[o.x - 0.5, o.y - 0.5], [o.x + o.w - 0.5, o.y - 0.5], [o.x + o.w - 0.5, o.y + o.h - 0.5], [o.x - 0.5, o.y + o.h - 0.5]]) {
        const g = tileToScreen(cx, cy);
        pts.push({ x: g.x, y: g.y }, { x: g.x, y: g.y - o.H * ELEV_PX });
      }
      polys.push(convexHull(pts));
    }
    if (!polys.length) return;
    ctx.beginPath();
    ctx.rect(-1e5, -1e5, 2e5, 2e5);
    for (const poly of polys) {
      poly.forEach((q, i) => (i ? ctx.lineTo(X(q.x), Y(q.y)) : ctx.moveTo(X(q.x), Y(q.y))));
      ctx.closePath();
    }
    ctx.clip('evenodd');
  }

  private drawPlot(ctx: CanvasRenderingContext2D, X: (n: number) => number, Y: (n: number) => number, v: VillageState, content: Content): void {
    for (const p of v.plots) {
      this.clipBehindBuildings(ctx, X, Y, p.x0 + (p.w - 1) / 2, p.y0 + (p.h - 1) / 2);
      this.drawOnePlot(ctx, X, Y, p, parcelUnlockStage(p.id, content) > v.beacon.stage);
      ctx.restore();
    }
  }

  /**
   * Outline by tenure — owned: solid gold; rented: dashed cream; free land:
   * faint dashes and a "for rent" sign; locked for unpaid rent: dashed red.
   */
  private drawOnePlot(ctx: CanvasRenderingContext2D, X: (n: number) => number, Y: (n: number) => number, p: VillageState['plots'][number], sealed = false): void {
    const S = this.scale;
    const { x0, y0, w, h } = p;
    const a = tileToScreen(x0 - 0.5, y0 - 0.5);
    const b = tileToScreen(x0 + w - 0.5, y0 - 0.5);
    const c = tileToScreen(x0 + w - 0.5, y0 + h - 0.5);
    const d = tileToScreen(x0 - 0.5, y0 + h - 0.5);
    ctx.save();
    if (p.tenure !== 'own') ctx.setLineDash(p.tenure === 'none' ? [3 * S, 6 * S] : [6 * S, 5 * S]);
    // Sealed: wild land beyond the beacon's light, opens when a beacon stage is lit.
    ctx.strokeStyle = sealed
      ? 'rgba(150,140,190,0.35)'
      : p.locked
      ? 'rgba(255,110,90,0.75)'
      : p.tenure === 'own'
        ? 'rgba(255,209,102,0.7)'
        : p.tenure === 'rent'
          ? 'rgba(255,236,190,0.45)'
          : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5 * S;
    ctx.beginPath();
    ctx.moveTo(X(a.x), Y(a.y));
    ctx.lineTo(X(b.x), Y(b.y));
    ctx.lineTo(X(c.x), Y(c.y));
    ctx.lineTo(X(d.x), Y(d.y));
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    if (p.tenure === 'none' && !sealed) {
      // Sign at the front corner of free land.
      const sc = tileToScreen(x0 + w - 1, y0 + h - 1);
      this.blit(ctx, this.fx.sign, X(sc.x), Y(sc.y));
    }
  }

  private poseBody(st: FrameState, stepping: boolean): void {
    const sc3 = this.scene3d!;
    const pl = st.player;
    const p = st.pose;
    sc3.character('player', `player:${st.weapon ?? ''}:${sc3.styleKey('player')}`, sc3.human({ who: 'player', pal: PLAYER, weapon: st.weapon }), pl.x, pl.y, { time: st.time, moving: stepping, phase: pl.phase, speed: pl.speed, pose: p, guard: (st.buffs?.guard ?? 0) > 0 || (st.buffs?.parry ?? 0) > 0, flash: p?.kind === 'hurt' && p.k < 0.4 ? 'hit' : 'none' }, { heading: pl.heading });
  }

  /** The danger area of the attack a monster is winding up; it fills as the blow nears. */
  private drawTelegraph(ctx: CanvasRenderingContext2D, m: Monster, X: (n: number) => number, Y: (n: number) => number, time: number): void {
    const a = m.atk!;
    const S = this.scale;
    const k = 1 - Math.max(0, m.t) / (m.wt || 1);
    const at = (x: number, y: number) => {
      const p = tileToScreen(x, y);
      return [X(p.x), Y(p.y)] as const;
    };
    const rgb = elementOf(a)?.rgb ?? (ATTACK_STYLE[a.type] ?? ATTACK_STYLE.swing).rgb;
    // light fill: the ring is drawn over the monster's 3D body, so a heavy fill hid the very thing you must watch
    const fill = `rgba(${rgb},${0.05 + 0.12 * k})`;
    const edge = `rgba(${rgb},0.95)`;
    ctx.lineWidth = 1.5 * S;
    ctx.fillStyle = fill;
    ctx.strokeStyle = edge;
    const circle = (cx: number, cy: number, rad: number) => {
      const rx = rad * (TILE_W / 2) * 1.414 * S * getZoom();
      const ry = rad * (TILE_H / 2) * 1.414 * S * getZoom();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * k, ry * k, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    const def = CONTENT.combat.monsters[m.kind];
    const range = def?.range ?? 1;
    switch (a.type) {
      case 'swing':
      case 'slam': {
        const [cx, cy] = at(m.x, m.y);
        circle(cx, cy, (a.radius ?? range) + 0.35);
        break;
      }
      case 'pounce': {
        const [x0, y0] = at(m.x, m.y);
        const dx = m.ax - m.x;
        const dy = m.ay - m.y;
        const l = Math.hypot(dx, dy) || 1;
        const go = Math.min(a.dist ?? 2, l);
        const lx = m.x + (dx / l) * go;
        const ly = m.y + (dy / l) * go;
        const [x1, y1] = at(lx, ly);
        ctx.setLineDash([5 * S, 4 * S]);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.setLineDash([]);
        circle(x1, y1, (a.radius ?? range + 0.45) + 0.2);
        break;
      }
      case 'charge': {
        const dx = m.ax - m.x;
        const dy = m.ay - m.y;
        const l = Math.hypot(dx, dy) || 1;
        const ux = dx / l;
        const uy = dy / l;
        const len = a.len ?? 4;
        const hw = (a.width ?? 1) / 2;
        const px = -uy * hw;
        const py = ux * hw;
        const pts = [at(m.x + px, m.y + py), at(m.x + ux * len + px, m.y + uy * len + py), at(m.x + ux * len - px, m.y + uy * len - py), at(m.x - px, m.y - py)];
        const tracePoly = (f: number) => {
          ctx.beginPath();
          const ex = [at(m.x + ux * len * f + px, m.y + uy * len * f + py), at(m.x + ux * len * f - px, m.y + uy * len * f - py)];
          ctx.moveTo(pts[0][0], pts[0][1]);
          ctx.lineTo(ex[0][0], ex[0][1]);
          ctx.lineTo(ex[1][0], ex[1][1]);
          ctx.lineTo(pts[3][0], pts[3][1]);
          ctx.closePath();
        };
        tracePoly(1);
        ctx.fill();
        ctx.stroke();
        tracePoly(k);
        ctx.fill();
        break;
      }
      case 'bolt':
      case 'volley': {
        const [x0, y0] = at(m.x, m.y);
        const base = Math.atan2(m.ay - m.y, m.ax - m.x);
        const n = a.type === 'volley' ? Math.max(2, a.count ?? 3) : 1;
        const spread = a.spread ?? 0.5;
        ctx.strokeStyle = `rgba(190,150,255,${0.35 + 0.5 * k})`;
        ctx.setLineDash([4 * S, 4 * S]);
        for (let i = 0; i < n; i++) {
          const ang = n === 1 ? base : base - spread / 2 + (spread * i) / (n - 1);
          const [x1, y1] = at(m.x + Math.cos(ang) * 5, m.y + Math.sin(ang) * 5);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        break;
      }
      case 'nova': {
        // The whole reach is shown at once (faint) with the ring's start filling out to it: step out of the band or roll through it.
        const [cx, cy] = at(m.x, m.y);
        ctx.setLineDash([6 * S, 5 * S]);
        circle(cx, cy, a.radius ?? 5);
        ctx.setLineDash([]);
        break;
      }
      case 'cone': {
        const reach = (a.radius ?? 4) + 0.35;
        const base = Math.atan2(m.ay - m.y, m.ax - m.x);
        const arc = a.arc ?? 1;
        const edgePts: (readonly [number, number])[] = [];
        for (let i = 0; i <= 14; i++) edgePts.push(at(m.x + Math.cos(base - arc / 2 + (arc * i) / 14) * reach, m.y + Math.sin(base - arc / 2 + (arc * i) / 14) * reach));
        const wedge = (f: number) => {
          const o = at(m.x, m.y);
          ctx.beginPath();
          ctx.moveTo(o[0], o[1]);
          for (const [px, py] of edgePts) ctx.lineTo(o[0] + (px - o[0]) * f, o[1] + (py - o[1]) * f);
          ctx.closePath();
        };
        wedge(1);
        ctx.fill();
        ctx.stroke();
        wedge(k);
        ctx.fill();
        break;
      }
      case 'rain': {
        // Where the markers will fall: a loose ring around where you stand now, closing in as the cast ends.
        const [cx, cy] = at(m.ax, m.ay);
        ctx.setLineDash([4 * S, 5 * S]);
        circle(cx, cy, (a.scatter ?? 3) + (a.radius ?? 1.4) * 0.6);
        ctx.setLineDash([]);
        break;
      }
      case 'line': {
        const dx = m.ax - m.x;
        const dy = m.ay - m.y;
        const l = Math.hypot(dx, dy) || 1;
        const ux = dx / l;
        const uy = dy / l;
        const len = (a.count ?? 5) * (a.dist ?? 1.6);
        const hw = (a.radius ?? 1) * 0.9;
        const px = -uy * hw;
        const py = ux * hw;
        const pts = [at(m.x + px, m.y + py), at(m.x + ux * len + px, m.y + uy * len + py), at(m.x + ux * len - px, m.y + uy * len - py), at(m.x - px, m.y - py)];
        ctx.setLineDash([5 * S, 4 * S]);
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (const q of pts.slice(1)) ctx.lineTo(q[0], q[1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      }
      case 'summon': {
        const [cx, cy] = at(m.x, m.y);
        ctx.fillStyle = `rgba(160,110,255,${0.1 + 0.2 * k})`;
        ctx.strokeStyle = 'rgba(190,150,255,0.85)';
        circle(cx, cy, 1.2 + k * 1.2 + Math.sin(time * 8) * 0.05);
        break;
      }
    }
  }

  private drawStationBadge(ctx: CanvasRenderingContext2D, station: VillageState['stations'][string], x: number, y: number, st: FrameState): void {
    const S = this.scale;
    const by = y - Math.round(64 * S);
    if (Object.keys(station.output).length) {
      const bob = Math.round(Math.sin(st.time * 3) * 2 * S);
      this.blit(ctx, this.fx.ready, x, by + bob);
      return;
    }
    const job = station.queue[0];
    if (!job || !st.farm) return;
    const rc = st.farm.content.recipeById.get(job.recipe);
    if (!rc) return;
    const done = 1 - job.leftMs / (rc.minutes * 60_000);
    ctx.lineWidth = 3 * S;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(x, by, 8 * S, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(x, by, 8 * S, -Math.PI / 2, -Math.PI / 2 + done * Math.PI * 2);
    ctx.stroke();
  }

  /** The fishing float: bobbing with rings; on a bite it dips, splashes and shows "!". */
  private drawBobber(ctx: CanvasRenderingContext2D, X: (n: number) => number, Y: (n: number) => number, st: FrameState, b: { x: number; y: number; bite: boolean }): void {
    const S = this.scale;
    const s = tileToScreen(b.x, b.y);
    const bx = X(s.x);
    const by = Y(s.y);
    const t = st.time;
    for (let i = 0; i < 2; i++) {
      const k = ((t * (b.bite ? 1.8 : 0.7) + i * 0.5) % 1 + 1) % 1;
      ctx.strokeStyle = `rgba(220,240,255,${(1 - k) * 0.6})`;
      ctx.lineWidth = 1.2 * S;
      ctx.beginPath();
      ctx.ellipse(bx, by, (4 + k * 12) * S, (2 + k * 6) * S, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const dip = b.bite ? Math.abs(Math.sin(t * 18)) * 3 : Math.sin(t * 2.4) * 1.2;
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath();
    ctx.arc(bx, by - (3 - dip) * S, 3 * S, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#d64545';
    ctx.beginPath();
    ctx.arc(bx, by - (3 - dip) * S, 3 * S, 0, Math.PI);
    ctx.fill();
    if (b.bite) {
      this.blit(ctx, this.fx.ready, bx, by - Math.round((26 + Math.sin(t * 10) * 2) * S));
      if (Math.random() < 0.3) this.particles.spawn(PType.Sparkle, s.x + (Math.random() - 0.5) * 10, s.y, 2, (Math.random() - 0.5) * 30, 0, 30 + Math.random() * 30, 0.5, 0.7, 0);
    }
  }

  /** A name floating over a head: light text with a dark outline so it reads on any ground. */
  /** A small rounded bubble with the words, sitting above the name; long lines are cut short. */
  private speechBubble(ctx: CanvasRenderingContext2D, text: string, x: number, bottom: number): void {
    const S = this.scale;
    const t = text.length > 60 ? `${text.slice(0, 59)}…` : text;
    ctx.save();
    ctx.font = `${Math.round(11 * S)}px ${GAME_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.min(ctx.measureText(t).width, 200 * S) + 14 * S;
    const h = 20 * S;
    const l = x - w / 2;
    const top = bottom - h;
    ctx.fillStyle = 'rgba(20,16,12,0.85)';
    ctx.strokeStyle = 'rgba(244,236,216,0.55)';
    ctx.lineWidth = 1 * S;
    const r = 6 * S;
    ctx.beginPath();
    ctx.moveTo(l + r, top);
    ctx.arcTo(l + w, top, l + w, bottom, r);
    ctx.arcTo(l + w, bottom, l, bottom, r);
    ctx.arcTo(l, bottom, l, top, r);
    ctx.arcTo(l, top, l + w, top, r);
    ctx.closePath();
    ctx.moveTo(x - 4 * S, bottom);
    ctx.lineTo(x, bottom + 5 * S);
    ctx.lineTo(x + 4 * S, bottom);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f4ecd8';
    ctx.fillText(t, x, top + h / 2, 200 * S);
    ctx.restore();
  }

  /**
   * The screen y of a point above a character's head: a fixed rest-pose head height in world units
   * (it scales with the zoom like the model) plus a constant pixel gap, never the animated bounds, so
   * name tags, bubbles and quest marks keep the same distance from the head at every zoom and clip.
   */
  private headY(groundY: number, lift: number, head?: number): number {
    return headAnchorY(groundY, getZoom(), this.scale, lift, head);
  }

  /** A small progress bar for a timed job (chop, mine, pick), centred on x. */
  private workBar(ctx: CanvasRenderingContext2D, x: number, y: number, p: number): void {
    const S = this.scale;
    const w = 44 * S;
    const h = 6 * S;
    ctx.save();
    ctx.fillStyle = 'rgba(10,6,6,0.85)';
    ctx.fillRect(x - w / 2 - S, y - h - S, w + 2 * S, h + 2 * S);
    ctx.fillStyle = '#f2c35b';
    ctx.fillRect(x - w / 2, y - h, w * Math.max(0, Math.min(1, p)), h);
    ctx.restore();
  }

  private nameTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string): void {
    const S = this.scale;
    ctx.save();
    ctx.font = `${Math.round(11 * S)}px ${GAME_MONO}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3 * S;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.fillStyle = color;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  /** "7'", "1h05" — compact minutes for countdown labels. */
  /** A small pill with text, drawn once per (text, colour) and cached. */
  private label(text: string, color: string): Sprite {
    const key = `${text}|${color}|${this.textScale}`;
    let sp = this.labels.get(key);
    if (sp) return sp;
    if (this.labels.size > 400) this.labels.clear();
    const S = this.textScale;
    const font = `bold 10px ${GAME_MONO}`;
    const probe = makeCanvas(1, 1).getContext('2d')!;
    probe.font = font;
    const w = Math.ceil(probe.measureText(text).width) + 8;
    const h = 13;
    const c = makeCanvas(w * S, h * S);
    const g = c.getContext('2d')!;
    g.scale(S, S);
    g.fillStyle = 'rgba(14,12,10,0.78)';
    g.beginPath();
    roundRectPath(g, 0.5, 0.5, w - 1, h - 1, 4);
    g.fill();
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(text, w / 2, h / 2 + 0.5);
    sp = { canvas: c, ax: Math.round((w / 2) * S), ay: Math.round(h * S) };
    this.labels.set(key, sp);
    return sp;
  }

  /** Countdowns over growing crops (amber = not watered today), workshop jobs and bare nodes. */
  private drawTimers(ctx: CanvasRenderingContext2D, X: (n: number) => number, Y: (n: number) => number, st: FrameState): void {
    const { village: v, content } = st.farm!;
    const fz = content.shopRules.fertilizer.speedBonus;
    for (const p of v.plots) {
      p.tiles.forEach((t, i) => {
        if (!t.crop) return;
        if (this.hiddenBehind(p.x0 + (i % p.w), p.y0 + Math.floor(i / p.w), 0.7)) return;
        const s = tileToScreen(p.x0 + (i % p.w), p.y0 + Math.floor(i / p.w));
        const sp =
          t.crop.growth >= 1
            ? this.label('✓', '#7bd88f')
            : this.label(fmtMinutesShort(minutesLeft(t.crop, t.watered, content) / (t.fert ? 1 + fz : 1)), t.watered ? '#e8e2d4' : '#ffb347');
        this.blit(ctx, sp, X(s.x), Y(s.y - 30));
      });
    }
    for (const prop of this.props) {
      if (!prop.id) continue;
      const station = v.stations[prop.id];
      const job = station?.queue[0];
      if (job) this.blit(ctx, this.label(fmtMinutesShort(job.leftMs / 60_000), '#ffd166'), X(prop.wx), Y(prop.wy - 46));
      const node = v.nodes[prop.id];
      if (node && node.stock < 1) this.blit(ctx, this.label(fmtMinutesShort(nodeRegenLeftMs(node, content) / 60_000), '#bfb6a3'), X(prop.wx), Y(prop.wy - 20));
    }
    for (const p of this.world.props) {
      if (p.kind !== 'coop' && p.kind !== 'barn') continue;
      const pen = v.pens?.[p.id!];
      if (!pen) continue;
      const c = tileToScreen(p.x + (p.w - 1) / 2, p.y + (p.h - 1) / 2);
      const day = dayIndexOf(v.gameMs, content.rules);
      const waiting = pen.animals.reduce((a, x) => a + x.waiting, 0);
      const hungry = pen.animals.filter((x) => x.fedDay !== day).length;
      const icon = p.kind === 'coop' ? '🥚' : '🥛';
      const text = !pen.built ? 'chưa xây' : !pen.animals.length ? 'trống' : `${waiting ? `${icon} ${waiting}` : ''}${waiting && hungry ? ' · ' : ''}${hungry ? `đói ${hungry}` : ''}` || 'no ✓';
      this.blit(ctx, this.label(text, hungry ? '#ffb347' : waiting ? '#7bd88f' : '#bfb6a3'), X(c.x), Y(c.y - (p.kind === 'barn' ? 96 : 70)));
    }
    for (const p of st.world.ponds) {
      const node = nodeAt(v.nodes, p.id, content);
      if (!node) continue;
      const c = tileToScreen(p.x0 + (p.w - 1) / 2, p.y0 + (p.h - 1) / 2);
      const basket = v.autoFish?.pond === p.id ? Object.values(v.autoFish.basket).reduce((a, n) => a + n, 0) : -1;
      const text = (node.stock < 1 ? `vắng cá · ${fmtMinutesShort(nodeRegenLeftMs(node, content) / 60_000)}` : `🐟 ${node.stock}`) + (basket >= 0 ? ` · giỏ ${basket}/${content.fishing.auto.basket}` : '');
      this.blit(ctx, this.label(text, node.stock < 1 ? '#bfb6a3' : '#9fd3f0'), X(c.x), Y(c.y - 8));
    }
  }

  private blit(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number): void {
    ctx.drawImage(s.canvas, x - s.ax, y - s.ay);
  }

  /** Scaled around the anchor. Only for short-lived pops; 1:1 `blit` is the fast path. */
  private blitScaled(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, k: number): void {
    if (Math.abs(k - 1) < 0.01) return this.blit(ctx, s, x, y);
    ctx.drawImage(s.canvas, x - s.ax * k, y - s.ay * k, s.canvas.width * k, s.canvas.height * k);
  }

  private drawPickups(ctx: CanvasRenderingContext2D, X: (n: number) => number, Y: (n: number) => number, st: FrameState): void {
    const S = this.scale;
    const head = tileToScreen(st.player.x, st.player.y);
    head.y -= 40;
    // Iterate a copy: finished pickups end in a burst at the player.
    for (const p of this.pickups) {
      if (p.t + st.dt >= p.duration) this.burstAt(head.x, head.y + 40, 40, p.data.rarityIndex);
    }
    advanceTweens(this.pickups, st.dt);
    for (const p of this.pickups) {
      const t = progress(p);
      let wx: number;
      let wy: number;
      let k: number;
      if (t < 0.4) {
        // Hop: rise with a little overshoot.
        const u = easeOutBack(t / 0.4);
        wx = p.data.wx;
        wy = p.data.wy - 18 - u * 26;
        k = 1 + u * 0.35;
      } else {
        // Fly into the player, accelerating, shrinking.
        const u = easeInQuad((t - 0.4) / 0.6);
        const sx = p.data.wx;
        const sy = p.data.wy - 44;
        wx = lerp(sx, head.x, u);
        wy = lerp(sy, head.y, u) - Math.sin(u * Math.PI) * 24;
        k = lerp(1.35, 0.4, u);
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.7;
      this.blitScaled(ctx, this.fx.sparkle[p.data.rarityIndex] ?? this.fx.sparkle[0], X(wx), Y(wy), 3 * k);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      this.blitScaled(ctx, this.fx.gems[p.data.rarity], X(wx), Y(wy), k);
    }
    void S;
  }

  private drawFloats(ctx: CanvasRenderingContext2D, X: (n: number) => number, Y: (n: number) => number, st: FrameState): void {
    advanceTweens(this.floats, st.dt);
    for (const f of this.floats) {
      if (f.t < 0) continue; // queued behind another text
      const t = progress(f);
      const rise = easeOutCubic(t) * 34;
      const pop = t < 0.15 ? 0.6 + 0.4 * easeOutBack(t / 0.15) : 1;
      ctx.globalAlpha = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
      this.blitScaled(ctx, f.data.sprite, X(f.data.wx), Y(f.data.wy - rise), pop);
    }
    ctx.globalAlpha = 1;
  }

  private drawGhost(ctx: CanvasRenderingContext2D, X: (n: number) => number, Y: (n: number) => number, g: NonNullable<FrameState['ghost']>): void {
    const S = this.scale;
    ctx.fillStyle = g.ok ? 'rgba(90,220,120,0.35)' : 'rgba(240,80,70,0.35)';
    for (let ty = g.y; ty < g.y + g.h; ty++) {
      for (let tx = g.x; tx < g.x + g.w; tx++) {
        const sp = tileToScreen(tx, ty);
        ctx.beginPath();
        const zz = getZoom();
        ctx.moveTo(X(sp.x), Y(sp.y) - (TILE_H / 2) * S * zz);
        ctx.lineTo(X(sp.x) + (TILE_W / 2) * S * zz, Y(sp.y));
        ctx.lineTo(X(sp.x), Y(sp.y) + (TILE_H / 2) * S * zz);
        ctx.lineTo(X(sp.x) - (TILE_W / 2) * S * zz, Y(sp.y));
        ctx.closePath();
        ctx.fill();
      }
    }
    // The thing itself, see-through.
    let art = this.ghostArt.get(g.what);
    if (!art) {
      const kind = (g.what === 'coop' || g.what === 'barn' ? g.what : g.what) as Parameters<typeof propArt>[1]['kind'];
      art = propArt(this.scale, { kind, x: 0, y: 0, w: g.w, h: g.h } as Parameters<typeof propArt>[1], { x: true, y: false });
      this.ghostArt.set(g.what, art);
    }
    const base = tileToScreen(g.x + (g.w - 1) / 2, g.y + (g.h - 1) / 2);
    ctx.globalAlpha = 0.6;
    this.blit(ctx, art.sprite, X(base.x), Y(base.y));
    ctx.globalAlpha = 1;
  }

  private fillFootprint(ctx: CanvasRenderingContext2D, X: (n: number) => number, Y: (n: number) => number, p: { x: number; y: number; w: number; h: number }, fill: string, stroke: string): void {
    const pts = [tileToScreen(p.x - 0.5, p.y - 0.5), tileToScreen(p.x + p.w - 0.5, p.y - 0.5), tileToScreen(p.x + p.w - 0.5, p.y + p.h - 0.5), tileToScreen(p.x - 0.5, p.y + p.h - 0.5)];
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(X(q.x), Y(q.y)) : ctx.moveTo(X(q.x), Y(q.y))));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2 * this.scale;
    ctx.stroke();
  }

  private strokeTile(ctx: CanvasRenderingContext2D, X: (n: number) => number, Y: (n: number) => number, t: Vec2, color: string, size = 1): void {
    const s = tileToScreen(t.x, t.y);
    const cx = X(s.x);
    const cy = Y(s.y);
    const hw = (TILE_W / 2) * size * this.scale * getZoom();
    const hh = (TILE_H / 2) * size * this.scale * getZoom();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5 * this.scale;
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh);
    ctx.lineTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx - hw, cy);
    ctx.closePath();
    ctx.stroke();
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    X: (n: number) => number,
    Y: (n: number) => number,
    view: { minX: number; maxX: number; minY: number; maxY: number },
    groundPass: boolean,
  ): void {
    const p = this.particles;
    const S = this.scale;
    for (let i = 0; i < p.count; i++) {
      const t = p.type[i];
      if ((t === PType.Dust) !== groundPass) continue;
      const wx = p.x[i];
      const wy = p.y[i] - p.z[i];
      if (wx < view.minX || wx > view.maxX || wy < view.minY || wy > view.maxY) continue;
      let sprite: Sprite;
      let additive = true;
      switch (t) {
        case PType.Spark:
          sprite = this.fx.spark;
          break;
        case PType.Smoke:
          sprite = this.fx.smoke;
          additive = false;
          break;
        case PType.Mote:
          sprite = this.fx.mote;
          break;
        case PType.Dust:
          sprite = this.fx.dust;
          additive = false;
          break;
        case PType.Rain:
          sprite = this.fx.rain;
          additive = false;
          break;
        case PType.Snow:
          sprite = this.fx.snow;
          additive = false;
          break;
        case PType.Fog:
          sprite = this.fx.smoke;
          additive = false;
          break;
        default:
          sprite = this.fx.sparkle[p.tint[i]] ?? this.fx.sparkle[0];
      }
      ctx.globalCompositeOperation = additive ? 'lighter' : 'source-over';
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha(i)));
      const size = p.size[i];
      const px = Math.round(wx * S) + X(0);
      const py = Math.round(wy * S) + Y(0);
      if (size === 1) {
        // Unscaled sprites (rain) take the fast 1:1 path.
        ctx.drawImage(sprite.canvas, px - (sprite.canvas.width >> 1), py - (sprite.canvas.height >> 1));
        continue;
      }
      const w = sprite.canvas.width * size;
      const h = sprite.canvas.height * size;
      ctx.drawImage(sprite.canvas, px - w / 2, py - h / 2, w, h);
    }
  }
}

function rarityIndex(defId: string): number {
  const r = ITEM_DEFS[defId]?.rarity ?? 'common';
  return Object.keys(RARITY_COLOR).indexOf(r);
}

export { rarityIndex };

/** Convex hull of screen points (monotone chain). */
export function convexHull(pts: Vec2[]): Vec2[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: Vec2[] = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  const up: Vec2[] = [];
  for (const q of p.reverse()) {
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
