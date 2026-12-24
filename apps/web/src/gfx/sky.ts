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
import { lookAt, mix, type Look, type RGB } from './looks';
import { fairWeather, type Weather } from './weather';

Effect.ShadersStore.pdSkyVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 vD;void main(){vD=position;vec4 p=worldViewProjection*vec4(position,1.);gl_Position=p;}';
Effect.ShadersStore.pdSkyFragmentShader = `precision highp float;precision highp sampler2DArray;varying vec3 vD;uniform sampler2DArray surfA;uniform sampler2D cloudA;uniform sampler2D cloudB;${AIR_ALL}
float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
vec4 nz(vec2 q){return texture(surfA,vec3(q,${LAYER.noise}.));}
// Only the sun itself may be brighter than where bloom sets in: any other bright patch would get a glaring edge.
vec3 tame(vec3 c){float l=dot(c,vec3(.2126,.7152,.0722));float k=max(0.,l-.5);return c*(l>.5?(.5+.14*(1.-exp(-k/.3)))/l:1.);}
// The same for clouds, which may come closer to that limit: they are the whitest thing in the sky.
vec3 hold(vec3 c){float l=dot(c,vec3(.2126,.7152,.0722));return c*(l>.57?(.57+.065*(1.-exp((.57-l)/.12)))/l:1.);}
float puff(vec2 q){vec4 a=nz(q*.055+airDir.w*.0006);vec4 b=nz(q*.21-airDir.w*.0011);return a.r*.62+a.g*.2+b.r*.24+b.b*.09-.07;}
// Far islands: a jagged line around the horizon that never comes closer.
float ridge(float a,float s){float m=sin(a*2.+s)+.8*sin(a*3.+s*2.3)+.5*sin(a*5.+s*1.7);float k=smoothstep(.0,1.5,m);float j=.5*sin(a*17.+s*5.)+.3*sin(a*38.+s)+.16*sin(a*71.+s*3.)+.1*sin(a*140.+s*7.);return k*(.7+.34*j*k);}
// Heaped clouds from tools/art/clouds.py: pictures that know how light from each side falls through the vapour. Two rows, the far one small and hazy.
void heaps(inout vec3 c,vec3 d,float s,float night){float fl=max(.05,length(d.xz));float y=d.y/fl;float px=fwidth(y)*160.;if(y<.02||y>.74)return;
vec3 R=vec3(-d.z,0.,d.x)/fl;vec3 sl=normalize(vec3(dot(airDir.xyz,R),airDir.y+.12,-dot(airDir.xz,d.xz)/fl));vec3 wt=sl*sl;float turn=atan(d.z,d.x)/6.28318+.5;
float dusk=smoothstep(.38,.06,airDir.y)*(1.-night);float grey=dot(airSun.rgb,vec3(.3,.6,.1));
// Vapour has no colour of its own: by day its bright side is white with a breath of sun, its folds as blue as the sky that lights them. Under a low sun the shaded side sees a blue sky above and a red one below: mauve, not brown.
float dim=max(dusk,night);vec3 white=mix(vec3(grey),airSun.rgb,.25)*.7;vec3 sun=airSun.rgb*vec3(1.1,.95,1.02)*mix(1.,.15,smoothstep(.1,1.,night));vec3 open=(airMid.rgb*.5+airTop.rgb*.42+airLow.rgb*.06)*mix(vec3(1.),vec3(1.6,1.2,1.7),dusk);vec3 under=airLow.rgb*.2+airMid.rgb*.1+(airLow.rgb*.22+airSun.rgb*vec3(.2,.08,.08))*airMood.y;vec3 far=airSky(vec3(d.x,0.,d.z));
for(int L=0;L<2;L++){if(L==0?y>.27:(y<.1||y>.72))continue;float fL=float(L);float N=L==0?15.:8.;float S=L==0?.075:.18;float u=turn*N+airDir.w*(L==0?.0009:.0016);float id=floor(u);
for(int j=-1;j<=1;j++){float k=id+float(j);if(abs(u-k-.5)>.97)continue;float m=mod(k,N);float r0=h3(vec3(m,fL,1.7));if(r0<(L==0?.25:.36))continue;vec4 r=vec4(r0,h3(vec3(m,fL,2.9)),h3(vec3(m,fL,4.3)),h3(vec3(m,fL,5.9)));
float sc=S*(.62+.7*r.y);vec2 q=vec2((u-k-.5-(r.z-.5)*.6)*6.28318/N,y-(L==0?.05+.05*r.w:.15+.17*r.w))/sc;if(abs(q.x)>1.58||q.y<-.18||q.y>1.38)continue;
vec4 f=textureLod(surfA,vec3(q*.9+r.zw*7.+airDir.w*.0012,${LAYER.noise}.),max(0.,log2(px/sc)+1.))-.5;vec4 f2=textureLod(surfA,vec3(q*2.7+r.wx*5.-airDir.w*.002,${LAYER.noise}.),max(0.,log2(px/sc)+2.6))-.5;q+=f.rg*.02+f2.rg*.008;
float turned=r.x>.71?-1.:1.;float cell=floor(r.w*7.99);vec2 at=(vec2(mod(cell,2.),floor(cell*.5))+vec2(q.x*turned+1.6,q.y+.2)/vec2(3.2,1.6))/vec2(2.,4.);float lod=max(0.,log2(px*1.5/sc));
vec3 b=textureLod(cloudB,at,lod).rgb;
// The picture keeps exp(-.35 * depth of the vapour). Noise makes it deeper here and thinner there, which tears the edges and leaves the body whole.
float thin=pow(max(1.-b.b,.002),exp((f.b+f.g+f2.g)*1.6));float cov=1.-pow(thin,2.86);if(cov<.006)continue;vec3 a=textureLod(cloudA,at,lod).rgb;
// From behind, light comes through where the cloud is thin: a silver lining towards the sun, a glow in the veils around it.
float back=.12+.4*b.g*b.g+.8*thin;float side=sl.x*turned>0.?a.r:a.g;
float lam=clamp(wt.x*side+wt.y*a.b+wt.z*(sl.z>0.?b.r:back)+f.b*.08,0.,1.);
vec3 shade=open*(.38+.6*b.g)+under*(1.-a.b)*.8;vec3 cc=mix(shade,white,smoothstep(.04,.68,lam)*(.78+.22*b.g));// The low sun takes the place of a part of the shade instead of being added to it: a side that looks straight at it keeps its folds.
cc=mix(cc,mix(shade,shade*.4+sun*.68,pow(lam,1.8)*(.7+.3*b.g)),dim);
cc+=airSun.rgb*(pow(s,5.)+.25*dusk*s)*thin*(.4+.6*thin)*(.35+.65*a.b)*(.4+1.8*dusk)*(1.-night*.75);
cc=hold(cc)+airSun.rgb*smoothstep(.9995,.9998,s)*thin*8.*(1.-night);// The disc of the sun shines through a thin scrap.
c=mix(c,mix(cc,far,(L==0?.45:.16)*smoothstep(.5,.03,y)+.05),cov*smoothstep(.02,.05,y)*mix(1.,.86,night));}}}
// A closed deck of cloud: heavy bellies that drift with the wind, lit up from within by lightning.
void deck(inout vec3 c,vec3 d,float s){vec2 q=d.xz/(max(d.y,0.)+.16);float t=airDir.w*(.006+.022*airWet.z);vec4 a=nz(q*.04+t*vec2(.3,.13));vec4 b=nz(q*.12-t*vec2(.2,.35)+a.rg*.16);vec4 e=nz(q*.37+t*.5+b.rg*.12);
float n=a.r*.5+b.g*.33+e.b*.17;vec3 base=airSky(vec3(d.x,max(d.y,.03),d.z));float belly=smoothstep(.36,.64,n);vec3 k=base*mix(.55,1.3,belly)+airSun.rgb*pow(s,9.)*.1*belly*(1.-airSun.w*.6);
k+=vec3(.62,.7,.95)*airMood.z*(.18+.95*smoothstep(.46,.66,n));k=mix(k,base+vec3(.5,.56,.72)*airMood.z*.35,max(smoothstep(.2,.02,d.y),smoothstep(.004,.018,airFog.x)));
c=mix(c,k,airMood.x*smoothstep(-.02,.05,d.y));}
// Light bent by drops: 42 degrees around the point opposite the sun, and a fainter second bow the other way round.
float hump(float x,float m){return exp(-(x-m)*(x-m)*16.);}
void bow(inout vec3 c,vec3 d){float an=degrees(acos(clamp(-dot(d,airDir.xyz),-1.,1.)));float x=(an-40.1)/2.3;float y=(53.6-an)/3.2;vec3 b=vec3(hump(x,.82)+.35*hump(x,.02),hump(x,.5),hump(x,.17));vec3 b2=vec3(hump(y,.82),hump(y,.5),hump(y,.17));
float up=smoothstep(-.02,.1,d.y)*airMood.w;c=c*(1.+.1*up*smoothstep(43.,37.,an))+(b+b2*.3)*up*(airSun.rgb*.2+.03);}
uniform vec3 eye;
void main(){vec3 d=normalize(vD);if(airTop.w>.5){gl_FragColor=vec4(airDeep(d,eye,99.).rgb,1.);return;}vec3 sd=airDir.xyz;float night=airSun.w;vec3 c=airSky(d);float s=max(dot(d,sd),0.);
c=tame(c+airGlow(d)+airSun.rgb*pow(s,180.)*.35*(1.-night*.6));
c+=airSun.rgb*smoothstep(.99962,.99978,s)*mix(14.,0.,night)*(1.-airMood.x)*(1.-airMood.x);
float az=atan(d.z,d.x);float veil=1.-smoothstep(.0035,.012,airFog.x);
float nk=night*(1.-.97*airMood.x);if(nk>.01&&d.y>-.02){float up=smoothstep(.0,.22,d.y);
vec3 u=normalize(cross(sd,vec3(0.,1.,0.)));vec2 mp=vec2(dot(d,u),dot(d,cross(u,sd)))*42.;float disc=1.-smoothstep(.96,1.,length(mp));
float band=exp(-pow(dot(d,normalize(vec3(.55,.45,-.7)))*3.2,2.));vec4 mw=nz(d.xz*.34/(d.y+.75)+.3);c+=mix(vec3(.05,.07,.16),vec3(.17,.12,.17),mw.g)*band*smoothstep(.38,.72,mw.r)*nk*up*.75;
for(int k=0;k<2;k++){vec3 p=d*(k==0?64.:120.);vec3 i=floor(p);float r=h3(i+float(k)*9.);vec3 f=fract(p)-.5-(vec3(h3(i+3.),h3(i+5.),h3(i+8.))-.5)*.5;float w=k==0?.11:.13;float tw=.65+.35*sin(airDir.w*(1.+r*4.)+r*90.);
c+=mix(vec3(.75,.86,1.25),vec3(1.25,1.,.75),h3(i+1.))*smoothstep(w,0.,length(f))*step(k==0?.93:.86-.1*band,r)*tw*(k==0?1.7:.75)*nk*up*(1.-disc);}
float north=smoothstep(-.1,.75,dot(normalize(d.xz+1e-4),vec2(-.66,-.75)));if(north>.01&&d.y>.02){vec3 au=vec3(0.);for(int i=0;i<12;i++){float h=.9+float(i)*.09;vec2 q=d.xz/(d.y+.16)*h;vec4 t=nz(q*vec2(.05,.05)+vec2(airDir.w*.0016,airDir.w*.0009));float cur=pow(1.-min(1.,abs(t.r-.5)*9.),3.)*(.35+.65*t.b);au+=mix(vec3(.05,.9,.5),vec3(.45,.2,.9),float(i)/11.)*cur*exp(-float(i)*.22);}
c+=au*north*nk*smoothstep(.03,.2,d.y)*smoothstep(.95,.4,d.y)*.22;}
float cr=.78+.34*nz(mp*.16+.3).r;c=mix(c,vec3(1.35,1.36,1.28)*cr*(1.-.25*smoothstep(.5,1.,length(mp))),disc*nk);c+=airSun.rgb*exp(-max(length(mp)-1.,0.)*1.1)*.16*nk*(1.-disc);}
if(d.y>.004){vec2 q=d.xz/(d.y+.11);float burn=airMood.y;float k=puff(q)+burn*(.075+.13*(nz(q*.47+airDir.w*.0007).g-.5));float cov=mix(.575,.565,night);float cl=smoothstep(cov,cov+.13,k)*smoothstep(.01,.13,d.y);
if(cl>.002){vec2 to=normalize(sd.xz+1e-4)*.55*(1.-sd.y*.5);float shade=clamp((k-puff(q+to))*3.4+.55,0.,1.);float thick=smoothstep(cov+.04,cov+.3,k);
vec3 lit=airSun.rgb*mix(.62,.12,night)+airMid.rgb*.45+airLow.rgb*.3;vec3 dark=airMid.rgb*.72+airTop.rgb*.3+airLow.rgb*.16;// Under a low sun high clouds are lit from below: gold and red towards it, rose and mauve away from it.
lit=mix(lit,airSun.rgb*vec3(1.05,.72,.62)*(.55+.6*s)+airLow.rgb*vec3(.34,.3,.42),burn);dark=mix(dark,airMid.rgb*vec3(.9,.72,.95)+airLow.rgb*.12,burn);vec3 cc=mix(dark,lit,shade*(1.-thick*.38));cc=tame(cc+airSun.rgb*pow(s,9.)*(1.-thick)*.7*(1.-night*.7));
c=mix(c,mix(cc,airSky(vec3(d.x,0.,d.z)),smoothstep(.2,.02,d.y)*.55),cl*.93);}}
if(airMood.x<.96){vec3 c0=c;heaps(c,d,s,night);c=mix(c0,c,1.-smoothstep(.25,.85,airMood.x));}
if(airMood.x>.01&&d.y>-.02)deck(c,d,s);
if(airMood.w>.01)bow(c,d);
if(d.y<.12&&d.y>-.03){float px=fwidth(d.y)*1.2;vec3 hz=tame(airSky(vec3(d.x,.02,d.z))+airGlow(vec3(d.x,.02,d.z)));
float a=ridge(az,.6)*.062;c=mix(c,mix(hz,airTop.rgb*.55+airMid.rgb*.35,.3),smoothstep(-px,px,a-d.y)*smoothstep(.0,.012,a)*smoothstep(-.03,.004,d.y)*veil);
float b=ridge(az,3.9)*.036;c=mix(c,mix(hz,airTop.rgb*.5+airMid.rgb*.25,.52),smoothstep(-px,px,b-d.y)*smoothstep(.0,.009,b)*smoothstep(-.03,.004,d.y)*veil);}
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
  private cubeSign = '';

  constructor(private readonly scene: Scene, private readonly air: Air, surf: Surfaces) {
    const dome = CreateSphere('sky', { diameter: 1800, segments: 20, sideOrientation: 2 }, scene);
    dome.infiniteDistance = true;
    dome.isPickable = false;
    dome.applyFog = false;
    dome.alwaysSelectAsActiveMesh = true;
    this.mat = new ShaderMaterial('sky', scene, 'pdSky', { attributes: ['position'], uniforms: ['worldViewProjection', 'eye', ...AIR_UNIFORMS], samplers: ['surfA', 'cloudA', 'cloudB'] });
    this.mat.setTexture('surfA', surf.a);
    for (const n of ['A', 'B']) this.mat.setTexture(`cloud${n}`, new Texture(`./clouds-${n.toLowerCase()}.webp`, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE));
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    dome.material = this.mat;
    dome.renderingGroupId = 0;
    this.light = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.3), scene);
    this.hemi = new HemisphericLight('amb', new Vector3(0, 1, 0), scene);
    this.hemi.specular = Color3.Black();
    this.state = { ...lookAt(18, fairWeather()), dir: new Vector3(0, 1, 0), night: 0, hour: 18 };
  }

  /** `ember`: how much the glow of the volcano fills the night around the eye, 0..1. */
  update(hour: number, time: number, w: Weather, ember = 0): void {
    const l = lookAt(hour, w);
    const gloom = w.gloom;
    const s = Object.assign(this.state, l);
    const night = Math.min(1, Math.max(0, hour < 12 ? (6.1 - hour) / 0.9 : (hour - 18) / 0.9));
    s.night = night;
    s.hour = hour;
    // The sun crosses from east to west; at night the moon takes its place.
    const day = hour > 5.6 && hour < 18.45;
    const a = day ? ((hour - 5.6) / 12.85) * Math.PI : ((((hour + 24 - 18.45) % 24) / 11.15) * 0.8 + 0.1) * Math.PI;
    // The winter sun stays low.
    const high = day ? 1 - 0.34 * w.season[3] : 1;
    s.dir.set(Math.cos(a), Math.max(0.12, Math.sin(a) * 0.95 * high), 0.42).normalize();
    this.light.direction.copyFrom(s.dir).scaleInPlace(-1);
    const dim = day ? Math.min(1, Math.min(hour - 5.6, 18.45 - hour) / 0.5) : Math.min(1, Math.min((hour + 24 - 18.45) % 24, (5.6 - hour + 24) % 24) / 0.5);
    this.light.intensity = s.power * (0.15 + 0.85 * dim);
    this.light.diffuse.set(l.sun[0], l.sun[1], l.sun[2]);
    const e = ember * night;
    // Around sunset the whole sky lights the ground, not its deep blue alone: under a violet or crimson sky grass would turn black.
    const eve = Math.max(0, 1 - Math.abs(hour - 18) / 1.3) * (1 - gloom);
    this.hemi.diffuse.set(l.mid[0] * 0.6 + l.top[0] * 0.7 + 0.035 + e * 0.34, l.mid[1] * 0.6 + l.top[1] * 0.7 + 0.045 + e * 0.17, l.mid[2] * 0.6 + l.top[2] * 0.7 + 0.06 + e * 0.12);
    // Over snow the light of the sky is thrown to and fro until most of its blue is gone.
    const pale = 0.5 * w.cover * (1 - night);
    const amb = this.hemi.diffuse;
    const lum = amb.r * 0.3 + amb.g * 0.6 + amb.b * 0.1;
    const warm = 0.62 * eve;
    amb.set(amb.r + (lum - amb.r) * pale, amb.g + (lum - amb.g) * pale, amb.b + (lum - amb.b) * pale);
    amb.set(amb.r + (lum * 1.5 - amb.r) * warm, amb.g + (lum * 1.55 - amb.g) * warm, amb.b + (lum * 1.35 - amb.b) * warm);
    const up = w.cover * 0.2;
    this.hemi.groundColor.set(l.low[0] * (0.17 + up) + 0.012, l.low[1] * (0.17 + up) + 0.018, l.low[2] * (0.13 + up) + 0.02);
    this.hemi.intensity = (0.55 * l.sky + night * 0.55) * (1 + 0.35 * gloom) * (1 + 0.25 * eve) + w.flash * 1.6;
    const { air } = this;
    const put = (to: number[], c: RGB, w: number): void => void to.splice(0, 4, c[0], c[1], c[2], w);
    put(air.low, l.low, 0);
    put(air.mid, l.mid, 0);
    put(air.top, l.top, air.wet ? 1 : 0);
    const k = 0.35 + 0.65 * dim;
    put(air.sun, [l.sun[0] * k, l.sun[1] * k, l.sun[2] * k], night);
    put(air.dir, [s.dir.x, s.dir.y, s.dir.z], time);
    // Morning mist lies on the ground; rain and snow fill the air all the way up.
    const low = w.fog * (1 - Math.min(1, w.rain * 2 + w.snow * 2));
    put(air.fog, [l.fog, 0.022 + 0.075 * low, day ? 1 : 0.35], l.split);
    air.year.splice(0, 4, ...w.season);
    put(air.wear, [w.wet, w.cover, w.gale], w.rain);
    // Clouds burn best on evenings that are neither clear nor closed.
    const burn = Math.max(0, 1 - Math.abs(hour - 17.9) / 1.7) + 0.6 * Math.max(0, 1 - Math.abs(hour - 5.9) / 1.3);
    put(air.mood, [gloom, Math.min(1, burn) * (1 - gloom), w.flash], w.bow * (1 - night));
    this.scene.clearColor.set(l.low[0], l.low[1], l.low[2], 1);
    bindAir(this.mat, air);
    this.mat.setVector3('eye', this.mat.getScene().activeCamera!.position);
    if (Math.abs(hour - this.cubeHour) > 0.12 || w.sign !== this.cubeSign) {
      this.cubeHour = hour;
      this.cubeSign = w.sign;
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
