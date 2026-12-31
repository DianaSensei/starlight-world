import '@babylonjs/core/Engines/Extensions/engine.rawTexture';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { Scene } from '@babylonjs/core/scene';
import { MAP } from '@starlight/sim';
import { Air, grainBlock, HazeMap, LampField, type LampSpot } from './air';
import { bakeSurfaces, type Surfaces } from './bake';
import { Crease } from './crease';
import { DRY } from './dry';
import { Finish } from './finish';
import { Fire } from './fire';
import { Halos } from './halo';
import { landMaterial, type LandMaterial } from './ground';
import { kitMaterial, type KitMaterial } from './material';
import { Pace } from './pace';
import { Sky } from './sky';
import { Prints } from './prints';
import { lineUp, settle, settleSkin } from './settled';
import { depthsOnly, lightShade } from './shade';
import { Sight } from './sight';
import { Smoke } from './smoke';
import { Thinner } from './thinner';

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
/** The same with twice the pictures. */
const SWIFT = 1.1;

const ORDER = ['lawn', 'skyisland', 'land', 'sky', DRY];
const LAND = ORDER.indexOf('land');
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
  /** The same for parts of machines between the lens and the bean. */
  readonly parts: KitMaterial;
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
  private readonly finish: Finish;
  private readonly crease?: Crease;
  /** When a picture is drawn, and how many pixels it has. */
  readonly pace: Pace;

  /** `even`, `swift`: the size of the picture that this screen came to the last time, at 60 a second and at one for every refresh; `tops`: what was too heavy then. */
  constructor(canvas: HTMLCanvasElement, readonly tier: Tier, even = START, swift = SWIFT, tops: readonly [even?: number, swift?: number] = []) {
    const q = TIERS[tier];
    // The canvas gets nothing but the finished picture: with a depth of its own, the card would carry that to and fro in every picture.
    this.engine = new Engine(canvas, false, { preserveDrawingBuffer: false, depth: false, stencil: false, powerPreference: 'high-performance', adaptToDeviceRatio: false, audioEngine: false });
    this.pace = new Pace(Math.min(window.devicePixelRatio || 1, q.ratio), even, swift, tops);
    this.engine.setHardwareScalingLevel(1 / this.pace.ratio);
    this.engine.customAnimationFrameRequester = { requestAnimationFrame: (draw: (t: number) => void) => {
      const next = (t: number): void => void (this.pace.due(t) ? draw(t) : requestAnimationFrame(next));
      return requestAnimationFrame(next);
    } };
    // A mark behind each picture says when the card is through with it.
    const { _gl: gl } = this.engine as unknown as { _gl: WebGL2RenderingContext };
    const sent: WebGLSync[] = [];
    this.engine.onEndFrameObservable.add(() => {
      const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (mark) sent.push(mark);
    });
    this.pace.waits = () => {
      // There is no answer for marks from before the card was lost: nobody waits for those.
      while (sent.length && gl.getSyncParameter(sent[0], gl.SYNC_STATUS) !== gl.UNSIGNALED) gl.deleteSync(sent.shift()!);
      return sent.length;
    };
    lightShade();
    this.sight.thinner = Thinner.start();
    const s = (this.scene = new Scene(this.engine));
    // The game reads the mouse itself. The scene would cancel every press, and without a locked pointer no click would come through.
    s.detachControl();
    s.useRightHandedSystem = true;
    s.skipPointerMovePicking = true;
    // The picture is painted beside the canvas, by a pass that clears its own place. The last pass covers the canvas, so it is not cleared.
    s.autoClear = s.autoClearDepthAndStencil = false;
    s.clearColor = new Color4(0, 0, 0, 1);
    const stir = lineUp(s);
    s.onNewMaterialAddedObservable.add((m) => {
      if (m instanceof PBRMaterial) settleSkin(m, stir);
    });
    this.camera = new FreeCamera('cam', new Vector3(0, 10, 0), s);
    this.camera.minZ = 0.12;
    this.camera.maxZ = 1400;
    this.camera.fov = 1.02;
    this.camera.inputs.clear();
    this.surfaces = bakeSurfaces(s, q.tile);
    this.lampField = this.air.lamps = new LampField(s, q.lamp);
    this.air.grain = grainBlock(s);
    if (this.engine.getCaps().textureHalfFloatRender) this.air.haze = new HazeMap(s, this.air);
    this.sky = new Sky(s, this.air, this.surfaces);
    this.smoke = new Smoke(s, this.air, this.surfaces);
    this.fire = new Fire(s, this.air, this.surfaces);
    this.halos = new Halos(s, this.air);
    this.kit = kitMaterial(s, this.air, this.surfaces);
    this.parts = kitMaterial(s, this.air, this.surfaces, 'parts', true);
    if (tier === 'low') for (const k of [this.kit, this.parts]) k.wear(false);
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
    settle(g);
    // The batches do not keep their bounds, and depth is cut at the end of those: without this, islands on the far side from the sun have no shadows.
    g.freezeShadowCastersBoundingInfo = true;
    g.shadowCastersBoundingInfo = new BoundingInfo(new Vector3(MAP.x0 - 40, -20, MAP.z0 - 40), new Vector3(MAP.x1 + 40, 140, MAP.z1 + 40));
    // A bean casts no shadow into the map of the far hills, nor a far tree into the one at our feet.
    const map = g.getShadowMap()!;
    depthsOnly(map);
    const list: AbstractMesh[] = [];
    const { casters } = this.sight;
    this.sight.bands = Array.from({ length: g.numCascades }, (_, i) => {
      const [near, far, p] = [this.camera.minZ, g.shadowMaxZ, (i + 1) / g.numCascades];
      const even = near + (far - near) * p;
      return (even + g.lambda * (near * (far / near) ** p - even)) * (1 + g.cascadeBlendPercentage);
    });
    map.getCustomRenderList = (i, all, n) => {
      list.length = 0;
      for (let k = 0; k < n; k++) if (casters.get(all![k])?.shade(i) ?? true) list.push(all![k]);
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
    if (q.ssao && this.engine.getCaps().textureHalfFloatRender) this.crease = new Crease(this.camera);
    this.finish = new Finish(this.camera, q.msaa, this.crease);
    window.addEventListener('resize', () => this.engine.resize());
  }

  /** Call once the camera stands where the frame is seen from. */
  look(): void {
    this.air.wet = this.camera.position.y < 0;
    // Colours fade a little in the dark, except the lanterns, which are far above grey.
    this.finish.colour = 1.2 - 0.14 * this.sky.state.night;
    this.sight.update(this.camera, this.engine.getAspectRatio(this.camera), this.sky.light.direction, this.engine.getRenderHeight());
  }

  lamps(spots: readonly LampSpot[]): void {
    const { glow } = this.sky.state;
    // By day the sun drowns them.
    this.lampField.update(spots, 0.1 + 2.2 * Math.max(0, Math.min(1.3, glow) - 0.33));
    const c = this.camera;
    const { air } = this;
    this.land.set(air.dir[3], spots, c.position, this.tier === 'low' ? 0 : air.wear[0] * Math.max(0, Math.min(1, (glow - 0.5) / 0.6)), (l) => this.sight.shines(l));
    this.halos.update(spots, c.position, c.getDirection(RIGHT), c.getDirection(UP), this.air.wet ? 0 : Math.max(0, glow - 0.55) * 0.85);
  }

  drawSmoke(): void {
    const c = this.camera;
    this.smoke.flush(c.position, c.getDirection(RIGHT), c.getDirection(UP));
    this.fire.flush(c.position, c.getDirection(RIGHT), c.getDirection(UP));
  }

  /** The picture has another size now: `ratio` has proved itself, `heavy` was too much. */
  onSize: (ratio: number, heavy: number | undefined, swift: boolean) => void = () => {};
  /** Before a picture: gives it the size that the card has time for. */
  begin(): void {
    this.finish.samples = Math.min(TIERS[this.tier].msaa, this.pace.lean ? 2 : 4);
    const by = 1 / this.pace.ratio;
    if (Math.abs(this.engine.getHardwareScalingLevel() - by) < 1e-4) return;
    this.engine.setHardwareScalingLevel(by);
    const { ratio, heavy } = this.pace.proven;
    this.onSize(ratio, heavy, this.pace.quick);
  }

  tint(warm: number): void {
    this.finish.exposure = 1.15 + warm;
  }
}
