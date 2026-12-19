/**
 * The 3D world (Babylon.js): ground, props, lights and shadows.
 *
 * The camera is orthographic, 30° above the ground, turned 45°: ground tiles land exactly where the 2D renderer's iso
 * maths puts them (a tile step along x is 32 px right and 16 px down), so picking, effects, floating text and health bars
 * keep working in the same screen coordinates on a canvas above.
 */
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js';
import { createEngine, createStage, isoPose, spawnShockwave, wishFromQuery, type Backend, type Stage } from '@starlight/render-babylon/index';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { Light } from '@babylonjs/core/Lights/light.js';
import { PointLight } from '@babylonjs/core/Lights/pointLight.js';
import { ClusteredLightContainer } from '@babylonjs/core/Lights/Clustered/index.js';
import { WEAR, setWearGround } from './wearPlugin';
import type { Material } from '@babylonjs/core/Materials/material.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { Node } from '@babylonjs/core/node.js';
import { SmartArray } from '@babylonjs/core/Misc/smartArray.js';
import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { ELEV_PX, getZoom, groundHeight } from '@starlight/sim/world/iso';
import { cameraMode } from '../camera';
import { SkyDome } from './skyDome';
import { CAM3D, PerspectiveProjection } from '../perspective';
import { isoProjection, type ViewProjection } from '../view';
import { elevationAt } from '@starlight/sim/world/terrain';
import { doorOf, type Prop, type World } from '@starlight/sim/world/world';
import { groundMaskOf, loadGroundDetail, paintGround, paintGroundFast } from '../ground3d';
import { addGroundDetail, setWaterSun } from './groundDetail';
import { LightPools } from './pools';
import { GroundFx } from './groundFx';
import { budMesh, cattailMesh, flowerMesh, lilyMesh, pebbleMesh, reedMesh, tuftMesh } from './meadow';
import { qualityProfile, scale3d } from '../quality';
import { buildDecor, type Duck } from './decor';
import { setKit } from './ctx';
import { Farm3D } from './farm';
import { GroundWeather, type GroundWeatherTarget } from './weather';
import { SurfaceWeather } from './surface';
import { Sky3D } from './sky';
import { createPost, FILM, type ExtrasLevel, type Post } from '@starlight/render-babylon/post';
import { SkyLight, iblFromQuery } from '@starlight/render-babylon/skyLight';
import { Character3D } from './character';
import type { Anim } from '../anim';
import { humanFactory, buildMonster, monsterSig, personSig } from './people';
import type { HumanSpec } from './human';
import { loadFigures } from './rigAssets';
import { nodeGrowth, type NodeState, type VillageState } from '@starlight/sim/village';
import type { Chest } from '../chests';
import type { Content } from '@starlight/content/content';
import { cyl } from '@starlight/render-babylon/world/index';
import { createKit, loadWorldModels, natureKey, type Kit } from './kit';
import { Life3D, type Chimney } from './life';
import { PropBuilder, type Built, type Glow } from './props';
import { TreeModels } from './treeModels';
import { buildEdge } from './edge';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { canvasTexture, rgb, setMaxLights, setRgb } from '@starlight/render-babylon/world/index';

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

/** Warm point lights alive at once. Every lit material pays for each of them, so the nearest few are enough. */
let MAX_LIGHTS = 4;
/**
 * The high tier hands the warm lights to a clustered light container instead: the screen is cut into tiles and each pixel
 * only pays for the lights that reach its tile, so every lantern, window and forge in view can be lit, not the nearest
 * four. It needs the physical (inverse-square) falloff, which is brighter close to a light and darker away from it than
 * the old one, hence the gain.
 */
let CLUSTERED = false;
let CLUSTER_COUNT = 0;
const CLUSTER_GAIN = 2.2;
/** How much of each light bounces off a surface as shine (1 is the engine's own, which looked like wet plastic). */
const SHEEN = 0.35;
/** How deep the models' surface relief is drawn: at full depth every bevel catches the light like glazed clay. */
const RELIEF = 0.45;
/**
 * How much of the sky's fill light comes from the image-based sky (see skyLight.ts) instead of the flat hemispheric light:
 * 1 all of it, 0 none (no environment texture at all). `?ibl=off` or `?ibl=0.5` in the address overrides it, to compare.
 */
const IBL = iblFromQuery(location.search);

/**
 * How the day's light is shared between the sun and the sky. Babylon's directional light is divided by pi in the PBR
 * shader, the sky light is not, so a sun of 2.0 against a sky of 1.0 lit the ground with about half what the sky did:
 * shadows and shaded sides barely read and the picture looked flat. The sun now carries about 1.0 of the ground's
 * brightness to the sky's 0.9 (lit : shaded of about 2 : 1), which keeps the mean brightness near what it was.
 * `?sun=` and `?amb=` in the address try other values.
 */
const lightQuery = new URLSearchParams(location.search);
const num = (k: string, d: number): number => {
  const v = Number(lightQuery.get(k));
  return lightQuery.get(k) !== null && Number.isFinite(v) ? v : d;
};
/** Blend of two 0xRRGGBB colours, t 0..1. */
const mixHex = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const ch = (sh: number): number => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
/** What lies beyond the map's edge (the clear colour): the horizon of the hour, so the world ends in a sky and not a flat patch. */
const HORIZON = { day: 0x9cbfee, dusk: 0xee9e7a, night: 0x1a2142 };
const horizonAt = (n: number): number => (n < 0.5 ? mixHex(HORIZON.day, HORIZON.dusk, n * 2) : mixHex(HORIZON.dusk, HORIZON.night, (n - 0.5) * 2));
/** Linear colour of the haze's glow on the land past the map at the middle of dusk. */
const DUSK_GLOW = [num('dglr', 0.115), num('dglg', 0.065), num('dglb', 0.07)];
const SUN_DAY = num('sun', 4.4); // a lower sun lights the ground less per unit, so it is stronger
const SUN_NIGHT = num('moon', 0.9);
const AMBIENT = num('amb', 0.55); // sky fill: enough that shade keeps its colour, little enough that a shadow reads
/**
 * Where the sun travels (towards +x is right on the screen, towards +z is towards the camera). It used to run away from
 * the camera, so every shadow fell behind its object and the lit side faced the viewer: a flat, front-lit picture. Now
 * it comes from the upper left and slightly behind: shadows fall to the right and a little towards the viewer, so
 * trees, props and figures are modelled by light and shade.
 */
// The sun rakes in from the upper left of the screen at about 22 degrees: side light gives form, and shadows fall to the right and a little towards the viewer, where nothing hides them.
const SUN_X = num('sunx', 0.88);
const SUN_Y = num('suny', 0.4);
const SUN_Z = num('sunz', 0.3);
/** Props, tufts and workshops farther than this many tiles from the camera are not drawn. */
const CULL = 52;
/** A shadow caster narrower than this many tiles is dropped from the sun's shadow pass. */
const TINY_CASTER = Number(new URLSearchParams(location.search).get('tiny') ?? 0.12); // ?tiny=0 keeps every caster (to compare)

interface Live {
  c: Character3D;
  sig: string;
  used: boolean;
  x: number;
  z: number;
  shadow: AbstractMesh;
}
interface Entry {
  turn?: number;
  prop: Prop;
  built: Built;
  x: number;
  y: number;
  scale: number;
}

/**
 * Props (trees, roofs, tall set dressing) fade only when they really overlap someone on screen: no further than
 * DUCK_ALONG tiles toward the camera and DUCK_ACROSS tiles to the side (plus the prop's own half width for wide decor).
 * The hero is covered more than the others (HERO_COVER_ALPHA, a prop still shows at more than half), so the player never loses their own character. Residents, other players and
 * monsters only get a light fade (NPC_COVER_ALPHA) from the single prop that overlaps them in a narrower zone, and never from
 * a prop standing within NPC_OWN_RADIUS tiles of them, so a stall stays solid around its own keeper. Tune these together.
 */
const DUCK_ALONG = 3.5;
const DUCK_ACROSS = 0.75;
const HERO_COVER_ALPHA = 0.55;
const NPC_COVER_ALPHA = 0.75;
/** A monster must show through more than a neighbour: you have to read what it is about to do. */
const FOE_COVER_ALPHA = 0.35;
const FIGHT_RANGE = 6;
const FIGHT_TREE_ALPHA = 0.1;
/** A bare tree is all trunk and branch, and they stand close together: each has to be faint for anyone behind a few to show. */
const BARE_COVER_ALPHA = 0.3;
/** A wall is solid all over, so a house or barn must go much thinner than a tree or a stall for anyone behind it to show. */
const WALL_COVER_ALPHA = 0.22;
/** A tree is leaf cards with gaps already, so it fades no further than this: at the prop values only a wisp was left. */
const TREE_COVER_ALPHA = 0.75;
/** The tree being chopped, when it stands in front of the hero. Its leaf cards stack, so each must be very thin for the axe to show. */
const WORKED_TREE_ALPHA = 0.08;
/** The strongest a lamp may light the ground: the beacon's own figure would outshine the sun across the village. */
const GLOW_MAX = 12;
const NPC_ALONG = 3.2;
const NPC_ACROSS = 0.85;
const NPC_OWN_RADIUS = 1;
/** Residents, players and monsters farther than this many tiles from the camera target are not covered for (off screen anyway). */
const FADE_NEAR = 24;

/** Someone on screen the props must not hide. */
export interface Watched {
  x: number;
  z: number;
  /** A monster: what covers it fades further. */
  foe?: boolean;
  /** The figure, to give it a rim while a faded prop hides it. */
  live?: { c: Character3D };
}

/** Bumped whenever any node is switched on or off, so a list of the enabled meshes knows when it is stale. */
let enabledChanges = 0;
let countingEnabled = false;
function countEnabledChanges(): void {
  if (countingEnabled) return;
  countingEnabled = true;
  const setEnabled = Node.prototype.setEnabled;
  Node.prototype.setEnabled = function (this: Node, value: boolean): void {
    if (this.isEnabled(false) !== value) enabledChanges++;
    setEnabled.call(this, value);
  };
}

/** `?adapt=off`: keep the render resolution fixed (to tell a resolution step from other flicker). */
const ADAPT_ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('adapt') === 'on'; // off unless asked: the draw size never drops by itself

/** `?prof=cam`: window.__cam collects [time, targetX, targetY, distance, yaw] every frame, to measure camera judder. */
const PROF_CAM = typeof location !== 'undefined' && new URLSearchParams(location.search).get('prof') === 'cam';

export class Scene3D {
  private entries: Entry[] = [];
  private structEntries: Entry[] = [];
  private lights: PointLight[] = [];
  /** The high tier's container for the warm lights (null: they are ordinary lights, the nearest few). */
  private cluster: ClusteredLightContainer | null = null;
  private worldRoot: TransformNode;
  /** Combat shapes on the ground, filled every frame between `begin` and `render`. */
  readonly ground: GroundFx;
  private structRoot: TransformNode;
  private glows: { g: Glow; e: Entry }[] = [];
  /** Reused every frame to pick the nearest glows (one record per glow), so lighting allocates nothing. */
  private glowSpots: { g: { g: Glow; e: Entry }; wx: number; wz: number; d: number }[] = [];
  private nearGlows: { g: { g: Glow; e: Entry }; wx: number; wz: number; d: number }[] = [];
  private pools: LightPools | null = null;
  private pooled = -1;
  /** The grass plane around the map: at dusk it takes the colour of the haze instead of staying a flat dark green. */
  private apronMat: PBRMaterial | null = null;
  private apronOut: PBRMaterial | null = null;
  private beltMat: PBRMaterial | null = null;
  /** The shadow darkness the stage started with (dusk deepens it, then it returns to this). */
  private shadowBase = -1;
  private structSig = '';
  private groundTex: ReturnType<typeof canvasTexture> | null = null;
  private maskTex: ReturnType<typeof canvasTexture> | null = null;
  private groundRev = 0;
  private shores: { root: TransformNode; x: number; y: number }[] = [];
  /** Grass tufts in 16×16 chunks, shown only near the camera. */
  private tuftChunks: { root: TransformNode; x: number; y: number }[] = [];
  /** Where the camera looks (tiles), for hiding what is far away. */
  private focus = { x: 0, y: 0 };
  /** The 3D orbit camera when the player chose the 3D view; null keeps the 2.5D isometric camera. */
  private persp: PerspectiveProjection | null = null;
  private decorDucks: Duck[] = [];
  private props: PropBuilder;
  private trees: TreeModels;
  /** The side the sun misses is filled by a cool sky-coloured light from the opposite quarter, so shadows keep their colour without a violet cast. */
  private fill: DirectionalLight;
  private live = new Map<string, Live>();
  private farm: Farm3D;
  private sky: Sky3D;
  private life: Life3D;
  private dome: SkyDome;
  weather: GroundWeather | null = null;
  readonly surfaces = new SurfaceWeather();
  private weatherWant: GroundWeatherTarget = { wet: 0, snow: 0, sun: 0 };
  private skyState = { cover: 0.25, storm: (_x: number, _z: number): number => 0 };
  private lastRender = 0;
  /** Adaptive resolution: the draw size shrinks a step when frames stay slow (the GPU is the limit) and grows back when there is room. */
  private readonly scaleSteps = [1, 0.82, 0.67, 0.55];
  private scaleStep = 0;
  private frameEma = 0;
  private slowFor = 0;
  private fastFor = 0;
  private probe: { before: number; at: number } | null = null;
  private noGainUntil = 0;
  private noUpUntil = 0;
  private post: Post | null = null;
  /** Light from the whole sky, following the time of day (null while switched off). */
  private skyLight: SkyLight | null = null;
  /** The costly extras in use (0 none, 1 bloom, 2 bloom and contact shading). Nothing lowers them by itself: the picture quality is the player's, not the frame rate's. */
  private extras: ExtrasLevel = 2;
  /** Smoothed time between frames, ms (shown in the stats line). */
  frameMs = 0;
  /** The season's colour mood (0 spring … 3 winter): the grade eases toward it. */
  setSeason(season: number): void {
    this.post?.mood(season);
  }
  /** How big the tree standing for `prop` is drawn; null when it is not one of the tree models. */
  treeShape(prop: Prop): { h: number; r: number } | null {
    return this.entries.find((e) => e.prop === prop)?.built.tree?.shape() ?? null;
  }

  /** The tile of the node the hero is working, or null. */
  working: { x: number; y: number } | null = null;
  /** What the ground should look like in this weather (the layers ease towards it). */
  setGroundWeather(want: GroundWeatherTarget): void {
    this.weatherWant = want;
  }
  /** How cloudy it is (0..1) and where it storms; the clouds follow. */
  setSky(cover: number, storm: (x: number, z: number) => number): void {
    this.skyState = { cover, storm };
  }
  private shadowMat: PBRMaterial;

  protected constructor(
    readonly canvas: HTMLCanvasElement,
    readonly stage: Stage,
    readonly kit: Kit,
    readonly backend: Backend,
    protected readonly world: World,
  ) {
    // Thousands of meshes sit switched off (props out of range, pooled parts) and Babylon still asks each one every frame whether it is ready: hand it only the ones that are on, and rebuild that list only when something was switched, added or removed
    const scene = stage.scene;
    const live = new SmartArray<AbstractMesh>(1024);
    let listed = -1;
    scene.onNewMeshAddedObservable.add(() => enabledChanges++);
    scene.onMeshRemovedObservable.add(() => enabledChanges++);
    countEnabledChanges();
    scene.getActiveMeshCandidates = () => {
      if (listed !== enabledChanges) {
        listed = enabledChanges;
        live.reset();
        for (const m of scene.meshes) if (m.isEnabled()) live.push(m);
      }
      return live;
    };
    this.worldRoot = new TransformNode('world', stage.scene);
    this.structRoot = new TransformNode('structures', stage.scene);
    this.ground = new GroundFx(stage.scene, this.worldRoot, groundHeight);
    this.trees = new TreeModels(kit, this.worldRoot);
    this.props = new PropBuilder(kit, this.trees);
    this.props.residents = world.npcs;
    this.props.ground = world.ground;
    this.farm = new Farm3D(this.worldRoot);
    this.sky = new Sky3D(this.worldRoot);
    this.life = new Life3D(this.worldRoot);
    this.dome = new SkyDome(stage.scene);
    this.shadowMat = kit.palette.custom({ baseColor: 0x000000, roughness: 1, alpha: 0.24 });
    if (cameraMode() === '3d') {
      this.persp = new PerspectiveProjection();
      // A calm sea plane under the island so the perspective view never looks down into the void.
      const sea = CreateGround('sea', { width: 900, height: 900, subdivisions: 1 }, stage.scene);
      sea.position.y = -1.4;
      sea.isPickable = false;
      sea.receiveShadows = false;
      sea.material = kit.palette.custom({ baseColor: 0x2a4c57, roughness: 1 });
      sea.parent = this.worldRoot;
    }
    stage.sun.direction.set(SUN_X, -SUN_Y, SUN_Z).normalize();
    this.fill = new DirectionalLight('fill', new Vector3(0.204, -0.644, 0.737), stage.scene);
    this.fill.diffuse = rgb(0x9fb6e8);
    this.fill.specular = Color3.Black();
    // semi-realistic: a restrained specular, so rough PBR surfaces still catch a little of the sun and sky
    stage.sun.specular = new Color3(SHEEN, SHEEN, SHEEN);
    stage.sky.specular = new Color3(SHEEN, SHEEN, SHEEN);
    if (CLUSTERED) {
      const c = new ClusteredLightContainer('lanterns', [], stage.scene);
      if (c.isSupported) {
        this.cluster = c;
        MAX_LIGHTS = CLUSTER_COUNT;
      } else c.dispose();
    }
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const l = new PointLight(`glow${i}`, new Vector3(0, -100, 0), stage.scene);
      l.falloffType = this.cluster ? Light.FALLOFF_DEFAULT : Light.FALLOFF_STANDARD;
      l.intensity = 0;
      l.range = 6;
      l.specular = Color3.Black();
      this.cluster?.addLight(l);
      this.lights.push(l);
    }
  }

  /** Milliseconds at each build stage of the last create() (dev/bench diagnostics). */
  static lastBuild: Record<string, number> = {};
  static async create(host: HTMLElement, world: World): Promise<Scene3D> {
    const tBuild = performance.now();
    const timings: Record<string, number> = {};
    const mark = (k: string): void => {
      timings[k] = Math.round(performance.now() - tBuild);
    };
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
    host.appendChild(canvas);
    const { engine, backend } = await createEngine(canvas, wishFromQuery(location.search));
    const profile = qualityProfile();
    const dpr = scale3d(host.clientWidth, host.clientHeight, window.devicePixelRatio || 1, profile);
    engine.setHardwareScalingLevel(1 / dpr);
    let lost = false;
    canvas.addEventListener('webglcontextlost', () => (lost = true));
    // Whatever fails while the world is built must not leave a canvas and a GPU context behind: a few of those and the browser drops them all.
    try {
      const stage = createStage(engine);
      const scene = stage.scene;
      scene.autoClear = true;
      scene.skipPointerMovePicking = true;
      // ?prof=1: window.__stats() reads the engine's own frame timings (for measuring in a real browser)
      if (new URLSearchParams(location.search).get('prof') === '1') (window as unknown as { __stats: () => unknown }).__stats = () => stage.stats();
      const ip = scene.imageProcessingConfiguration;
      ip.toneMappingEnabled = true;
      ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL; // keeps the painted colours, no crushed darks
      ip.exposure = 0.96;
      // the sun, the fill and the sky take three of the lights a material can use
      setMaxLights(backend === 'webgpu' ? 8 : 7);
      MAX_LIGHTS = Math.min(profile.pointLights, (backend === 'webgpu' ? 8 : 7) - 3);
      const kit = createKit(scene, stage.shadows);
      setKit(kit);
      const ask = new URLSearchParams(location.search);
      stage.shadows.mapSize = profile.shadowMapSize;
      // ?shadow=0.2 in the address: how much of the sun a shadow keeps (0 solid dark), to compare looks
      const sd = ask.get('shadow');
      if (sd !== null && Number.isFinite(Number(sd))) stage.shadows.darkness = Math.min(1, Math.max(0, Number(sd)));
      const sf = ask.get('shadowfilter');
      if (sf === 'poisson') {
        stage.shadows.usePercentageCloserFiltering = false;
        stage.shadows.usePoissonSampling = true;
      } else if (sf === 'esm') {
        stage.shadows.usePercentageCloserFiltering = false;
        stage.shadows.useBlurExponentialShadowMap = true;
      } else if (sf === 'none') stage.shadows.usePercentageCloserFiltering = false;
      if (profile.shadowHighQuality) stage.shadows.filteringQuality = ShadowGenerator.QUALITY_HIGH;
      // The models must never hold the 3D world back: wait for them a while, then go on without.
      await Promise.race([Promise.all([loadWorldModels(kit), loadFigures(kit)]), new Promise((r) => setTimeout(r, 12_000))]);
      mark('models');
      // Building the world blocks the main thread for a couple of seconds: let the loading cover paint first.
      await new Promise<void>((r) => setTimeout(r, 50));
      CLUSTERED = profile.clusterLights > 0 && ask.get('lanterns') !== 'near';
      CLUSTER_COUNT = profile.clusterLights;
      const s = new Scene3D(canvas, stage, kit, backend, world);
      mark('ctor');
      // the high tier ages the props' surfaces (?wear=0 to compare); the shader is written for WebGL only
      if (profile.wear && backend !== 'webgpu' && ask.get('wear') !== '0') {
        WEAR.amount = Number(ask.get('wear') ?? 1) || 1;
        setWearGround(scene, world.width, world.height, elevationAt);
        s.surfaces.wear = true;
      }
      // before the warm-up below, so the materials compile once with the sky light in them
      s.setSkyLight(IBL);
      // ?post=off in the address skips the post-processing chain (to tell a post-processing fault from a scene fault)
      if (ask.get('post') !== 'off') {
        s.post = createPost(scene, stage.camera, {
          exposure: 0.96,
          lite: profile.id === 'lite',
          fxaa: profile.msaa <= 1 || dpr < 1.5,
          msaa: profile.msaa,
          sharpen: profile.sharpen,
          // the sunbeams draw the whole scene a second time (about +460 draw calls, -20% fps): off unless the tier asks or ?shafts=on
          shafts: (profile.shafts || ask.get('shafts') === 'on') && ask.get('shafts') !== 'off' ? { shadows: stage.shadows, sun: stage.sun } : null,
        });
      }
      // the film look belongs to the 3D view (the 2.5D picture is an isometric diorama): ?film=off compares without it
      if (cameraMode() === '3d' && ask.get('film') !== 'off') s.post?.setFilm(FILM);
      s.forceExtras(profile.extras);
      sliceStart = performance.now();
      await pause(true);
      await s.buildGround();
      mark('ground');
      await pause(true);
      await s.buildProps();
      mark('props');
      await s.scatter();
      s.dressShores();
      mark('scatter');
      await pause(true);
      // One drawing pass now, while the loading cover is up: it compiles the shaders (lighting, shadows) that the first real frame would otherwise stall on.
      try {
        const w = host.clientWidth || 800;
        const h = host.clientHeight || 600;
        s.weather?.prime(true); // the weather layers' shaders too
        s.render(12, 14, w, h, 0, 0, 0);
        await pause(true);
        s.render(12, 14, w, h, 1, 1, 0);
        await pause(true);
        s.render(12, 14, w, h, 0, 0, 0);
        s.skyLight?.reset(); // the first real frame takes the sky of the game's own hour, not an ease from the warm-up's
      } catch (e) {
        console.warn('[starlight-world] 3D warm-up skipped', e);
      }
      mark('warmup');
      s.persp?.resetFollow();
      s.weather?.prime(false);
      await pause(true);
      mark('done');
      Scene3D.lastBuild = timings;
      if (lost) {
        throw new Error('the GPU dropped its context while the world was loading');
      }
      return s;
    } catch (e) {
      setKit(null);
      engine.dispose();
      canvas.remove();
      throw e;
    }
  }

  /** The ground as a grid of vertices lifted by the hills; the painted map is its texture. */
  private terrain(): Mesh {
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
        uv[k * 2 + 1] = 1 - j / H;
      }
    }
    const idx = new Uint32Array(W * H * 6);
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
    const m = new Mesh('terrain', this.stage.scene);
    const vd = new VertexData();
    vd.positions = pos;
    vd.normals = nor;
    vd.uvs = uv;
    vd.indices = idx;
    vd.applyToMesh(m);
    return m;
  }

  private async buildGround(): Promise<void> {
    const w = this.world;
    const scene = this.stage.scene;
    await loadGroundDetail();
    // The painted map is the heaviest single job (every pixel is computed): paint row bands in parallel workers.
    const painted = await paintGroundFast(w);
    const tex = canvasTexture(scene, painted);
    tex.wrapU = Texture.CLAMP_ADDRESSMODE; // wrapping would blend the map's far edge into its near edge: a stripe of the wrong colour at the seam
    tex.wrapV = Texture.CLAMP_ADDRESSMODE;
    // the ground is seen at a slant: anisotropic sampling keeps it sharp toward the top of the screen
    tex.anisotropicFilteringLevel = qualityProfile().anisotropic;
    this.groundTex = tex;
    this.groundRev = w.groundRev ?? 0;
    const mat = this.kit.palette.flat(0xffffff, 1);
    const groundMat = mat.clone('ground') as PBRMaterial;
    groundMat.albedoTexture = tex;
    this.maskTex = canvasTexture(scene, groundMaskOf.get(painted)!);
    addGroundDetail(groundMat, scene, this.maskTex);
    // meshes built in code wind the other way round from glTF ones in this right-handed scene
    groundMat.backFaceCulling = false;
    const plane = this.terrain();
    plane.material = groundMat;
    plane.receiveShadows = true;
    plane.isPickable = false;
    plane.parent = this.worldRoot;
    this.weather = new GroundWeather(this.worldRoot, plane as Mesh, Math.max(w.width, w.height));
    // Grass apron around the map so the edge is never a hard cut.
    const am = this.kit.palette.flat(0x23401f, 1).clone('apron') as PBRMaterial;
    am.backFaceCulling = false;
    this.apronMat = am;
    // the belt of trees past the edge stands in the shade of the hills: a little glow keeps its crowns from going black
    const beltMat = this.kit.palette.flat(0xffffff, 0.95).clone('edgeTrees') as PBRMaterial;
    beltMat.emissiveColor.set(0.07, 0.12, 0.06);
    this.beltMat = beltMat;
    const out = am.clone('apronOut') as PBRMaterial; // the land past the map: it may glow, the sheet under the map may not
    out.backFaceCulling = false;
    this.apronOut = out;
    // the land past the map gets the meadow's own grass grain, so the seam is not a change of surface
    addGroundDetail(am, scene, this.maskTex, true);
    addGroundDetail(out, scene, this.maskTex, true);
    buildEdge(scene, this.worldRoot, am, out, beltMat, w.width, w.height, this.trees);
  }

  private place(root: TransformNode, p: Prop, list: Entry[]): void {
    const built = this.buildTurned(p);
    if (!built) return;
    built.root.position.set(p.x + (p.w - 1) / 2, groundHeight(p.x + (p.w - 1) / 2, p.y + (p.h - 1) / 2), p.y + (p.h - 1) / 2);
    built.root.parent = root;
    this.surfaces.track(built.root);
    const e: Entry = { prop: p, built, x: p.x, y: p.y, scale: 1, turn: p.turn ?? 0 };
    list.push(e);
    for (const g of built.glows) this.glows.push({ g, e });
  }

  /** A prop's model, turned as it was placed: built at its own shape, then swung round its middle. */
  private buildTurned(p: Prop): Built | null {
    const turn = p.turn ?? 0;
    const built = this.props.buildProp(turn % 2 ? { ...p, w: p.h, h: p.w } : p);
    if (built) built.root.rotation.y = (turn * Math.PI) / 2;
    return built;
  }

  private ghostModel: { key: string; built: Built } | null = null;

  /** The thing about to be placed, see-through, exactly as it will stand. Null takes it away. */
  ghost(g: { what: string; x: number; y: number; w: number; h: number; turn?: number } | null): void {
    const key = g ? `${g.what}:${g.turn ?? 0}` : '';
    if (key !== (this.ghostModel?.key ?? '')) {
      if (this.ghostModel) this.kit.models.release(this.ghostModel.built.root);
      this.ghostModel = null;
      const built = g && this.buildTurned({ kind: g.what as Prop['kind'], x: g.x, y: g.y, w: g.w, h: g.h, turn: g.turn });
      if (built) {
        // Instances of shared shapes cannot fade on their own: they stay solid.
        for (const m of built.root.getChildMeshes()) if (!(m instanceof InstancedMesh)) m.visibility = 0.6;
        built.root.parent = this.structRoot;
        this.ghostModel = { key, built };
      }
    }
    if (g && this.ghostModel) {
      const x = g.x + (g.w - 1) / 2;
      const z = g.y + (g.h - 1) / 2;
      this.ghostModel.built.root.position.set(x, groundHeight(x, z), z);
    }
  }

  /** Grass tufts and wildflowers scattered over open grass, so the ground is not a flat sheet. */
  private async scatter(): Promise<void> {
    const w = this.world;
    const scene = this.stage.scene;
    const blade = tuftMesh(scene);
    const petal = flowerMesh(scene);
    const bud = budMesh(scene);
    // seen from both sides, as a blade is
    const leafy = (c: number) => {
      const mat = this.kit.palette.flat(c, 1).clone('meadow') as PBRMaterial;
      mat.backFaceCulling = false;
      return mat;
    };
    const greens = [0x437a2a, 0x528729, 0x366628, 0x628c2f].map(leafy);
    const petals = [0xf07a98, 0xf8d860, 0xfdfaf0, 0xc0a0ff].map(leafy);
    const heart = leafy(0xe8a838);
    interface Chunk {
      root: TransformNode;
      blades: number[][];
      dots: number[][];
      buds: number[];
    }
    const chunks = new Map<string, Chunk>();
    const chunkOf = (x: number, y: number): Chunk => {
      const key = `${Math.floor(x / 16)},${Math.floor(y / 16)}`;
      let c = chunks.get(key);
      if (!c) {
        const root = new TransformNode(`tufts${key}`, scene);
        root.parent = this.worldRoot;
        c = { root, blades: [[], [], [], []], dots: [[], [], [], []], buds: [] };
        chunks.set(key, c);
        this.tuftChunks.push({ root, x: (Math.floor(x / 16) + 0.5) * 16, y: (Math.floor(y / 16) + 0.5) * 16 });
      }
      return c;
    };
    const m = new Matrix();
    const push = (list: number[], pos: Vector3, rot: Quaternion): void => {
      Matrix.ComposeToRef(Vector3.OneReadOnly, rot, pos, m);
      list.push(...m.asArray());
    };
    const q = new Quaternion();
    const v = new Vector3();
    for (let y = 1; y < w.height - 1; y++) {
      await pause();
      for (let x = 1; x < w.width - 1; x++) {
        const k = w.ground[y][x];
        if ((k !== 'grass' && k !== 'wild') || w.blocked[y][x]) continue;
        // farm plots are soil laid over the grass: nothing grows there but what the player plants
        if (w.parcels.some((p) => x >= p.x0 && x < p.x0 + p.w && y >= p.y0 && y < p.y0 + p.h)) continue;
        const h1 = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        const r = (h1 % 1000) / 1000;
        if (r > 0.55) continue;
        const ox = (((h1 >> 3) % 100) / 100 - 0.5) * 0.8;
        const oy = (((h1 >> 9) % 100) / 100 - 0.5) * 0.8;
        const c = chunkOf(x, y);
        const at = (dx: number, dz: number) => v.set(x + dx, groundHeight(x, y), y + dz);
        for (let i = 0; i < (r < 0.3 ? 2 : 1); i++) {
          Quaternion.RotationYawPitchRollToRef((h1 >> (i + 4)) % 7, 0, 0, q);
          push(c.blades[(h1 >>> (i + 2)) % 4], i ? at(-oy, ox) : at(ox, oy), q);
        }
        if (r < 0.07 && k === 'grass')
          // a little patch of one colour
          for (const [dx, dz] of [[0, 0], [0.19, 0.07], [0.05, -0.17]]) {
            Quaternion.RotationYawPitchRollToRef((h1 % 13) + dx * 9, 0, 0, q);
            push(c.dots[h1 % 4], at(oy + dx, ox + dz), q);
            push(c.buds, at(oy + dx, ox + dz), q);
          }
        else if (r < 0.034 && k === 'wild') {
          const mush = this.kit.models.fit(natureKey('mushrooms'), 0.22 + ((h1 >> 4) % 10) / 80, 'height', (h1 % 628) / 100);
          if (mush) {
            mush.root.position.set(x + ox, groundHeight(x, y), y + oy);
            mush.root.parent = c.root;
          }
        }
      }
    }
    // One mesh per chunk and colour; every tuft is an instance of it.
    for (const c of chunks.values()) {
      const make = (src: Mesh, mat: PBRMaterial, list: number[]): void => {
        if (!list.length) return;
        const mesh = src.clone('tufts');
        mesh.makeGeometryUnique(); // thin instance buffers live on the geometry: shared, one chunk would draw another's count
        mesh.material = mat;
        mesh.isVisible = true;
        mesh.position.y = 0;
        mesh.thinInstanceSetBuffer('matrix', new Float32Array(list), 16, true);
        mesh.thinInstanceRefreshBoundingInfo(true);
        mesh.isPickable = false;
        mesh.parent = c.root;
      };
      c.blades.forEach((l, i) => make(blade, greens[i], l));
      c.dots.forEach((l, i) => make(petal, petals[i], l));
      make(bud, heart, c.buds);
    }
  }

  /** Reeds, stones and lily pads along the water's edge; laid again when the water changes. */
  private dressShores(): void {
    const w = this.world;
    const scene = this.stage.scene;
    for (const s of this.shores) {
      this.tuftChunks.splice(this.tuftChunks.indexOf(s), 1);
      s.root.dispose();
    }
    this.shores = [];
    const paint = (c: number) => {
      const mat = this.kit.palette.flat(c, 1).clone('shore') as PBRMaterial;
      mat.backFaceCulling = false;
      return mat;
    };
    const kinds = [
      { src: reedMesh(scene), mat: paint(0x5c8a34) },
      { src: cattailMesh(scene), mat: paint(0x7a4a24) },
      { src: pebbleMesh(scene), mat: paint(0x9a968a) },
      { src: lilyMesh(scene), mat: paint(0x4f8c3c) },
      { src: flowerMesh(scene), mat: paint(0xf6b4cc) },
    ];
    const chunks = new Map<string, { x: number; y: number; lists: number[][] }>();
    const water = (x: number, y: number): boolean => w.ground[y]?.[x] === 'water';
    const add = (kind: number, x: number, z: number, size: number, yaw: number, lift = 0): void => {
      const key = `${Math.floor(x / 16)},${Math.floor(z / 16)}`;
      let c = chunks.get(key);
      if (!c) chunks.set(key, (c = { x: (Math.floor(x / 16) + 0.5) * 16, y: (Math.floor(z / 16) + 0.5) * 16, lists: kinds.map(() => []) }));
      const m = Matrix.Compose(new Vector3(size, size, size), Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(x, groundHeight(Math.round(x), Math.round(z)) + lift, z));
      c.lists[kind].push(...m.asArray());
    };
    for (let y = 1; y < w.height - 1; y++) {
      for (let x = 1; x < w.width - 1; x++) {
        if (!water(x, y)) continue;
        const h = (((x * 73856093) ^ (y * 19349663)) >>> 0) % 100003;
        const sides = ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).filter(([dx, dy]) => w.ground[y + dy]?.[x + dx] !== 'water' && w.ground[y + dy]?.[x + dx] !== 'bridge');
        if (!sides.length) continue;
        const [dx, dy] = sides[h % sides.length];
        // tile (x, y) is centred on (x, y); `along` slides the piece along its stretch of shore
        const along = ((h >> 3) % 100) / 100 - 0.5;
        const edge = (out: number): [number, number] => [x + dx * out + (dy ? along * 0.7 : 0), y + dy * out + (dx ? along * 0.7 : 0)];
        const roll = (h >> 5) % 100;
        const size = 0.8 + ((h >> 7) % 50) / 100;
        if (roll < 26) {
          const [px, pz] = edge(0.3);
          add(0, px, pz, size, h % 7);
          if (roll < 14) add(1, px, pz, size, 0);
        } else if (roll < 52) {
          const [px, pz] = edge(0.42);
          add(2, px, pz, size, h % 7);
          if (roll < 38) add(2, px + (dy ? 0.2 : 0.05), pz + (dx ? 0.2 : 0.05), size * 0.55, h % 5);
        } else if (roll < 68) {
          const [px, pz] = edge(-0.05);
          add(3, px, pz, size, h % 7);
          add(3, px - dx * 0.22 + (dy ? 0.26 : 0), pz - dy * 0.22 + (dx ? 0.26 : 0), size * 0.7, h % 5);
          if (roll < 58) add(4, px, pz, 0.75, h % 3, -0.085);
        }
      }
    }
    for (const [key, c] of chunks) {
      const root = new TransformNode(`shore${key}`, scene);
      root.parent = this.worldRoot;
      c.lists.forEach((list, i) => {
        if (!list.length) return;
        const mesh = kinds[i].src.clone('shore');
        mesh.makeGeometryUnique();
        mesh.material = kinds[i].mat;
        mesh.isVisible = true;
        mesh.position.y = 0;
        mesh.thinInstanceSetBuffer('matrix', new Float32Array(list), 16, true);
        mesh.thinInstanceRefreshBoundingInfo(true);
        mesh.isPickable = false;
        mesh.parent = root;
      });
      const chunk = { root, x: c.x, y: c.y };
      this.shores.push(chunk);
      this.tuftChunks.push(chunk);
    }
    for (const k of kinds) k.src.dispose();
  }

  private async buildProps(): Promise<void> {
    const decor = buildDecor(this.kit);
    this.decorDucks = decor.ducks;
    decor.root.parent = this.worldRoot;
    await pause(true);
    for (const p of this.world.props) {
      this.place(this.worldRoot, p, this.entries);
      await pause();
    }
    this.syncStructures();
    this.syncChimneys();
  }

  /** Smoke goes up from every house standing, the map's own and the ones built. */
  private syncChimneys(): void {
    const list: Chimney[] = [];
    for (const e of [...this.entries, ...this.structEntries]) {
      const p = e.prop;
      if (p.kind !== 'house' || p.hidden) continue;
      // The chimney in the model's own frame (door to the south), turned the way the door faces; the node then carries the prop's own turn.
      const odd = (p.turn ?? 0) % 2 !== 0;
      const w = odd ? p.h : p.w;
      const d = odd ? p.w : p.h;
      const door = { s: 0, e: Math.PI / 2, w: -Math.PI / 2, n: Math.PI }[doorOf(p) ?? 's'];
      const quarter = Math.abs(Math.sin(door)) > 0.5;
      const big = w * d > 12;
      const lx = (big ? num('blx', -0.175) : num('slx', 0.05)) * (quarter ? d : w);
      const lz = (big ? num('blz', 0.225) : num('slz', -0.47)) * (quarter ? w : d);
      list.push({ node: e.built.root, x: lx * Math.cos(door) + lz * Math.sin(door), y: big ? num('bly', 3.9) : num('sly', 2.7), z: -lx * Math.sin(door) + lz * Math.cos(door) });
    }
    this.life.setChimneys(list);
  }

  /** Rebuilds what the player built (fences, lamps, benches…) when the world's list changes. */
  syncStructures(): void {
    if (this.structSig === this.world.structSig && this.structEntries.length === this.world.structures.length) return;
    this.structSig = this.world.structSig;
    for (const e of this.structEntries) {
      this.glows = this.glows.filter((g) => g.e !== e);
      this.kit.models.release(e.built.root); // geometry and materials are shared: never destroyed
    }
    this.structEntries = [];
    for (const p of this.world.structures) this.place(this.structRoot, p, this.structEntries);
    this.syncChimneys();
  }

  /** Per-frame state: resource nodes shrink to saplings until they regrow; pens show once built. */
  update(village: { nodes: Record<string, NodeState>; pens?: Record<string, { built?: boolean }> } | undefined, content?: Content): void {
    this.syncStructures();
    for (const e of this.entries) {
      const p = e.prop;
      const r = e.built.root;
      if (p.x !== e.x || p.y !== e.y) {
        e.x = p.x;
        e.y = p.y;
        r.position.set(p.x + (p.w - 1) / 2, groundHeight(p.x + (p.w - 1) / 2, p.y + (p.h - 1) / 2), p.y + (p.h - 1) / 2);
      }
      let visible = !p.hidden && (r.position.x - this.focus.x) ** 2 + (r.position.z - this.focus.y) ** 2 < (CULL / Math.min(1, this.camZoom())) ** 2;
      if (e.turn !== (p.turn ?? 0)) {
        e.turn = p.turn ?? 0;
        r.rotation.y = (e.turn * Math.PI) / 2;
      }
      let sc = 1;
      if (p.id && village) {
        const node = village.nodes[p.id];
        if (node && node.stock < 1) sc = 0.4;
        // A sapling grows into its tree; in small steps, so the tree is not resized every frame.
        else if (node && content) sc = Math.round((0.4 + 0.6 * nodeGrowth(node, content)) * 50) / 50;
        const pen = village.pens?.[p.id];
        if (pen && !pen.built) visible = false;
      }
      if (e.built.tree) e.built.tree.setVisible(visible);
      else if (r.isEnabled(false) !== visible) r.setEnabled(visible);
      // Only resource nodes and pens change size here; covering trees fade instead (fadeCover).
      if (e.scale !== sc) {
        e.scale = sc;
        if (e.built.tree) e.built.tree.setScale(sc);
        else r.scaling.setAll(sc);
      }
    }
  }

  /** Starts a frame: figures not set again before `render` are hidden. */
  begin(): void {
    this.ground.clear();
    for (const l of this.live.values()) l.used = false;
  }

  /**
   * A 3D figure standing at a tile: built once per `sig`, then moved and posed each frame.
   * It turns toward `heading`, else where it is walking, else toward `look`.
   */
  character(key: string, sig: string, make: () => Character3D, wx: number, wy: number, a: Anim, o: { heading?: number; look?: { x: number; y: number } | null; shadow?: number; lift?: number; scale?: number; face?: { yaw: number; spread: number } } = {}): void {
    let l = this.live.get(key);
    if (!l || l.sig !== sig) {
      if (l) this.dropLive(l);
      const c = make();
      c.root.parent = this.worldRoot;
      const shadow = this.kit.shapes.put(this.worldRoot, cyl(0.5, 0.5, 0.01, 20), this.shadowMat, wx, 0, wy, { shadow: false });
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
    // A figure with a face on one side only stays turned far enough toward `face.yaw` to show it.
    if (o.face) {
      const off = Math.atan2(Math.sin(want - o.face.yaw), Math.cos(want - o.face.yaw));
      want = o.face.yaw + Math.min(o.face.spread, Math.max(-o.face.spread, off));
    }
    let d = want - l.c.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    l.c.heading += d * 0.3;
    l.c.yaw.rotation.y = l.c.heading;
    l.x = wx;
    l.z = wy;
    const gh = groundHeight(wx, wy);
    l.c.root.position.set(wx, (o.lift ?? 0) + gh, wy);
    // Momentary scaling (a hit, dying) goes on the turning node: the root carries the figure's own size.
    l.c.yaw.scaling.setAll(o.scale ?? 1);
    // A figure well outside the picture sleeps: hidden, clips frozen, nothing animated (it wakes before it walks into view).
    const away = !!this.persp && !this.persp.inView(wx, wy, 480);
    l.c.setSleeping(away);
    l.c.root.setEnabled(!away);
    if (away) {
      l.shadow.setEnabled(false);
      return;
    }
    // LOD by on-screen height (never by a fixed distance): detailed up close, half the triangles at mid zoom, far mesh when tiny.
    const pxPerUnit = this.persp ? this.persp.heightPx(wx, wy) : ELEV_PX * this.camZoom();
    const hpx = pxPerUnit * 1.7 * (o.scale ?? 1);
    const bias = qualityProfile().lodBias;
    l.c.setLod(hpx >= 42 * bias ? 0 : hpx >= 20 * bias ? 1 : 2);
    a.moving = a.moving || moved > 0.004;
    l.c.animate(a, l.c);
    l.c.setFlash(a.flash ?? 'none');
    const sh = o.shadow ?? 0.5;
    l.shadow.setEnabled(sh > 0);
    l.shadow.position.set(wx, 0.02 + gh, wy);
    l.shadow.scaling.set(sh * 1.6, 1, sh * 1.6);
  }

  private dropLive(l: Live): void {
    l.c.dispose();
    l.shadow.dispose(false, false);
  }

  /** What decides how a person is drawn (style, and whether the realistic model is in): the figure is rebuilt when it changes. */
  styleKey(who: string): string {
    return personSig(who);
  }

  human(spec: HumanSpec): () => Character3D {
    return humanFactory(spec);
  }

  /** Part of a monster's cache key: changes when its own model has arrived. */
  monsterSig(id: string): string {
    return monsterSig(id);
  }

  monster(id: string, sprite: string, m: number): () => Character3D {
    return () => buildMonster(id, sprite, m);
  }

  /** Hides the figures that were not set this frame. */
  end(): void {
    for (const [k, l] of this.live) {
      if (l.used) continue;
      this.dropLive(l);
      this.live.delete(k);
    }
  }

  /** Soil, crops and animals from the village state, chests from the wilds. */
  syncFarm(village: VillageState | undefined, content: Content | undefined, chests: readonly Chest[] | undefined, time: number): void {
    this.farm.sync(village, content, time, this.world);
    this.farm.syncChests(chests, time);
    this.farm.syncGates(this.world);
  }

  /** Props over the hero fade to HERO_COVER_ALPHA and lightly over anyone else (NPC_COVER_ALPHA), blended only while faded. */
  private fadeCover(px: number, pz: number, cx: number, cz: number, camDist = 0): void {
    const len = Math.hypot(cx, cz) || 1;
    const ux = cx / len;
    const uz = cz / len;
    // Whoever must stay readable: the hero (strong fade), and every resident, other player and monster on screen (light fade).
    const watched: Watched[] = [];
    for (const [k, l] of this.live) if (l.used && l.c.root.isEnabled(false)) watched.push({ x: l.x, z: l.z, live: l, foe: k.startsWith('mon:') });
    const others = watched.filter((l) => (l.x - px) ** 2 + (l.z - pz) ** 2 < FADE_NEAR * FADE_NEAR && Math.hypot(l.x - px, l.z - pz) > 0.4);
    /** The opacity a prop at (x, z) should have: HERO_COVER_ALPHA over the hero, NPC_COVER_ALPHA over someone else, else 1. */
    /** Whoever a prop is currently faded for: they get a rim. */
    const covered = new Set<Watched>();
    const heroWatch: Watched = watched.find((w) => Math.hypot(w.x - px, w.z - pz) <= 0.4) ?? { x: px, z: pz };
    // In a fight the hero has to be seen as clearly as what is attacking: what covers them thins as far as it does over a monster.
    const fighting = others.some((o) => o.foe && Math.hypot(o.x - px, o.z - pz) < FIGHT_RANGE);
    const goalAt = (x: number, z: number, r = 0, back = 0, own = NPC_OWN_RADIUS + r): number => {
      let dx = x - px;
      let dz = z - pz;
      let along = dx * ux + dz * uz;
      // A tall crown covers from farther off than its trunk suggests.
      // The third-person camera stands well back: everything between it and the hero, in a cone that widens toward the lens, is thinned.
      const reachAlong = camDist > 0 ? camDist + 1.5 : DUCK_ALONG;
      const across = DUCK_ACROSS + r + (camDist > 0 ? Math.max(0, along) * 0.22 : 0);
      if (along > 0.1 - back && along < reachAlong + (fighting ? r * 2 : 0) && Math.abs(dx * uz - dz * ux) < across) {
        covered.add(heroWatch);
        return fighting ? FOE_COVER_ALPHA : HERO_COVER_ALPHA;
      }
      for (const t of others) {
        dx = x - t.x;
        dz = z - t.z;
        if (Math.hypot(dx, dz) < own) continue; // their own workplace stays solid
        along = dx * ux + dz * uz;
        if (along > 0.1 - back && along < NPC_ALONG && Math.abs(dx * uz - dz * ux) < NPC_ACROSS + r) {
          covered.add(t);
          return t.foe ? FOE_COVER_ALPHA : NPC_COVER_ALPHA;
        }
      }
      return 1;
    };
    for (const e of this.entries) {
      const f = e.built.fade;
      if (!f) continue;
      // A house or a barn is wider than a tree and hides whoever stands beside its middle too.
      const { kind, w, h } = e.prop;
      const wide = kind === 'house' || kind === 'barn' || kind === 'coop';
      // A crown spreads far past its trunk: it covers someone beside it, not only someone straight behind.
      const crown = e.built.tree?.shape().r ?? 0;
      const reach = wide ? Math.max(w, h) / 2 : Math.max(0, crown - DUCK_ACROSS);
      let goal = goalAt(e.built.root.position.x, e.built.root.position.z, reach, wide ? 0 : crown * 0.6, wide || crown ? 0 : undefined);
      if (wide && goal < 1) goal = WALL_COVER_ALPHA;
      // (A crown is many cards deep: to see through it in a fight each one has to go very thin.)
      if (e.built.tree && goal < 1) goal = goal === FOE_COVER_ALPHA ? FIGHT_TREE_ALPHA : kind === 'deadtree' ? BARE_COVER_ALPHA : Math.max(goal, TREE_COVER_ALPHA);
      const at = e.built.root.position;
      const worked = !!e.built.tree && !!this.working && Math.round(at.x) === this.working.x && Math.round(at.z) === this.working.y && (at.x - px) * ux + (at.z - pz) * uz > -0.3;
      if (worked) goal = WORKED_TREE_ALPHA;
      const cur = e.built.fadeAlpha ?? 1;
      if (cur === goal) continue;
      const next = Math.abs(goal - cur) < 0.02 ? goal : cur + (goal - cur) * 0.18;
      e.built.fadeAlpha = next;
      // A living tree thinned right out keeps its trunk (the axe bites it; in a fight it still marks where not to walk).
      const trunk = worked || (!!e.built.tree && kind !== 'deadtree' && next < TREE_COVER_ALPHA - 0.01);
      for (const m of f) m.set(next, trunk ? 'bark' : undefined);
    }
    // Tall set dressing (the market stall, kegs, lanterns) fades the same way; nothing shrinks.
    for (const d of this.decorDucks) {
      const goal = goalAt(d.x, d.z, Math.min(1.4, d.r), d.back);
      if (d.alpha === goal) continue;
      d.alpha = Math.abs(goal - d.alpha) < 0.02 ? goal : d.alpha + (goal - d.alpha) * 0.18;
      for (const m of d.fades) m.set(d.alpha);
    }
    for (const w of watched) w.live?.c.setOutline(covered.has(w));
  }

  /** The overlay/picking projection matching the current camera (2.5D iso or the 3D orbit). */
  projection(): ViewProjection {
    return this.persp ?? isoProjection;
  }
  /** Tells the 3D camera what is solid (buildings, cliffs) so it never stands inside it. */
  setCameraSolid(fn: ((x: number, y: number, h: number) => boolean) | null): void {
    if (this.persp) this.persp.solid = fn;
  }
  /** The 3D camera's orbit controls (no-ops while the 2.5D camera is active). */
  rotateCamera(delta: number): void {
    this.persp?.rotateYaw(delta);
  }
  tiltCamera(delta: number): void {
    this.persp?.tilt(delta);
  }
  /** Eases the 3D camera round to look along a tile direction (behind the hero, or at a locked target). */
  steerCamera(yaw: number, dt: number, rate: number): void {
    this.persp?.steerYaw(yaw, dt, rate);
  }
  /** The tile direction the 3D camera looks along (null with the 2.5D camera). */
  cameraForward(): { x: number; y: number } | null {
    return this.persp?.forward() ?? null;
  }
  setCameraZoom(zoom: number): void {
    this.persp?.setZoom(zoom);
  }
  /** Zoom factor used for culling and shadow extents: 3D maps its orbit distance onto the same range. */
  private camZoom(): number {
    return this.persp ? Math.max(0.2, this.persp.zoomValue()) : getZoom();
  }

  /** Draws the world for a camera centred on ground point (tx, ty) in tiles. */
  render(txIn: number, tyIn: number, cssW: number, cssH: number, night: number, rain: number, time: number, turn = 0): void {
    const { stage } = this;
    this.ground.flush();
    // A pond was filled in: paint the ground over again (into the same texture).
    if (this.groundTex && (this.world.groundRev ?? 0) !== this.groundRev) {
      this.groundRev = this.world.groundRev ?? 0;
      const painted = paintGround(this.world);
      this.groundTex.getContext().drawImage(painted, 0, 0);
      this.groundTex.update();
      this.maskTex?.getContext().drawImage(groundMaskOf.get(painted)!, 0, 0);
      this.maskTex?.update();
      this.dressShores();
    }
    const now = performance.now();
    const dtW = this.lastRender ? Math.min(0.1, (now - this.lastRender) / 1000) : 0;
    this.lastRender = now;
    this.adaptScale(dtW);
    let tx = txIn;
    let ty = tyIn;
    if (this.persp) {
      this.persp.setViewport(cssW, Math.max(1, cssH));
      this.persp.follow(tx, ty, dtW);
      tx = this.persp.targetX;
      ty = this.persp.targetY;
    }
    this.focus.x = tx;
    this.focus.y = ty;
    if (PROF_CAM) (((window as unknown as { __cam?: number[][] }).__cam ??= []) as number[][]).push([performance.now(), tx, ty, this.persp?.distance ?? 0, this.persp?.yaw ?? 0]);
    if (dtW > 0 && dtW < 0.25) this.frameMs = this.frameMs ? this.frameMs + (dtW * 1000 - this.frameMs) * 0.05 : dtW * 1000;
    this.sky.update(dtW, this.skyState.cover, this.skyState.storm, tx, ty);
    this.weather?.update(dtW, this.weatherWant);
    this.life.setLight(night, rain);
    this.life.update(dtW, tx, ty);
    if (this.weather) this.surfaces.update(this.weather.level);
    const vz = this.camZoom();
    for (const c of this.tuftChunks) c.root.setEnabled((c.x - tx) ** 2 + (c.y - ty) ** 2 < (CULL / Math.min(1, vz) + 12) ** 2);
    const eh = groundHeight(tx, ty);
    if (this.persp) {
      stage.setView(tx, ty, { turn, zoom: getZoom(), groundHeight: eh + CAM3D.lift, cssWidth: cssW, orbit: { yaw: this.persp.yaw, pitch: this.persp.pitch, distance: this.persp.distance, fov: CAM3D.fov } });
    } else {
      stage.setView(tx, ty, { turn, zoom: getZoom(), groundHeight: eh, cssWidth: cssW });
    }
    // the sun's shadow box follows the camera target
    const sun = stage.sun;
    sun.position.set(tx - sun.direction.x * 90, eh - sun.direction.y * 90, ty - sun.direction.z * 90);
    sun.autoUpdateExtends = false;
    const ext = 28 / Math.min(1, vz);
    sun.orthoLeft = -ext;
    sun.orthoRight = ext;
    sun.orthoTop = ext;
    sun.orthoBottom = -ext;
    // Move the shadow box only in whole shadow-map texels (in the light's own plane), or every shadow edge crawls and the thin leaves flicker while the hero walks.
    {
      const d = sun.direction;
      const rx = d.z;
      const rz = -d.x;
      const rl = Math.hypot(rx, rz) || 1;
      const ux = rx / rl;
      const uz = rz / rl;
      // up in the light's plane: d × right
      const vx = d.y * uz;
      const vy = d.z * ux - d.x * uz;
      const vz2 = -d.y * ux;
      const vl = Math.hypot(vx, vy, vz2) || 1;
      const texel = (2 * ext) / Math.max(256, stage.shadows.mapSize);
      const p = sun.position;
      const pr = p.x * ux + p.z * uz;
      const pu = (p.x * vx + p.y * vy + p.z * vz2) / vl;
      const dr = Math.round(pr / texel) * texel - pr;
      const du = Math.round(pu / texel) * texel - pu;
      sun.position.set(p.x + ux * dr + (vx / vl) * du, p.y + (vy / vl) * du, p.z + uz * dr + (vz2 / vl) * du);
    }
    sun.shadowMinZ = 1;
    sun.shadowMaxZ = 200;
    if (this.persp) {
      this.fadeCover(tx, ty, Math.cos(this.persp.yaw), Math.sin(this.persp.yaw), this.persp.distance * Math.cos(this.persp.pitch));
    } else {
      const eye = isoPose(tx, ty, eh, turn).position;
      this.fadeCover(tx, ty, eye.x - tx, eye.z - ty);
    }
    this.lighting(tx, ty, night, rain, time);
    this.post?.shafts?.update({ night, rain, time, ground: eh });
    this.pruneTinyCasters();
    this.end();
    // the game drives the frames, not the engine's own loop: WebGPU only submits work between these two calls
    stage.engine.beginFrame();
    stage.scene.render();
    stage.engine.endFrame();
  }

  /** Where the sweep over the shadow casters stands, and how long the list was when it last finished (it rests until the list changes). */
  private sweepAt = 0;
  private sweptLen = -1;

  /**
   * Parts too small to show a shadow (a bolt, a petal, a picket) are taken off the sun's caster list: of the 2,000 casters
   * about 800 were under a tenth of a tile across, and each one in view is a draw call in the shadow pass. A slice of the
   * list is checked every frame, so a model built later is checked too. Skinned figures and meshes that carry instances
   * (the shapes drawn many times) stay.
   */
  private pruneTinyCasters(): void {
    const list = this.stage.shadows.getShadowMap()?.renderList;
    if (!list || !list.length) return;
    if (this.sweepAt >= list.length) {
      this.sweepAt = 0;
      this.sweptLen = list.length;
    }
    if (this.sweptLen === list.length) return;
    const end = Math.min(list.length, this.sweepAt + 150);
    const drop: AbstractMesh[] = [];
    for (let i = this.sweepAt; i < end; i++) {
      const m = list[i] as AbstractMesh & { hasInstances?: boolean; thinInstanceCount?: number };
      if (m.skeleton || m.hasInstances || m.thinInstanceCount) continue;
      m.computeWorldMatrix(true);
      if (m.getBoundingInfo().boundingSphere.radiusWorld < TINY_CASTER) drop.push(m);
    }
    for (const m of drop) this.stage.shadows.removeShadowCaster(m);
    this.sweepAt = end - drop.length;
  }

  /**
   * How much of the sky's fill light comes from the image-based sky: 0 the flat hemispheric light only, 1 all from the
   * sky. The first switch on compiles the materials' shaders again (a short hitch); later changes are free.
   */
  setSkyLight(level: number): void {
    const k = Math.min(1, Math.max(0, level));
    if (k > 0 && !this.skyLight) {
      const sun = this.stage.sun;
      this.skyLight = new SkyLight(this.stage.scene, () => sun.direction.normalizeToNew().scale(-1));
    }
    this.skyLight?.setStrength(k);
  }

  /** Sets the extras level (a test or a settings choice). */
  forceExtras(level: ExtrasLevel): void {
    this.extras = level;
    this.post?.setExtras(level);
  }

  private mattedCount = 0;
  private readonly matted = new WeakSet<Material>();
  /** Models keep arriving while the game runs: soften the relief of each material once. */
  private matte(): void {
    const all = this.stage.scene.materials;
    if (all.length === this.mattedCount) return;
    this.mattedCount = all.length;
    for (const m of all) {
      if (this.matted.has(m) || !(m instanceof PBRMaterial) || !m.bumpTexture) continue;
      this.matted.add(m);
      m.bumpTexture.level *= RELIEF;
    }
  }

  /** The next frame takes the sky of its own hour at once instead of easing toward it (benchmarks and screenshots run too slowly to ease). */
  snapSky(): void {
    this.skyLight?.reset();
  }

  /** Day and night: the sun dims and cools, the sky and ground fill follow, warm lights take over. */
  private lighting(tx: number, ty: number, night: number, rain: number, time: number): void {
    const { stage } = this;
    this.matte();
    const gray = rain > 0 ? 0.78 : 1;
    const turn = 4 * night * (1 - night); // 1 in the middle of dusk or dawn: the golden hour
    this.sky.setNight(night);
    this.trees.setForestNight(night * (1 - 0.0) + 0.7 * turn);
    if (this.shadowBase < 0) this.shadowBase = stage.shadows.darkness;
    stage.shadows.darkness = this.shadowBase * (1 - 0.5 * turn) * (1 - 0.3 * Math.max(0, 1 - 2 * night)); // deeper shadows against the low sun, and a little deeper by day so light and shade separate
    const clear = horizonAt(night);
    stage.scene.clearColor.set(((clear >> 16) & 255) / 255, ((clear >> 8) & 255) / 255, (clear & 255) / 255, 1);
    stage.fogColor.set(((clear >> 16) & 255) / 255, ((clear >> 8) & 255) / 255, (clear & 255) / 255);
    this.dome.update(this.persp !== null, night, clear);
    stage.sun.direction.set(SUN_X, -SUN_Y * (1 - 0.8 * turn), SUN_Z).normalize(); // a low sun: long shadows
    if (this.apronMat) setRgb(this.apronMat.albedoColor, mixHex(0x23401f, 0xa88078, turn * 0.04)); // the haze (fog) now pinks the far land; only a little of it is in the albedo so the meadow at the seam stays green
    if (this.apronOut) {
      setRgb(this.apronOut.albedoColor, mixHex(0x23401f, 0xa88078, turn * 0.04));
      // the haze lights what the low sun does not reach: a mauve glow that fills the backlit slopes
      this.apronOut.emissiveColor.set(DUSK_GLOW[0] * turn * 0.25, DUSK_GLOW[1] * turn * 0.25, DUSK_GLOW[2] * turn * 0.25); // a little: the haze (fog) does the rest with distance, so the meadow at the seam stays green
    }
    if (this.beltMat) setRgb(this.beltMat.albedoColor, mixHex(0xffffff, 0xd8a8a8, turn * 0.75));
    // the lift is for daylight: at night the far trees go dark with the land; at dusk the haze veils them like the hills
    this.beltMat?.emissiveColor.set(0.07 * (1 - night) * (1 - turn) + DUSK_GLOW[0] * turn * 0.9, 0.12 * (1 - night) * (1 - turn) + DUSK_GLOW[1] * turn * 0.9, 0.06 * (1 - night) * (1 - turn) + DUSK_GLOW[2] * turn * 0.9);
    setWaterSun(stage.sun.direction.x, stage.sun.direction.y, stage.sun.direction.z, (1 - night * 0.8) * (rain > 0 ? 0.3 : 1));
    this.post?.setNight(night);
    stage.sun.intensity = (SUN_DAY * (1 - night) + SUN_NIGHT * night + SUN_DAY * 0.75 * turn) * gray; // the low sun still lights the land: a lower sun gives the ground less light per unit, so it is made up here
    setRgb(stage.sun.diffuse, night > 0.4 ? mixHex(0xffa055, 0x8fa6e8, (night - 0.55) / 0.35) : mixHex(0xffe9c8, 0xffa055, night / 0.45));
    // the image-based sky takes over the hemispheric light's share: same strength, but it knows where the sun and the horizon are
    const ibl = this.skyLight?.level ?? 0;
    this.skyLight?.update({ night, rain, snow: this.weatherWant.snow });
    stage.sky.intensity = (1.2 - night * 0.5) * (rain > 0 ? 0.92 : 1) * 0.85 * (1 - ibl) * AMBIENT;
    if (ibl > 0) stage.scene.environmentIntensity = ibl * AMBIENT;
    if (stage.sky.isEnabled() !== ibl < 1) stage.sky.setEnabled(ibl < 1); // a light at 0 still costs every pixel
    setRgb(stage.sky.diffuse, mixHex(night > 0.4 ? 0x5e7cc8 : 0xd4e2ff, 0x9a84d0, turn * 0.75)); // shaded sides take the sky's violet at dusk
    setRgb(stage.sky.groundColor, mixHex(night > 0.4 ? 0x3a486c : 0x9c8c6e, 0xc88458, turn * 0.7)); // bounce off the ground, so shaded sides keep their colour
    this.fill.intensity = (0.2 + night * 0.1) * gray;
    setRgb(this.fill.diffuse, night > 0.4 ? 0x6e84c8 : 0x86b4dc); // by day the shade takes a cool teal-blue against the warm sun
    // Warm point lights: the nearest few, brighter after dark.
    const boost = 0.2 + night * 1.2; // barely lit by day; at night they warm their corner and the moon lights the rest
    this.pools ??= new LightPools(this.stage.scene, this.worldRoot);
    if (this.pooled !== this.glows.length) {
      this.pooled = this.glows.length;
      this.pools.set(this.glows.map((g) => {
        const x = g.e.built.root.position.x + g.g.x;
        const z = g.e.built.root.position.z + g.g.z;
        return { x, y: groundHeight(Math.round(x), Math.round(z)) + 0.09, z, size: Math.min(6, g.g.range * 0.95) };
      }));
    }
    this.pools.update(night, 1 + 0.05 * Math.sin(time * 7));
    const near = this.nearGlows;
    near.length = 0;
    for (let i = 0; i < this.glows.length; i++) {
      const g = this.glows[i];
      if (!g.e.built.root.isEnabled(false)) continue;
      const wx = g.e.built.root.position.x + g.g.x;
      const wz = g.e.built.root.position.z + g.g.z;
      const d = (wx - tx) ** 2 + (wz - ty) ** 2;
      if (d >= 20 * 20) continue;
      const spot = (this.glowSpots[i] ??= { g, wx, wz, d });
      spot.g = g;
      spot.wx = wx;
      spot.wz = wz;
      spot.d = d;
      near.push(spot);
    }
    near.sort((a, b) => a.d - b.d); // only the first MAX_LIGHTS (one per light) are used below
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      const n = near[i];
      if (!n) {
        l.intensity = 0;
        continue;
      }
      setRgb(l.diffuse, n.g.g.color);
      l.range = n.g.g.range * 1.2;
      l.intensity = Math.min(n.g.g.intensity, GLOW_MAX) * 0.3 * boost * (1 + 0.06 * Math.sin(time * 9 + i)) * (this.cluster ? CLUSTER_GAIN : 1);
      l.position.set(n.wx, n.g.g.y + n.g.e.built.root.position.y, n.wz);
    }
  }

  /** A shockwave ring bursting outward over the ground at a tile (radius in tiles, colour as #rrggbb). */
  shockwave(x: number, y: number, radius: number, color: string, duration: number): void {
    const c = Color3.FromHexString(/^#[0-9a-f]{6}$/i.test(color) ? color : '#ffb347');
    spawnShockwave(this.stage.scene, { position: new Vector3(x, elevationAt(x, y) + 0.06, y), radius, duration, color: c });
  }

  /** The renderer's own device scale changed with the canvas size: the camera works in CSS px. */
  resize(): void {
    const host = this.canvas.parentElement;
    if (host) {
      const r = Math.max(0.6, scale3d(host.clientWidth, host.clientHeight, window.devicePixelRatio || 1, qualityProfile()) * this.scaleSteps[this.scaleStep]);
      this.stage.engine.setHardwareScalingLevel(1 / r);
    }
    this.stage.engine.resize();
  }

  /** Watches the frame interval and moves the draw size one step down or up (call once a frame with the seconds since the last one). */
  private adaptScale(dt: number): void {
    if (dt <= 0 || dt > 0.25 || document.hidden || !ADAPT_ON) return;
    const now = performance.now();
    this.frameEma = this.frameEma ? this.frameEma + (dt - this.frameEma) * Math.min(1, dt * 3) : dt;
    if (this.probe && now - this.probe.at > 2500) {
      // a step down that did not make frames arrive faster is not the GPU's doing: undo it and do not try again for a minute
      if (this.frameEma > this.probe.before * 0.92 && this.scaleStep > 0) {
        this.scaleStep--;
        this.noGainUntil = now + 60_000;
        this.resize();
      }
      this.probe = null;
      this.slowFor = this.fastFor = 0;
      return;
    }
    if (this.probe) return;
    this.slowFor = this.frameEma > 0.0178 ? this.slowFor + dt : 0;
    this.fastFor = this.frameEma < 0.0168 ? this.fastFor + dt : 0; // locked at 60 Hz it never reads lower, so only a long steady run earns a step back up
    if (this.slowFor > 1.2 && this.scaleStep < this.scaleSteps.length - 1 && now > this.noGainUntil) {
      this.probe = { before: this.frameEma, at: now };
      this.scaleStep++;
      this.noUpUntil = now + 90_000; // having been too slow, stay down a while
      this.slowFor = 0;
      this.resize();
    } else if (this.fastFor > 12 && this.scaleStep > 0 && now > this.noUpUntil) {
      this.scaleStep--;
      this.fastFor = 0;
      this.resize();
    }
  }

  destroy(): void {
    setKit(null);
    this.stage.dispose();
    this.stage.engine.dispose();
    this.canvas.remove();
  }
}
