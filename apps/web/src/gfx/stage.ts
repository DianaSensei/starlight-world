import '@babylonjs/core/Engines/Extensions/engine.rawTexture';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Rendering/prePassRendererSceneComponent';
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent';
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { ColorCurves } from '@babylonjs/core/Materials/colorCurves';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline';
import { Scene } from '@babylonjs/core/scene';
import { kitMaterial, landMaterial, type KitMaterial } from './material';
import { Sky } from './sky';

export type Tier = 'low' | 'mid' | 'high';
export const TIERS: Record<Tier, { name: string; ratio: number; shadow: number; lamps: number; ssao: boolean; msaa: number; density: number; /** Radius of thick grass around the eye, metres, and share of ground it fills. */ lawn: number; lawnFill: number }> = {
  low: { name: 'Nhẹ', ratio: 1, shadow: 1024, lamps: 2, ssao: false, msaa: 1, density: 0.35, lawn: 0, lawnFill: 0 },
  mid: { name: 'Vừa', ratio: 1.25, shadow: 1536, lamps: 4, ssao: false, msaa: 4, density: 0.7, lawn: 17, lawnFill: 0.7 },
  high: { name: 'Đẹp', ratio: 2, shadow: 2048, lamps: 6, ssao: true, msaa: 4, density: 1, lawn: 27, lawnFill: 1 },
};
export interface LampSpot {
  x: number;
  y: number;
  z: number;
  k: number;
}

/** Engine, camera, lights, shadows and final image. */
export class Stage {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly camera: FreeCamera;
  readonly sky: Sky;
  readonly shadow: CascadedShadowGenerator;
  readonly kit: KitMaterial;
  readonly land: ReturnType<typeof landMaterial>;
  private readonly pipe: DefaultRenderingPipeline;
  private readonly points: PointLight[] = [];
  private readonly lit: LampSpot[] = [];

  constructor(canvas: HTMLCanvasElement, readonly tier: Tier) {
    const q = TIERS[tier];
    this.engine = new Engine(canvas, false, { preserveDrawingBuffer: false, stencil: false, powerPreference: 'high-performance', adaptToDeviceRatio: false, audioEngine: false });
    this.engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, q.ratio * (window.devicePixelRatio > 2 ? 1.5 : 1)));
    const s = (this.scene = new Scene(this.engine));
    s.useRightHandedSystem = true;
    s.skipPointerMovePicking = true;
    s.autoClear = true;
    s.clearColor = new Color4(0, 0, 0, 1);
    this.camera = new FreeCamera('cam', new Vector3(0, 10, 0), s);
    this.camera.minZ = 0.12;
    this.camera.maxZ = 1400;
    this.camera.fov = 1.02;
    this.camera.inputs.clear();
    this.sky = new Sky(s);
    this.kit = kitMaterial(s, 2 + q.lamps, tier !== 'low');
    this.land = landMaterial(s, 2 + q.lamps);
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
    for (let i = 0; i < q.lamps; i++) {
      const l = new PointLight(`lamp${i}`, Vector3.Zero(), s);
      l.diffuse = new Color3(1, 0.56, 0.24);
      l.specular = new Color3(1, 0.6, 0.3);
      l.range = 13;
      l.intensity = 0;
      this.points.push(l);
      this.lit.push({ x: 0, y: -99, z: 0, k: 0 });
    }
    const p = (this.pipe = new DefaultRenderingPipeline('final', true, s, [this.camera]));
    p.samples = q.msaa;
    p.fxaaEnabled = q.msaa === 1;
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
    if (q.ssao && SSAO2RenderingPipeline.IsSupported) {
      const o = new SSAO2RenderingPipeline('ssao', s, { ssaoRatio: 0.5, blurRatio: 1 }, [this.camera]);
      o.radius = 1.1;
      o.totalStrength = 1.15;
      o.samples = 12;
      o.maxZ = 90;
      o.minZAspect = 0.4;
      o.expensiveBlur = true;
    }
    window.addEventListener('resize', () => this.engine.resize());
  }

  /** Follows the nearest lanterns with a few real lights, fading so that none pops. */
  lamps(spots: LampSpot[], at: Vector3, dt: number): void {
    const near = spots.map((s) => ({ s, d: Math.hypot(s.x - at.x, s.y - at.y, s.z - at.z) - s.k * 4 })).sort((a, b) => a.d - b.d).slice(0, this.points.length).map((x) => x.s);
    const free = new Set(near);
    const used = this.lit.map((l) => {
      const hit = near.find((n) => free.has(n) && Math.hypot(n.x - l.x, n.y - l.y, n.z - l.z) < 0.9);
      if (hit) free.delete(hit);
      return hit;
    });
    const rest = [...free];
    const glow = this.sky.state.glow;
    this.lit.forEach((l, i) => {
      const goal = used[i];
      if (goal) {
        l.x = goal.x;
        l.y = goal.y;
        l.z = goal.z;
        l.k += (goal.k - l.k) * Math.min(1, dt * 5);
      } else {
        l.k -= dt * 4;
        if (l.k <= 0.02) {
          const n = rest.shift();
          l.k = 0;
          if (n) Object.assign(l, { x: n.x, y: n.y, z: n.z, k: 0.03 });
        }
      }
      const p = this.points[i];
      p.position.set(l.x, l.y, l.z);
      p.intensity = l.k * (4 + 15 * Math.min(1.3, glow));
    });
  }

  tint(warm: number): void {
    this.pipe.imageProcessing.imageProcessingConfiguration.exposure = 1.15 + warm;
  }
}
