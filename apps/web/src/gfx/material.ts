import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { smoothstep, type Vec } from '@starlight/sim';
import { breathe, type Air } from './air';
import { LAYER, type Surfaces } from './bake';
import { CRAG } from './crag';
import { SWIM } from './swim';

export const NOISE = `
float kh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float kn(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(kh(i),kh(i+vec3(1,0,0)),f.x),mix(kh(i+vec3(0,1,0)),kh(i+vec3(1,1,0)),f.x),f.y),mix(mix(kh(i+vec3(0,0,1)),kh(i+vec3(1,0,1)),f.x),mix(kh(i+vec3(0,1,1)),kh(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;

/** Base of materials that read the baked surface tiles. */
export abstract class SurfacePlugin extends MaterialPluginBase {
  constructor(m: PBRMaterial, name: string, private readonly surf: Surfaces | null, more: Record<string, boolean> = {}) {
    super(m, name, 200, { [name.toUpperCase()]: false, ...more });
  }
  prepareDefines(d: Record<string, unknown>, _scene?: Scene, _mesh?: AbstractMesh): void {
    // Told by the engine for a way of drawing not used here. A model with many corners would wait for a shader of its own, unseen, when it first comes near.
    d.VERTEX_PULLING_INDEX_BUFFER_32BITS = false;
    d[this.name.toUpperCase()] = true;
  }
  getSamplers(s: string[]): void {
    if (this.surf) s.push('surfA', 'surfB');
  }
  hasTexture(t: BaseTexture): boolean {
    return !!this.surf && (t === this.surf.a || t === this.surf.b);
  }
  bindForSubMesh(u: UniformBuffer): void {
    if (!this.surf) return;
    u.setTexture('surfA', this.surf.a);
    u.setTexture('surfB', this.surf.b);
  }
}
export const SURFACES = 'uniform highp sampler2DArray surfA;uniform highp sampler2DArray surfB;';

/** Cloth held along x = 0 and on top: waves run down and outwards, larger the farther from what holds it. The normal follows. */
const WAVE = `
if(abs(kSurf.x-.875)<.006){float wt=kitEnv.y+dot(finalWorld[3].xz,vec2(.37,.61));vec2 wp=position.xy;float gust=.62+.38*sin(wt*.43);
 float hold=clamp((3.56-wp.y)*.9,0.,1.);float am=.115*gust*wp.x*(.25+.75*hold);float p1=wp.x*5.2+wp.y*2.1-wt*4.6;float p2=wp.x*9.-wp.y*3.7-wt*7.1;
 float w1=sin(p1);float w2=sin(p2);float dz=am*(w1+.38*w2)+wp.x*.1*gust*hold*sin(wt*.9);
 float gx=am*(5.2*cos(p1)+3.42*cos(p2))+.115*gust*(w1+.38*w2);float gy=am*(2.1*cos(p1)-1.4*cos(p2));
 mat3 wm=mat3(finalWorld);worldPos.xyz+=wm*vec3(-.35*abs(dz),0.,dz);vPositionW=worldPos.xyz;vNormalW=normalize(wm*(sign(normal.z)*vec3(-gx,-gy,1.)));}`;

/** Leaves of a tree right before the eye are left out, and boughs of a pine with their snow, or they would hide the picture: a triangle with a corner that is no number is not drawn. Its shadow stays. */
const APART = `if(position.y>.9&&kSurf.z<.05&&(iFx.z>5.5?dot(position.xz,position.xz)>.05:abs(kSurf.x-.82)<.006||abs(kSurf.x-.785)<.004)&&distance(worldPos.xyz,vEyePosition.xyz)<1.35)worldPos.x=uintBitsToFloat(0x7fc00000u);
if(abs(kSurf.x-.9)<.004&&abs(kSurf.w-.74)<.006&&distance(worldPos.xyz,vEyePosition.xyz)<1.9)worldPos.x=uintBitsToFloat(0x7fc00000u);`;
/**
 * The top of a gate, its beams, sign, roof and pennants, is gone while the lens is in it or close by, and comes back in a fine grain: the lens goes
 * straight on instead of round it, and never has a rope of pennants before its eye. From below, where nothing is in the way, all of it stays.
 */
const TOP = { low: 2.3, high: 4.65, wide: 2.9, deep: 0.67, gone: 0.35, whole: 1.5 };
/** How much of the top of a gate there is for an eye at `eye`, 0..1; the shader reckons the same for itself. */
export function topOf(gate: { x: number; y: number; z: number; yaw: number }, eye: Vec): number {
  const [x, y, z, cs, sn] = [eye.x - gate.x, eye.y - gate.y, eye.z - gate.z, Math.cos(gate.yaw), Math.sin(gate.yaw)];
  const off = [Math.abs(x * cs - z * sn) - TOP.wide, Math.max(y - TOP.high, (TOP.low - y) * 3), Math.abs(x * sn + z * cs) - TOP.deep];
  return smoothstep(TOP.gone, TOP.whole, Math.hypot(...off.map((v) => Math.max(0, v))));
}
const NEARS = `
#ifdef KITGATE
{vec3 ge=(vEyePosition.xyz-finalWorld[3].xyz)*mat3(finalWorld);
vGate=smoothstep(${TOP.gone.toFixed(2)},${TOP.whole.toFixed(2)},length(max(vec3(abs(ge.x)-${TOP.wide.toFixed(2)},max(ge.y-${TOP.high.toFixed(2)},(${TOP.low.toFixed(2)}-ge.y)*3.),abs(ge.z)-${TOP.deep.toFixed(2)}),0.)));}
#endif
`;
/** Its posts stay. */
const GONE = `
#ifdef KITGATE
if(vGate<1.&&vL.y>${TOP.low.toFixed(2)}&&(vL.y>3.8||abs(abs(vL.x)-2.3)>.18)&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=vGate)discard;
#endif
`;
/**
 * What stands between the lens and the bean, and what the lens itself is in, is gone in a fine grain: the lens need not come in for it. All of it is
 * there again so far from the line between the two, as a share of the first of these near the lens and of the second near the bean, and so near the bean, m.
 */
export const SEE = { lens: 0.5, bean: 1, gone: 0.6, whole: 1.15, front: 0.75, there: 0.4, close: 0.45, off: 1.2 };
/** How much of something there is at a place `p` for a lens at `eye` that looks at a bean at `at`, 0..1; the shader reckons the same for itself. */
export function seenOf(p: Vec, eye: Vec, at: Vec): number {
  const [px, py, pz, dx, dy, dz] = [p.x - eye.x, p.y - eye.y, p.z - eye.z, at.x - eye.x, at.y - eye.y, at.z - eye.z];
  const long = Math.hypot(dx, dy, dz);
  const along = (px * dx + py * dy + pz * dz) / long;
  const off = Math.hypot(px - (dx * along) / long, py - (dy * along) / long, pz - (dz * along) / long) / (SEE.lens + (SEE.bean - SEE.lens) * Math.min(1, Math.max(0, along / long)));
  return Math.min(Math.max(smoothstep(SEE.gone, SEE.whole, off), smoothstep(long - SEE.front, long - SEE.there, along)), smoothstep(SEE.close, SEE.off, Math.hypot(px, py, pz)));
}
const SEEN = `
#ifdef KITSEE
if(kitSee.w>0.){vec3 sp=vPositionW-vEyePosition.xyz;vec3 sd=kitSee.xyz-vEyePosition.xyz;float sl=length(sd);float st=dot(sp,sd)/sl;
float sw=min(max(smoothstep(${SEE.gone.toFixed(2)},${SEE.whole.toFixed(2)},length(sp-sd*(st/sl))/mix(${SEE.lens.toFixed(2)},${SEE.bean.toFixed(2)},clamp(st/sl,0.,1.))),smoothstep(sl-${SEE.front.toFixed(2)},sl-${SEE.there.toFixed(2)},st)),smoothstep(${SEE.close.toFixed(2)},${SEE.off.toFixed(2)},length(sp)));
if(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=mix(1.,sw,kitSee.w))discard;}
#endif
`;
/** Under water: weed leans with the current, more the farther it is from its root, and fish beat their tails as they go. */
const DRIFT = `
if(abs(kSurf.x-.785)<.004){vec3 dw=finalWorld[3].xyz;float dt=kitEnv.y;float dy=abs(position.y)*length(finalWorld[1].xyz);float da=dt*.75+dw.x*.33+dw.z*.21;
 worldPos.xz+=vec2(sin(da-dy*.55)+.3*sin(dt*1.7-dy*1.3+dw.z),.75*cos(da*.83-dy*.5+1.)+.25*sin(dt*1.9-dy*1.1+dw.x))*dy*(.075+.009*dy);vPositionW=worldPos.xyz;}
if(abs(kSurf.x-.665)<.004){vec3 dw=finalWorld[3].xyz;float dk=clamp(.1-position.z,0.,1.);worldPos.xyz+=mat3(finalWorld)*vec3(sin(kitEnv.y*7.+(dw.x+dw.z)*3.+position.z*8.)*dk*.16,0.,0.);vPositionW=worldPos.xyz;}`;

/** Close by every surface has a finer grain, and edges are rubbed lighter: sharp bends show in how fast the normal turns.
 *  What stands outside for years (iFx.w past 1) has splashes along its foot, streaks down its walls and moss on its stones. */
const WORN = `
#ifdef KITWORN
float kf=length(fwidth(vL));float kn2=0.;
if(ly>=0.&&kf<.007){float fk=1.-smoothstep(.0025,.007,kf);vec2 fq=q*4.3/tl+.37;vec4 fa=textureGrad(surfA,vec3(fq,ly),qx*4.3/tl,qy*4.3/tl);vec4 fb=textureGrad(surfB,vec3(fq,ly),qx*4.3/tl,qy*4.3/tl);
 surfaceAlbedo*=mix(1.,.42+.82*fa.g,fk*min(amt+.15,.7));kB+=(fb.xy*2.-1.)*bmp*.4*fk;}
if(kf<.02&&vF.z<3.5&&vS.z<.05&&abs(vS.x-.82)>.006){kn2=airGrain(vL*9.+vF.w*31.);float kc=length(fwidth(vNL))/max(kf,1e-5);
 float wear=smoothstep(16.,46.,kc)*smoothstep(.36,.66,kn2)*(1.-smoothstep(.008,.02,kf));surfaceAlbedo=mix(surfaceAlbedo,surfaceAlbedo*1.45+.035,wear*(vS.x<.84?.55:.3));}
if(vF.w>=1.&&vS.z<.05&&abs(vS.x-.82)>.006){float big=airGrain(vL*1.9+vF.w*17.);float mid=airGrain(vL*6.7+3.);
 float low=1.-smoothstep(.0,.62,vL.y+(big-.5)*.5+(mid-.5)*.22);surfaceAlbedo=mix(surfaceAlbedo,surfaceAlbedo*vec3(.46,.40,.33)+vec3(.012,.009,.004),low*.62);
 float side=1.-abs(vNL.y);float run=smoothstep(.52,.86,airGrain(vec3(vL.x*7.3,vL.y*.5+vF.w*9.,vL.z*7.3)))*side*smoothstep(.0,.5,big);surfaceAlbedo*=1.-.26*run;
 surfaceAlbedo*=.9+.2*big;
 float green=vS.x>.93||abs(vS.x-.70)<.012?smoothstep(.54,.92,big*.55+mid*.35+.16*max(vNL.y,0.)+.14*low):0.;surfaceAlbedo=mix(surfaceAlbedo,vec3(.062,.092,.024)*(.6+.9*mid),green*.7);kR+=.2*green+.12*low;}
#endif
`;

/**
 * What a model has none of is left out of its shader: a card runs a long one more slowly even past the parts it skips. `KITROCK` is for the
 * faces of loose rocks, `KITLEAF` for leaves and grass, what the seasons do to them and the sun behind them, `KITGATE` for gates, `KITLIVE` for what
 * sways, waves and swims, and for what is left out right before the eye.
 */
type Trait = 'KITROCK' | 'KITLEAF' | 'KITGATE' | 'KITLIVE';
/** How rough the surfaces are that `WAVE`, `DRIFT`, `SWIM` and the wind in the leaves know their corners by, a little wider than they ask. */
const LIVE: readonly number[] = [0.82, 0.875, 0.785, 0.665, 0.2314, 0.2902];
const traits = new WeakMap<AbstractMesh, ReadonlySet<Trait>>();
/** `surf`: the surface of every corner; `withers`: the seasons change all of it. */
export function traitsOf(surf: Float32Array, withers = false): Set<Trait> {
  const has = new Set<Trait>(withers ? ['KITLEAF'] : []);
  for (let i = 0; i < surf.length && has.size < 3; i += 4) {
    const rough = surf[i];
    // Most corners have the surface of the one before.
    if (i && rough === surf[i - 4] && surf[i + 2] === surf[i - 2] && surf[i + 3] === surf[i - 1]) continue;
    // And the snow on the boughs of a pine, see `APART`.
    if (LIVE.some((x) => Math.abs(rough - x) < 0.007) || (Math.abs(rough - 0.9) < 0.005 && Math.abs(surf[i + 3] - 0.74) < 0.007)) has.add('KITLIVE');
    if (rough > 0.96) has.add('KITROCK');
    else if (surf[i + 2] < 0.05 && (Math.abs(rough - 0.82) < 0.006 || Math.abs(rough - 0.785) < 0.004)) has.add('KITLEAF');
  }
  return has;
}
/** To be told before a mesh is drawn for the first time. Without it the shader has everything. */
export const tellTraits = (m: AbstractMesh, has: ReadonlySet<Trait>): void => void traits.set(m, has);

/** Surface data travels in vertex attributes, so every model of the game shares this one material. */
class KitPlugin extends SurfacePlugin {
  glow = 1;
  time = 0;
  /** Only an outline is left, like a soap bubble. */
  veil = false;
  /** The bean that the lens looks at, and how much it looks through what is in between, 0..1. */
  readonly see = { x: 0, y: 0, z: 0, k: 0 };
  /** `parts`: for what is in the way of the lens, parts of machines and houses, and nothing else. */
  constructor(m: PBRMaterial, surf: Surfaces | null, private readonly parts = false) {
    super(m, 'Kit', surf, { KITWORN: false, KITROCK: true, KITLEAF: true, KITGATE: false, KITLIVE: true, KITSEE: false });
    this.detail = !!surf;
    this._enable(true);
  }
  private readonly detail: boolean;
  /** Grain, wear and dirt that only show close by. */
  worn = true;
  override prepareDefines(d: Record<string, unknown>, _scene?: Scene, mesh?: AbstractMesh): void {
    super.prepareDefines(d);
    d.KITWORN = this.worn;
    const has = mesh && traits.get(mesh);
    // One shader for all that is in the way, which is there before the first of it is. Houses have plants, but none is a rock.
    d.KITROCK = !this.parts && (has?.has('KITROCK') ?? true);
    d.KITLEAF = this.parts || (has?.has('KITLEAF') ?? true);
    d.KITGATE = has?.has('KITGATE') ?? false;
    d.KITLIVE = this.parts || (has?.has('KITLIVE') ?? true);
    d.KITSEE = this.parts;
  }
  getClassName(): string {
    return 'KitPlugin';
  }
  getAttributes(a: string[]): void {
    a.push('kCol', 'kSurf', 'iPaint', 'iFx');
  }
  getUniforms(): { ubo: { name: string; size: number; type: string }[]; vertex: string; fragment: string } {
    return { ubo: [{ name: 'kitEnv', size: 4, type: 'vec4' }, { name: 'kitSee', size: 4, type: 'vec4' }], vertex: 'uniform vec4 kitEnv;uniform vec4 kitSee;', fragment: 'uniform vec4 kitEnv;uniform vec4 kitSee;' };
  }
  bindForSubMesh(u: UniformBuffer): void {
    super.bindForSubMesh(u);
    u.updateFloat4('kitEnv', this.glow, this.time, this.veil ? 1 : 0, 0);
    u.updateFloat4('kitSee', this.see.x, this.see.y, this.see.z, this.see.k);
  }
  getCustomCode(type: string): Record<string, string> | null {
    // `vK`: the colour with its paint; `vC`: without. `vW`: the light of a lamp.
    const vary = 'varying vec3 vK;varying vec4 vS;varying float vW;varying vec4 vF;varying vec3 vL;varying vec3 vNL;\n#ifdef KITROCK\nvarying vec3 vC;\n#endif\n#ifdef KITGATE\nvarying float vGate;\n#endif\n';
    if (type === 'vertex')
      return {
        CUSTOM_VERTEX_DEFINITIONS: `attribute vec3 kCol;attribute vec4 kSurf;attribute vec4 iPaint;attribute vec4 iFx;${vary}`,
        CUSTOM_VERTEX_UPDATE_WORLDPOS: '\n#ifdef KITLIVE\nif(abs(kSurf.x-.82)<.006&&kSurf.z<.05){vec3 fw=worldPos.xyz;float ft=kitEnv.y;float fa=(.018+.012*sin(ft*.31+fw.x*.05))*(1.+1.6*airWet.z);worldPos.xyz+=vec3(sin(ft*1.9+fw.x*2.3+fw.y*1.7),.6*sin(ft*2.6+fw.z*2.9),sin(ft*2.2+fw.z*2.1+fw.y*1.3))*fa*clamp(position.y*1.4,0.,1.);}' + WAVE + DRIFT + SWIM + APART + '\n#endif\n' + NEARS,
        CUSTOM_VERTEX_MAIN_END: `vK=kCol*mix(vec3(1.),iPaint.rgb,kSurf.w);vS=kSurf;vW=iPaint.w;vF=iFx;vL=position;vNL=normal;\n#ifdef KITROCK\nvC=kCol;\n#endif\n${this.detail ? 'if(abs(kSurf.x-.82)<.006)vK=mix(vK,kCol*vec3(.9,.82,.82),step(.98,kSurf.w)*.32);' : ''}`,
      };
    // Grain, pores and weave lie in the space of the model and follow its faces; wood tells its long axis by its roughness.
    const detail = `
vec3 an=abs(vNL);vec3 px=dFdx(vL);vec3 py=dFdy(vL);vec2 q;vec2 qx;vec2 qy;float ly=-1.;float amt=0.;float bmp=0.;float tl=1.;
if(abs(vS.x-.72)<.028){ly=${LAYER.wood}.;amt=.85;bmp=.5;tl=.8;
 int g=vS.x<.71?0:vS.x<.73?1:2;int n=an.x>an.y&&an.x>an.z?0:an.y>an.z?1:2;int c=3-g-n;if(g==n){g=(n+1)%3;c=(n+2)%3;}
 q=vec2(vL[g],vL[c]);qx=vec2(px[g],px[c]);qy=vec2(py[g],py[c]);}
else{ if(an.x>an.y&&an.x>an.z){q=vL.zy;qx=px.zy;qy=py.zy;}else if(an.y>an.z){q=vL.xz;qx=px.xz;qy=py.xz;}else{q=vL.xy;qx=px.xy;qy=py.xy;}
 if(abs(vS.x-.82)<.006){ly=${LAYER.grass}.;amt=vS.w>.3?.05:.4;bmp=vS.w>.3?.03:.35;tl=.9;}else if(vS.z>.1&&vS.x>.8){ly=${LAYER.cloth}.;amt=.3;bmp=.08;tl=.6;}else if(vS.x>.93){ly=${LAYER.stone}.;amt=1.;bmp=.55;tl=1.1;}else if(vS.x>.84){ly=${LAYER.cloth}.;amt=.8;bmp=.22;tl=.6;}else if(vS.x>.45&&vS.y<.3&&vS.z<.1){ly=${LAYER.stone}.;amt=.35;bmp=.12;tl=1.6;}}
#ifdef KITROCK
if(vS.x>.963){ly=-1.;surfaceAlbedo=crag(vPositionW,normalize(vNormalW));}
#endif
if(ly>=0.){vec4 a=textureGrad(surfA,vec3(q/tl,ly),qx/tl,qy/tl);vec4 b=textureGrad(surfB,vec3(q/tl,ly),qx/tl,qy/tl);
 vec3 t=a.rgb*a.rgb;if(ly<.5)surfaceAlbedo*=.45+2.6*t.g;else surfaceAlbedo*=mix(vec3(1.),t/(ly>7.5?.74:ly>6.5?.68:.72),amt);kR=(b.z-.8)*amt*.5;kB=(b.xy*2.-1.)*bmp;kQ=vec4(qx,qy)/tl;}${WORN}`;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `${vary}${this.detail ? `${SURFACES}float kR=0.;vec2 kB=vec2(0.);vec4 kQ=vec4(0.);\n#ifdef KITROCK\nvec3 kG=vec3(0.);${CRAG}\n#endif\n` : 'float kR=0.;'}float kPap=0.;`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `${GONE}${SEEN}
surfaceAlbedo=vK;
// Paper shells are deeper in colour towards the foot, so they read as round in flat light.
kPap=step(.84,vS.x)*step(.3,vS.z);float kv=smoothstep(-.34,.3,vL.y);kPap*=1.-kv;surfaceAlbedo*=mix(vec3(1.),vec3(.74,.62,.66),kPap);
// Without a flame inside, paper is grey and dusty: a lantern that is out tells so from far away, by day too.
float kOut=step(.84,vS.x)*step(.3,vS.z)*(1.-smoothstep(.06,.5,vW));surfaceAlbedo=mix(surfaceAlbedo,vec3(.40,.37,.35)*(.45+.55*dot(surfaceAlbedo,vec3(.3,.6,.1))),kOut*.7);
// And so does a small lamp of a machine: without power it is a bead of dark glass, which the sun cannot make look lit.
surfaceAlbedo*=mix(1.,mix(.2,1.,smoothstep(.36,.95,vW)),step(vF.w,-.5)*step(.65,vS.z)*step(vS.x,.6));
${this.detail ? detail : ''}
vec3 hot=vF.x<.5?mix(vec3(.05,.55,.35),vec3(1.,.72,.1),vF.x*2.):mix(vec3(1.,.72,.1),vec3(1.,.08,.05),min(1.,vF.x*2.-1.));
surfaceAlbedo=mix(surfaceAlbedo,hot,vF.x>0.?.78:0.);
surfaceAlbedo=mix(surfaceAlbedo,vec3(1.),max(vF.y,0.)*.5);
#ifdef KITLEAF
// Trees and bushes that lose their leaves: each has its own gold, orange or red, some keep a little green; what is left in winter is brown.
if(vF.z>1.5&&vF.z<2.5&&abs(vS.x-.82)<.006){float kt=fract(sin(dot(floor(vF.w*64.),12.9898))*43758.5453);float kg=dot(surfaceAlbedo,vec3(.3,.6,.1));vec3 fall=kt<.4?mix(vec3(3.1,1.75,.2),vec3(3.2,1.25,.12),kt*2.5):kt<.75?mix(vec3(3.2,1.0,.14),vec3(2.7,.55,.13),(kt-.4)*2.8):vec3(2.0,1.5,.22);
fall*=kg*(.8+.5*airGrain(vL*2.6+vF.w*9.));surfaceAlbedo=surfaceAlbedo*(airYear.x*vec3(1.12,1.1,.8)+airYear.y*vec3(.84,.96,.8))+airYear.z*mix(fall,surfaceAlbedo,.12)+airYear.w*kg*vec3(1.5,1.02,.62);}
if(vF.z>3.5&&vF.z<4.5){float kg=dot(surfaceAlbedo,vec3(.3,.6,.1));surfaceAlbedo=surfaceAlbedo*(airYear.x+.92*airYear.y)+airYear.z*mix(surfaceAlbedo,kg*vec3(1.75,1.15,.4),.75)+airYear.w*kg*vec3(1.4,1.15,.72);}
// The old tree is green all year; in autumn whole boughs of it turn gold and copper, the outer leaves first.
if(vF.z>4.5&&vF.z<5.5&&abs(vS.x-.82)<.006){float kg=dot(surfaceAlbedo,vec3(.3,.6,.1));float ka=airGrain(vL*.62+3.);float kb=airGrain(vL*4.3);float turn=smoothstep(.30,.62,ka*.72+kb*.2+.035*(length(vL.xz)-2.));vec3 gold=mix(vec3(3.0,1.75,.2),vec3(3.1,1.05,.13),smoothstep(.35,.75,airGrain(vL*.9+11.)+.25*(kb-.5)));
surfaceAlbedo=surfaceAlbedo*(airYear.x*vec3(1.12,1.1,.8)+airYear.y+airYear.z+airYear.w*vec3(.92,.88,.9));surfaceAlbedo=mix(surfaceAlbedo,kg*gold*(.8+.4*kb),airYear.z*turn*.92);}
#endif
`,
      ...(this.detail
        ? {
            CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef KITROCK
if(vS.x>.963)normalW=normalize(normalW+kG);
#endif
if(kB!=vec2(0.)){vec2 dh=-vec2(dot(kB,kQ.xy),dot(kB,kQ.zw));vec3 sx=dFdx(vPositionW);vec3 sy=dFdy(vPositionW);vec3 r1=cross(sy,normalW);vec3 r2=cross(normalW,sx);float det=dot(sx,r1);
normalW=normalize(abs(det)*normalW-sign(det)*(dh.x*r1+dh.y*r2)*.6);}`,
          }
        : {}),
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: 'if(kitEnv.z>.5){float kv=1.-clamp(dot(viewDirectionW,normalW),0.,1.);finalColor.a*=max(.06+.94*kv*kv*kv,vS.z);}',
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: 'metallicRoughness=vec2(vS.y,clamp(vS.x+kR,.05,1.));',
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
// Paper is brightest where the flame is right behind it.
float face=clamp(dot(viewDirectionW,normalW),0.,1.);finalEmissive+=vK*vS.z*vW*kitEnv.x*(vS.x>.8?mix(.55,1.25,face*face)*(1.-.45*kPap):1.);
float rim=pow(1.-face,3.);finalEmissive+=surfaceAlbedo*airMid.rgb*rim*(.55-.42*xS)*clamp(normalW.y*.5+.6,0.,1.);
#ifdef KITLEAF
// Sun comes through leaves and petals: the side turned away glows, most of all when we look towards the sun.
if((abs(vS.x-.82)<.006||abs(vS.x-.785)<.004)&&vS.z<.05){float nl=dot(normalW,airDir.xyz);float into=max(0.,-dot(viewDirectionW,airDir.xyz));
finalEmissive+=(1.-xS)*(1.-.7*airMood.x)*surfaceAlbedo*airSun.rgb*mix(vec3(1.25,1.12,.55),vec3(1.1,.95,.95),step(.3,vS.w))*(.3+.7*into*into)*smoothstep(-1.1,.3,nl)*(1.-.75*max(nl,0.))*(1.-airSun.w)*.95;}
#endif
if(vF.x>0.)finalEmissive+=mix(vec3(0.),vec3(.8,.1,.03),clamp(vF.x*1.6-.8,0.,1.))*(.6+.4*sin(kitEnv.y*7.));
// Below zero: chosen, lit warmly around its edges.
finalEmissive+=vF.y>0.?vec3(vF.y*.25):vec3(1.,.62,.2)*-vF.y*(.12+1.5*(1.-face)*(1.-face));`,
    };
  }
}

export interface KitMaterial {
  mat: PBRMaterial;
  set(glow: number, time: number): void;
  /** Which bean the lens looks at, and how much it looks through what is in between, 0..1. */
  see(at: Vec, k: number): void;
  /** Leaves only the outline. */
  thin(): void;
  /** Whether surfaces show grain, wear and dirt to an eye close by. */
  wear(on: boolean): void;
}
export function kitMaterial(scene: Scene, air: Air, surf: Surfaces | null, name = 'kit', parts = false): KitMaterial {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.White();
  m.metallic = 0;
  m.roughness = 1;
  m.maxSimultaneousLights = 2;
  m.environmentIntensity = 1;
  const p = new KitPlugin(m, surf, parts);
  breathe(m, air, { bare: 'vF.z>3.5?0.:vF.z' });
  return {
    mat: m,
    set(glow, time) {
      p.glow = glow;
      p.time = time;
    },
    see: (at, k) => void Object.assign(p.see, { x: at.x, y: at.y, z: at.z, k }),
    thin: () => void (p.veil = true),
    wear(on) {
      p.worn = on;
      p.markAllDefinesAsDirty();
    },
  };
}
