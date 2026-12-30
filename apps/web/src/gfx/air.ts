import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { RawTexture3D } from '@babylonjs/core/Materials/Textures/rawTexture3D';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { MAP, MAP_D, MAP_W } from '@starlight/sim';
import { TOPS, type Tops } from './tops';
import { showSquares } from './quads';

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
const MOST = 512;

Effect.ShadersStore.pdLampVertexShader = 'precision highp float;attribute vec3 position;attribute vec4 color;attribute vec2 uv;varying vec2 q;varying vec4 k;varying float h;void main(){q=uv;k=color;h=position.z;gl_Position=vec4(position.xy,0.,1.);}';
Effect.ShadersStore.pdLampFragmentShader = 'precision highp float;varying vec2 q;varying vec4 k;varying float h;void main(){float d=length(q);float w=max(0.,1.-d*d);float r=d*k.w;float f=w*w/(1.+r*r*.16);vec3 c=k.rgb*f;gl_FragColor=vec4(c,(c.r+c.g+c.b)*h);}';

/** One triangle over a whole picture that is worked out anew before every frame. */
function sheet(scene: Scene, name: string, shader: string, map: RenderTargetTexture, options: { uniforms?: string[]; samplers?: string[] }): ShaderMaterial {
  const m = new Mesh(name, scene);
  const d = new VertexData();
  d.positions = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
  d.indices = [0, 1, 2];
  d.applyToMesh(m);
  const mat = new ShaderMaterial(name, scene, { vertex: 'pdSheet', fragment: shader }, { attributes: ['position'], uniforms: [], ...options });
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  m.material = mat;
  m.isPickable = false;
  m.alwaysSelectAsActiveMesh = true;
  m.layerMask = 0;
  map.renderList = [m];
  map.activeCamera = scene.activeCamera;
  scene.customRenderTargets.push(map);
  return mat;
}
Effect.ShadersStore.pdSheetVertexShader = 'precision highp float;attribute vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}';
Effect.ShadersStore.pdSlopeFragmentShader = `precision highp float;uniform sampler2D lampMap;uniform float by;
float at(ivec2 p){vec3 c=texelFetch(lampMap,clamp(p,ivec2(0),textureSize(lampMap,0)-1),0).rgb;return c.r+c.g+c.b;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int k=int(by);gl_FragColor=vec4(at(p+ivec2(k,0))-at(p-ivec2(k,0)),at(p+ivec2(0,k))-at(p-ivec2(0,k)),0.,1.);}`;

/** Light of every lantern on the ground, drawn into one picture of the whole map: hundreds of lamps cost the same as one. */
export class LampField {
  readonly map: RenderTargetTexture;
  /** How much brighter it is a metre further east than a metre further west, and likewise south and north: worked out once for each spot of the ground, not four more looks for each pixel. */
  readonly slope: RenderTargetTexture;
  private readonly mesh: Mesh;
  private readonly pos = new Float32Array(MOST * 12);
  private readonly col = new Float32Array(MOST * 16);
  private readonly lists = [['position', this.pos, 3], ['color', this.col, 4]] as const;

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
    this.slope = new RenderTargetTexture('lampslope', this.map.getSize(), scene, { generateMipMaps: false, type: Constants.TEXTURETYPE_HALF_FLOAT, format: Constants.TEXTUREFORMAT_RG, generateDepthBuffer: false, samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE });
    this.slope.wrapU = this.slope.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
    const steep = sheet(scene, 'lampslope', 'pdSlope', this.slope, { uniforms: ['by'], samplers: ['lampMap'] });
    steep.setTexture('lampMap', this.map);
    steep.setFloat('by', metre);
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
        const u = i * 16 + k * 4;
        col[u] = c[0] * s.k * glow;
        col[u + 1] = c[1] * s.k * glow;
        col[u + 2] = c[2] * s.k * glow;
        col[u + 3] = r;
      }
    }
    showSquares(this.mesh, n, this.lists);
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
  /** Shares of spring, summer, autumn and winter. */
  readonly year = [1, 0, 0, 0];
  /** Wet ground, lying snow, storm wind, and rain falling around the eye. */
  readonly wear = [0, 0, 0, 0];
  /** Cloud cover beyond a fair day, burning clouds of dusk, lightning, rainbow. */
  readonly mood = [0, 0, 0, 0];
  lamps: LampField | null = null;
  haze: HazeMap | null = null;
  grain: RawTexture3D | null = null;
  tops: Tops | null = null;
  /** The eye is under water. */
  wet = false;
}
export const AIR_UNIFORMS = ['airLow', 'airMid', 'airTop', 'airSun', 'airDir', 'airFog', 'airYear', 'airWet', 'airMood'] as const;
const KEYS = ['low', 'mid', 'top', 'sun', 'dir', 'fog', 'year', 'wear', 'mood'] as const;
const DECL = AIR_UNIFORMS.map((u) => `uniform vec4 ${u};`).join('');

/** Colour of the clear sky, and haze that ends exactly in it, so far things melt into the horizon. */
export const AIR = `
vec3 airSky(vec3 d){float y=max(d.y,0.);float side=.5+.5*dot(normalize(d.xz+1e-5),normalize(airDir.xz));
vec3 l=mix(airLow.rgb,mix(mix(airMid.rgb,airLow.rgb,.35),airLow.rgb*1.06,smoothstep(.1,.95,side)),airFog.w);
vec3 c=mix(l,airMid.rgb,1.-exp(-y*mix(8.,5.5,airFog.w*side)));return mix(c,airTop.rgb,smoothstep(.04,.85,y));}
vec3 airGlow(vec3 d){float s=max(dot(d,airDir.xyz),0.);return airSun.rgb*(pow(s,5.)*.12+pow(s,28.)*.2)*airFog.z*(1.-.92*airMood.x)+vec3(.5,.56,.72)*airMood.z*.35;}
// Under water: lighter towards the surface, darker towards the deep.
vec3 airSea(vec3 d){return (airMid.rgb*.9+airTop.rgb*.7+airSun.rgb*.3+vec3(.01,.014,.02))*mix(vec3(.008,.095,.165),vec3(.06,.47,.50),smoothstep(-.7,1.,d.y));}
// Light that falls in through the waves: where it is on its way down, seen from above.
float airBeam(vec2 s){float t=airDir.w;return pow(clamp(.5+.5*sin(s.x*.8+1.6*sin(s.y*.55+t*.23)+t*.17)*sin(s.y*.95+1.4*sin(s.x*.47-t*.19)),0.,1.),4.);}
vec4 airDeep(vec3 v,vec3 eye,float l){float f=1.-exp(-l*.062);vec2 sl=airDir.xz/max(airDir.y,.35);float b=0.;float far=min(l,22.);
for(int i=0;i<5;i++){vec3 q=eye+v*far*(float(i)+.5)*.2;b+=airBeam(q.xz-sl*q.y)*exp(min(q.y,0.)*.1);}
return vec4(airSea(v)*(1.-.12*airSun.w)+airSun.rgb*vec3(.16,.34,.30)*b*.42*(1.-exp(-far*.16))*(1.-.85*airSun.w)*(1.-.8*airMood.x)*smoothstep(-.9,.5,v.y),f);}
vec4 airHaze(vec3 w,vec3 eye){vec3 v=w-eye;float l=length(v);v/=max(l,1e-3);if(airTop.w>.5)return airDeep(v,eye,l);float t=v.y*airFog.y;float o=airFog.x*exp(-airFog.y*max(eye.y,0.));
o*=abs(t*l)<1e-3?l:(1.-exp(-t*l))/t;float f=1.-exp(-max(o,0.));vec3 h=normalize(vec3(v.x,max(v.y,.012),v.z));return vec4(airSky(h)+airGlow(h),f);}
// Only the sun itself may be brighter than where bloom sets in: any other bright patch would get a glaring edge. Under a closed cover there is no such patch,
// and the sky has to be as bright as the haze before it, or a snow storm shows a dark band along the horizon.
vec3 airTame(vec3 c){float l=dot(c,vec3(.2126,.7152,.0722));float k=max(0.,l-.5);return c*(l>.5?mix((.5+.14*(1.-exp(-k/.3)))/l,min(1.,.8/l),smoothstep(.3,.9,airMood.x)):1.);}
// The open sea far out, seen in the direction d that looks down on it. The water ends 850 m from the eye and the sky goes on with this, so whoever flies high sees no edge.
vec3 airFar(vec3 d,vec3 eye){float up=max(-d.y,1e-4);vec4 hz=airHaze(eye+d*min(max(eye.y,.5)/up,6000.),eye);float fr=.02+.7*pow(1.-up,5.);
vec3 light=airMid.rgb*.9+airTop.rgb*.7+vec3(.012,.016,.02)+airSun.rgb*.55*(1.-airSun.w)*(1.-.8*airMood.x);vec3 c=mix(vec3(.006,.075,.155)*light,airSky(normalize(vec3(d.x,up,d.z))),fr);
return mix(c,airTame(hz.rgb),max(hz.a,1.-smoothstep(.004,.17,up)));}`;
/** Shade of the clouds that drift over land and sea, 0..1. */
const SHADE = `
float airCloud(vec2 p){p+=airDir.w*vec2(1.25,.55);float a=sin(p.x*.041+1.9*sin(p.y*.019+.7))+sin(p.y*.047+1.7*sin(p.x*.023+2.1));float b=sin(p.x*.13+p.y*.07)+sin(p.y*.15-p.x*.06+1.);
return smoothstep(.3,1.05,a*.6+b*.13+.08)*(1.-airSun.w)*smoothstep(.12,.4,airDir.y)*(1.-smoothstep(.1,.5,airMood.x));}`;
export const AIR_ALL = DECL + AIR + SHADE;

/** The bright net that waves throw on whatever lies below them, about 0..1.5. */
const NET = `
float airNet(vec2 p){vec2 q=mod(p*.62,6.28318)-250.;vec2 i=q;float c=1.;float t=airDir.w*.6+23.;
for(int n=0;n<4;n++){float s=t*(1.-3.5/float(n+1));i=q+vec2(cos(s-i.x)+sin(s+i.y),sin(s-i.y)+cos(s+i.x));c+=1./length(vec2(q.x/(sin(i.x+s)/.005),q.y/(cos(i.y+s)/.005)));}
c=1.17-pow(c*.25,1.4);return min(1.6,pow(abs(c),8.));}`;
const LAMP = `
uniform sampler2D lampMap;uniform sampler2D lampSlope;
/** Light of the lanterns around a point with normal n; the slope of the picture tells where they hang. */
vec3 lampAt(vec3 w,vec3 n){vec2 s=vec2(${(1 / MAP_W).toFixed(8)},${(1 / MAP_D).toFixed(8)});vec2 u=(w.xz-vec2(${MAP.x0.toFixed(1)},${MAP.z0.toFixed(1)}))*s;vec4 m=texture2D(lampMap,u);float l=m.r+m.g+m.b;if(l<.003)return vec3(0.);
vec2 g=textureLod(lampSlope,u,0.).rg/(l*2.)*7.;float dy=m.a/l-w.y;vec3 d=normalize(vec3(g.x,clamp(dy,-6.,6.)+.02,g.y));
// Many lamps close together turn creamy instead of burning out.
vec3 c=m.rgb/(1.+l*.17);c=mix(c,vec3(dot(c,vec3(.42,.42,.16))),clamp(l*.035,0.,.4));
// What hangs over the water hardly gets down to the bed of the sea; between that and a lamp under water it changes little by little.
if(w.y<0.)c*=mix(1.,exp(w.y*.9),smoothstep(-1.2,.6,m.a/l));return c*clamp(dot(n,d)*.62+.38,0.,1.)/(1.+dy*dy*.075);}`;

/** Corners of the picture of the haze lie in the middle of its outermost pixels. */
const VAULT = 128;
/** The colour of the haze by the way one looks, all above the horizon folded into a square: what is far away needs it at every pixel, and it changes with the hour only. */
export class HazeMap {
  readonly map: RenderTargetTexture;
  constructor(scene: Scene, air: Air) {
    this.map = new RenderTargetTexture('haze', VAULT, scene, { generateMipMaps: false, type: Constants.TEXTURETYPE_HALF_FLOAT, format: Constants.TEXTUREFORMAT_RGBA, generateDepthBuffer: false, samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE });
    this.map.wrapU = this.map.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
    const mat = sheet(scene, 'haze', 'pdHaze', this.map, { uniforms: [...AIR_UNIFORMS] });
    this.map.onBeforeRenderObservable.add(() => bindAir(mat, air));
  }
}
Effect.ShadersStore.pdHazeFragmentShader = `precision highp float;${DECL}${AIR}
void main(){vec2 t=(gl_FragCoord.xy-.5)/${VAULT - 1}.*2.-1.;vec2 p=vec2(t.x+t.y,t.x-t.y)*.5;vec3 h=normalize(vec3(p.x,max(1.-abs(p.x)-abs(p.y),0.),p.y));gl_FragColor=vec4(airSky(h)+airGlow(h),1.);}`;
/** The same as `airHaze`, with its colour looked up. */
const HAZED = `
#ifdef HAZEMAP
uniform sampler2D hazeMap;
vec4 airHazed(vec3 w,vec3 eye){if(airTop.w>.5)return airHaze(w,eye);vec3 v=w-eye;float l=length(v);v/=max(l,1e-3);float t=v.y*airFog.y;float o=airFog.x*exp(-airFog.y*max(eye.y,0.));o*=abs(t*l)<1e-3?l:(1.-exp(-t*l))/t;
v.y=max(v.y,.012);vec2 p=v.xz/(abs(v.x)+v.y+abs(v.z));return vec4(textureLod(hazeMap,vec2(p.x+p.y,p.x-p.y)*${((VAULT - 1) / VAULT / 2).toFixed(6)}+.5,0.).rgb,1.-exp(-max(o,0.)));}
#else
#define airHazed airHaze
#endif
`;

/** Pixels along each side of the block of noise. */
const GRAINS = 64;
/** Cloudy noise without a grid to see: random numbers in a block that repeats, and the card blends between eight of them in one step. */
export function grainBlock(scene: Scene): RawTexture3D {
  const data = new Uint8Array(GRAINS ** 3);
  let n = 1;
  for (let i = 0; i < data.length; i++) {
    n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x9e3779b9;
    data[i] = (n ^ (n >>> 13)) >>> 24;
  }
  const t = new RawTexture3D(data, GRAINS, GRAINS, GRAINS, Constants.TEXTUREFORMAT_R, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = t.wrapR = Constants.TEXTURE_WRAP_ADDRESSMODE;
  return t;
}

/** What the weather leaves on a surface: `xS` snow, `xW` water. Things on the frozen island are always snowed in. */
const WEATHER = `
uniform highp sampler3D grainMap;
float xS=0.;float xW=0.;vec2 xB=vec2(0.);vec3 xL=vec3(1.);
float airIce(vec2 p){return smoothstep(66.,44.,length(p-vec2(-104.,-96.)));}
float airHot(vec2 p){return smoothstep(64.,42.,length(p-vec2(130.,-74.)));}
float airGrain(vec3 p){vec3 f=fract(p);return textureLod(grainMap,(p-f+f*f*(3.-2.*f)+.5)/${GRAINS}.,0.).r;}
// The same with its slope: x and z of it, then the height.
vec3 airHeap(vec3 p){vec3 i=floor(p);vec3 f=fract(p);vec3 u=f*f*(3.-2.*f);vec4 a=fract(sin(vec4(0.,57.,113.,170.)+dot(i,vec3(1.,57.,113.)))*43758.5453);vec4 d=fract(sin(vec4(1.,58.,114.,171.)+dot(i,vec3(1.,57.,113.)))*43758.5453)-a;
vec4 m=a+d*u.x;vec2 lo=mix(vec2(m.x,d.x),vec2(m.y,d.y),u.y);vec2 hi=mix(vec2(m.z,d.z),vec2(m.w,d.w),u.y);vec2 r=mix(lo,hi,u.z);return vec3(vec2(r.y,hi.x-lo.x)*6.*f.xz*(1.-f.xz),r.x);}`;
/**
 * `bare` is 1 for what moves and shakes snow off, 3 for sparks and other light things that weather does not touch.
 * Leaves and the cloth of a parasol take their light from above on both sides; `xg` is where a side really looks, and none falls on the lower one.
 */
const settle = (bare: string): string => `
{vec3 xg=cross(dFdx(vPositionW),dFdy(vPositionW));xg*=sign(dot(xg,vEyePosition.xyz-vPositionW))/max(length(xg),1e-9);float cv=max(airWet.y,airIce(vPositionW.xz)*.85)*(1.-airHot(vPositionW.xz));float bare=${bare};if(bare<2.5&&cv+airWet.x>.004){vec3 xn=normalize(vNormalW);float op=airOpen(vPositionW);
if(cv>.004&&(bare<.5||bare>1.5)&&xn.y>.2){vec3 q=airHeap(vPositionW*3.3);float g=q.z*.65+airGrain(vPositionW*9.)*.35;xS=smoothstep(0.,.14,xn.y-mix(1.16,.44,cv*op)+(g-.5)*.34)*smoothstep(-.3,.0,xg.y);surfaceAlbedo=mix(surfaceAlbedo,mix(mix(vec3(.95,.915,.865),vec3(.94,.905,.86),airMood.x),vec3(.86,.885,.93),airSun.w),xS);
// It lies in soft heaps, blue where they are low, and rounds off towards its edge.
if(xS>.02){vec2 k=q.xy*.35;float px=length(fwidth(vPositionW));float fine=1.-smoothstep(.05,.2,px);xB=k*1.15*xS*fine;float low=g;
if(px<.016)low+=(airGrain(vec3(vPositionW.x*.8+vPositionW.z*.6,vPositionW.y,vPositionW.z*.8-vPositionW.x*.6)*27.+q.z*3.)-.5)*.2*(1.-smoothstep(.004,.016,px));
xL=mix(vec3(.67,.77,.915),vec3(.97,.965,.955),smoothstep(.2,.62,low))*(1.+clamp(dot(k,-airDir.xz)*1.3,-.16,.04));xL=mix(vec3(1.),xL*mix(vec3(1.),vec3(.7,.81,.95),xS*(1.-xS)*2.6),xS*fine);}}
xW=airWet.x*op*(1.-xS)*(.55+.45*xn.y)*(1.-.7*airHot(vPositionW.xz));surfaceAlbedo*=1.-.36*xW;}}`;

export interface Skin {
  /** GLSL for how much of the lantern light a point takes. */
  lit?: string;
  /** GLSL that says what kind of thing a point belongs to; left out where the material sees to rain and snow itself. */
  bare?: string;
}
/** Haze, lantern light, rain and snow, added on top of whatever else a material does. */
class AirPlugin extends MaterialPluginBase {
  constructor(m: PBRMaterial, private readonly air: Air, private readonly skin: Skin) {
    super(m, 'Air', 300, { AIR: false, HAZEMAP: false });
    this._enable(true);
  }
  getClassName(): string {
    return 'AirPlugin';
  }
  prepareDefines(d: Record<string, unknown>): void {
    d.AIR = true;
    d.HAZEMAP = !!this.air.haze;
  }
  getSamplers(s: string[]): void {
    s.push('lampMap', 'lampSlope', 'topMap', 'hazeMap', 'grainMap');
  }
  hasTexture(t: BaseTexture): boolean {
    return t === this.air.lamps?.map || t === this.air.lamps?.slope || t === this.air.tops?.map || t === this.air.haze?.map || t === this.air.grain;
  }
  getUniforms(): { ubo: { name: string; size: number; type: string }[]; vertex: string; fragment: string } {
    return { ubo: AIR_UNIFORMS.map((name) => ({ name, size: 4, type: 'vec4' })), vertex: DECL, fragment: DECL };
  }
  bindForSubMesh(u: UniformBuffer): void {
    KEYS.forEach((k, i) => {
      const v = this.air[k];
      u.updateFloat4(AIR_UNIFORMS[i], v[0], v[1], v[2], v[3]);
    });
    if (this.air.lamps) {
      u.setTexture('lampMap', this.air.lamps.map);
      u.setTexture('lampSlope', this.air.lamps.slope);
    }
    if (this.air.haze) u.setTexture('hazeMap', this.air.haze.map);
    if (this.air.tops) u.setTexture('topMap', this.air.tops.map);
    if (this.air.grain) u.setTexture('grainMap', this.air.grain);
  }
  getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') return null;
    // Babylon asks once before the constructor has run.
    const { lit = '1.', bare = '' } = this.skin ?? {};
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: AIR + SHADE + NET + LAMP + TOPS + WEATHER + HAZED,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: bare && settle(bare),
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: 'if(xS>.02)normalW=normalize(normalW-vec3(xB.x,0.,xB.y));',
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: 'metallicRoughness.g=mix(mix(metallicRoughness.g,min(metallicRoughness.g,.2),xW*.72),.7,xS);',
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `float cloudy=1.-.5*airCloud(vPositionW.xz);finalDiffuse*=cloudy;
#ifdef SPECULARTERM
finalSpecularScaled*=cloudy;
#endif
if(vPositionW.y<0.){float sd=-vPositionW.y;float net=airNet(vPositionW.xz+airDir.xz/max(airDir.y,.35)*sd)*smoothstep(0.,.7,sd)*exp(-sd*.1)*smoothstep(38.,10.,length(vPositionW-vEyePosition.xyz));finalDiffuse*=.85+4.2*net*clamp(normalW.y*1.1-.08,0.,1.);
// The deep takes red first.
if(airTop.w>.5){vec3 ab=exp(-sd*vec3(.055,.016,.008));finalDiffuse*=ab*1.45;finalIrradiance*=ab*1.5;}
// So it does for whoever looks down into it.
else{vec3 ab=exp(-sd*vec3(.11,.02,.018));finalDiffuse*=ab*1.65;finalIrradiance*=ab*1.65;}}
// Snow and sand that face the sun would leave the picture as one white patch, with a glare around it: they come close to white and keep their folds.
{float lu=dot(finalDiffuse+finalIrradiance,vec3(.2126,.7152,.0722));if(lu>.5){float to=(.5+.31*(1.-exp((.5-lu)/.42)))/lu;finalDiffuse*=to;finalIrradiance*=to;}}
finalDiffuse*=xL;finalIrradiance*=xL;
finalEmissive+=surfaceAlbedo*lampAt(vPositionW,normalW)*${lit};`,
      // How much of the mist lies before a thing also tells how much of its creases can be seen, see crease.ts.
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `vec4 az=airHazed(vPositionW,vEyePosition.xyz);finalColor.rgb=mix(finalColor.rgb,az.rgb,az.a);
#ifndef ALPHABLEND
finalColor.a+=az.a;
#endif
`,
    };
  }
}
export function breathe(m: PBRMaterial, air: Air, skin: Skin = {}): void {
  // Nothing here has a rough diffuse light of its own, and without one the long way to work it out ends at the same value.
  m.brdf.baseDiffuseModel = Constants.MATERIAL_DIFFUSE_MODEL_LAMBERT;
  m.fogEnabled = false;
  new AirPlugin(m, air, skin);
}
/** Same values for the hand-written sky and sea shaders. */
export function bindAir(m: ShaderMaterial, air: Air): void {
  KEYS.forEach((k, i) => {
    const v = air[k];
    m.setVector4(AIR_UNIFORMS[i], { x: v[0], y: v[1], z: v[2], w: v[3] } as never);
  });
}
