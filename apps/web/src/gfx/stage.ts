import '@babylonjs/core/Engines/Extensions/engine.rawTexture';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Rendering/prePassRendererSceneComponent';
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent';
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { ColorCurves } from '@babylonjs/core/Materials/colorCurves';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import { Constants } from '@babylonjs/core/Engines/constants';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { Scene } from '@babylonjs/core/scene';
import { MAP } from '@starlight/sim';
import { Air, LampField, type LampSpot } from './air';
import { bakeSurfaces, type Surfaces } from './bake';
import { DRY } from './dry';
import { Fire } from './fire';
import { Halos } from './halo';
import { landMaterial, type LandMaterial } from './ground';
import { kitMaterial, type KitMaterial } from './material';
import { Pace } from './pace';
import { Sky } from './sky';
import { Prints } from './prints';
import { Sight } from './sight';
import { Smoke } from './smoke';

export type Tier = 'low' | 'mid' | 'high';
interface Quality {
  name: string;
  /** Pixels drawn per CSS pixel, at most; heavy scenes go below this on their own. */
  ratio: number;
  shadow: number;
  ssao: boolean;
  msaa: number;
  density: number;
  /** Radius of thick grass around the eye, metres, and share of ground it fills. */
  lawn: number;
  lawnFill: number;
  /** Side of the baked surface tiles, pixels. */
  tile: number;
  /** Pixels per metre of the lantern map. */
  lamp: number;
}
export const TIERS: Record<Tier, Quality> = {
  low: { name: 'Nhẹ', ratio: 1.5, shadow: 1024, ssao: false, msaa: 1, density: 0.35, lawn: 0, lawnFill: 0, tile: 512, lamp: 1 },
  mid: { name: 'Vừa', ratio: 2, shadow: 1536, ssao: false, msaa: 4, density: 0.7, lawn: 17, lawnFill: 0.7, tile: 1024, lamp: 2 },
  high: { name: 'Đẹp', ratio: 2, shadow: 2048, ssao: true, msaa: 4, density: 1, lawn: 27, lawnFill: 1, tile: 1024, lamp: 2 },
};

/** Most cards cannot fill a fine screen in time with everything on it: rather begin small and grow. */
const START = 1.5;

const ORDER = ['lawn', 'skyisland', 'land', 'sky', DRY];
const LAND = ORDER.indexOf('land');
const CREASE = 1.15;
// Creases are found in the picture of depths, which knows nothing of see-through things: water, clouds and falls would
// wear the creases of what lies behind them. Those add their cover to the alpha of the picture, above the 1 of solid things.
// Asked for by no name, because the engine makes that one up: it finds its own shader by the text.
const PLAIN = 'gl_FragColor=sceneColor*ssaoColor';
PostProcess.RegisterShaderCodeProcessing(null, {
  processCodeAfterIncludes: (_n, type, code) => {
    if (type !== 'fragment' || !code.includes('ssaoColor')) return code;
    if (!code.includes(PLAIN)) console.warn('creases: the shader of the engine has changed, so water wears those of the sea bed');
    return code.replace(PLAIN, 'gl_FragColor=vec4(sceneColor.rgb*mix(ssaoColor.rgb,vec3(1.),clamp(sceneColor.a-1.,0.,1.)),1.)');
  },
});
const RIGHT = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
/** Engine, camera, lights, shadows and final image. */
export class Stage {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly camera: FreeCamera;
  readonly sky: Sky;
  readonly shadow: CascadedShadowGenerator;
  readonly kit: KitMaterial;
  readonly land: LandMaterial;
  /** Tracks in snow and sand; not on the lowest tier. */
  readonly prints: Prints | null;
  readonly air = new Air();
  readonly surfaces: Surfaces;
  readonly smoke: Smoke;
  readonly fire: Fire;
  private readonly halos: Halos;
  readonly sight = new Sight();
  private readonly lampField: LampField;
  private readonly pipe: DefaultRenderingPipeline;
  private readonly crease?: SSAO2RenderingPipeline;
  /** When a picture is drawn, and how many pixels it has. */
  readonly pace: Pace;

  /** `ratio`: the size of the picture that this screen came to the last time. */
  constructor(canvas: HTMLCanvasElement, readonly tier: Tier, ratio = START) {
    const q = TIERS[tier];
    this.engine = new Engine(canvas, false, { preserveDrawingBuffer: false, stencil: false, powerPreference: 'high-performance', adaptToDeviceRatio: false, audioEngine: false });
    this.pace = new Pace(Math.min(window.devicePixelRatio || 1, q.ratio), ratio, tier === 'low');
    this.engine.setHardwareScalingLevel(1 / this.pace.ratio);
    this.engine.customAnimationFrameRequester = { requestAnimationFrame: (draw: (t: number) => void) => {
      const next = (t: number): void => void (this.pace.due(t) ? draw(t) : requestAnimationFrame(next));
      return requestAnimationFrame(next);
    } };
    const s = (this.scene = new Scene(this.engine));
    // The game reads the mouse itself. The scene would cancel every press, and without a locked pointer no click would come through.
    s.detachControl();
    s.useRightHandedSystem = true;
    s.skipPointerMovePicking = true;
    s.autoClear = true;
    s.clearColor = new Color4(0, 0, 0, 1);
    this.camera = new FreeCamera('cam', new Vector3(0, 10, 0), s);
    this.camera.minZ = 0.12;
    this.camera.maxZ = 1400;
    this.camera.fov = 1.02;
    this.camera.inputs.clear();
    this.surfaces = bakeSurfaces(s, q.tile);
    this.lampField = this.air.lamps = new LampField(s, q.lamp);
    this.sky = new Sky(s, this.air, this.surfaces);
    this.smoke = new Smoke(s, this.air, this.surfaces);
    this.fire = new Fire(s, this.air, this.surfaces);
    this.halos = new Halos(s, this.air);
    this.kit = kitMaterial(s, this.air, this.surfaces);
    if (tier === 'low') this.kit.wear(false);
    this.prints = tier === 'low' ? null : tier === 'mid' ? new Prints(s, 1024, 32) : new Prints(s, 2048, 48);
    this.land = landMaterial(s, this.air, this.surfaces, tier !== 'low', this.prints);
    const g = (this.shadow = new CascadedShadowGenerator(q.shadow, this.sky.light));
    g.numCascades = tier === 'low' ? 2 : 3;
    g.lambda = 0.82;
    g.shadowMaxZ = tier === 'low' ? 60 : 110;
    g.cascadeBlendPercentage = 0.08;
    g.stabilizeCascades = true;
    g.bias = 0.012;
    g.normalBias = 0.02;
    g.usePercentageCloserFiltering = true;
    g.filteringQuality = tier === 'high' ? 0 : 1;
    g.transparencyShadow = false;
    // The batches do not keep their bounds, and depth is cut at the end of those: without this, islands on the far side from the sun have no shadows.
    g.freezeShadowCastersBoundingInfo = true;
    g.shadowCastersBoundingInfo = new BoundingInfo(new Vector3(MAP.x0 - 40, -20, MAP.z0 - 40), new Vector3(MAP.x1 + 40, 140, MAP.z1 + 40));
    // A bean casts no shadow into the map of the far hills, nor a far tree into the one at our feet.
    const map = g.getShadowMap()!;
    const list: AbstractMesh[] = [];
    const { casters } = this.sight;
    this.sight.bands = Array.from({ length: g.numCascades - 1 }, (_, i) => {
      const [near, far, p] = [this.camera.minZ, g.shadowMaxZ, (i + 1) / g.numCascades];
      const even = near + (far - near) * p;
      return (even + g.lambda * (near * (far / near) ** p - even)) * (1 + g.cascadeBlendPercentage);
    });
    map.getCustomRenderList = (i, all, n) => {
      list.length = 0;
      for (let k = 0; k < n; k++) if (casters.get(all![k])?.shade(i, i === g.numCascades - 1) ?? true) list.push(all![k]);
      return list;
    };
    map.onAfterUnbindObservable.add(() => {
      for (const c of casters.values()) c.whole();
    });
    // Near things first, then grass, ground and sky, so that covered pixels are skipped.
    const rank = (m: SubMesh): number => ORDER.indexOf(m.getMesh().name);
    const far = (m: SubMesh): number => Vector3.DistanceSquared(m.getBoundingInfo().boundingSphere.centerWorld, this.camera.position);
    s.setRenderingOrder(0, (a, b) => {
      const k = rank(a);
      return k - rank(b) || (k === LAND ? far(a) - far(b) : 0);
    });
    // Before all else, on the picture as bright as it was painted: afterwards nothing shows any more how much of it is water.
    if (q.ssao && SSAO2RenderingPipeline.IsSupported) {
      const o = (this.crease = new SSAO2RenderingPipeline('ssao', s, { ssaoRatio: 0.5, blurRatio: 0.5 }, [this.camera], false, Constants.TEXTURETYPE_HALF_FLOAT));
      // Edges are smoothed here, where the scene is painted. On a fine screen that costs 5 ms and shows less than fewer pixels would.
      o.textureSamples = this.pace.ratio > 1.4 ? 1 : q.msaa;
      o.radius = 1.1;
      o.totalStrength = CREASE;
      // Below 16 Babylon picks random directions, and the shade leans to one side.
      o.samples = 16;
      o.maxZ = 90;
      o.minZAspect = 0.4;
      o.expensiveBlur = true;
    }
    const p = (this.pipe = new DefaultRenderingPipeline('final', true, s, [this.camera]));
    p.samples = this.crease ? 1 : q.msaa;
    p.fxaaEnabled = q.msaa === 1;
    p.sharpenEnabled = true;
    p.sharpen.edgeAmount = 0.22;
    p.sharpen.colorAmount = 1;
    p.bloomEnabled = true;
    p.bloomThreshold = 0.82;
    p.bloomWeight = 0.42;
    p.bloomKernel = 56;
    p.bloomScale = 0.5;
    p.imageProcessingEnabled = true;
    const ip = p.imageProcessing.imageProcessingConfiguration;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
    ip.exposure = 1.15;
    ip.contrast = 1.12;
    ip.colorCurves = new ColorCurves();
    ip.colorCurves.globalSaturation = 22;
    ip.colorCurvesEnabled = true;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 1.4;
    ip.vignetteStretch = 0.6;
    ip.vignetteColor = new Color4(0.05, 0.02, 0.12, 0);
    ip.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
    window.addEventListener('resize', () => this.engine.resize());
  }

  /** Call once the camera stands where the frame is seen from. */
  look(): void {
    this.air.wet = this.camera.position.y < 0;
    // Its shadows would show things above the surface to an eye below it.
    if (this.crease) this.crease.totalStrength = this.air.wet ? 0 : CREASE;
    // Colours fade a little in the dark, except the lanterns, which are far above grey.
    const c = this.pipe.imageProcessing.imageProcessingConfiguration.colorCurves!;
    c.globalSaturation = 20 - 14 * this.sky.state.night;
    this.sight.update(this.camera, this.engine.getAspectRatio(this.camera), this.sky.light.direction);
  }

  lamps(spots: readonly LampSpot[]): void {
    const { glow } = this.sky.state;
    // By day the sun drowns them.
    this.lampField.update(spots, 0.1 + 2.2 * Math.max(0, Math.min(1.3, glow) - 0.33));
    const c = this.camera;
    const { air } = this;
    this.land.set(air.dir[3], spots, c.position, this.tier === 'low' ? 0 : air.wear[0] * Math.max(0, Math.min(1, (glow - 0.5) / 0.6)));
    this.halos.update(spots, c.position, c.getDirection(RIGHT), c.getDirection(UP), this.air.wet ? 0 : Math.max(0, glow - 0.55) * 0.85);
  }

  drawSmoke(): void {
    const c = this.camera;
    this.smoke.flush(c.position, c.getDirection(RIGHT), c.getDirection(UP));
    this.fire.flush(c.position, c.getDirection(RIGHT), c.getDirection(UP));
  }

  onSize: (ratio: number) => void = () => {};
  /** Before a picture: gives it the size that the card has time for. */
  begin(): void {
    const by = 1 / this.pace.ratio;
    if (Math.abs(this.engine.getHardwareScalingLevel() - by) < 1e-4) return;
    this.engine.setHardwareScalingLevel(by);
    this.onSize(this.pace.ratio);
  }

  tint(warm: number): void {
    this.pipe.imageProcessing.imageProcessingConfiguration.exposure = 1.15 + warm;
  }
}
