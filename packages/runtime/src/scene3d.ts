/**
 * The 3D world (PixiJS 3D): ground, props, lights and shadows, with the
 * characters and monsters standing in it as upright sprites so depth is right.
 *
 * The camera is orthographic, 30° above the ground, turned 45°: ground tiles
 * land exactly where the 2D renderer's iso maths puts them (a tile step along x
 * is 32 px right and 16 px down), so picking, effects, floating text and
 * health bars keep working in the same screen coordinates on a canvas above.
 */
// The host app forbids unsafe-eval: pixi runs on its eval-free build, extended for the 3D uniform types.
import { patchPixiForCsp } from './unsafeEval';
import { ConeGeometry, Container3D, CubeGeometry, Geometry3D, SphereGeometry, CylinderGeometry, DirectionalLight, Material3D, Mesh3D, PlaneGeometry, PointLight, Sprite3D, View3D } from '@pixi/3d';
import { BloomEffect, FxaaEffect, SsaoEffect } from '@pixi/3d/extras';
import { Application, Matrix, Texture } from 'pixi.js';
import type { VillageState } from '@starlight/sim/village';
import { Farm3D } from './farm3d';
import type { Chest } from './chests';
import type { Content } from '@starlight/content/content';
import { loadGroundDetail, paintGround, paintGroundSteps, TEX_PER_TILE } from './ground3d';
import { SurfaceWeather } from './surface3d';
import { buildProp, M, type Built, type Glow } from './props3d';
import type { Sprite } from './sprites';
import { Character3D, buildHuman, type Anim, type HumanSpec } from './chars3d';
import { buildAnimal } from './farm3d';

/** Residents who are small animals, and the figure each one wears. */
const CREATURES: Record<string, string> = { hen: 'chicken', frog: 'frog' };
import { buildMonster } from './monsters3d';
import { Sky3D } from './sky3d';
import { GroundWeather, type GroundWeatherTarget } from './weather3d';
import { getZoom, groundHeight } from '@starlight/sim/world/iso';
import { elevationAt, hasHills } from '@starlight/sim/world/terrain';
import { buildKayHuman, KAY_LOOKS } from './kayChars';
import { kayReady, loadKay } from './kay';
import { buildHero, heroReady, loadHero } from './heroChar';
import { liteMode, scale3d } from './quality';
import { buildReal, getCharStyle, realReady, styleKey } from './realChars';
import { loadPack } from './pack';
import { loadAnimals } from './animals';
import { loadNature, natureFit, natureReady } from './nature';
import { buildDecor, type Duck } from './decor3d';
import type { Prop, World } from '@starlight/sim/world/world';

/** Work longer than this (ms) without handing the thread back is cut into slices while the world is built. */
const SLICE_MS = 12;
let sliceStart = 0;
/** Gives the browser a turn (to paint the loading cover, run its spinner) once a slice of work has used up its time. */
async function pause(force = false): Promise<void> {
  if (!force && performance.now() - sliceStart < SLICE_MS) return;
  await new Promise<void>((r) => {
    // A message, not a timer: timers are held back at least 4 ms once nested, which would slow the build by a third.
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      r();
    };
    ch.port2.postMessage(0);
  });
  sliceStart = performance.now();
}

/** Screen px per world unit along the camera's right axis (a tile step along x is 32 px: 32·√2). */
const PX = 32 * Math.SQRT2;
/** Screen px per world unit of height at a 30° elevation. */
const PXV = PX * Math.cos(Math.PI / 6);
const MAX_LIGHTS = 22;
/** Props, tufts and workshops farther than this many tiles from the camera are not drawn. */
const CULL = 52;

interface Entry {
  prop: Prop;
  built: Built;
  x: number;
  y: number;
  scale: number;
}
interface Live {
  c: Character3D;
  sig: string;
  used: boolean;
  x: number;
  z: number;
  shadow: Mesh3D;
}
interface Bill {
  sprite: Sprite3D;
  shadow: Mesh3D;
  tex: Texture | null;
  used: boolean;
}

/**
 * Trees fade (as does tall set dressing) only when they really overlap someone on screen: no further than DUCK_ALONG
 * tiles toward the camera and DUCK_ACROSS tiles to the side (plus the prop's own half width for wide decor), and only down
 * to TREE_ALPHA, so few things are translucent at once and a faded one still reads as a solid object. Tune these three together.
 */
const DUCK_ALONG = 3.5;
const DUCK_ACROSS = 0.75;
const TREE_ALPHA = 0.2;
/** Highest opacity of the rim ring drawn around someone standing behind a cover (it eases in and out). */
const RIM_ALPHA = 0.85;
/** Residents, players and monsters farther than this many tiles from the camera target are not covered for (off screen anyway). */
const FADE_NEAR = 24;

export class Scene3D {
  private bills = new Map<string, Bill>();
  private live = new Map<string, Live>();
  private shadowGeo = new CylinderGeometry({ radiusTop: 0.5, radiusBottom: 0.5, height: 0.01, radialSegments: 20 });
  private shadowMat = new Material3D({ baseColor: 0x000000, alpha: 0.32, alphaMode: 'blend', roughness: 1 });
  private entries: Entry[] = [];
  private structEntries: Entry[] = [];
  private lights: PointLight[] = [];
  private texOf = new WeakMap<HTMLCanvasElement, Texture>();
  private worldRoot = new Container3D();
  private structRoot = new Container3D();
  private glows: { g: Glow; e: Entry }[] = [];
  private sun: DirectionalLight;
  private structSig = '';
  private groundTex: Texture | null = null;
  private groundRev = 0;
  /** Grass tufts in 16×16 chunks, shown only near the camera. */
  private tuftChunks: { root: Container3D; x: number; y: number }[] = [];
  /** Where the camera looks (tiles), for hiding what is far away. */
  private focus = { x: 0, y: 0 };
  private farm: Farm3D;
  private sky: Sky3D;
  weather: GroundWeather | null = null;
  private surfaces = new SurfaceWeather();
  private weatherWant: GroundWeatherTarget = { wet: 0, snow: 0, sun: 0 };
  private skyState = { cover: 0.25, storm: (_x: number, _z: number): number => 0 };
  private lastRender = 0;

  private constructor(
    readonly app: Application,
    readonly view: View3D,
    private readonly world: World,
  ) {
    this.view = view;
    view.root.addChild(this.worldRoot, this.structRoot);
    this.farm = new Farm3D(view.root);
    this.sky = new Sky3D(view.root);
    this.sun = new DirectionalLight({ color: 0xffe2b0, intensity: 3.4, castShadow: true, shadow: { cascades: 3, maxDistance: 50 } });
    this.sun.rotation.set(-1.0, 0.75, 0);
    view.root.addChild(this.sun);
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const l = new PointLight({ color: 0xffa94a, intensity: 0, range: 7 });
      l.visible = false;
      view.root.addChild(l);
      this.lights.push(l);
    }
  }

  static async create(host: HTMLElement, world: World): Promise<Scene3D> {
    // The models must never hold the 3D world back: wait for them a while, then go on without.
    await Promise.race([Promise.all([loadKay(), loadPack(), loadNature(), loadAnimals(), loadHero()]), new Promise((r) => setTimeout(r, 12_000))]);
    patchPixiForCsp();
    const app = new Application();
    await app.init({ resizeTo: host, backgroundColor: 0x1a2716, antialias: !liteMode(), resolution: scale3d(host.clientWidth, host.clientHeight, window.devicePixelRatio || 1), autoDensity: true, preference: 'webgl' });
    app.ticker.stop(); // we render in step with the 2D canvas
    // The GPU can drop its context while the world is still being built (memory pressure): the build then "succeeds" with a broken GL and shows nothing but the background. Note it, and fail instead.
    let lostWhileBuilding = false;
    app.canvas.addEventListener('webglcontextlost', () => {
      lostWhileBuilding = true;
    });
    host.appendChild(app.canvas);
    // Building the world blocks the main thread for a couple of seconds: let the loading cover paint first.
    await new Promise<void>((r) => setTimeout(r, 50));
    app.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
    // Contact shadows (SSAO), glow (bloom) and smooth edges (FXAA), then an ACES curve for a filmic, less flat picture.
    const lite = liteMode();
    const ssao = new SsaoEffect({ radius: 0.9, intensity: 1.5, samples: 12 });
    const bloom = new BloomEffect({ intensity: 0.5, radius: 0.5, threshold: 1.15 });
    const view = new View3D({
      autoResize: true,
      shadowQuality: lite ? 'low' : 'high',
      shadowFilter: 'pcf-high',
      toneMapping: 'aces',
      exposure: 0.96,
      environment: { skyColor: 0xdfe8ff, groundColor: 0x6a5a40, intensity: 0.9 },
      background: 0x1a2716,
      passes: lite ? [new FxaaEffect()] : [ssao, bloom, new FxaaEffect()],
    });
    view.camera.mode = 'orthographic';
    view.camera.near = 1;
    view.camera.far = 600;
    app.stage.addChild(view);
    const s = new Scene3D(app, view, world);
    // The world is built in slices, so the page keeps painting (the loading cover) instead of freezing for seconds.
    sliceStart = performance.now();
    await pause(true);
    await s.buildGround();
    await pause(true);
    await s.buildProps();
    await s.scatter();
    await pause(true);
    // One drawing pass now, while the loading cover is up: it compiles the shaders (lighting, shadows, SSAO, bloom) that the first real frame would otherwise stall on.
    try {
      const w = host.clientWidth || 800;
      const h = host.clientHeight || 600;
      s.weather?.prime(true); // the weather layers' shaders too
      s.begin();
      s.render(12, 14, w, h, 0, 0, 0);
      // Night lights and rain change the lighting and sky shaders: warm those too, then return to day.
      await pause(true);
      s.begin();
      s.render(12, 14, w, h, 1, 1, 0);
      await pause(true);
      s.begin();
      s.render(12, 14, w, h, 0, 0, 0);
    } catch (e) {
      console.warn('[starlight-world] 3D warm-up skipped', e);
    }
    s.weather?.prime(false);
    await pause(true);
    const gl = (app.renderer as unknown as { gl?: { isContextLost?: () => boolean } }).gl;
    if (lostWhileBuilding || gl?.isContextLost?.()) {
      try {
        s.destroy();
      } catch {
        // its GPU objects are gone with the context
      }
      throw new Error('the GPU dropped its context while the world was loading');
    }
    return s;
  }

  /** The ground as a grid of vertices lifted by the hills; the painted map is its texture. */
  private terrainGeometry(): Geometry3D {
    const { width: W, height: H } = this.world;
    const nx = W + 1;
    const nz = H + 1;
    const pos = new Float32Array(nx * nz * 3);
    const nor = new Float32Array(nx * nz * 3);
    const uv = new Float32Array(nx * nz * 2);
    const e = 0.25;
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const x = i - 0.5;
        const z = j - 0.5;
        const k = j * nx + i;
        pos[k * 3] = x;
        pos[k * 3 + 1] = elevationAt(x, z);
        pos[k * 3 + 2] = z;
        const dhx = (elevationAt(x + e, z) - elevationAt(x - e, z)) / (2 * e);
        const dhz = (elevationAt(x, z + e) - elevationAt(x, z - e)) / (2 * e);
        const l = Math.hypot(dhx, 1, dhz);
        nor[k * 3] = -dhx / l;
        nor[k * 3 + 1] = 1 / l;
        nor[k * 3 + 2] = -dhz / l;
        uv[k * 2] = i / W;
        uv[k * 2 + 1] = j / H;
      }
    }
    const idx = new Uint16Array(W * H * 6);
    let n = 0;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const a = j * nx + i;
        const b = a + 1;
        const c = a + nx;
        const d = c + 1;
        idx[n++] = a;
        idx[n++] = c;
        idx[n++] = b;
        idx[n++] = b;
        idx[n++] = c;
        idx[n++] = d;
      }
    }
    return new Geometry3D({ positions: pos, normals: nor, uvs: uv, indices: idx });
  }

  private async buildGround(): Promise<void> {
    const w = this.world;
    await loadGroundDetail();
    // The painted map is the heaviest single job (every pixel is computed): paint it a row at a time.
    const paint = paintGroundSteps(w);
    let painted: HTMLCanvasElement;
    for (;;) {
      const r = paint.next();
      if (r.done) {
        painted = r.value;
        break;
      }
      await pause();
    }
    const tex = Texture.from(painted);
    this.groundTex = tex;
    this.groundRev = w.groundRev ?? 0;
    tex.source.style.scaleMode = 'linear';
    tex.source.style.update();
    const plane = hasHills
      ? new Mesh3D({ geometry: this.terrainGeometry(), material: M({ baseColor: 0xffffff, baseColorTexture: tex, roughness: 1 }), castShadow: false, receiveShadow: true })
      : new Mesh3D({
          geometry: new PlaneGeometry({ width: w.width, height: w.height }),
          material: M({ baseColor: 0xffffff, baseColorTexture: tex, roughness: 1 }),
          rotation: { x: -Math.PI / 2, y: 0, z: 0 },
          position: { x: (w.width - 1) / 2, y: 0, z: (w.height - 1) / 2 },
          castShadow: false,
          receiveShadow: true,
        });
    this.worldRoot.addChild(plane);
    this.weather = new GroundWeather(this.worldRoot, this.terrainGeometry(), Math.max(w.width, w.height));
    void TEX_PER_TILE;
    // Grass apron around the map so the edge is never a hard cut.
    const apron = new Mesh3D({
      geometry: new PlaneGeometry({ width: w.width + 120, height: w.height + 120 }),
      material: M({ baseColor: 0x23401f, roughness: 1 }),
      rotation: { x: -Math.PI / 2, y: 0, z: 0 },
      position: { x: (w.width - 1) / 2, y: -0.02, z: (w.height - 1) / 2 },
      castShadow: false,
      receiveShadow: false,
    });
    this.worldRoot.addChild(apron);
  }

  private place(root: Container3D, p: Prop, list: Entry[]): void {
    const built = buildProp(p);
    if (!built) return;
    built.root.position.set(p.x + (p.w - 1) / 2, groundHeight(p.x + (p.w - 1) / 2, p.y + (p.h - 1) / 2), p.y + (p.h - 1) / 2);
    root.addChild(built.root);
    this.surfaces.track(built.root);
    this.surfaces.addCap(built.root, p.kind);
    const e: Entry = { prop: p, built, x: p.x, y: p.y, scale: 1 };
    list.push(e);
    for (const g of built.glows) this.glows.push({ g, e });
  }

  /** Grass tufts and wildflowers scattered over open grass, so the ground is not a flat sheet. */
  private async scatter(): Promise<void> {
    const w = this.world;
    const blade = new ConeGeometry({ radius: 0.05, height: 0.34, radialSegments: 4 });
    const greens = [0x5aa04a, 0x6bb356, 0x4a8a40, 0x7cc060].map((c) => new Material3D({ baseColor: c, roughness: 1, metallic: 0 }));
    const petals = [0xe86a8a, 0xf4d35e, 0xffffff, 0xb992ff].map((c) => new Material3D({ baseColor: c, roughness: 0.8, metallic: 0 }));
    const dot = new SphereGeometry({ radius: 0.05 });
    const chunks = new Map<string, Container3D>();
    const chunkOf = (x: number, y: number): Container3D => {
      const key = `${Math.floor(x / 16)},${Math.floor(y / 16)}`;
      let c = chunks.get(key);
      if (!c) {
        c = new Container3D();
        this.worldRoot.addChild(c);
        chunks.set(key, c);
        this.tuftChunks.push({ root: c, x: (Math.floor(x / 16) + 0.5) * 16, y: (Math.floor(y / 16) + 0.5) * 16 });
      }
      return c;
    };
    for (let y = 1; y < w.height - 1; y++) {
      await pause();
      for (let x = 1; x < w.width - 1; x++) {
        const k = w.ground[y][x];
        if ((k !== 'grass' && k !== 'wild') || w.blocked[y][x]) continue;
        const h1 = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        const r = (h1 % 1000) / 1000;
        if (r > 0.3) continue;
        const ox = (((h1 >> 3) % 100) / 100 - 0.5) * 0.8;
        const oy = (((h1 >> 9) % 100) / 100 - 0.5) * 0.8;
        for (let i = 0; i < 3; i++) {
          const m = new Mesh3D({ geometry: blade, material: greens[(h1 >> (i + 2)) % 4], castShadow: false, receiveShadow: false });
          m.position.set(x + ox + (i - 1) * 0.07, 0.15 + groundHeight(x, y), y + oy + (i % 2) * 0.05);
          m.rotation.set(((i - 1) * 0.25), (h1 % 7), ((i - 1) * 0.2));
          chunkOf(x, y).addChild(m);
        }
        if (r < 0.03 && k === 'grass') {
          const f = new Mesh3D({ geometry: dot, material: petals[h1 % 4], castShadow: false, receiveShadow: false });
          f.position.set(x + oy, 0.2 + groundHeight(x, y), y + ox);
          chunkOf(x, y).addChild(f);
        } else if (r < 0.034 && k === 'wild' && natureReady('mushrooms')) {
          const m = natureFit('mushrooms', 0.22 + ((h1 >> 4) % 10) / 80, 'height', (h1 % 628) / 100);
          if (m) {
            m.position.set(x + ox, groundHeight(x, y), y + oy);
            chunkOf(x, y).addChild(m);
          }
        }
      }
    }
  }

  private async buildProps(): Promise<void> {
    const decor = buildDecor();
    this.decorDucks = decor.ducks;
    this.worldRoot.addChild(decor.root);
    await pause(true);
    for (const p of this.world.props) {
      this.place(this.worldRoot, p, this.entries);
      await pause();
    }
    this.syncStructures();
  }

  /** Rebuilds what the player built (fences, lamps, benches…) when the world's list changes. */
  syncStructures(): void {
    if (this.structSig === this.world.structSig && this.structEntries.length === this.world.structures.length) return;
    this.structSig = this.world.structSig;
    for (const e of this.structEntries) {
      this.glows = this.glows.filter((g) => g.e !== e);
      this.structRoot.removeChild(e.built.root); // geometry and materials are shared: never destroyed
    }
    this.structEntries = [];
    for (const p of this.world.structures) this.place(this.structRoot, p, this.structEntries);
  }

  private texture(sp: Sprite): Texture {
    let t = this.texOf.get(sp.canvas);
    if (!t) {
      t = Texture.from(sp.canvas);
      t.source.style.scaleMode = 'nearest';
      t.source.style.update();
      this.texOf.set(sp.canvas, t);
    }
    return t;
  }

  /** Starts a frame: billboards not set again before `render` are hidden. */
  begin(): void {
    for (const b of this.bills.values()) b.used = false;
    for (const l of this.live.values()) l.used = false;
  }

  /**
   * A 3D figure standing at a tile: built once per `sig`, then moved and posed each frame.
   * It turns toward `heading`, else where it is walking, else toward `look`.
   */
  character(key: string, sig: string, make: () => Character3D, wx: number, wy: number, a: Anim, o: { heading?: number; look?: { x: number; y: number } | null; shadow?: number; lift?: number; scale?: number } = {}): void {
    let l = this.live.get(key);
    if (!l || l.sig !== sig) {
      if (l) {
        this.view.root.removeChild(l.c.root);
        this.view.root.removeChild(l.shadow);
      }
      const c = make();
      this.view.root.addChild(c.root);
      const shadow = new Mesh3D({ geometry: this.shadowGeo, material: this.shadowMat, castShadow: false, receiveShadow: false, parent: this.view.root });
      l = { c, sig, used: true, x: wx, z: wy, shadow };
      this.live.set(key, l);
    }
    l.used = true;
    const dx = wx - l.x;
    const dz = wy - l.z;
    const moved = Math.hypot(dx, dz);
    let want = l.c.heading;
    if (o.heading !== undefined) want = o.heading;
    else if (moved > 0.004) want = Math.atan2(dx, dz);
    else if (o.look) want = Math.atan2(o.look.x - wx, o.look.y - wy);
    let d = want - l.c.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    l.c.heading += d * 0.3;
    l.c.yaw.rotation.y = l.c.heading;
    l.x = wx;
    l.z = wy;
    const gh = groundHeight(wx, wy);
    l.c.root.position.set(wx, (o.lift ?? 0) + gh, wy);
    const s = o.scale ?? 1;
    if (s !== 1) l.c.root.scale.set(s, s, s);
    l.c.root.visible = true;
    a.moving = a.moving || moved > 0.004;
    l.c.animate(a, l.c);
    l.c.setFlash(a.flash ?? 'none');
    const sh = o.shadow ?? 0.5;
    l.shadow.visible = sh > 0;
    l.shadow.position.set(wx, 0.02 + gh, wy);
    l.shadow.scale.set(sh * 1.6, 1, sh * 1.6);
  }

  /** What decides how a person is drawn (style, and whether the realistic model is in): the figure is rebuilt when it changes. */
  styleKey(who: string): string {
    return styleKey(who);
  }

  human(spec: HumanSpec): () => Character3D {
    const creature = spec.who ? CREATURES[spec.who] : undefined;
    if (creature) {
      // The hen and the frog are not people: a small animal that hops while it moves.
      return () => {
        const c = new Character3D((a, self) => {
          self.yaw.position.y = a.moving ? Math.abs(Math.sin(a.phase * Math.PI * 2)) * 0.06 : 0;
        });
        c.yaw.addChild(buildAnimal(creature));
        c.collect();
        return c;
      };
    }
    return () => {
      if (spec.who === 'player' && heroReady() && getCharStyle() === 'real') {
        const h = buildHero(spec.weapon);
        if (h) return h;
      }
      if (spec.who && realReady(spec.who)) {
        const r = buildReal(spec.who);
        if (r) return r;
      }
      const look = spec.who ? KAY_LOOKS[spec.who] : undefined;
      if (look && kayReady()) {
        const c = buildKayHuman(look, spec.weapon, look.size ? { scale: 0.7 * look.size } : undefined);
        if (c) return c;
      }
      return buildHuman(spec);
    };
  }
  monster(id: string, sprite: string, m: number): () => Character3D {
    return () => buildMonster(id, sprite, m);
  }

  /** Hides the billboards and figures that were not set this frame. */
  end(): void {
    for (const [k, l] of this.live) {
      if (l.used) continue;
      l.c.root.visible = false;
      l.shadow.visible = false;
      if (!l.used) {
        this.view.root.removeChild(l.c.root);
        this.view.root.removeChild(l.shadow);
        this.live.delete(k);
      }
    }
  }

  /**
   * An upright sprite standing at a tile. `scale` is the renderer's device scale
   * (sprites are baked at it); `offX/offY` are screen-px nudges (a hop, a lunge).
   */
  billboard(key: string, sp: Sprite, wx: number, wy: number, scale: number, offX = 0, offY = 0, opts: { shadow?: number; tint?: number; alpha?: number } = {}): void {
    let b = this.bills.get(key);
    const tex = this.texture(sp);
    const hUnits = sp.canvas.height / scale / PXV;
    const wUnits = sp.canvas.width / scale / PX;
    if (!b) {
      const sprite = new Sprite3D({ texture: tex, height: hUnits, width: wUnits, anchor: { x: sp.ax / sp.canvas.width, y: sp.ay / sp.canvas.height }, billboardMode: 'cylindrical', position: { x: wx, y: 0, z: wy }, alphaMode: 'mask', parent: this.view.root });
      const shadow = new Mesh3D({ geometry: new CylinderGeometry({ radiusTop: 0.5, radiusBottom: 0.5, height: 0.01, radialSegments: 20 }), material: new Material3D({ baseColor: 0x000000, alpha: 0.32, alphaMode: 'blend', roughness: 1 }), castShadow: false, receiveShadow: false, parent: this.view.root });
      b = { sprite, shadow, tex, used: true };
      this.bills.set(key, b);
    } else if (b.tex !== tex) {
      b.sprite.texture = tex;
      b.tex = tex;
    }
    b.used = true;
    b.sprite.visible = true;
    b.sprite.width = wUnits;
    b.sprite.height = hUnits;
    b.sprite.anchor.set(sp.ax / sp.canvas.width, sp.ay / sp.canvas.height);
    // screen-px offsets to world: right along (1,0,-1)/√2, up along y
    const r = offX / PX / Math.SQRT2;
    b.sprite.position.set(wx + r, -offY / PXV, wy - r);
    if (opts.tint !== undefined) b.sprite.tint = opts.tint;
    else b.sprite.tint = 0xffffff;
    b.sprite.alpha = opts.alpha ?? 1;
    const sh = opts.shadow ?? 0.5;
    b.shadow.visible = sh > 0;
    b.shadow.position.set(wx, 0.02, wy);
    b.shadow.scale.set(sh * 1.6, 1, sh * 1.6);
  }

  /** Soil, crops and animals from the village state, chests from the wilds. */
  syncFarm(village: VillageState | undefined, content: Content | undefined, chests: readonly Chest[] | undefined, time: number): void {
    this.farm.sync(village, content, time, this.world);
    this.farm.syncChests(chests, time);
  }

  /** Per-frame state: resource nodes shrink to saplings until they regrow; pens show once built. */
  update(village: VillageState | undefined): void {
    this.syncStructures();
    for (const e of this.entries) {
      const p = e.prop;
      const r = e.built.root;
      if (p.x !== e.x || p.y !== e.y) {
        e.x = p.x;
        e.y = p.y;
        r.position.set(p.x + (p.w - 1) / 2, groundHeight(p.x + (p.w - 1) / 2, p.y + (p.h - 1) / 2), p.y + (p.h - 1) / 2);
      }
      let visible = !p.hidden && (e.built.root.position.x - this.focus.x) ** 2 + (e.built.root.position.z - this.focus.y) ** 2 < (CULL / Math.min(1, getZoom())) ** 2;
      let sc = 1;
      if (p.id && village) {
        const node = village.nodes[p.id];
        if (node && node.stock < 1) sc = 0.4;
        const pen = village.pens?.[p.id];
        if (pen && !pen.built) visible = false;
      }
      if (r.visible !== visible) r.visible = visible;
      // Only resource nodes and pens change size here; covering trees fade instead (fadeCover).
      if (e.scale !== sc) {
        e.scale = sc;
        r.scale.set(sc, sc, sc);
      }
    }
  }

  /** Draws the world for a camera centred on ground point (tx, ty) in tiles. */
  /** Trees between the camera and the player fade to TREE_ALPHA (own per-tree materials, blended only while faded), so the hero is never lost behind a crown. */
  private decorDucks: Duck[] = [];
  private fadeCover(px: number, pz: number, cx: number, cz: number): void {
    const len = Math.hypot(cx, cz) || 1;
    const ux = cx / len;
    const uz = cz / len;
    // Whoever must stay readable: the hero, and every resident, other player and monster on screen.
    const targets: { x: number; z: number }[] = [{ x: px, z: pz }];
    for (const l of this.live.values()) if (l.used && l.c.root.visible && (l.x - px) ** 2 + (l.z - pz) ** 2 < FADE_NEAR * FADE_NEAR) targets.push({ x: l.x, z: l.z });
    const covers = (x: number, z: number, r = 0, back = 0, only?: { x: number; z: number }): boolean => {
      for (const t of only ? [only] : targets) {
        const dx = x - t.x;
        const dz = z - t.z;
        const along = dx * ux + dz * uz;
        if (along > 0.1 - back && along < DUCK_ALONG && Math.abs(dx * uz - dz * ux) < DUCK_ACROSS + r) return true;
      }
      return false;
    };
    // The ring is an extra: if it ever throws (an odd GPU or browser), switch it off rather than lose the whole 3D frame.
    if (!this.rimsOff) {
      try {
        this.updateRims(targets, (t) => {
          for (const e of this.entries) if (e.built.fade && covers(e.built.root.position.x, e.built.root.position.z, 0, 0, t)) return true;
          return this.decorDucks.some((d) => covers(d.x, d.z, Math.min(1.4, d.r), d.back, t));
        });
      } catch (e) {
        this.rimsOff = true;
        for (const r of this.rims) r.sprite.visible = false;
        console.warn('[starlight-world] cover rings switched off', e);
      }
    }
    for (const e of this.entries) {
      const f = e.built.fade;
      if (!f) continue;
      const goal = covers(e.built.root.position.x, e.built.root.position.z) ? TREE_ALPHA : 1;
      const cur = e.built.fadeAlpha ?? 1;
      if (cur === goal) continue;
      const next = Math.abs(goal - cur) < 0.02 ? goal : cur + (goal - cur) * 0.18;
      e.built.fadeAlpha = next;
      for (const m of f) {
        m.alpha = next;
        m.alphaMode = next < 0.999 ? 'blend' : 'opaque';
      }
    }
    // Tall set dressing (the market stall, kegs, lanterns) fades the same way; nothing shrinks.
    for (const d of this.decorDucks) {
      const goal = covers(d.x, d.z, Math.min(1.4, d.r), d.back) ? TREE_ALPHA : 1;
      if (d.alpha === goal) continue;
      d.alpha = Math.abs(goal - d.alpha) < 0.02 ? goal : d.alpha + (goal - d.alpha) * 0.18;
      for (const m of d.mats) {
        m.alpha = d.alpha;
        m.alphaMode = d.alpha < 0.999 ? 'blend' : 'opaque';
      }
    }
  }

  private rimsOff = false;
  private rimTex: Texture | null = null;
  private rims: { sprite: Sprite3D; a: number }[] = [];
  /**
   * Whoever stands behind a faded cover gets a soft light ring (drawn with depth testing off, so it shows through roofs and
   * crowns, day and night). The ring is hollow, so it never washes over the figure itself; name tags are on a canvas above.
   */
  private updateRims(targets: { x: number; z: number }[], covered: (t: { x: number; z: number }) => boolean): void {
    if (!this.rimTex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 192;
      const g = c.getContext('2d');
      if (!g) return;
      // A dark edge under a light line, so the ring reads on pale ground in daylight and on dark roofs at night.
      g.beginPath();
      g.ellipse(64, 96, 46, 78, 0, 0, Math.PI * 2);
      g.lineWidth = 14;
      g.strokeStyle = 'rgba(20,20,40,0.85)';
      g.stroke();
      g.lineWidth = 7;
      g.shadowColor = '#ffe9a8';
      g.shadowBlur = 10;
      g.strokeStyle = '#fff6cf';
      g.stroke();
      this.rimTex = Texture.from(c);
    }
    for (let i = 0; i < targets.length; i++) {
      let r = this.rims[i];
      if (!r) {
        const sprite = new Sprite3D({ texture: this.rimTex, width: 1.1, height: 1.65, anchor: { x: 0.5, y: 0.5 }, billboardMode: 'cylindrical', alphaMode: 'blend', parent: this.view.root });
        sprite.material.state.depthTest = false;
        sprite.invalidate();
        sprite.visible = false;
        r = { sprite, a: 0 };
        this.rims[i] = r;
      }
      const t = targets[i];
      const goal = covered(t) ? RIM_ALPHA : 0;
      r.a = Math.abs(goal - r.a) < 0.02 ? goal : r.a + (goal - r.a) * 0.2;
      r.sprite.visible = r.a > 0;
      if (r.a > 0) {
        r.sprite.position.set(t.x, groundHeight(t.x, t.z) + 0.8, t.z);
        r.sprite.material.alpha = r.a;
      }
    }
    for (let i = targets.length; i < this.rims.length; i++) {
      this.rims[i].sprite.visible = false;
      this.rims[i].a = 0;
    }
  }

  /** What the ground should look like in this weather (the layers ease towards it). */
  setGroundWeather(want: GroundWeatherTarget): void {
    this.weatherWant = want;
  }

  /** How cloudy it is (0..1) and where it storms; the clouds follow. */
  setSky(cover: number, storm: (x: number, z: number) => number): void {
    this.skyState = { cover, storm };
  }

  render(tx: number, ty: number, cssW: number, _cssH: number, night: number, rain: number, time: number, turn = 0): void {
    // A pond was filled in: paint the ground over again (into the same texture).
    if (this.groundTex && (this.world.groundRev ?? 0) !== this.groundRev) {
      this.groundRev = this.world.groundRev ?? 0;
      const old = this.groundTex.source.resource as HTMLCanvasElement | undefined;
      const ctx2 = old?.getContext?.('2d');
      if (old && ctx2) {
        ctx2.drawImage(paintGround(this.world), 0, 0);
        this.groundTex.source.update();
      }
    }
    const cam = this.view.camera;
    this.focus.x = tx;
    this.focus.y = ty;
    const now = performance.now();
    this.sky.update(this.lastRender ? Math.min(0.1, (now - this.lastRender) / 1000) : 0, this.skyState.cover, this.skyState.storm, tx, ty);
    const dtW = this.lastRender ? Math.min(0.1, (now - this.lastRender) / 1000) : 0;
    this.weather?.update(dtW, this.weatherWant);
    if (this.weather) this.surfaces.update(this.weather.level);
    this.lastRender = now;
    for (const c of this.tuftChunks) c.root.visible = (c.x - tx) ** 2 + (c.y - ty) ** 2 < (CULL / Math.min(1, getZoom()) + 12) ** 2;
    cam.orthographicSize = cssW / 2 / PX / getZoom();
    const el = Math.PI / 6;
    const D = 140;
    const k = (Math.cos(el) / Math.SQRT2) * D;
    // The camera orbits the target by the view angle (the 2D side turns the tiles by the same angle).
    const c = Math.cos(turn);
    const sn = Math.sin(turn);
    const eh = groundHeight(tx, ty);
    cam.position.set(tx + k * c + k * sn, Math.sin(el) * D + eh, ty - k * sn + k * c);
    cam.lookAt({ x: tx, y: eh, z: ty });
    this.fadeCover(tx, ty, cam.position.x - tx, cam.position.z - ty);
    // Day and night: the sun dims and cools, the sky and ground fill follow, warm lights take over.
    const dim = 1 - night * 0.74; // moonlight: nights stay dim and blue but the paths and bodies can still be seen
    const gray = rain > 0 ? 0.78 : 1;
    this.sun.intensity = 3.4 * dim * gray;
    this.sun.color = night > 0.4 ? 0x9fb4ff : 0xffe6c0;
    const env = this.view.environment as { skyColor: number; groundColor: number; intensity: number };
    env.intensity = (0.95 - night * 0.42) * (rain > 0 ? 0.92 : 1);
    env.skyColor = night > 0.4 ? 0x6e80b4 : 0xcfdcff;
    // Warm point lights: the nearest few, brighter after dark.
    const boost = 0.45 + night * 1.2;
    const near = this.glows
      .map((g) => {
        const wx = g.e.built.root.position.x + g.g.x;
        const wz = g.e.built.root.position.z + g.g.z;
        return { g, wx, wz, d: (wx - tx) ** 2 + (wz - ty) ** 2 };
      })
      .filter((n) => n.g.e.built.root.visible && n.d < 20 * 20)
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX_LIGHTS);
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      const n = near[i];
      if (!n) {
        l.visible = false;
        continue;
      }
      l.visible = true;
      l.color = n.g.g.color;
      l.range = n.g.g.range * 1.4;
      l.intensity = n.g.g.intensity * boost * (1 + 0.06 * Math.sin(time * 9 + i));
      l.position.set(n.wx, n.g.g.y, n.wz);
    }
    this.end();
    this.app.render();
  }

  /** The renderer's own device scale changed with the canvas size: nothing to do, the camera works in CSS px. */
  resize(): void {
    const host = this.app.canvas.parentElement;
    if (host) {
      const r = scale3d(host.clientWidth, host.clientHeight, window.devicePixelRatio || 1);
      if (Math.abs(r - this.app.renderer.resolution) > 0.01) this.app.renderer.resolution = r;
    }
    this.app.resize();
  }

  destroy(): void {
    this.app.destroy(true, { children: true });
  }
}
void CubeGeometry;
void Matrix;
