import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { MAP, MAP_D, MAP_W } from '@starlight/sim';
import { AIR_ALL, AIR_UNIFORMS, bindAir, type Air } from './air';
import { TOPS } from './tops';
import type { Weather } from './weather';

/** Side and height of the block of air around the eye that drops and flakes live in, metres. */
const RAIN = [22, 15] as const;
const SNOW = [30, 14] as const;
const LAMPS = `uniform sampler2D lampMap;vec3 lampNear(vec3 w){vec4 m=textureLod(lampMap,(w.xz-vec2(${MAP.x0.toFixed(1)},${MAP.z0.toFixed(1)}))/vec2(${MAP_W.toFixed(1)},${MAP_D.toFixed(1)}),0.);float l=m.r+m.g+m.b;if(l<.01)return vec3(0.);float dy=m.a/l-w.y;return m.rgb/(1.+l*.2)/(1.+dy*dy*.09);}`;
const HEAD = `precision highp float;precision highp int;attribute vec3 position;attribute vec4 seed;uniform mat4 viewProjection;uniform vec3 eye;uniform vec4 run;uniform vec4 drift;uniform vec4 look;varying vec2 q;varying vec4 k;`;
/** Height of the ground or roof under a point. */
const TOP = `float topAt(vec2 p){ivec2 i=ivec2(floor((p-vec2(${MAP.x0.toFixed(1)},${MAP.z0.toFixed(1)}))*4.));if(i.x<0||i.y<0||i.x>=${MAP_W * 4}||i.y>=${MAP_D * 4})return 0.;return texelFetch(topMap,i,0).r;}`;

// One quad per drop, stretched along its way. `run` is how far all have moved, wrapped to the block; `drift` their velocity; `look` size of the block, share in use, width.
Effect.ShadersStore.pdDropVertexShader = `${HEAD}${AIR_ALL}${TOPS}${LAMPS}${TOP}
void main(){vec3 S=vec3(look.x,look.y,look.x);vec3 p=seed.xyz*S+run.xyz;p=mod(p-eye+S*.5,S)-S*.5;p.y+=S.y*.16;float r=length(p.xz);vec3 v=normalize(drift.xyz);float size=.75+.5*seed.w;
#ifdef SNOWY
float t=airDir.w;p.xz+=vec2(sin(t*(1.1+seed.w)+seed.x*40.),cos(t*(.9+seed.x)+seed.w*40.))*.28*(1.-.6*airWet.z);
#endif
vec3 w=eye+p;float d=length(p);float px=d*run.w;
float wide=look.w*size;float real=max(wide,px*.6);float len=drift.w*size;
#ifdef SNOWY
len=max(len,real*2.);
#endif
vec3 side=normalize(cross(v,p));vec3 at=w+side*position.x*real-v*len*(position.y-.5);
float on=step(position.z,look.z)*step(topAt(w.xz)+.02,w.y)*smoothstep(look.x*.5,look.x*.34,r)*smoothstep(.8,2.4,d);
q=position.xy;gl_Position=on>.001?viewProjection*vec4(at,1.):vec4(2.,2.,2.,1.);
vec3 light=airMid.rgb*.7+airLow.rgb*.45+airTop.rgb*.25+airSun.rgb*.12*(1.-airMood.x)+vec3(.02,.025,.035)+lampNear(w)*.55+vec3(.8,.85,1.)*airMood.z;

#ifdef SNOWY
// Against a bright sky flakes are dark, against the ground they are white.
light*=mix(1.12,.62,smoothstep(-.05,.35,p.y/d)*(1.-airSun.w));
#endif
k=vec4(light,on*min(1.,wide/real*1.3));}`;
Effect.ShadersStore.pdDropFragmentShader = `precision highp float;varying vec2 q;varying vec4 k;uniform vec4 look;
void main(){
#ifdef SNOWY
vec2 c=vec2(q.x,q.y*2.-1.);float a=smoothstep(1.,.25,dot(c,c))*.92;gl_FragColor=vec4(k.rgb*vec3(1.05,1.08,1.12)+.02,a*k.a);
#else
float a=(1.-abs(q.x))*smoothstep(0.,.25,q.y)*smoothstep(1.,.55,q.y);gl_FragColor=vec4(k.rgb*1.15+.02,a*k.a*.42);
#endif
}`;
// Where drops land: a ring that widens on the ground, on roofs or on the water, each time in another place.
Effect.ShadersStore.pdSplashVertexShader = `${HEAD}${AIR_ALL}${TOPS}${LAMPS}${TOP}
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){float t=airDir.w*2.1+seed.w*17.;float n=floor(t);float u=t-n;vec2 a=vec2(h1(seed.xy+n*.013),h1(seed.zw+n*.017));float S=look.x;vec2 p=mod(a*S-eye.xz+S*.5,S)-S*.5+eye.xz;float y=topAt(p);
float sea=step(y,.001);y+=mix(.025,.03,sea);vec3 w=vec3(p.x,y,p.y);float d=distance(w,eye);float r=mix(.012,mix(.06,.24,sea),sqrt(u))*(.7+.6*seed.x);
// Half of them stand up: the little crown that a drop throws.
float up=step(.55,seed.z)*(1.-sea);vec3 s=normalize(cross(vec3(0.,1.,0.),eye-w));vec3 at=up>.5?w+s*position.x*.016*(1.-.5*position.y)+vec3(0.,position.y*.085*sin(min(1.,u*1.6)*3.14),0.):w+vec3(position.x,0.,position.y*2.-1.)*r;
float on=step(position.z,look.z)*smoothstep(S*.5,S*.3,length(p-eye.xz))*step(y,eye.y+9.);q=vec2(position.x,position.y*2.-1.);gl_Position=on>.001?viewProjection*vec4(at,1.):vec4(2.,2.,2.,1.);
vec3 light=airMid.rgb*.75+airLow.rgb*.5+airTop.rgb*.2+vec3(.02,.025,.035)+lampNear(w+vec3(0.,.4,0.))*.6;k=vec4(light,on*(1.-u)*(up>.5?-.4:.5)*min(1.,6./d));}`;
Effect.ShadersStore.pdSplashFragmentShader = `precision highp float;varying vec2 q;varying vec4 k;void main(){float r=length(q);float a=k.a<0.?smoothstep(1.,.2,abs(q.x)*(1.2+q.y))*smoothstep(1.,.3,abs(q.y)):smoothstep(.62,.84,r)*smoothstep(1.,.88,r);gl_FragColor=vec4(k.rgb*1.1,a*abs(k.a));}`;

/** A cloud of loose quads with four random numbers each, moved by their shader alone. */
class Loose {
  readonly mesh: Mesh;
  readonly mat: ShaderMaterial;
  constructor(scene: Scene, private readonly air: Air, name: string, shader: string, n: number, defines: string[], order: number) {
    const m = (this.mesh = new Mesh(name, scene));
    const pos = new Float32Array(n * 12);
    const seed = new Float32Array(n * 16);
    const idx = new Uint32Array(n * 6);
    let s = 99;
    const r = (): number => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < n; i++) {
      const v = [r(), r(), r(), r()];
      for (let c = 0; c < 4; c++) {
        pos.set([c === 0 || c === 3 ? -1 : 1, c < 2 ? 0 : 1, (i + 0.5) / n], i * 12 + c * 3);
        seed.set(v, i * 16 + c * 4);
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    m.setVerticesData(VertexBuffer.PositionKind, pos);
    m.setVerticesBuffer(new VertexBuffer(scene.getEngine(), seed, 'seed', false, false, 4));
    m.setIndices(idx);
    this.mat = new ShaderMaterial(name, scene, shader, { attributes: ['position', 'seed'], uniforms: ['viewProjection', 'eye', 'run', 'drift', 'look', ...AIR_UNIFORMS], samplers: ['topMap', 'lampMap'], needAlphaBlending: true, defines });
    this.mat.alphaMode = Constants.ALPHA_COMBINE;
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    m.material = this.mat;
    m.hasVertexAlpha = true;
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    m.alphaIndex = order;
    m.setEnabled(false);
  }
  /** `share` of the quads that are in use, 0 hides all. */
  draw(eye: Vector3, share: number, o: { run?: readonly number[]; drift?: readonly number[]; size: number; tall?: number; wide?: number; pixel?: number }): void {
    const on = share > 0.004 && !this.air.wet && !!this.air.tops && !!this.air.lamps;
    this.mesh.setEnabled(on);
    if (!on) return;
    const { mat } = this;
    const v = (name: string, a: readonly number[]): void => void mat.setVector4(name, { x: a[0], y: a[1], z: a[2], w: a[3] } as never);
    mat.setVector3('eye', eye);
    v('run', [...(o.run ?? [0, 0, 0]), o.pixel ?? 0]);
    v('drift', o.drift ?? [0, -1, 0, 0]);
    v('look', [o.size, o.tall ?? 0, share, o.wide ?? 0]);
    mat.setTexture('topMap', this.air.tops!.map);
    mat.setTexture('lampMap', this.air.lamps!.map);
    bindAir(mat, this.air);
  }
}

/** Rain and snow around the eye. Nothing falls through a roof: every drop looks up what lies below it. */
export class Fall {
  private readonly rain: Loose;
  private readonly snow: Loose;
  private readonly splash: Loose;
  private readonly gone = { rain: [0, 0, 0], snow: [0, 0, 0] };

  constructor(scene: Scene, air: Air, density: number) {
    this.rain = new Loose(scene, air, 'rain', 'pdDrop', Math.round(5200 * density), [], 12);
    this.snow = new Loose(scene, air, 'snow', 'pdDrop', Math.round(15000 * density), ['#define SNOWY'], 12);
    this.splash = new Loose(scene, air, 'splash', 'pdSplash', Math.round(1500 * density), [], 11);
  }

  /** `pixel` is the size of one pixel a metre away. */
  update(eye: Vector3, w: Weather, wind: { x: number; z: number }, dt: number, pixel: number): void {
    const go = (at: number[], v: readonly number[], [side, tall]: readonly [number, number]): void => {
      for (let i = 0; i < 3; i++) at[i] = (at[i] + v[i] * dt) % (i === 1 ? tall : side);
    };
    const wet = [wind.x * 0.7, -11.5, wind.z * 0.7, 0.42];
    go(this.gone.rain, wet, RAIN);
    this.rain.draw(eye, Math.min(1, w.rain * 1.05), { run: this.gone.rain, drift: wet, size: RAIN[0], tall: RAIN[1], wide: 0.0055, pixel });
    this.splash.draw(eye, Math.min(1, w.rain * 1.1), { size: 24 });
    // Flakes ride the wind; in a blizzard they come nearly flat and blur into streaks.
    const blow = 0.5 + 1.15 * w.gale;
    const cold = [wind.x * blow + 0.3, -1.05 - 1.5 * w.gale, wind.z * blow + 0.15, 0.02 + 0.13 * w.gale];
    go(this.gone.snow, cold, SNOW);
    this.snow.draw(eye, Math.min(1, w.snow * (0.55 + 0.5 * w.gale)), { run: this.gone.snow, drift: cold, size: SNOW[0], tall: SNOW[1], wide: 0.018, pixel });
  }
}
