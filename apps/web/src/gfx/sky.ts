import { Constants } from '@babylonjs/core/Engines/constants';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { CubeMapToSphericalPolynomialTools } from '@babylonjs/core/Misc/HighDynamicRange/cubemapToSphericalPolynomial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Scene } from '@babylonjs/core/scene';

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
  fog: number;
}
/** Colours of the day, linear light. */
const LOOKS: Look[] = [
  { h: 0, top: [0.012, 0.018, 0.075], mid: [0.035, 0.04, 0.15], low: [0.1, 0.07, 0.2], sun: [0.5, 0.62, 1], power: 0.85, sky: 0.62, glow: 1.5, fog: 0.0042 },
  { h: 4.6, top: [0.015, 0.025, 0.1], mid: [0.05, 0.05, 0.18], low: [0.16, 0.1, 0.22], sun: [0.5, 0.62, 1], power: 0.75, sky: 0.62, glow: 1.5, fog: 0.0045 },
  { h: 6, top: [0.08, 0.15, 0.4], mid: [0.42, 0.28, 0.42], low: [1.0, 0.5, 0.3], sun: [1, 0.55, 0.32], power: 1.7, sky: 0.75, glow: 0.9, fog: 0.0042 },
  { h: 8, top: [0.1, 0.3, 0.72], mid: [0.3, 0.55, 0.85], low: [0.85, 0.75, 0.62], sun: [1, 0.86, 0.66], power: 2.7, sky: 0.68, glow: 0.45, fog: 0.0026 },
  { h: 13, top: [0.08, 0.28, 0.72], mid: [0.26, 0.56, 0.9], low: [0.7, 0.85, 0.94], sun: [1, 0.95, 0.85], power: 3.0, sky: 0.72, glow: 0.35, fog: 0.0021 },
  { h: 16.2, top: [0.09, 0.24, 0.62], mid: [0.35, 0.48, 0.78], low: [0.98, 0.72, 0.48], sun: [1, 0.8, 0.55], power: 2.7, sky: 0.68, glow: 0.55, fog: 0.0026 },
  { h: 17.7, top: [0.07, 0.12, 0.42], mid: [0.42, 0.22, 0.46], low: [1.15, 0.46, 0.26], sun: [1, 0.5, 0.27], power: 2.2, sky: 0.75, glow: 1.0, fog: 0.0036 },
  { h: 18.8, top: [0.025, 0.045, 0.2], mid: [0.12, 0.09, 0.3], low: [0.46, 0.18, 0.28], sun: [0.55, 0.6, 1], power: 0.8, sky: 0.66, glow: 1.4, fog: 0.0042 },
  { h: 20.5, top: [0.012, 0.018, 0.075], mid: [0.035, 0.04, 0.15], low: [0.1, 0.07, 0.2], sun: [0.5, 0.62, 1], power: 0.85, sky: 0.62, glow: 1.5, fog: 0.0042 },
  { h: 24, top: [0.012, 0.018, 0.075], mid: [0.035, 0.04, 0.15], low: [0.1, 0.07, 0.2], sun: [0.5, 0.62, 1], power: 0.85, sky: 0.62, glow: 1.5, fog: 0.0042 },
];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function lookAt(h: number): Look {
  let i = 0;
  while (i < LOOKS.length - 2 && LOOKS[i + 1].h <= h) i++;
  const a = LOOKS[i];
  const b = LOOKS[i + 1];
  const t = (h - a.h) / (b.h - a.h);
  const n = (k: 'power' | 'sky' | 'glow' | 'fog'): number => a[k] + (b[k] - a[k]) * t;
  return { h, top: mix(a.top, b.top, t), mid: mix(a.mid, b.mid, t), low: mix(a.low, b.low, t), sun: mix(a.sun, b.sun, t), power: n('power'), sky: n('sky'), glow: n('glow'), fog: n('fog') };
}

Effect.ShadersStore.pdSkyVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 vD;void main(){vD=position;vec4 p=worldViewProjection*vec4(position,1.);gl_Position=p;}';
Effect.ShadersStore.pdSkyFragmentShader = `precision highp float;varying vec3 vD;uniform vec3 top;uniform vec3 mid;uniform vec3 low;uniform vec3 sunDir;uniform vec3 sunCol;uniform vec4 p;
float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 q){vec2 i=floor(q);vec2 f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 q){float a=.5;float s=0.;for(int i=0;i<4;i++){s+=a*n2(q);q=q*2.03+3.1;a*=.5;}return s;}
void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec3 c=mix(low,mid,smoothstep(0.,.24,y));c=mix(c,top,smoothstep(.16,.8,y));
float s=max(dot(d,sunDir),0.);float night=p.x;
c+=sunCol*(pow(s,7.)*.22+pow(s,70.)*.45)*(1.-night*.75);
c+=sunCol*smoothstep(.99955,.9998,s)*mix(9.,0.,night);
if(night>.01){float m=smoothstep(.99915,.9993,s);vec3 u=normalize(cross(sunDir,vec3(0,1,0)));vec2 mp=vec2(dot(d,u),dot(d,cross(u,sunDir)))*60.;float cr=.8+.3*n2(mp*1.4+5.);c=mix(c,vec3(1.5,1.45,1.25)*cr,m*night);
vec2 g=vec2(atan(d.z,d.x)*70.,asin(d.y)*85.);vec2 i=floor(g);float r=h2(i);vec2 f=fract(g)-.5-(vec2(h2(i+7.),h2(i+3.))-.5)*.7;float tw=.6+.4*sin(p.y*(1.+r*3.)+r*40.);c+=vec3(.9,.95,1.2)*smoothstep(.12,.0,length(f))*step(.86,r)*tw*night*smoothstep(.02,.25,d.y);
float mw=fbm(d.xz*3./(d.y+.4)+2.);c+=vec3(.10,.07,.2)*smoothstep(.5,.85,mw)*night*smoothstep(.1,.5,d.y);}
if(d.y>.015){vec2 q=d.xz/(d.y+.12)*1.15+p.y*.004;float k=fbm(q*1.6);float cl=smoothstep(.52,.78,k)*smoothstep(.015,.16,d.y);vec3 cc=mix(mid*.9+low*.5,sunCol*.55+low*.8,smoothstep(.5,.95,fbm(q*1.6+sunDir.xz*.25)));c=mix(c,mix(cc,mid*1.6,night),cl*mix(.75,.3,night));}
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

  constructor(private readonly scene: Scene) {
    const dome = CreateSphere('sky', { diameter: 1800, segments: 20, sideOrientation: 2 }, scene);
    dome.infiniteDistance = true;
    dome.isPickable = false;
    dome.applyFog = false;
    dome.alwaysSelectAsActiveMesh = true;
    this.mat = new ShaderMaterial('sky', scene, 'pdSky', { attributes: ['position'], uniforms: ['worldViewProjection', 'top', 'mid', 'low', 'sunDir', 'sunCol', 'p'] });
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    dome.material = this.mat;
    dome.renderingGroupId = 0;
    this.light = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.3), scene);
    this.hemi = new HemisphericLight('amb', new Vector3(0, 1, 0), scene);
    this.hemi.specular = Color3.Black();
    scene.fogMode = Scene.FOGMODE_EXP2;
    this.state = { ...lookAt(18), dir: new Vector3(0, 1, 0), night: 0, hour: 18 };
  }

  update(hour: number, time: number): void {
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
    this.hemi.diffuse.set(l.mid[0] * 0.9 + l.top[0] * 0.5 + 0.05, l.mid[1] * 0.9 + l.top[1] * 0.5 + 0.05, l.mid[2] * 0.9 + l.top[2] * 0.5 + 0.07);
    this.hemi.groundColor.set(l.low[0] * 0.24 + 0.02, l.low[1] * 0.22 + 0.02, l.low[2] * 0.2 + 0.03);
    this.hemi.intensity = 0.55 * l.sky + night * 0.5;
    const f = mix(l.low, l.mid, 0.45);
    this.scene.fogColor.set(f[0], f[1], f[2]);
    this.scene.fogDensity = l.fog;
    this.scene.clearColor.set(f[0], f[1], f[2], 1);
    this.mat.setVector3('sunDir', s.dir);
    this.mat.setColor3('top', new Color3(...l.top));
    this.mat.setColor3('mid', new Color3(...l.mid));
    this.mat.setColor3('low', new Color3(...l.low));
    this.mat.setColor3('sunCol', new Color3(...l.sun));
    this.mat.setVector4('p', { x: night, y: time, z: 0, w: 0 } as never);
    if (Math.abs(hour - this.cubeHour) > 0.12) {
      this.cubeHour = hour;
      this.reflections(l, s.dir);
    }
  }

  /** A small cube map painted from the same gradient, for ambient light and shiny things. */
  private reflections(l: Look, dir: Vector3): void {
    const n = 32;
    const faces: Float32Array[] = [];
    const ground = mix(l.low, [0.08, 0.1, 0.09], 0.72);
    const axes: ((u: number, v: number) => [number, number, number])[] = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]];
    for (const ax of axes) {
      const d = new Float32Array(n * n * 4);
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const v = ax(((x + 0.5) / n) * 2 - 1, ((y + 0.5) / n) * 2 - 1);
          const k = 1 / Math.hypot(...v);
          const up = v[1] * k;
          const t = Math.min(1, Math.max(0, up / 0.24));
          const t2 = Math.min(1, Math.max(0, (up - 0.16) / 0.64));
          let c = up < 0 ? mix(l.low, ground, Math.min(1, -up * 6)) : mix(mix(l.low, l.mid, t), l.top, t2);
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
