import { Constants } from '@babylonjs/core/Engines/constants';
import { EffectRenderer, EffectWrapper } from '@babylonjs/core/Materials/effectRenderer';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import type { Scene } from '@babylonjs/core/scene';
import { MAP, MAP_D, MAP_W, rotate, v3, type Quat, type Vec } from '@starlight/sim';

/** Side of the patch of water that moves, in cells, and the side of one cell in metres. */
const N = 256;
export const RIP = 0.17;
const SPAN = N * RIP;
const STEP = 1 / 60;
/** How long the water goes on after the last thing moved in it, seconds. */
const CALM = 14;

/**
 * One step of the wave equation. x: height, y: speed upwards, z: foam, w: how much of the cell something filled a step ago.
 * Whatever comes into a cell pushes its water up, and it falls back in once the thing has gone, so bow waves,
 * wakes and rings need no rules of their own. Waves run slower over a shallow bed and end at the shore.
 */
const FLOW = `precision highp float;varying vec2 vUV;uniform sampler2D was;uniform sampler2D body;uniform sampler2D bed;uniform vec4 at;uniform vec4 area;
float known(vec2 u){vec2 i=step(vec2(0.),u)*step(u,vec2(1.));return i.x*i.y;}
vec4 old(vec2 u){return texture2D(was,u)*known(u);}
void main(){vec2 u=vUV+at.xy;float e=${(1 / N).toFixed(8)};vec4 c=old(u);vec4 sum=old(u+vec2(e,0.))+old(u-vec2(e,0.))+old(u+vec2(0.,e))+old(u-vec2(0.,e));vec4 far=old(u+vec2(e,e))+old(u-vec2(e,e))+old(u+vec2(e,-e))+old(u-vec2(e,-e));
vec4 mean=sum*.2+far*.05;vec2 b=texture2D(body,vUV).rg;
float depth=max(0.,8.-10.*texture2D(bed,(at.zw+vUV*${SPAN.toFixed(3)}-area.xy)/area.zw).r);float c2=min(3.6,9.8*depth);
float push=(b.r-c.w)*known(u);float v=(c.y+(mean.x-c.x)*c2*${((STEP / RIP / RIP) * 3.33).toFixed(5)})*.9935;v=mix(v,mean.y,.05);float h=mix(c.x,mean.x,.012)*.9985+v*${STEP.toFixed(6)}+push*.25;
float foam=mix(c.z,mean.z,.09)*.987;foam=max(foam,b.r*.5);foam+=max(push*1.6,-push*.4)+b.g*.05+smoothstep(.75,2.2,abs(v))*.04;
vec2 rim=smoothstep(vec2(0.),vec2(.05),min(vUV,1.-vUV));float open=rim.x*rim.y*smoothstep(.0,.12,depth);
gl_FragColor=vec4(clamp(h,-.6,.6)*open,clamp(v,-5.,5.)*open,min(foam,1.1)*open,b.r);}`;

/** The water around the eye answers to what moves in it: a height field that runs on the graphics card. */
export class Ripples {
  /** Corner of the patch in the world, one over its side, one over its cells. */
  readonly area = [0, 0, 1 / SPAN, 1 / N];
  private readonly cells = new Uint8Array(N * N * 2);
  private readonly body: RawTexture;
  private readonly pool: RenderTargetTexture[];
  private readonly pass: EffectRenderer;
  private readonly flow: EffectWrapper;
  private now = 0;
  /** Corner the latest picture was made for, in cells. */
  private readonly from = { x: 0, z: 0 };
  private readonly to = { x: 0, z: 0 };
  private late = 0;
  private quiet = CALM;
  private filled = false;

  private constructor(scene: Scene, private readonly bed: BaseTexture) {
    const engine = scene.getEngine();
    this.body = new RawTexture(this.cells, N, N, Constants.TEXTUREFORMAT_RG, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
    this.body.wrapU = this.body.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
    this.pool = [0, 1].map((i) => {
      const t = new RenderTargetTexture(`ripple${i}`, N, scene, { generateMipMaps: false, type: Constants.TEXTURETYPE_HALF_FLOAT, format: Constants.TEXTUREFORMAT_RGBA, generateDepthBuffer: false, samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE });
      t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
      return t;
    });
    this.pass = new EffectRenderer(engine);
    this.flow = new EffectWrapper({ engine, name: 'ripple', fragmentShader: FLOW, uniformNames: ['at', 'area'], samplerNames: ['was', 'body', 'bed'] });
    this.flow.onApplyObservable.add(() => {
      const { effect } = this.flow;
      // The pass keeps the blending of whatever was drawn last. A step laid over an older one adds up, and the sea boils.
      engine.setAlphaMode(Constants.ALPHA_DISABLE);
      effect.setTexture('was', this.pool[this.now]);
      effect.setTexture('body', this.body);
      effect.setTexture('bed', this.bed);
      effect.setFloat4('at', (this.to.x - this.from.x) / N, (this.to.z - this.from.z) / N, this.to.x * RIP, this.to.z * RIP);
      effect.setFloat4('area', MAP.x0, MAP.z0, MAP_W, MAP_D);
    });
  }
  /** Null where the graphics card cannot draw into the numbers this needs; the sea is then just the sea. */
  static make(scene: Scene, bed: BaseTexture): Ripples | null {
    return scene.getEngine().getCaps().textureHalfFloatRender ? new Ripples(scene, bed) : null;
  }

  get map(): BaseTexture {
    return this.pool[this.now];
  }
  /** Something moved in the water a moment ago. */
  get awake(): boolean {
    return this.quiet < CALM;
  }

  /** Starts a new picture of what is in the water, centred on the eye. */
  begin(eye: Vec): void {
    this.to.x = Math.round(eye.x / RIP - N / 2);
    this.to.z = Math.round(eye.z / RIP - N / 2);
    if (this.filled) this.cells.fill(0);
    this.filled = false;
  }

  /** A box where it cuts the surface. `stir` whips up foam, 0..1. */
  box(p: Vec, q: Quat, hx: number, hy: number, hz: number, stir = 0): void {
    const far = Math.hypot(hx, hy, hz);
    if (Math.abs(p.y) > far) return;
    const { to, cells } = this;
    const cx = p.x / RIP - to.x;
    const cz = p.z / RIP - to.z;
    const r = far / RIP + 1;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(N - 1, Math.ceil(cx + r));
    const z0 = Math.max(0, Math.floor(cz - r));
    const z1 = Math.min(N - 1, Math.ceil(cz + r));
    if (x0 > x1 || z0 > z1) return;
    const ax = rotate(q, v3(1, 0, 0));
    const ay = rotate(q, v3(0, 1, 0));
    const az = rotate(q, v3(0, 0, 1));
    const low = p.y - Math.abs(ax.y) * hx - Math.abs(ay.y) * hy - Math.abs(az.y) * hz;
    // Deeper things push more water aside.
    const draft = 0.45 + 0.55 * Math.min(1, -low / 0.5);
    this.filled = true;
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) * RIP;
        const dz = (z + 0.5 - cz) * RIP;
        const out = Math.max(Math.abs(dx * ax.x - p.y * ax.y + dz * ax.z) - hx, Math.abs(dx * ay.x - p.y * ay.y + dz * ay.z) - hy, Math.abs(dx * az.x - p.y * az.y + dz * az.z) - hz);
        const k = Math.min(1, 0.5 - out / RIP);
        if (k <= 0) continue;
        const o = (z * N + x) * 2;
        cells[o] = Math.min(255, cells[o] + k * draft * 255);
        if (stir > 0) cells[o + 1] = Math.min(255, cells[o + 1] + k * stir * 255);
      }
  }

  /** Lets the water run up to this moment. */
  run(dt: number): void {
    this.quiet = this.filled ? 0 : this.quiet + dt;
    if (!this.awake || !this.flow.isReady()) {
      this.late = 0;
      return;
    }
    this.late = Math.min(this.late + dt, STEP * 3);
    if (this.late < STEP) return;
    this.body.update(this.cells);
    for (; this.late >= STEP; this.late -= STEP) {
      this.pass.render(this.flow, this.pool[1 - this.now]);
      this.now = 1 - this.now;
      this.from.x = this.to.x;
      this.from.z = this.to.z;
    }
    this.area[0] = this.from.x * RIP;
    this.area[1] = this.from.z * RIP;
  }
}
