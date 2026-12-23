import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { MAP, MAP_D, MAP_W } from '@starlight/sim';

export interface LampSpot {
  x: number;
  y: number;
  z: number;
  /** Strength; one hanging lantern is about 1. */
  k: number;
  /** Linear colour, warm paper light when left out. */
  c?: readonly [number, number, number];
  /** Reach over the ground, metres. */
  r?: number;
  /** Soft light in the air around it: how far, and how high above the lamp. */
  halo?: number;
  up?: number;
}
const WARM = [1, 0.55, 0.22] as const;
const MOST = 384;

Effect.ShadersStore.pdLampVertexShader = 'precision highp float;attribute vec3 position;attribute vec4 color;attribute vec2 uv;varying vec2 q;varying vec4 k;varying float h;void main(){q=uv;k=color;h=position.z;gl_Position=vec4(position.xy,0.,1.);}';
Effect.ShadersStore.pdLampFragmentShader = 'precision highp float;varying vec2 q;varying vec4 k;varying float h;void main(){float d=length(q);float w=max(0.,1.-d*d);float r=d*k.w;float f=w*w/(1.+r*r*.16);vec3 c=k.rgb*f;gl_FragColor=vec4(c,(c.r+c.g+c.b)*h);}';

/** Light of every lantern on the ground, drawn into one picture of the whole map: hundreds of lamps cost the same as one. */
export class LampField {
  readonly map: RenderTargetTexture;
  private readonly mesh: Mesh;
  private readonly pos = new Float32Array(MOST * 12);
  private readonly col = new Float32Array(MOST * 16);
  private used = 0;

  constructor(scene: Scene, metre: number) {
    this.map = new RenderTargetTexture('lamps', { width: Math.round(MAP_W * metre), height: Math.round(MAP_D * metre) }, scene, { generateMipMaps: false, type: Constants.TEXTURETYPE_HALF_FLOAT, format: Constants.TEXTUREFORMAT_RGBA, generateDepthBuffer: false, samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE });
    this.map.wrapU = this.map.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
    this.map.clearColor = new Color4(0, 0, 0, 0);
    const m = (this.mesh = new Mesh('lampquads', scene));
    const idx: number[] = [];
    const uv = new Float32Array(MOST * 8);
    for (let i = 0; i < MOST; i++) {
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      uv.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
    }
    const d = new VertexData();
    d.positions = this.pos;
    d.colors = this.col;
    d.uvs = uv;
    d.indices = idx;
    d.applyToMesh(m, true);
    const mat = new ShaderMaterial('lampquads', scene, 'pdLamp', { attributes: ['position', 'color', 'uv'], uniforms: [], needAlphaBlending: true });
    // Alpha carries the height of the lamp and has to add up as well.
    mat.alphaMode = Constants.ALPHA_ONEONE_ONEONE;
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    m.material = mat;
    m.hasVertexAlpha = true;
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    // Only this picture shows the quads, never the camera.
    m.layerMask = 0;
    this.map.renderList = [m];
    this.map.activeCamera = scene.activeCamera;
    scene.customRenderTargets.push(this.map);
  }

  update(spots: readonly LampSpot[], glow: number): void {
    const n = Math.min(MOST, spots.length);
    const { pos, col } = this;
    for (let i = 0; i < n; i++) {
      const s = spots[i];
      const r = s.r ?? 11;
      const cx = ((s.x - MAP.x0) / MAP_W) * 2 - 1;
      const cz = ((s.z - MAP.z0) / MAP_D) * 2 - 1;
      const rx = (r / MAP_W) * 2;
      const rz = (r / MAP_D) * 2;
      const c = s.c ?? WARM;
      for (let k = 0; k < 4; k++) {
        const o = i * 12 + k * 3;
        pos[o] = cx + (k === 0 || k === 3 ? -rx : rx);
        pos[o + 1] = cz + (k < 2 ? -rz : rz);
        pos[o + 2] = s.y;
        col.set([c[0] * s.k * glow, c[1] * s.k * glow, c[2] * s.k * glow, r], i * 16 + k * 4);
      }
    }
    if (n < this.used) pos.fill(0, n * 12, this.used * 12);
    this.used = n;
    this.mesh.updateVerticesData('position', pos);
    this.mesh.updateVerticesData('color', col);
  }
}

/** What the air of this moment looks like; the sky fills it in and every material reads it. */
export class Air {
  readonly low = [1, 1, 1, 0];
  readonly mid = [1, 1, 1, 0];
  readonly top = [1, 1, 1, 0];
  /** Colour of sun or moon in the haze, and how much night there is. */
  readonly sun = [1, 1, 1, 0];
  /** Direction to it, and the time in seconds. */
  readonly dir = [0, 1, 0, 0];
  /** Haze at sea level, how fast it thins out with height, strength of the sun in it, how far dusk splits warm from cool. */
  readonly fog = [0.003, 0.03, 1, 0];
  lamps: LampField | null = null;
  /** The eye is under water. */
  wet = false;
}
export const AIR_UNIFORMS = ['airLow', 'airMid', 'airTop', 'airSun', 'airDir', 'airFog'] as const;
const KEYS = ['low', 'mid', 'top', 'sun', 'dir', 'fog'] as const;
const DECL = AIR_UNIFORMS.map((u) => `uniform vec4 ${u};`).join('');

/** Colour of the clear sky, and haze that ends exactly in it, so far things melt into the horizon. */
export const AIR = `
vec3 airSky(vec3 d){float y=max(d.y,0.);float side=.5+.5*dot(normalize(d.xz+1e-5),normalize(airDir.xz));
vec3 l=mix(airLow.rgb,mix(mix(airMid.rgb,airLow.rgb,.35),airLow.rgb*1.06,smoothstep(.1,.95,side)),airFog.w);
vec3 c=mix(l,airMid.rgb,1.-exp(-y*mix(8.,5.5,airFog.w*side)));return mix(c,airTop.rgb,smoothstep(.04,.85,y));}
vec3 airGlow(vec3 d){float s=max(dot(d,airDir.xyz),0.);return airSun.rgb*(pow(s,5.)*.12+pow(s,28.)*.2)*airFog.z;}
// Under water: lighter towards the surface, darker towards the deep.
vec3 airSea(vec3 d){return (airMid.rgb*.9+airTop.rgb*.7+airSun.rgb*.3+vec3(.01,.014,.02))*mix(vec3(.006,.06,.12),vec3(.045,.38,.42),smoothstep(-.7,1.,d.y));}
vec4 airHaze(vec3 w,vec3 eye){vec3 v=w-eye;float l=length(v);v/=max(l,1e-3);if(airTop.w>.5)return vec4(airSea(v),1.-exp(-l*.085));float t=v.y*airFog.y;float o=airFog.x*exp(-airFog.y*max(eye.y,0.));
o*=abs(t*l)<1e-3?l:(1.-exp(-t*l))/t;float f=1.-exp(-max(o,0.));vec3 h=normalize(vec3(v.x,max(v.y,.012),v.z));return vec4(airSky(h)+airGlow(h),f);}`;
/** Shade of the clouds that drift over land and sea, 0..1. */
const SHADE = `
float airCloud(vec2 p){p+=airDir.w*vec2(1.25,.55);float a=sin(p.x*.041+1.9*sin(p.y*.019+.7))+sin(p.y*.047+1.7*sin(p.x*.023+2.1));float b=sin(p.x*.13+p.y*.07)+sin(p.y*.15-p.x*.06+1.);
return smoothstep(.3,1.05,a*.6+b*.13+.08)*(1.-airSun.w)*smoothstep(.12,.4,airDir.y);}`;
export const AIR_ALL = DECL + AIR + SHADE;

const LAMP = `
uniform sampler2D lampMap;
float lampLum(vec2 u){vec3 c=texture2D(lampMap,u).rgb;return c.r+c.g+c.b;}
/** Light of the lanterns around a point with normal n; the slope of the picture tells where they hang. */
vec3 lampAt(vec3 w,vec3 n){vec2 s=vec2(${(1 / MAP_W).toFixed(8)},${(1 / MAP_D).toFixed(8)});vec2 u=(w.xz-vec2(${MAP.x0.toFixed(1)},${MAP.z0.toFixed(1)}))*s;vec4 m=texture2D(lampMap,u);float l=m.r+m.g+m.b;if(l<.003)return vec3(0.);
vec2 g=vec2(lampLum(u+vec2(s.x,0.))-lampLum(u-vec2(s.x,0.)),lampLum(u+vec2(0.,s.y))-lampLum(u-vec2(0.,s.y)))/(l*2.)*7.;float dy=m.a/l-w.y;vec3 d=normalize(vec3(g.x,clamp(dy,-6.,6.)+.02,g.y));
// Many lamps close together turn creamy instead of burning out.
vec3 c=m.rgb/(1.+l*.17);c=mix(c,vec3(dot(c,vec3(.42,.42,.16))),clamp(l*.035,0.,.4));return c*clamp(dot(n,d)*.62+.38,0.,1.)/(1.+dy*dy*.075);}`;

/** Haze and lantern light, added on top of whatever else a material does. */
class AirPlugin extends MaterialPluginBase {
  constructor(m: PBRMaterial, private readonly air: Air, private readonly lit: string) {
    super(m, 'Air', 300, { AIR: false });
    this._enable(true);
  }
  getClassName(): string {
    return 'AirPlugin';
  }
  prepareDefines(d: Record<string, unknown>): void {
    d.AIR = true;
  }
  getSamplers(s: string[]): void {
    s.push('lampMap');
  }
  hasTexture(t: BaseTexture): boolean {
    return t === this.air.lamps?.map;
  }
  getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return { ubo: AIR_UNIFORMS.map((name) => ({ name, size: 4, type: 'vec4' })), fragment: DECL };
  }
  bindForSubMesh(u: UniformBuffer): void {
    KEYS.forEach((k, i) => {
      const v = this.air[k];
      u.updateFloat4(AIR_UNIFORMS[i], v[0], v[1], v[2], v[3]);
    });
    if (this.air.lamps) u.setTexture('lampMap', this.air.lamps.map);
  }
  getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: AIR + SHADE + LAMP,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `float cloudy=1.-.5*airCloud(vPositionW.xz);finalDiffuse*=cloudy;
#ifdef SPECULARTERM
finalSpecularScaled*=cloudy;
#endif
finalEmissive+=surfaceAlbedo*lampAt(vPositionW,normalW)*${this.lit};`,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: 'vec4 az=airHaze(vPositionW,vEyePosition.xyz);finalColor.rgb=mix(finalColor.rgb,az.rgb,az.a);',
    };
  }
}
/** `lit` is GLSL for how much of the lantern light a point takes. */
export function breathe(m: PBRMaterial, air: Air, lit = '1.'): void {
  m.fogEnabled = false;
  new AirPlugin(m, air, lit);
}
/** Same values for the hand-written sky and sea shaders. */
export function bindAir(m: ShaderMaterial, air: Air): void {
  KEYS.forEach((k, i) => {
    const v = air[k];
    m.setVector4(AIR_UNIFORMS[i], { x: v[0], y: v[1], z: v[2], w: v[3] } as never);
  });
}
