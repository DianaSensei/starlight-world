import { Constants } from '@babylonjs/core/Engines/constants';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { CubeMapToSphericalPolynomialTools } from '@babylonjs/core/Misc/HighDynamicRange/cubemapToSphericalPolynomial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import type { Scene } from '@babylonjs/core/scene';
import { AIR_ALL, AIR_UNIFORMS, bindAir, type Air } from './air';
import { LAYER, type Surfaces } from './bake';

type RGB = [number, number, number];
interface Look {
  h: number;
  top: RGB;
  mid: RGB;
  low: RGB;
  sun: RGB;
  power: number;
  sky: number;
  glow: number;
  /** Haze per metre at sea level. */
  fog: number;
  /** How far the horizon splits into a warm side and a cool side. */
  split: number;
}
const NIGHT: Omit<Look, 'h'> = { top: [0.007, 0.016, 0.055], mid: [0.02, 0.045, 0.125], low: [0.055, 0.095, 0.19], sun: [0.52, 0.68, 1], power: 0.95, sky: 0.7, glow: 1.35, fog: 0.0017, split: 0.15 };
/** Colours of the day, linear light. */
const LOOKS: Look[] = [
  { h: 0, ...NIGHT },
  { h: 4.5, ...NIGHT, low: [0.1, 0.11, 0.2], split: 0.6 },
  { h: 5.9, top: [0.06, 0.15, 0.4], mid: [0.3, 0.36, 0.56], low: [1.0, 0.6, 0.38], sun: [1, 0.6, 0.36], power: 1.8, sky: 0.8, glow: 0.8, fog: 0.0019, split: 1 },
  { h: 8, top: [0.06, 0.24, 0.66], mid: [0.24, 0.52, 0.86], low: [0.74, 0.8, 0.8], sun: [1, 0.89, 0.72], power: 3.35, sky: 0.7, glow: 0.4, fog: 0.001, split: 0.35 },
  { h: 12.5, top: [0.045, 0.21, 0.64], mid: [0.19, 0.49, 0.9], low: [0.58, 0.8, 0.94], sun: [1, 0.955, 0.87], power: 3.7, sky: 0.7, glow: 0.3, fog: 0.0008, split: 0.1 },
  { h: 15.4, top: [0.045, 0.2, 0.62], mid: [0.21, 0.49, 0.88], low: [0.66, 0.8, 0.86], sun: [1, 0.92, 0.78], power: 3.6, sky: 0.7, glow: 0.35, fog: 0.0009, split: 0.25 },
  // Golden light only sets in for the last two hours, or half the day would look like evening.
  { h: 16.7, top: [0.052, 0.18, 0.54], mid: [0.26, 0.46, 0.78], low: [0.95, 0.78, 0.55], sun: [1, 0.86, 0.61], power: 3.25, sky: 0.72, glow: 0.5, fog: 0.0012, split: 0.75 },
  { h: 17.7, top: [0.045, 0.125, 0.38], mid: [0.24, 0.37, 0.56], low: [1.2, 0.62, 0.26], sun: [1, 0.6, 0.32], power: 2.7, sky: 0.8, glow: 0.95, fog: 0.0017, split: 1 },
  { h: 18.7, top: [0.016, 0.04, 0.14], mid: [0.06, 0.125, 0.26], low: [0.5, 0.3, 0.2], sun: [0.52, 0.66, 1], power: 0.85, sky: 0.74, glow: 1.25, fog: 0.0018, split: 1 },
  { h: 20.3, ...NIGHT },
  { h: 24, ...NIGHT },
];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function lookAt(h: number): Look {
  let i = 0;
  while (i < LOOKS.length - 2 && LOOKS[i + 1].h <= h) i++;
  const a = LOOKS[i];
  const b = LOOKS[i + 1];
  const t = (h - a.h) / (b.h - a.h);
  const n = (k: 'power' | 'sky' | 'glow' | 'fog' | 'split'): number => a[k] + (b[k] - a[k]) * t;
  return { h, top: mix(a.top, b.top, t), mid: mix(a.mid, b.mid, t), low: mix(a.low, b.low, t), sun: mix(a.sun, b.sun, t), power: n('power'), sky: n('sky'), glow: n('glow'), fog: n('fog'), split: n('split') };
}

Effect.ShadersStore.pdSkyVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 vD;void main(){vD=position;vec4 p=worldViewProjection*vec4(position,1.);gl_Position=p;}';
Effect.ShadersStore.pdSkyFragmentShader = `precision highp float;precision highp sampler2DArray;varying vec3 vD;uniform sampler2DArray surfA;uniform sampler2D cloudA;uniform sampler2D cloudB;${AIR_ALL}
float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
vec4 nz(vec2 q){return texture(surfA,vec3(q,${LAYER.noise}.));}
// Only the sun itself may be brighter than where bloom sets in: any other bright patch would get a glaring edge.
vec3 tame(vec3 c){float l=dot(c,vec3(.2126,.7152,.0722));float k=max(0.,l-.5);return c*(l>.5?(.5+.14*(1.-exp(-k/.3)))/l:1.);}
float puff(vec2 q){vec4 a=nz(q*.055+airDir.w*.0006);vec4 b=nz(q*.21-airDir.w*.0011);return a.r*.62+a.g*.2+b.r*.24+b.b*.09-.07;}
// Far islands: a jagged line around the horizon that never comes closer.
float ridge(float a,float s){float m=sin(a*2.+s)+.8*sin(a*3.+s*2.3)+.5*sin(a*5.+s*1.7);float k=smoothstep(.0,1.5,m);float j=.5*sin(a*17.+s*5.)+.3*sin(a*38.+s)+.16*sin(a*71.+s*3.)+.1*sin(a*140.+s*7.);return k*(.7+.34*j*k);}
// Heaped clouds from tools/art/clouds.py: pictures that know how light from each side falls through the vapour. Two rows, the far one small and hazy.
void heaps(inout vec3 c,vec3 d,float s,float night){float fl=max(.05,length(d.xz));float y=d.y/fl;float px=fwidth(y)*160.;if(y<.02||y>.72)return;
vec3 R=vec3(-d.z,0.,d.x)/fl;vec3 sl=normalize(vec3(dot(airDir.xyz,R),airDir.y+.12,-dot(airDir.xz,d.xz)/fl));vec3 wt=sl*sl;float turn=atan(d.z,d.x)/6.28318+.5;
float dusk=smoothstep(.38,.06,airDir.y)*(1.-night);
// Under a low sun the shaded side of a cloud sees a blue sky above and a red one below: mauve, not brown.
vec3 sun=airSun.rgb*mix(1.12,.15,night)*mix(vec3(1.),vec3(1.05,.95,1.1),dusk);vec3 open=(airMid.rgb*.5+airTop.rgb*.42+airLow.rgb*.06)*mix(vec3(1.),vec3(1.75,1.25,1.8),dusk);vec3 under=airLow.rgb*.2+airMid.rgb*.1;vec3 far=airSky(vec3(d.x,0.,d.z));
for(int L=0;L<2;L++){if(L==0?y>.27:(y<.1||y>.7))continue;float fL=float(L);float N=L==0?15.:9.;float S=L==0?.075:.16;float u=turn*N+airDir.w*(L==0?.0009:.0016);float id=floor(u);
for(int j=-1;j<=1;j++){float k=id+float(j);if(abs(u-k-.5)>.97)continue;float m=mod(k,N);float r0=h3(vec3(m,fL,1.7));if(r0<(L==0?.25:.42))continue;vec4 r=vec4(r0,h3(vec3(m,fL,2.9)),h3(vec3(m,fL,4.3)),h3(vec3(m,fL,5.9)));
float sc=S*(.62+.7*r.y);vec2 q=vec2((u-k-.5-(r.z-.5)*.6)*6.28318/N,y-(L==0?.05+.05*r.w:.15+.17*r.w))/sc;if(abs(q.x)>1.5||q.y<-.17||q.y>1.36)continue;
vec4 f=textureLod(surfA,vec3(q*.9+r.zw*7.+airDir.w*.0012,${LAYER.noise}.),max(0.,log2(px/sc)+1.))-.5;q+=f.rg*.022;
float turned=r.x>.71?-1.:1.;float cell=floor(r.w*7.99);vec2 at=(vec2(mod(cell,2.),floor(cell*.5))+vec2(q.x*turned+1.6,q.y+.2)/vec2(3.2,1.6))/vec2(2.,4.);float lod=max(0.,log2(px/sc));
vec3 a=textureLod(cloudA,at,lod).rgb;vec3 b=textureLod(cloudB,at,lod).rgb;float cov=clamp(b.b+(f.b+f.g)*.9*b.b*(1.-b.b),0.,1.);cov=smoothstep(.07,.92,cov);if(cov<.004)continue;
float lam=wt.x*(sl.x*turned>0.?a.r:a.g)+wt.y*a.b+wt.z*(sl.z>0.?b.r:.1+.9*b.g*b.g);
lam*=mix(.5+.62*b.g,1.,wt.y);
vec3 cc=sun*lam*(.96+f.b*.16)+open*(.2+.8*b.g)+under*(1.-a.b)+airSun.rgb*pow(s,7.)*(b.g*b.g*.5+(1.-cov)*(.5+.6*dusk))*(1.-night*.75);
c=mix(c,mix(tame(cc),far,(L==0?.45:.16)*smoothstep(.5,.03,y)+.05),cov*smoothstep(.02,.05,y)*mix(1.,.86,night));}}}
void main(){vec3 d=normalize(vD);if(airTop.w>.5){gl_FragColor=vec4(airSea(d),1.);return;}vec3 sd=airDir.xyz;float night=airSun.w;vec3 c=airSky(d);float s=max(dot(d,sd),0.);
c=tame(c+airGlow(d)+airSun.rgb*pow(s,180.)*.35*(1.-night*.6));
c+=airSun.rgb*smoothstep(.99962,.99978,s)*mix(14.,0.,night);
float az=atan(d.z,d.x);
if(night>.01&&d.y>-.02){float up=smoothstep(.0,.22,d.y);
vec3 u=normalize(cross(sd,vec3(0.,1.,0.)));vec2 mp=vec2(dot(d,u),dot(d,cross(u,sd)))*42.;float disc=1.-smoothstep(.96,1.,length(mp));
float band=exp(-pow(dot(d,normalize(vec3(.55,.45,-.7)))*3.2,2.));vec4 mw=nz(d.xz*.34/(d.y+.75)+.3);c+=mix(vec3(.05,.07,.16),vec3(.17,.12,.17),mw.g)*band*smoothstep(.38,.72,mw.r)*night*up*.75;
for(int k=0;k<2;k++){vec3 p=d*(k==0?64.:120.);vec3 i=floor(p);float r=h3(i+float(k)*9.);vec3 f=fract(p)-.5-(vec3(h3(i+3.),h3(i+5.),h3(i+8.))-.5)*.5;float w=k==0?.11:.13;float tw=.65+.35*sin(airDir.w*(1.+r*4.)+r*90.);
c+=mix(vec3(.75,.86,1.25),vec3(1.25,1.,.75),h3(i+1.))*smoothstep(w,0.,length(f))*step(k==0?.93:.86-.1*band,r)*tw*(k==0?1.7:.75)*night*up*(1.-disc);}
float north=smoothstep(-.1,.75,dot(normalize(d.xz+1e-4),vec2(-.66,-.75)));if(north>.01&&d.y>.02){vec3 au=vec3(0.);for(int i=0;i<12;i++){float h=.9+float(i)*.09;vec2 q=d.xz/(d.y+.16)*h;vec4 t=nz(q*vec2(.05,.05)+vec2(airDir.w*.0016,airDir.w*.0009));float cur=pow(1.-min(1.,abs(t.r-.5)*9.),3.)*(.35+.65*t.b);au+=mix(vec3(.05,.9,.5),vec3(.45,.2,.9),float(i)/11.)*cur*exp(-float(i)*.22);}
c+=au*north*night*smoothstep(.03,.2,d.y)*smoothstep(.95,.4,d.y)*.22;}
float cr=.78+.34*nz(mp*.16+.3).r;c=mix(c,vec3(1.35,1.36,1.28)*cr*(1.-.25*smoothstep(.5,1.,length(mp))),disc*night);c+=airSun.rgb*exp(-max(length(mp)-1.,0.)*1.1)*.16*night*(1.-disc);}
if(d.y>.004){vec2 q=d.xz/(d.y+.11);float k=puff(q);float cov=mix(.575,.565,night);float cl=smoothstep(cov,cov+.13,k)*smoothstep(.01,.13,d.y);
if(cl>.002){vec2 to=normalize(sd.xz+1e-4)*.55*(1.-sd.y*.5);float shade=clamp((k-puff(q+to))*3.4+.55,0.,1.);float thick=smoothstep(cov+.04,cov+.3,k);
vec3 lit=airSun.rgb*mix(.62,.12,night)+airMid.rgb*.45+airLow.rgb*.3;vec3 dark=airMid.rgb*.72+airTop.rgb*.3+airLow.rgb*.16;vec3 cc=mix(dark,lit,shade*(1.-thick*.38));cc=tame(cc+airSun.rgb*pow(s,9.)*(1.-thick)*.7*(1.-night*.7));
c=mix(c,mix(cc,airSky(vec3(d.x,0.,d.z)),smoothstep(.2,.02,d.y)*.55),cl*.93);}}
heaps(c,d,s,night);
if(d.y<.12&&d.y>-.03){float px=fwidth(d.y)*1.2;vec3 hz=tame(airSky(vec3(d.x,.02,d.z))+airGlow(vec3(d.x,.02,d.z)));
float a=ridge(az,.6)*.062;c=mix(c,mix(hz,airTop.rgb*.55+airMid.rgb*.35,.3),smoothstep(-px,px,a-d.y)*smoothstep(.0,.012,a)*smoothstep(-.03,.004,d.y));
float b=ridge(az,3.9)*.036;c=mix(c,mix(hz,airTop.rgb*.5+airMid.rgb*.25,.52),smoothstep(-px,px,b-d.y)*smoothstep(.0,.009,b)*smoothstep(-.03,.004,d.y));}
gl_FragColor=vec4(c,1.);}`;

export interface SkyState extends Look {
  /** Direction towards the sun or the moon. */
  dir: Vector3;
  night: number;
  hour: number;
}

/** Sky dome, sun or moon, ambient light, fog and reflections, all from the hour. */
export class Sky {
  readonly light: DirectionalLight;
  readonly hemi: HemisphericLight;
  readonly state: SkyState;
  private readonly mat: ShaderMaterial;
  private cube?: RawCubeTexture;
  private cubeHour = -99;

  constructor(private readonly scene: Scene, private readonly air: Air, surf: Surfaces) {
    const dome = CreateSphere('sky', { diameter: 1800, segments: 20, sideOrientation: 2 }, scene);
    dome.infiniteDistance = true;
    dome.isPickable = false;
    dome.applyFog = false;
    dome.alwaysSelectAsActiveMesh = true;
    this.mat = new ShaderMaterial('sky', scene, 'pdSky', { attributes: ['position'], uniforms: ['worldViewProjection', ...AIR_UNIFORMS], samplers: ['surfA', 'cloudA', 'cloudB'] });
    this.mat.setTexture('surfA', surf.a);
    for (const n of ['A', 'B']) this.mat.setTexture(`cloud${n}`, new Texture(`./clouds-${n.toLowerCase()}.webp`, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE));
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    dome.material = this.mat;
    dome.renderingGroupId = 0;
    this.light = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.3), scene);
    this.hemi = new HemisphericLight('amb', new Vector3(0, 1, 0), scene);
    this.hemi.specular = Color3.Black();
    this.state = { ...lookAt(18), dir: new Vector3(0, 1, 0), night: 0, hour: 18 };
  }

  /** `ember`: how much the glow of the volcano fills the night around the eye, 0..1. */
  update(hour: number, time: number, ember = 0): void {
    const l = lookAt(hour);
    const s = Object.assign(this.state, l);
    const night = Math.min(1, Math.max(0, hour < 12 ? (6.1 - hour) / 0.9 : (hour - 18) / 0.9));
    s.night = night;
    s.hour = hour;
    // The sun crosses from east to west; at night the moon takes its place.
    const day = hour > 5.6 && hour < 18.45;
    const a = day ? ((hour - 5.6) / 12.85) * Math.PI : ((((hour + 24 - 18.45) % 24) / 11.15) * 0.8 + 0.1) * Math.PI;
    s.dir.set(Math.cos(a), Math.max(0.12, Math.sin(a) * 0.95), 0.42).normalize();
    this.light.direction.copyFrom(s.dir).scaleInPlace(-1);
    const dim = day ? Math.min(1, Math.min(hour - 5.6, 18.45 - hour) / 0.5) : Math.min(1, Math.min((hour + 24 - 18.45) % 24, (5.6 - hour + 24) % 24) / 0.5);
    this.light.intensity = s.power * (0.15 + 0.85 * dim);
    this.light.diffuse.set(l.sun[0], l.sun[1], l.sun[2]);
    const e = ember * night;
    this.hemi.diffuse.set(l.mid[0] * 0.6 + l.top[0] * 0.7 + 0.035 + e * 0.2, l.mid[1] * 0.6 + l.top[1] * 0.7 + 0.045 + e * 0.1, l.mid[2] * 0.6 + l.top[2] * 0.7 + 0.06 + e * 0.07);
    this.hemi.groundColor.set(l.low[0] * 0.17 + 0.012, l.low[1] * 0.17 + 0.018, l.low[2] * 0.13 + 0.02);
    this.hemi.intensity = 0.55 * l.sky + night * 0.55;
    const { air } = this;
    const put = (to: number[], c: RGB, w: number): void => void to.splice(0, 4, c[0], c[1], c[2], w);
    put(air.low, l.low, 0);
    put(air.mid, l.mid, 0);
    put(air.top, l.top, air.wet ? 1 : 0);
    const k = 0.35 + 0.65 * dim;
    put(air.sun, [l.sun[0] * k, l.sun[1] * k, l.sun[2] * k], night);
    put(air.dir, [s.dir.x, s.dir.y, s.dir.z], time);
    put(air.fog, [l.fog, 0.022, day ? 1 : 0.35], l.split);
    this.scene.clearColor.set(l.low[0], l.low[1], l.low[2], 1);
    bindAir(this.mat, air);
    if (Math.abs(hour - this.cubeHour) > 0.12) {
      this.cubeHour = hour;
      this.reflections(l, s.dir);
    }
  }

  /** A small cube map painted from the same gradient, for ambient light and shiny things. */
  private reflections(l: Look, dir: Vector3): void {
    const n = 32;
    const faces: Float32Array[] = [];
    const ground: RGB = [l.low[0] * 0.1 + l.mid[0] * 0.08 + 0.01, l.low[1] * 0.11 + l.mid[1] * 0.09 + 0.012, l.low[2] * 0.08 + l.mid[2] * 0.08 + 0.012];
    const flat = 1 / Math.hypot(dir.x, dir.z);
    const axes: ((u: number, v: number) => [number, number, number])[] = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]];
    for (const ax of axes) {
      const d = new Float32Array(n * n * 4);
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const v = ax(((x + 0.5) / n) * 2 - 1, ((y + 0.5) / n) * 2 - 1);
          const k = 1 / Math.hypot(...v);
          const up = v[1] * k;
          const y0 = Math.max(0, up);
          // The same formula as airSky in air.ts.
          const side = 0.5 + (0.5 * (v[0] * dir.x + v[2] * dir.z) * flat) / Math.max(1e-4, Math.hypot(v[0], v[2]));
          const w = Math.min(1, Math.max(0, (side - 0.1) / 0.85));
          const low = mix(l.low, mix(mix(l.mid, l.low, 0.35), l.low, w * w * (3 - 2 * w)), l.split);
          const h = Math.min(1, Math.max(0, (y0 - 0.04) / 0.81));
          let c = up < 0 ? mix(low, ground, Math.min(1, -up * 6)) : mix(mix(low, l.mid, 1 - Math.exp(-y0 * (8 - 2.5 * l.split * side))), l.top, h * h * (3 - 2 * h));
          const s = Math.max(0, (v[0] * dir.x + v[1] * dir.y + v[2] * dir.z) * k);
          c = mix(c, l.sun, Math.min(0.9, Math.pow(s, 24) * 0.8));
          const o = (y * n + x) * 4;
          d[o] = c[0] * l.sky;
          d[o + 1] = c[1] * l.sky;
          d[o + 2] = c[2] * l.sky;
          d[o + 3] = 1;
        }
      faces.push(d);
    }
    const poly = CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({ size: n, right: faces[0], left: faces[1], up: faces[2], down: faces[3], front: faces[4], back: faces[5], format: Constants.TEXTUREFORMAT_RGBA, type: Constants.TEXTURETYPE_FLOAT, gammaSpace: false });
    if (!this.cube) {
      this.cube = new RawCubeTexture(this.scene, faces, n, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_FLOAT, true, false, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
      this.cube.gammaSpace = false;
      this.cube.lodGenerationScale = 0.8;
      this.scene.environmentTexture = this.cube;
    } else this.cube.update(faces, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_FLOAT, false);
    this.cube.sphericalPolynomial = poly;
  }
}
