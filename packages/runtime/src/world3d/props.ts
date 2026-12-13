/**
 * Props as small 3D models (units are tiles; y is up). Houses, fences, wells and barns are the village pack's models,
 * trees, rocks and shrubs the nature set's; everything else is built from primitives with flat colours and a few
 * procedural textures, so the look stays hand-made and consistent: hard-edged, warm light, soft shadows.
 */
import roadBrickUrl from '../ground/road_brick.webp?inline';
import roadFlagstoneUrl from '../ground/road_flagstone.webp?inline';
import roadPlanksUrl from '../ground/road_planks.webp?inline';
import { box, cone, cyl, ico, quad, sphere, FadeHandle, type Shape } from '@starlight/render-babylon/world/index';
import { Matrix } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { PutOptions } from '@starlight/render-babylon/world/index';
import { groundHeight } from '@starlight/sim/world/iso';
import { doorOf, type Prop } from '@starlight/sim/world/world';
import { hash2 } from '../sprites';
import { liteMode } from '../quality';
import { treeSpecies } from '../treeSpecies';
import { type PackName } from './assets';
import { LAND, dugCanvas, dugTile, lilyShape, pebbleShape, reedShape } from './dugWater';
import { leafCanvas, noticeCanvas, propTextures } from './canvases';
import { kayKey, natureKey, packKey, type Kit } from './kit';
import type { Fader, TreeModels, TreeShape } from './treeModels';
import type { NatureName } from './assets';

/** A warm point light is added by the scene for the props that glow at night; this lists them. */
export interface Glow {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  range: number;
}

export interface Built {
  root: TransformNode;
  glows: Glow[];
  /** Handles of a tall prop that fades while it hides the player. */
  fade?: Fader[];
  /** A tree drawn in a batch: it has no meshes of its own, so size and visibility go through here. */
  tree?: { setScale(s: number): void; setVisible(v: boolean): void; shape(): TreeShape };
  fadeAlpha?: number;
}

/** Size of a model in the village pack in metres (width along x, depth along z), from the pack's manifest. */
const PACK_SIZE: Record<PackName, [number, number]> = {
  barn: [0.716, 0.633],
  barrier: [0.908, 0.139],
  bridge: [1.044, 0.988],
  dairy: [0.757, 0.588],
  fence_section: [0.894, 0.11],
  house_large: [0.722, 0.7],
  house_small: [0.776, 0.631],
  lightning_rod: [0.217, 0.22],
  smokehouse: [0.921, 0.647],
  thorns: [0.875, 0.846],
  well: [0.667, 0.672],
};

/** The share of its footprint the well's model fills, so it stands taller than the 1.55-tile hero and still inside the tiles it blocks. */
const WELL_FILL = 0.85;

/** Turn of a pack model for the side its door is on (the model's own door faces +z, south, at turn 0). */
const DOOR_TURN = { s: 0, e: Math.PI / 2, w: -Math.PI / 2, n: Math.PI } as const;

/** The lantern over a painted building's door: just outside it, where its light falls on the step. */
function doorLight(p: Prop, color: number, intensity: number, range: number): Glow {
  const door = doorOf(p) ?? 's';
  const x = door === 'e' ? p.w / 2 + 0.5 : door === 'w' ? -p.w / 2 - 0.5 : 0;
  const z = door === 's' ? p.h / 2 + 0.5 : door === 'n' ? -p.h / 2 - 0.5 : 0;
  return { x, y: 1.3, z, color, intensity, range };
}

const BROAD = [
  ['#4f9a3e', '#5eae48', '#3f8a35', '#74bb54', '#468f3a'],
  ['#5a9e3a', '#6fb344', '#4a8a30', '#86c050', '#c4a838'],
  ['#3e8a46', '#4d9c50', '#337a3c', '#62ad5a', '#2f7440'],
];
// Warm crowns for a share of the broadleaf trees all year round (Dofus' Amakna mixes gold and rust trees among the green ones).
const WARM = [
  ['#d9822b', '#e8a33a', '#c4521f', '#f0c04a', '#b8431f'],
  ['#8fae3a', '#d9b53a', '#e08a2e', '#6f9a34', '#c4521f'],
];
const PINE = [
  ['#2c6a3c', '#357a45', '#265e36', '#418a50'],
  ['#33733f', '#3f8449', '#2a6636', '#4c9658'],
];
const FLOWER = [0xe86a8a, 0xf4d35e, 0xffffff, 0xb992ff];

/** Trees this near a resident's spot stay low, so the crown does not swallow them and their workplace. */
const RESIDENT_CLEAR = 5;
const LOW_TREE = 0.65;

/** Builds the props of one scene. Holds the kit and the little state (the leaf cards) that the builders share. */
export class PropBuilder {
  private readonly T = propTextures();
  private readonly leafCards = new Map<string, HTMLCanvasElement>();
  private treePlane: Mesh | null = null;
  /** Where the residents stand (tiles); set by the scene. */
  residents: readonly { x: number; y: number }[] = [];
  /** The world's ground by tile, to see where water lies; set by the scene. */
  ground: readonly (readonly string[])[] = [];

  constructor(
    private readonly kit: Kit,
    private readonly trees: TreeModels,
  ) {}

  private get pal() {
    return this.kit.palette;
  }

  private put(parent: TransformNode, shape: Shape, material: PBRMaterial, x: number, y: number, z: number, o: PutOptions = {}): AbstractMesh {
    return this.kit.shapes.put(parent, shape, material, x, y, z, o);
  }
  private flat = (c: number, rough = 0.88) => this.pal.flat(c, rough);
  private glow = (c: number, s: number) => this.pal.glow(c, s);
  private readonly shoreMats = new Map<number, PBRMaterial>();
  /** A flat colour seen from both sides, as a blade is. */
  private shoreMat(c: number): PBRMaterial {
    let m = this.shoreMats.get(c);
    if (!m) {
      m = this.flat(c, 1).clone('shore') as PBRMaterial;
      m.backFaceCulling = false;
      this.shoreMats.set(c, m);
    }
    return m;
  }
  private tex = (name: keyof typeof this.T, key: string, repeat = 1, tint = 0xffffff, rough = 0.85) => this.pal.textured(this.T[name], key, repeat, tint, rough);

  private readonly noticeCards: HTMLCanvasElement[] = [];
  private noticeCard(i: number): HTMLCanvasElement {
    return (this.noticeCards[i] ??= noticeCanvas(i + 1));
  }

  private leaf(kind: 'broad' | 'pine', set: string[], seed: number, key: string): PBRMaterial {
    let c = this.leafCards.get(key);
    if (!c) this.leafCards.set(key, (c = leafCanvas(kind, set, seed)));
    return this.pal.leaves(c, key);
  }
  private leafMat(kind: 'broad' | 'warm' | 'pine', variant: number): PBRMaterial {
    if (kind === 'pine') return this.leaf('pine', PINE[variant % 2], 4 + (variant % 2), `p${variant % 2}`);
    if (kind === 'warm') return this.leaf('broad', WARM[variant % 2], 6 + (variant % 2), `w${variant % 2}`);
    return this.leaf('broad', BROAD[variant], 1 + variant, `b${variant}`);
  }

  // ---- pack and nature models --------------------------------------------------------------------------------

  /** A model of the village pack fitted to a footprint; false when the pack is not loaded (the caller then builds its own). */
  private packPut(root: TransformNode, name: PackName, w: number, d: number, turn = Math.PI, fade?: Fader[]): boolean {
    const m = this.kit.models.instantiate(packKey(name));
    if (!m) return false;
    const [sw, sd] = PACK_SIZE[name];
    // Turned a quarter, the model's width runs along z: fit it to the footprint the other way round.
    const quarter = Math.abs(Math.sin(turn)) > 0.5;
    const k = quarter ? Math.min(d / sw, w / sd) : Math.min(w / sw, d / sd);
    const holder = new TransformNode('pack', this.kit.scene);
    holder.scaling.setAll(k);
    m.rotation.y = turn;
    m.parent = holder;
    holder.parent = root;
    this.kit.models.cast(holder);
    if (fade) {
      const wall = new FadeHandle(holder);
      wall.oneSided = true;
      fade.push(wall);
    }
    return true;
  }

  /** One nature-set model; the fade handle of tall ones is added to `fade`. */
  private nature(root: TransformNode, name: NatureName, target: number, by: 'height' | 'width', ry = 0, fade?: Fader[], at?: [number, number, number]): boolean {
    const p = this.kit.models.fit(natureKey(name), target, by, ry);
    if (!p) return false;
    if (at) p.root.position.set(...at);
    p.root.parent = root;
    if (fade && !p.fade.empty) fade.push(p.fade);
    return true;
  }

  /** One KayKit model sized to a target height or width; false when the packs are not loaded. */
  private kay(root: TransformNode, pack: string, name: string, target: number, by: 'height' | 'width', ry = 0, fade?: Fader[]): boolean {
    const p = this.kit.models.fit(kayKey(pack), target, by, ry, name);
    if (!p) return false;
    p.root.parent = root;
    if (fade && by === 'height' && !p.fade.empty) fade.push(p.fade);
    return true;
  }

  // ---- hand-built props --------------------------------------------------------------------------------------

  private house(p: Prop, root: TransformNode, glows: Glow[]): void {
    const w = p.w;
    const d = p.h;
    const WH = 1.55;
    const brick = p.style === 'brick';
    const wall = brick ? this.tex('bricks', 'b', Math.max(w, d) * 0.9, 0xffffff, 0.92) : this.tex('planks', 'p', Math.max(w, d) * 0.9, 0xffffff, 0.85);
    const base = 0.3;
    const put = (s: Shape, m: PBRMaterial, x: number, y: number, z: number, o?: PutOptions) => this.put(root, s, m, x, y, z, o);
    // stone plinth with a darker course on top
    put(box(w + 0.16, base, d + 0.16), this.tex('stone', 's', 3), 0, base / 2, 0);
    put(box(w + 0.1, 0.06, d + 0.1), this.flat(0x56524a), 0, base + 0.02, 0);
    put(box(w, WH, d), wall, 0, base + WH / 2, 0);
    const top = base + WH;
    // timber frame: corner posts, a rail under the roof and one at mid height (wooden houses carry it dark, brick houses light stone quoins)
    const beam = brick ? this.flat(0xcfd4dc, 0.7) : this.flat(0x4a2e1a, 0.9);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(box(0.16, WH, 0.16), beam, (sx * w) / 2, base + WH / 2, (sz * d) / 2);
    put(box(w + 0.1, 0.14, d + 0.1), beam, 0, top - 0.05, 0);
    if (!brick) {
      put(box(w, 0.08, 0.1), beam, 0, base + WH * 0.5, d / 2 + 0.01);
      for (let i = 1; i < Math.round(w); i++) put(box(0.09, WH - 0.1, 0.1), beam, -w / 2 + (i * w) / Math.round(w), base + WH / 2, d / 2 + 0.01);
    }
    // hip roof with a deep eave, a ridge cap and a row of lighter tiles at the edge
    const roofCol = p.tint ? Number.parseInt(p.tint.replace('#', ''), 16) : 0xc4623a;
    const r = Math.max(w, d) * 0.78;
    const roof = put(cone(r, 1.6, 4), this.tex('tiles', 'r', 4, roofCol === 0xc4623a ? 0xffffff : roofCol, 0.65), 0, top + 0.8, 0, { ry: Math.PI / 4 });
    roof.scaling.set((w + 0.9) / (r * 1.414), 1, (d + 0.9) / (r * 1.414));
    put(box(0.1, 0.1, 0.1), this.flat(0x3a1e12), 0, top + 1.62, 0);
    // chimney with a cap
    put(box(0.42, 1.1, 0.42), this.tex('stone', 'c', 2), w * 0.22, top + 0.75, -d * 0.2);
    put(box(0.56, 0.1, 0.56), this.flat(0x4a463e), w * 0.22, top + 1.34, -d * 0.2);
    // door with a frame, a lintel, a step and a lantern
    put(box(0.78, 0.1, 0.16), this.flat(0x4a2e1a), 0, base + 1.18, d / 2 + 0.05);
    put(box(0.1, 1.1, 0.16), this.flat(0x4a2e1a), -0.36, base + 0.55, d / 2 + 0.05);
    put(box(0.1, 1.1, 0.16), this.flat(0x4a2e1a), 0.36, base + 0.55, d / 2 + 0.05);
    put(box(0.62, 1.05, 0.08), this.flat(0x5a3a22, 0.7), 0, base + 0.52, d / 2 + 0.03);
    put(sphere(0.04), this.flat(0xe0b04a, 0.3), 0.2, base + 0.5, d / 2 + 0.09, { shadow: false });
    put(box(1.0, 0.1, 0.4), this.tex('stone', 'st', 1), 0, 0.05, d / 2 + 0.28);
    put(box(0.1, 0.18, 0.1), this.glow(0xffc060, 2.5), 0.62, base + 1.0, d / 2 + 0.1, { shadow: false });
    glows.push({ x: 0.62, y: base + 1.0, z: d / 2 + 0.5, color: 0xffb060, intensity: 4.5, range: 4.5 });
    // windows: frame, glowing glass, mullions, shutters and a flower box
    for (const wx of [-w * 0.3, w * 0.3]) {
      const wy = base + 0.95;
      put(box(0.62, 0.62, 0.1), this.flat(0xf0e8d8, 0.6), wx, wy, d / 2 + 0.03);
      put(box(0.46, 0.46, 0.1), this.glow(0xffc866, 1.6), wx, wy, d / 2 + 0.07, { shadow: false });
      put(box(0.05, 0.46, 0.12), this.flat(0xf0e8d8, 0.6), wx, wy, d / 2 + 0.09, { shadow: false });
      put(box(0.46, 0.05, 0.12), this.flat(0xf0e8d8, 0.6), wx, wy, d / 2 + 0.09, { shadow: false });
      put(box(0.16, 0.62, 0.06), this.flat(0x3f6a5a), wx - 0.4, wy, d / 2 + 0.04);
      put(box(0.16, 0.62, 0.06), this.flat(0x3f6a5a), wx + 0.4, wy, d / 2 + 0.04);
      put(box(0.7, 0.12, 0.2), this.flat(0x6a4a2a), wx, wy - 0.38, d / 2 + 0.12);
      for (let i = 0; i < 4; i++) put(sphere(0.06), this.flat(FLOWER[i]), wx - 0.24 + i * 0.16, wy - 0.28, d / 2 + 0.14, { shadow: false });
      glows.push({ x: wx, y: wy, z: d / 2 + 0.6, color: 0xffb860, intensity: 2, range: 3 });
    }
    // side windows too, so the houses read from every camera turn
    for (const sd of [-1, 1]) put(box(0.1, 0.5, 0.5), this.glow(0xffc866, 1.4), (sd * w) / 2 + sd * 0.03, base + 0.95, 0, { shadow: false });
    put(box(0.5, 0.5, 0.1), this.glow(0xffc866, 1.2), 0, base + 0.95, -d / 2 - 0.03, { shadow: false });
  }

  /** A tree from the scanned models, drawn as hardware instances shared by every tree of its kind; null when the models are not loaded. */
  private realTree(p: Prop, dead: boolean, fade: Fader[]): Built['tree'] | null {
    const h = hash2(p.x, p.y);
    // Age of the tree: from a young one to an old one, so a grove of one kind is not all one size.
    const s = 0.65 + hash2(p.x * 7 + 2, p.y * 3 + 5) * 0.75;
    const pick = (names: string[]) => names[Math.floor(h * 997) % names.length];
    // The orchard's planted rows are all fruit trees.
    const sp = p.id?.startsWith('scene-tree') ? 'fruit' : treeSpecies(p.x, p.y);
    const cx = p.x + (p.w - 1) / 2;
    const cz = p.y + (p.h - 1) / 2;
    // The camera looks along -x -y: a tree hides what lies that way from it.
    const hidesWater = [1, 2, 3, 4].some((k) => [-1, 0, 1].some((side) => this.ground[Math.round(cz) - k - side]?.[Math.round(cx) - k + side] === 'water'));
    const near = hidesWater || this.residents.some((r) => Math.hypot(r.x - cx, r.y - cz) < RESIDENT_CLEAR);
    // The willow hangs to the ground, so it is not planted beside anyone, nor in front of water.
    const oaks = near ? ['tree_real_oak', 'tree_real_birch'] : ['tree_real_oak', 'tree_real_birch', 'tree_real_willow'];
    const [name, full] = dead ? ['tree_real_dead', 2.6 * s] : sp === 'pine' ? [pick(['tree_real_pine', 'tree_real_fir']), 4.4 * s] : sp === 'oak' ? [pick(oaks), 3.8 * s] : ['tree_real_fruit', 3.0 * s];
    const ht = near ? full * LOW_TREE : full;
    const t = this.trees.add(name, cx, groundHeight(cx, cz), cz, ht, h * 6.28);
    if (!t) return null;
    fade.push(t.fader);
    return { setScale: t.setScale, setVisible: t.setVisible, shape: t.shape };
  }

  private tree(p: Prop, root: TransformNode, dead = false): void {
    const h = hash2(p.x, p.y);
    const s = 0.85 + h * 0.5;
    const put = (sh: Shape, m: PBRMaterial, x: number, y: number, z: number, o?: PutOptions) => this.put(root, sh, m, x, y, z, o);
    const bark = this.tex('bark', 'k', 2, 0xffffff, 1);
    put(cyl(0.11 * s, 0.2 * s, 1.0 * s, 8), bark, 0, 0.5 * s, 0);
    for (let i = 0; i < 3; i++) put(cyl(0.04, 0.09, 0.3, 5), bark, Math.cos(i * 2.1 + h * 7) * 0.14 * s, 0.08, Math.sin(i * 2.1 + h * 7) * 0.14 * s, { shadow: false });
    if (dead) {
      put(cyl(0.07, 0.1, 1.2, 6), this.flat(0x4a3c34, 1), 0, 1.4, 0);
      for (const [rz, ry, hy] of [[0.8, 0.4, 1.5], [-0.9, 2.3, 1.9], [0.7, 4.2, 1.2], [-0.6, 5.2, 2.1]] as const) {
        const b = put(cyl(0.025, 0.06, 0.9, 5), this.flat(0x4a3c34, 1), 0, hy, 0);
        b.rotation.set(0, ry, rz);
        b.position.set(Math.sin(ry) * 0.28, hy, Math.cos(ry) * 0.28);
      }
      return;
    }
    const variant = Math.floor(h * 1000) % 3;
    if (h > 0.45) {
      // a dark core, then tiers of needle fans turned a different way each time
      put(cone(0.5 * s, 2.3 * s, 8), this.flat(0x1f4a2c, 1), 0, 1.7 * s, 0);
      const mt = this.leafMat('pine', variant);
      for (let tier = 0; tier < 5; tier++) {
        const ty = (0.95 + tier * 0.42) * s;
        const size = (1.9 - tier * 0.28) * s;
        for (let k = 0; k < 3; k++) {
          const q = put(quad(size), mt, 0, ty, 0);
          q.rotation.set(-1.15, (k * Math.PI) / 3 + tier * 0.7 + h * 6, 0);
        }
      }
      put(cone(0.16 * s, 0.5 * s, 6), this.flat(0x2f6b3a, 1), 0, 3.2 * s * 0.78, 0);
    } else {
      const warm = Math.floor(h * 977) % 10 < 3;
      put(ico(0.5 * s, 1), this.flat(warm ? 0x6a3a1c : 0x23552a, 1), 0, 1.5 * s, 0); // shadowed heart of the crown, hidden behind the leaves
      const mt = warm ? this.leafMat('warm', variant) : this.leafMat('broad', variant);
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4 + h * 7;
        const rr = i === 0 ? 0 : (0.3 + (i % 4) * 0.1) * s;
        const y = (1.5 + ((i % 4) - 1.5) * 0.3 + (i === 0 ? 0.35 : 0)) * s;
        const q = put(quad(1.9 * s), mt, Math.cos(a) * rr, y, Math.sin(a) * rr);
        q.rotation.set(((i % 3) - 1) * 0.55, a, ((i % 2) - 0.5) * 0.7);
      }
    }
  }

  private rock(p: Prop, root: TransformNode, ore = false): void {
    const h = hash2(p.x, p.y);
    const s = 0.5 + h * 0.3;
    const stone = ore ? 0x6e6a66 : [0x8b8a86, 0x7d7c7a, 0x9a9890][Math.floor(h * 3) % 3];
    const put = (sh: Shape, m: PBRMaterial, x: number, y: number, z: number, o?: PutOptions) => this.put(root, sh, m, x, y, z, o);
    put(ico(s, 1), this.flat(stone, 0.95), 0, s * 0.42, 0, { sy: 0.72, ry: h * 6 });
    put(ico(s * 0.55, 1), this.flat(stone, 0.95), s * 0.8, s * 0.2, s * 0.3, { sy: 0.75, ry: h * 3 });
    put(ico(s * 0.38, 1), this.flat(stone, 0.95), -s * 0.7, s * 0.14, -s * 0.4, { sy: 0.8, ry: h * 9 });
    // moss on top
    put(ico(s * 0.5, 1), this.flat(0x5a8a48, 1), -s * 0.1, s * 0.62, s * 0.05, { sy: 0.3, ry: h * 5, shadow: false });
    if (ore) for (let i = 0; i < 5; i++) put(ico(0.1, 0), this.glow(0xe08a40, 1.2), Math.cos(i * 1.4 + h * 5) * s * 0.75, s * (0.3 + (i % 3) * 0.2), Math.sin(i * 1.4 + h * 5) * s * 0.75, { shadow: false });
  }

  private bush(p: Prop, root: TransformNode): void {
    const h = hash2(p.x, p.y);
    // The set's own shrubs (four variants); the hand-built bush below is the fallback.
    if (this.nature(root, `shrub_02_${'abcd'[Math.floor(h * 1000) % 4]}` as NatureName, 0.8, 'width', h * 6.28)) return;
    const put = (sh: Shape, m: PBRMaterial, x: number, y: number, z: number, o?: PutOptions) => this.put(root, sh, m, x, y, z, o);
    put(sphere(0.28), this.flat(0x2f6a34, 1), 0, 0.25, 0, { sy: 0.8 });
    const mt = this.leafMat('broad', Math.floor(h * 1000) % 3);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.9 + h * 7;
      const q = put(quad(0.8), mt, Math.cos(a) * 0.12, 0.3, Math.sin(a) * 0.12);
      q.rotation.set(((i % 3) - 1) * 0.5, a, ((i % 2) - 0.5) * 0.6);
    }
    for (let i = 0; i < 6; i++) put(sphere(0.05), this.flat(FLOWER[(i + Math.floor(h * 4)) % 4], 0.8), Math.cos(i * 1.1 + h * 5) * 0.36, 0.38 + (i % 3) * 0.06, Math.sin(i * 1.1 + h * 5) * 0.36, { shadow: false });
  }

  /** Trees, rocks and ore from the nature set and the KayKit packs, sized to the village's tiles; false when they are not loaded. */
  private setNature(p: Prop, root: TransformNode, fade: Fader[]): boolean {
    if (p.kind !== 'tree' && p.kind !== 'deadtree' && p.kind !== 'rock' && p.kind !== 'ore') return false;
    const h = hash2(p.x, p.y);
    const pick = (list: string[]) => list[Math.floor(h * 997) % list.length];
    if (p.kind === 'rock' && this.nature(root, `rock_${'abcd'[Math.floor(h * 997) % 4]}` as NatureName, 1.1 + h * 0.4, 'width', h * 6.28)) return true;
    if (p.kind === 'ore') {
      // Every ore node is iron (the only ore in gathering.json): dark rock with silver-blue metal shards, two variants.
      const r = hash2(p.x * 3 + 1, p.y * 7 + 2);
      if (this.nature(root, r < 0.5 ? 'ore_iron' : 'ore_iron_b', 1.25, 'width', h * 6.28)) return true;
    }
    if (p.kind === 'tree' || p.kind === 'deadtree') {
      // Our own block-style trees, told apart at a glance: round green oak, dark conical pine, small apple tree with red fruit, bare grey dead tree.
      // The orchard's planted rows are all fruit trees.
      const sp = p.id?.startsWith('scene-tree') ? 'fruit' : treeSpecies(p.x, p.y);
      const pickOf = (letters: string, n: string) => `tree_${n}_${letters[Math.floor(h * 997) % letters.length]}` as NatureName;
      const [name, size] = p.kind === 'deadtree' ? [pickOf('ab', 'dead'), 2.4] : sp === 'oak' ? [pickOf('abc', 'oak'), 2.7 + h * 0.9] : sp === 'pine' ? [pickOf('abc', 'pine'), 3.3 + h * 1.0] : [pickOf('ab', 'fruit'), 2.3 + h * 0.5];
      if (this.nature(root, name as NatureName, size as number, 'height', h * 6.28, fade)) return true;
    }
    if (p.kind === 'tree') return this.kay(root, 'nature', pick(['Tree_1_A_Color1', 'Tree_1_B_Color1', 'Tree_2_A_Color1', 'Tree_2_B_Color1', 'Tree_2_C_Color1', 'Tree_3_A_Color1', 'Tree_4_A_Color1', 'Tree_4_B_Color1']), 2.7 + h * 0.9, 'height', h * 6.28, fade);
    if (p.kind === 'deadtree') return this.kay(root, 'halloween', pick(['tree_dead_large', 'tree_dead_medium', 'tree_dead_small']), 2.4, 'height', h * 6.28, fade);
    const ok = this.kay(root, 'nature', pick(['Rock_1_G_Color1', 'Rock_2_D_Color1', 'Rock_3_J_Color1', 'Rock_3_A_Color1', 'Rock_1_D_Color1']), 1.1 + h * 0.4, 'width', h * 6.28);
    if (ok && p.kind === 'ore') {
      const ore = this.kit.models.pick(kayKey('resources'), 'Iron_Nuggets');
      if (ore) {
        ore.root.position.set(0.15, 0.55, 0.1);
        ore.root.scaling.setAll(1.4);
        ore.root.parent = root;
      }
    }
    return ok;
  }

  buildProp(p: Prop): Built | null {
    const root = new TransformNode(`prop:${p.kind}`, this.kit.scene);
    const glows: Glow[] = [];
    const fade: Fader[] = [];
    let tree: Built['tree'];
    const put = (sh: Shape, m: PBRMaterial, x: number, y: number, z: number, o?: PutOptions) => this.put(root, sh, m, x, y, z, o);
    const flat = this.flat;
    const glow = this.glow;
    const tex = this.tex;
    switch (p.kind) {
      case 'house':
        if (!this.packPut(root, p.w * p.h > 12 ? 'house_large' : 'house_small', p.w, p.h, DOOR_TURN[doorOf(p) ?? 's'], fade)) this.house(p, root, glows);
        else glows.push(doorLight(p, 0xffb45a, 6, 5));
        break;
      case 'tree':
        // Sharp quality: the scanned models, instanced. Lite keeps the lighter block-style set.
        if (liteMode() && this.setNature(p, root, fade)) break;
        tree = this.realTree(p, false, fade) ?? undefined;
        if (!tree && !this.setNature(p, root, fade)) this.tree(p, root);
        break;
      case 'deadtree':
        if (!liteMode()) {
          tree = this.realTree(p, true, fade) ?? undefined;
          if (tree) break;
        }
        if (!this.setNature(p, root, fade)) this.tree(p, root, true);
        break;
      case 'rock':
        if (!this.setNature(p, root, fade)) this.rock(p, root);
        break;
      case 'ore':
        if (!this.setNature(p, root, fade)) this.rock(p, root, true);
        break;
      case 'bush':
        this.bush(p, root);
        break;
      case 'lightning_rod':
        if (this.packPut(root, 'lightning_rod', 0.48, 0.48, 0)) break;
        put(cyl(0.03, 0.05, 1.7, 6), flat(0x8a8f99, 0.4), 0, 0.85, 0);
        put(cone(0.05, 0.3, 6), flat(0xd8dde6, 0.3), 0, 1.85, 0);
        put(box(0.3, 0.05, 0.05), flat(0x8a8f99, 0.4), 0, 1.4, 0);
        put(box(0.3, 0.1, 0.3), flat(0x5a5f69, 0.8), 0, 0.05, 0);
        break;
      case 'pond':
      case 'lake': {
        // Dug water, tile by tile: a bank only on the edges that face dry land, so ponds built side by side become one pond.
        const dug = p.dug ?? new Set<string>();
        for (let j = 0; j < p.h; j++) {
          for (let i = 0; i < p.w; i++) {
            const gx = p.x + i;
            const gy = p.y + j;
            const ox = i - (p.w - 1) / 2;
            const oz = j - (p.h - 1) / 2;
            const mask =
              (dug.has(`${gx - 1},${gy}`) ? 0 : LAND.west) |
              (dug.has(`${gx + 1},${gy}`) ? 0 : LAND.east) |
              (dug.has(`${gx},${gy - 1}`) ? 0 : LAND.north) |
              (dug.has(`${gx},${gy + 1}`) ? 0 : LAND.south);
            put(dugTile, this.pal.textured(dugCanvas(mask), `dug${mask}`, 1, 0xffffff, 0.6, true), ox, 0.025, oz, { shadow: false });
            if (!mask) continue;
            const h = Math.floor(hash2(gx, gy) * 1000);
            const sides = ([[LAND.west, -1, 0], [LAND.east, 1, 0], [LAND.north, 0, -1], [LAND.south, 0, 1]] as const).filter((q) => mask & q[0]);
            const [, dx, dz] = sides[h % sides.length];
            const along = ((h >> 2) % 10) / 20 - 0.25;
            const at = (out: number): [number, number] => [ox + dx * out + (dz ? along : 0), oz + dz * out + (dx ? along : 0)];
            const roll = h % 100;
            if (roll < (p.kind === 'lake' ? 45 : 30)) {
              const [x, z] = at(0.34);
              put(reedShape, this.shoreMat(0x5c8a34), x, 0.02, z, { ry: h % 7, shadow: false });
            } else if (roll < 65) {
              const [x, z] = at(0.4);
              put(pebbleShape, this.shoreMat(0x9a968a), x, 0.02, z, { ry: h % 7 });
            } else if (roll < 80) {
              const [x, z] = at(0.02);
              put(lilyShape, this.shoreMat(0x4f8c3c), x, 0.02, z, { ry: h % 7, shadow: false });
            }
          }
        }
        break;
      }
      case 'grain': {
        // A tuft of ripe wild wheat: golden stalks with ears.
        const h = hash2(p.x, p.y);
        if (this.nature(root, 'prop_wheat', 0.85, 'height', h * 6)) break;
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4 + h * 7;
          const rr = 0.06 + (i % 3) * 0.1;
          const hh = 0.55 + (i % 4) * 0.08;
          const st = put(cyl(0.012, 0.02, hh, 5), flat(0xc9a43a, 0.9), Math.cos(a) * rr, hh / 2, Math.sin(a) * rr, { shadow: false });
          st.rotation.set(Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12);
          put(cone(0.045, 0.2, 5), flat(0xe0b84a, 0.8), Math.cos(a) * rr, hh + 0.08, Math.sin(a) * rr, { shadow: false });
        }
        break;
      }
      case 'fence':
        if (this.packPut(root, 'fence_section', 1, 1, 0)) break;
        put(box(1, 0.08, 0.08), flat(0x8a5a30), 0, 0.5, 0);
        put(box(1, 0.08, 0.08), flat(0x8a5a30), 0, 0.3, 0);
        put(box(0.1, 0.62, 0.1), flat(0x6a4426), -0.45, 0.31, 0);
        put(box(0.1, 0.62, 0.1), flat(0x6a4426), 0.45, 0.31, 0);
        break;
      case 'cliff': {
        // A terrace: layered rock strata under a lighter, grassier top, with a few boulders on the edge.
        const tier = p.tier ?? 1;
        const hgt = tier * 0.9;
        const w = p.w - 0.04;
        const d = p.h - 0.04;
        const layers = Math.max(2, Math.round(hgt / 0.3));
        for (let i = 0; i < layers; i++) {
          const sh = 0.78 + ((i * 7 + p.x * 3 + p.y) % 5) * 0.06;
          put(box(w - (i % 2) * 0.05, hgt / layers, d - (i % 2) * 0.05), flat(Math.round(0x8c * sh) * 0x10000 + Math.round(0x88 * sh) * 0x100 + Math.round(0x84 * sh), 0.95), 0, (i + 0.5) * (hgt / layers), 0);
        }
        put(box(w * 0.985, 0.08, d * 0.985), flat(tier >= 3 ? 0xd8d6d0 : 0xa8a59c, 0.95), 0, hgt + 0.02, 0);
        const h2 = hash2(p.x, p.y);
        for (let i = 0; i < Math.min(4, Math.floor((w * d) / 8) + 1); i++) {
          const rk = this.kit.models.fit(natureKey((['rock_a', 'rock_b', 'rock_d'] as const)[(i + Math.floor(h2 * 3)) % 3]), 0.7, 'width', (h2 + i) * 6.28);
          if (!rk) break;
          rk.root.position.set((((i * 0.37 + h2) % 1) - 0.5) * (w - 0.6), hgt + 0.04, (((i * 0.61 + h2 * 2) % 1) - 0.5) * (d - 0.6));
          rk.root.parent = root;
        }
        break;
      }
      case 'sawmill':
      case 'kiln':
      case 'mill':
      case 'smokehouse':
      case 'dairy': {
        // A building of any footprint: a timber or stone base, with the sign of its trade on top. Local (0, 0) is the footprint centre.
        const model = { sawmill: ['prop_sawmill', 1.3], kiln: ['prop_kiln', 1.2], mill: ['prop_mill', 2.2] }[p.kind as string] as [NatureName, number] | undefined;
        if (model && this.nature(root, model[0], model[1], 'height', -Math.PI / 2)) break;
        // The smokehouse model is nearly square: its eaves may pass the one-tile depth a little so it is not lower than the hero.
        if (p.kind === 'smokehouse' && this.packPut(root, 'smokehouse', p.w, p.h * 1.3, 0)) break;
        if (p.kind === 'dairy' && this.packPut(root, 'dairy', p.w, p.h, 0)) break;
        const W = p.w;
        const D = p.h;
        const fx = (f: number) => f * (W / 2 - 0.25);
        const fz = (f: number) => f * (D / 2 - 0.25);
        const stone = p.kind === 'kiln';
        put(box(W - 0.3, 0.7, D - 0.3), stone ? flat(0x8a8780, 0.95) : tex('planks', 'ws', 1), 0, 0.35, 0);
        put(box(W - 0.2, 0.1, D - 0.2), flat(stone ? 0x6a6862 : 0x6e4a28, 0.9), 0, 0.74, 0);
        const mid = Math.min(W, D);
        if (p.kind === 'sawmill') {
          for (let i = 0; i < 4; i++) put(cyl(0.12, 0.12, Math.max(0.8, W - 0.8), 8), flat(0xb98650, 0.9), fx(-0.3), 0.95 + (i % 2) * 0.2, fz(-0.7 + i * 0.28)).rotation.set(0, 0, Math.PI / 2);
          put(cyl(0.38, 0.38, 0.05, 16), this.pal.metal(0xcfd6e0, 0.8, 0.3), fx(0.7), 1.1, 0).rotation.set(Math.PI / 2, 0, 0);
        } else if (p.kind === 'kiln') {
          put(sphere(0.3 * mid), flat(0x9a6a4a, 0.9), 0, 1.0, 0, { sy: 0.8 });
          put(cyl(0.16, 0.2, 0.7, 8), flat(0x5a5650, 0.9), fx(0.7), 1.4, fz(0.5));
          put(box(0.34, 0.3, 0.1), glow(0xff8a3a, 2.2), 0, 0.95, D / 2 - 0.12, { shadow: false });
        } else if (p.kind === 'mill') {
          put(cone(mid * 0.4, 0.7, 4), flat(0xb04a32, 0.9), 0, 1.2, 0).rotation.set(0, Math.PI / 4, 0);
          put(cyl(0.1, 0.1, 0.12, 8), flat(0x3a2a1c, 0.9), 0, 1.7, D / 2 - 0.1).rotation.set(Math.PI / 2, 0, 0);
          put(box(0.1, 1.6, 0.04), flat(0xe8dcc0, 0.9), 0, 1.7, D / 2 - 0.03);
          put(box(1.6, 0.1, 0.04), flat(0xe8dcc0, 0.9), 0, 1.7, D / 2 - 0.03);
        } else if (p.kind === 'smokehouse') {
          put(cone(mid * 0.5, 0.6, 4), flat(0x5a3a22, 0.9), 0, 1.1, 0).rotation.set(0, Math.PI / 4, 0);
          put(cyl(0.12, 0.14, 0.6, 8), flat(0x4a4640, 0.9), fx(0.6), 1.4, fz(-0.5));
          put(sphere(0.16), flat(0xb8b8b8, 0.5), fx(0.6), 1.85, fz(-0.5), { shadow: false });
        } else {
          put(cone(mid * 0.5, 0.6, 4), flat(0x7a9a5a, 0.9), 0, 1.1, 0).rotation.set(0, Math.PI / 4, 0);
          put(cyl(0.2, 0.2, 0.4, 10), flat(0xe8e0c8, 0.8), fx(-0.5), 0.95, D / 2 - 0.2);
          put(cyl(0.2, 0.2, 0.4, 10), flat(0xe0b060, 0.8), fx(0.5), 0.95, D / 2 - 0.2);
        }
        break;
      }
      case 'path_brick':
        put(box(0.98, 0.07, 0.98), this.pal.picture(roadBrickUrl, 'brick', 0.6), 0, 0.035, 0, { shadow: false });
        break;
      case 'harvester':
        if (this.nature(root, 'scarecrow', 1.6, 'height')) break;
        // Without the model: a post, a cross-arm, a sack head and a straw hat.
        put(cyl(0.04, 0.05, 1.3, 6), flat(0x6e4a28, 0.9), 0, 0.65, 0);
        put(box(0.9, 0.06, 0.06), flat(0x6e4a28, 0.9), 0, 1.0, 0);
        put(sphere(0.17), flat(0xd9c28a, 0.9), 0, 1.38, 0);
        put(cyl(0.3, 0.3, 0.03, 12), flat(0xc9a64a, 0.9), 0, 1.5, 0);
        put(cyl(0.14, 0.17, 0.14, 10), flat(0xc9a64a, 0.9), 0, 1.58, 0);
        put(box(0.5, 0.5, 0.05), flat(0x8a5a3a, 0.9), 0, 0.78, 0.06);
        break;
      case 'path_stone':
        put(box(0.98, 0.07, 0.98), this.pal.picture(roadFlagstoneUrl, 'flagstone'), 0, 0.035, 0, { shadow: false });
        break;
      case 'path_wood':
        put(box(0.98, 0.05, 0.98), this.pal.picture(roadPlanksUrl, 'planks', 0.5), 0, 0.03, 0, { shadow: false });
        break;
      case 'bridge':
        if (this.packPut(root, 'bridge', 1.04, 1.04, 0)) break;
        // Planks over the water, with a low rail on each side.
        for (let i = 0; i < 5; i++) put(box(1.04, 0.09, 0.19), flat(i % 2 ? 0xa87440 : 0x946636, 0.9), 0, 0.02, -0.4 + i * 0.2, { shadow: false });
        for (const s of [-0.5, 0.5]) {
          put(box(0.06, 0.28, 0.06), flat(0x5e3d20, 0.9), s, 0.16, -0.4);
          put(box(0.06, 0.28, 0.06), flat(0x5e3d20, 0.9), s, 0.16, 0.4);
          put(box(0.04, 0.05, 0.9), flat(0x7a5230, 0.9), s, 0.3, 0);
        }
        break;
      case 'barrel':
        if (this.nature(root, 'prop_barrel', 0.8, 'height')) break;
        if (this.kay(root, 'dungeon', 'barrel_large', 0.8, 'height')) break;
        put(cyl(0.28, 0.32, 0.7, 10), tex('planks', 'b', 1), 0, 0.35, 0);
        put(cyl(0.33, 0.33, 0.05, 10), flat(0x3a3a40), 0, 0.2, 0);
        put(cyl(0.33, 0.33, 0.05, 10), flat(0x3a3a40), 0, 0.5, 0);
        break;
      case 'crate':
        if (this.nature(root, 'decor_crate', 0.85, 'width', hash2(p.x, p.y))) break;
        if (this.kay(root, 'dungeon', 'box_large', 0.85, 'width', hash2(p.x, p.y))) break;
        put(box(0.7, 0.6, 0.7), tex('planks', 'c', 1), 0, 0.3, 0, { ry: hash2(p.x, p.y) });
        break;
      case 'anvil':
        if (this.nature(root, 'prop_anvil', 0.7, 'height', -Math.PI / 2)) break;
        put(box(0.5, 0.3, 0.3), flat(0x4a4e58, 0.4), 0, 0.5, 0);
        put(box(0.3, 0.4, 0.25), flat(0x3a3e48, 0.5), 0, 0.2, 0);
        break;
      case 'forge':
        if (this.nature(root, 'prop_forge', 1.7, 'height', -Math.PI / 2)) {
          glows.push({ x: 0, y: 1.1, z: 0.4, color: 0xff8a3a, intensity: 5, range: 5 });
          break;
        }
        put(box(1.1, 0.9, 0.9), tex('stone', 'f', 2), 0, 0.45, 0);
        put(box(0.55, 0.15, 0.5), glow(0xff7a2a, 3.5), 0, 0.95, 0.05, { shadow: false });
        put(box(0.5, 0.9, 0.5), tex('stone', 'f', 2), -0.2, 1.3, -0.15);
        glows.push({ x: 0, y: 1.1, z: 0.4, color: 0xff8a3a, intensity: 5, range: 5 });
        break;
      case 'well':
        if (this.packPut(root, 'well', p.w * WELL_FILL, p.h * WELL_FILL)) break;
        put(cyl(0.55, 0.6, 0.55, 14), tex('stone', 'w', 3), 0, 0.28, 0);
        put(cyl(0.4, 0.4, 0.06, 14), flat(0x2f78a8, 0.15), 0, 0.5, 0, { shadow: false });
        put(box(0.08, 0.9, 0.08), flat(0x6a4426), -0.5, 0.95, 0);
        put(box(0.08, 0.9, 0.08), flat(0x6a4426), 0.5, 0.95, 0);
        put(cone(0.8, 0.5, 4), flat(0xa04030), 0, 1.65, 0, { ry: Math.PI / 4 });
        break;
      case 'stove':
        if (this.nature(root, 'prop_stove', 1.35, 'height', -Math.PI / 2)) {
          glows.push({ x: 0, y: 0.6, z: 0.6, color: 0xff9a4a, intensity: 3, range: 3.5 });
          break;
        }
        put(box(0.9, 0.8, 0.7), tex('bricks', 's', 1), 0, 0.4, 0);
        put(box(0.3, 0.7, 0.3), flat(0x4a4e58), 0.25, 1.1, -0.1);
        put(box(0.4, 0.3, 0.1), glow(0xff8a3a, 2.5), -0.1, 0.4, 0.37, { shadow: false });
        glows.push({ x: 0, y: 0.6, z: 0.6, color: 0xff9a4a, intensity: 3, range: 3.5 });
        break;
      case 'workbench':
        if (this.nature(root, 'prop_workbench', 0.95, 'height', -Math.PI / 2)) break;
        put(box(1, 0.1, 0.6), tex('planks', 'wb', 1), 0, 0.7, 0);
        for (const [x, z] of [[-0.42, -0.22], [0.42, -0.22], [-0.42, 0.22], [0.42, 0.22]] as const) put(box(0.08, 0.7, 0.08), flat(0x6a4426), x, 0.35, z);
        put(box(0.3, 0.06, 0.5), flat(0x6b7280, 0.4), 0.15, 0.78, 0);
        break;
      case 'beacon': {
        // The hand-painted tower; its lantern panes glow by themselves. The stone cylinders and the flame ball stay as fallback.
        const tower = this.nature(root, 'beacon_tower', 2.75, 'height');
        if (!tower) {
          put(cyl(0.45, 0.6, 0.5, 8), tex('stone', 'bc', 2), 0, 0.25, 0);
          put(cyl(0.2, 0.3, 1.8, 8), tex('stone', 'bc', 2), 0, 1.4, 0);
          put(sphere(0.26), glow(0xffcf7a, 2), 0, 2.5, 0, { shadow: false });
        }
        glows.push({ x: 0, y: tower ? 1.65 : 2.6, z: 0, color: 0xffcf7a, intensity: 30, range: 11 });
        break;
      }
      case 'board':
        // the model's notices face +x, the prop faces +z: turn it a quarter
        if (this.nature(root, 'notice_board', 1.5, 'height', -Math.PI / 2)) {
          // its lantern glows only in the texture: give it a light that shows at night
          glows.push({ x: -0.68, y: 0.95, z: 0.3, color: 0xffb04a, intensity: 8, range: 5 });
          // handwriting on the three pinned papers (their places in the model, turned and scaled like the model itself)
          for (const [i, [mz, my, w, h]] of ([[0.148, 0.56, 0.12, 0.14], [0, 0.505, 0.15, 0.17], [-0.16, 0.52, 0.135, 0.17]] as const).entries()) {
            const note = put(quad(1), this.pal.leaves(this.noticeCard(i), `note${i}`), -mz * 1.5, my * 1.5, 0.063, { shadow: false });
            note.scaling.set(w * 1.5, h * 1.5, 1);
          }
          break;
        }
        put(box(0.1, 1.3, 0.1), flat(0x6a4426), -0.4, 0.65, 0);
        put(box(0.1, 1.3, 0.1), flat(0x6a4426), 0.4, 0.65, 0);
        put(box(1.0, 0.7, 0.1), tex('planks', 'bd', 1), 0, 1.0, 0.02);
        put(box(0.2, 0.28, 0.02), flat(0xeee6cc), -0.2, 1.05, 0.09, { shadow: false });
        put(box(0.2, 0.28, 0.02), flat(0xeee6cc), 0.15, 0.98, 0.09, { shadow: false });
        break;
      case 'coop':
      case 'barn': {
        const big = p.kind === 'barn';
        if (!big && this.nature(root, 'prop_coop', 1.3, 'height', -Math.PI / 2, fade)) break;
        if (big && this.packPut(root, 'barn', p.w, p.h, DOOR_TURN[doorOf(p) ?? 's'], fade)) {
          glows.push(doorLight(p, 0xffa850, 4, 4));
          break;
        }
        const w = big ? 2.2 : 1.6;
        put(box(w, big ? 1.4 : 1.0, big ? 2 : 1.4), flat(big ? 0xa83a32 : 0xd9c28a), 0, big ? 0.7 : 0.5, 0);
        put(cone(w * 0.75, big ? 1.1 : 0.8, 4), this.pal.textured(this.T.planks, 'rf', 2, 0x6a5a48), 0, (big ? 1.4 : 1.0) + (big ? 0.55 : 0.4), 0, { ry: Math.PI / 4, sx: 1, sz: big ? 0.95 : 0.9 });
        put(box(big ? 0.8 : 0.5, big ? 1.0 : 0.6, 0.1), flat(0x3a2218), 0, big ? 0.5 : 0.3, (big ? 1 : 0.7) + 0.03);
        break;
      }
      case 'camp':
        if (!this.nature(root, 'prop_camp', 1.2, 'height', -Math.PI / 2)) {
          put(cone(0.8, 1.0, 4), flat(0xd9c8a0), 0, 0.5, 0, { ry: Math.PI / 4 });
          put(box(0.3, 0.5, 0.05), flat(0x3a2e24), 0, 0.25, 0.55);
        }
        if (!this.nature(root, 'stone_fire_pit', 0.8, 'width', 0, undefined, [1, 0, 0.6])) put(cyl(0.2, 0.25, 0.1, 8), flat(0x55504a), 1, 0.05, 0.6, { shadow: false });
        put(sphere(0.12), glow(0xff8a3a, 3), 1, 0.2, 0.6, { shadow: false });
        glows.push({ x: 1, y: 0.4, z: 0.6, color: 0xff9a4a, intensity: 4, range: 4 });
        break;
      case 'lair':
        if (!this.nature(root, 'prop_lair', 1.6, 'height', -Math.PI / 2)) {
          put(cone(0.9, 1.6, 6), flat(0x2a1e20), 0, 0.8, 0);
          put(sphere(0.3), glow(0xff3a2a, 3), 0, 0.6, 0.55, { shadow: false });
        }
        glows.push({ x: 0, y: 0.7, z: 0.9, color: 0xff4a2a, intensity: 6, range: 5 });
        break;
      case 'lamp':
        // The hand-painted lantern post; its lantern hangs off to the side, toward +x and -z.
        if (this.nature(root, 'decor_lantern_standing', 1.8, 'height')) {
          glows.push({ x: 0.17, y: 1.2, z: -0.17, color: 0xffb04a, intensity: 14, range: 8 });
          break;
        }
        put(cyl(0.04, 0.06, 1.6, 6), flat(0x2a2420), 0, 0.8, 0);
        put(sphere(0.16), glow(0xffb54a, 4), 0, 1.7, 0, { shadow: false });
        glows.push({ x: 0, y: 1.75, z: 0, color: 0xffb04a, intensity: 14, range: 8 });
        break;
      case 'bench':
        if (this.nature(root, 'bench', 1.15, 'width', Math.PI)) break;
        put(box(0.9, 0.08, 0.3), tex('planks', 'bn', 1), 0, 0.4, 0);
        put(box(0.9, 0.3, 0.06), tex('planks', 'bn', 1), 0, 0.65, -0.14);
        put(box(0.08, 0.4, 0.28), flat(0x6a4426), -0.38, 0.2, 0);
        put(box(0.08, 0.4, 0.28), flat(0x6a4426), 0.38, 0.2, 0);
        break;
      case 'flowers': {
        // a patch of the set's wild flowers: five or six small plants around the tile
        const kinds = ['flower_gazania', 'flower_celandine', 'flower_ursinia', 'flower_dandelion', 'flower_heliophila'] as const;
        const h0 = hash2(p.x, p.y);
        let placed = 0;
        for (let i = 0; i < 6; i++) {
          const a = i * 1.05 + h0 * 6;
          const r = 0.12 + (i % 3) * 0.1;
          if (this.nature(root, kinds[(i + Math.floor(h0 * 5)) % 5], 0.3, 'width', a * 2, undefined, [Math.cos(a) * r, 0, Math.sin(a) * r])) placed++;
        }
        if (placed) break;
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9 + hash2(p.x, p.y) * 6;
          put(sphere(0.07), flat(FLOWER[i % 4]), Math.cos(a) * 0.3, 0.12, Math.sin(a) * 0.3, { shadow: false });
        }
        break;
      }
      default:
        root.dispose();
        return null;
    }
    return { root, glows, fade: fade.length ? fade : undefined, tree };
  }
}

