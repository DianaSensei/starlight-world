import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { Scene } from '@babylonjs/core/scene';
import { breathe, type Air, type LampSpot } from './air';
import { LAYER, TILE, type Surfaces } from './bake';
import { LAVA } from './lava';
import { POND } from '@starlight/sim';
import { AURORA } from './aurora';
import { NOISE, SURFACES, SurfacePlugin } from './material';
import { PARTS, partsTold } from './parts';
import { POND_ICE } from './pond';
import { PRESSED, type Prints } from './prints';
import { REACH, SWASH } from './swash';

/** Colour of meadow at world point `w`; the lawn and the ground below it share this. */
export const GRASS = `
vec4 na=wide(textureLod(surfA,vec3(w.xz*.0137+.31,${LAYER.noise}.),0.));vec4 nb=wide(textureLod(surfA,vec3(w.zx*vec2(.061,-.061)+.17,${LAYER.noise}.),0.));
float n1=na.r*.7+nb.g*.3;float n2=nb.r*.6+nb.b*.4;
vec3 grass=mix(vec3(.085,.235,.07),vec3(.215,.385,.095),n1*.8+n2*.3);grass=mix(grass,vec3(.36,.47,.13),sst(.55,.85,n1+.25*n2-.1)*.55);
// Fresh in spring, deep in summer, straw and rust in autumn, faded in winter; dry patches turn first.
{float gl=dot(grass,vec3(.3,.6,.1));float dryer=sst(.25,.8,n2*.6+n1*.5);grass=grass*(airYear.x*vec3(1.04,1.06,.95)+airYear.y*vec3(.8,.95,.78))+airYear.z*mix(grass*vec3(1.35,.98,.62),gl*vec3(1.75,1.12,.36),.45+.5*dryer)+airYear.w*mix(grass*vec3(.95,.86,.8),gl*vec3(1.32,1.16,.74),.4+.5*dryer);}`;
/** The baked noise keeps near its middle; this spreads it over 0..1. */
export const WIDE = 'float sst(float a,float b,float x){return smoothstep(a,b,x);}vec4 wide(vec4 v){return clamp((v-.5)*vec4(2.1,2.1,2.4,1.)+.5,0.,1.);}';

const lay = (layer: keyof typeof LAYER, k: string, tint: string, bump: number, p = 'g', d = 'gx,gy', u = 'vec3(1.,0.,0.)', v = 'vec3(0.,0.,1.)'): string =>
  `lay(${LAYER[layer]}.,${k},${p},${d},${TILE[LAYER[layer]].toFixed(1)},${bump.toFixed(2)},${tint},${u},${v});`;

const PAPER = [1, 0.6, 0.26] as const;
/** Lanterns whose reflection is followed one by one on wet stone. */
const GLEAMS = 20;
/** Ground made of baked tiles that push through each other by height, mixed by altitude, slope, climate and paths. */
class LandPlugin extends SurfacePlugin {
  time = 0;
  /** Cracks, moss, grains and glints from close by. */
  fine = true;
  gleams = 0;
  /** Where they hang and how strong they are; then their colour. */
  readonly gleamAt: number[] = Array(GLEAMS * 4).fill(0);
  readonly gleamC: number[] = Array(GLEAMS * 4).fill(0);
  constructor(m: PBRMaterial, surf: Surfaces, private readonly prints: Prints | null) {
    super(m, 'Land', surf, { PRINTS: false, ...Object.fromEntries(PARTS.map((p) => [p, true])) });
    this._enable(true);
  }
  getClassName(): string {
    return 'LandPlugin';
  }
  prepareDefines(d: Record<string, unknown>, _scene?: Scene, mesh?: AbstractMesh): void {
    super.prepareDefines(d);
    d.PRINTS = !!this.prints;
    const has = partsTold(mesh);
    for (const p of PARTS) d[p] = has?.includes(p) ?? true;
  }
  getSamplers(s: string[]): void {
    super.getSamplers(s);
    if (this.prints) s.push('printMap');
  }
  hasTexture(t: BaseTexture): boolean {
    return super.hasTexture(t) || (!!this.prints && t === this.prints.map);
  }
  getUniforms(): { ubo: { name: string; size: number; type: string; arraySize?: number }[]; fragment: string } {
    const row = { size: 4, type: 'vec4', arraySize: GLEAMS };
    return { ubo: [{ name: 'landEnv', size: 4, type: 'vec4' }, { name: 'printAt', size: 4, type: 'vec4' }, { name: 'gleamAt', ...row }, { name: 'gleamC', ...row }], fragment: `uniform vec4 landEnv;uniform vec4 printAt;uniform vec4 gleamAt[${GLEAMS}];uniform vec4 gleamC[${GLEAMS}];` };
  }
  bindForSubMesh(u: UniformBuffer, _scene?: Scene, _engine?: AbstractEngine, part?: SubMesh): void {
    super.bindForSubMesh(u);
    u.updateFloat4('landEnv', this.time, this.gleams, this.fine ? 1 : 0, 0);
    if (this.prints) {
      u.setTexture('printMap', this.prints.map);
      u.updateFloat4('printAt', ...(this.prints.area as [number, number, number, number]));
    }
    if (!this.gleams) return;
    const { gleamAt, gleamC } = this;
    for (const [name, v] of Object.entries({ gleamAt, gleamC })) {
      if (u.useUbo) u.updateArray(name, v);
      else part?.effect?.setFloatArray4(name, v);
    }
  }
  getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: 'varying vec3 vW;varying vec3 vN;', CUSTOM_VERTEX_MAIN_END: 'vW=position;vN=normal;' };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `varying vec3 vW;varying vec3 vN;${NOISE}${SURFACES}
vec3 gC=vec3(0.);vec3 gS=vec3(0.);float gH=.3;float gR=.9;float gAsh=1.;float gO=1.;float gN=.5;float gP=0.;float gT=0.;float gF=0.;float gL=1.;float gI=0.;float gD=0.;float gM=0.;
#ifdef PRINTS
${PRESSED}
#endif
${WIDE}${LAVA}${SWASH}
// A layer this thick hides whatever was there, however high that stands.
#define SHUT .93
#ifdef LROAD
#define ROADAT roadAt(g,w.y,up,wob)
#else
#define ROADAT 0.
#endif
void lay(float l,float k,vec2 p,vec2 dx,vec2 dy,float tile,float bump,vec3 tint,vec3 U,vec3 V){if(k<.004)return;
vec4 a=textureGrad(surfA,vec3(p/tile,l),dx/tile,dy/tile);vec4 b=textureGrad(surfB,vec3(p/tile,l),dx/tile,dy/tile);if(l>4.5&&l<5.5)gAsh=a.a;
k=smoothstep(.26,.74,k+(a.a-gH)*2.6*k*(1.-k));vec2 s=b.xy*2.-1.;gC=mix(gC,a.rgb*a.rgb*tint,k);gS=mix(gS,(U*s.x+V*s.y)*bump,k);gH=mix(gH,a.a,k);gR=mix(gR,b.z,k);}
// Wind has combed the snow into long low ridges, blue in their lee, and loose grains lie on top.
void drifts(vec2 g,vec2 gx,vec2 gy,float k){float fw=length(gx)+length(gy);float by=k*landEnv.z*(1.-sst(.03,.12,fw));gI=max(gI,k);mat2 m=mat2(.33,.36,-.16,.74);
// Broad banks, which carry from far off: shaded on the side away from the sun, and blue where they are low.
float bank=k*(1.-sst(.12,.45,fw));if(bank>.01){vec4 b=textureGrad(surfA,vec3(m*g*.09,${LAYER.noise}.),m*gx*.09,m*gy*.09);vec2 bs=(textureGrad(surfB,vec3(m*g*.09,${LAYER.noise}.),m*gx*.09,m*gy*.09).xy*2.-1.)*m;
gS+=vec3(bs.x,0.,bs.y)*.8*bank;gC*=mix(vec3(1.),mix(vec3(.86,.915,.99),vec3(1.03,1.02,1.),sst(.3,.7,b.r)),bank*.8);}if(by<.01)return;
vec2 q=m*g+.11*sin(g.yx*vec2(.9,1.3)+1.7*sin(g*.37));vec4 r=textureGrad(surfA,vec3(q*.42,${LAYER.noise}.),m*gx*.42,m*gy*.42);vec2 s=(textureGrad(surfB,vec3(q*.42,${LAYER.noise}.),m*gx*.42,m*gy*.42).xy*2.-1.)*m;
gS+=vec3(s.x,0.,s.y)*1.1*by;gC*=mix(vec3(1.),mix(vec3(.76,.85,.97),vec3(1.07,1.05,1.02),sst(.25,.8,r.a*.7+r.r*.3)),by*.85);
float fin=by*(1.-sst(.004,.014,fw));if(fin>.01){vec4 z=textureGrad(surfA,vec3(g*3.1,${LAYER.noise}.),gx*3.1,gy*3.1);vec2 zs=textureGrad(surfB,vec3(g*3.1,${LAYER.noise}.),gx*3.1,gy*3.1).xy*2.-1.;gC*=1.+.2*(z.b-.5)*fin;gS+=vec3(zs.x,0.,zs.y)*.35*fin;}}
// The same line as roadX() of the rules, and how much of the ground is road; the courts lie on top of its ends.
float alongRoad(vec2 g){return abs(g.x-22.-2.*sin(g.y*.08)*sst(13.,-3.,g.y));}
float roadAt(vec2 g,float y,float up,float wob){float k=(1.-sst(1.7,2.35,alongRoad(g)+wob*.7))*sst(-62.,-58.,g.y)*step(g.y,16.);k=max(k,(1.-sst(1.6,2.25,abs(g.y-40.)+wob*.7))*sst(-54.,-51.,g.x)*(1.-sst(-10.,-8.,g.x)));return k*sst(2.4,2.9,y)*sst(.6,.78,up);}
// Snow settles where the sky is open, thinner on trodden stone.
float snowAt(float open,float y,float up,float trod,float n2,float n3,float n){float cv=airWet.y*open*sst(.25,.8,y+n3*.25);return clamp(cv*1.5-(1.-up)*1.5-.42*(1.-cv)*(.4+n3)-trod*(1.5-.3*airWet.z-.5*n2-.3*n3-.18*n),0.,1.);}
float disc(vec2 p,vec2 c,float r,float w){return 1.-sst(r-w,r+w,length(p-c));}
/** Stones of a pavement: x distance to the joint, y a number for the stone, zw which way its edge leans. */
vec4 rings(vec2 d){float r=length(d);vec2 R=d/max(r,1e-3);vec2 T=vec2(-R.y,R.x);float k=floor(r/1.15);float n=max(6.,floor(k*5.2));float u=atan(d.y,d.x)/6.28318*n+k*.5;float a=fract(r/1.15);float b=fract(u);float h=kh(vec3(mod(floor(u),n),k,3.));float ra=1.15;float rb=r*6.28318/n;float part=0.;
// Some stones are laid in two pieces, side by side or one behind the other.
if(h>.74){b*=2.;part=1.+floor(b);b=fract(b);rb*=.5;}else if(h>.5&&k>2.5){a*=2.;part=3.+floor(a);a=fract(a);ra*=.5;}float er=min(a,1.-a)*ra;float es=min(b,1.-b)*rb;
return vec4(min(er,es),fract(h*5.+part*.382),er<es?R*(a<.5?-1.:1.):T*(b<.5?-1.:1.));}
${AURORA}${POND_ICE}vec4 slabs(vec2 p){vec2 c=floor(p);vec2 f=p-c;float h=kh(vec3(c,7.));vec2 z=h<.5?vec2(1.):h<.7?vec2(.5,1.):h<.9?vec2(1.,.5):vec2(.5);vec2 i=floor(f/z);vec2 q=f-i*z;vec2 e=min(q,z-q);
return vec4(min(e.x,e.y),kh(vec3(c*2.+i,5.)),e.x<e.y?vec2(q.x<z.x*.5?-1.:1.,0.):vec2(0.,q.y<z.y*.5?-1.:1.));}
void pave(vec4 s,float k,vec2 g,vec2 gx,vec2 gy,vec3 col,vec3 joint,float wide,float glaze){if(k<.004)return;float fw=length(gx)+length(gy);vec2 p=g+floor(s.y*64.)*vec2(.37,.61);
// Blades from the side lean over the first stones.
k=clamp(k+(.4-gH)*3.4*k*(1.-k),0.,1.);
vec4 a=textureGrad(surfA,vec3(p/2.,${LAYER.stone}.),gx/2.,gy/2.);vec4 b=textureGrad(surfB,vec3(p/2.,${LAYER.stone}.),gx/2.,gy/2.);vec2 e=(b.xy*2.-1.)*.5;vec3 c=a.rgb*a.rgb*1.35*col*(.8+.36*s.y);
// From close by: corners broken off, a crack here and there, grain, and what grows in the joints.
float by=landEnv.z*(1.-sst(.008,.03,fw));float crack=0.;if(by>.01){vec4 z=textureGrad(surfA,vec3(g*.83+.21,${LAYER.noise}.),gx*.83,gy*.83);
s.x-=by*(1.-glaze)*(.034*sst(.5,.74,z.b)*sst(.45,.62,z.r)+.05*(.6-a.a))*sst(.12,.0,s.x);
if(glaze<.5&&fract(s.y*17.3)>.72){float ca=s.y*37.;float cd=dot(g,vec2(cos(ca),sin(ca)))+.26*(z.r-.5)+.09*(z.b-.5)+.05*(z.a-.5);cd=abs(fract(cd/1.7+s.y*7.)-.5)*1.7;crack=by*(1.-sst(.0015,.004+fw*1.1,cd))*sst(.0,.02,s.x);}
vec4 f=textureGrad(surfA,vec3(p*2.3+.4,${LAYER.stone}.),gx*2.3,gy*2.3);vec2 fs=textureGrad(surfB,vec3(p*2.3+.4,${LAYER.stone}.),gx*2.3,gy*2.3).xy*2.-1.;c*=mix(1.,f.g*f.g/.74,.6*by*(1.-.6*glaze));e+=fs*.5*by*(1.-.8*glaze);
if(s.x<wide+.02){vec4 m=textureGrad(surfA,vec3(g*1.15,${LAYER.grass}.),gx*1.15,gy*1.15);float green=sst(.0,.06,joint.g-joint.r);joint=mix(joint,mix(joint*(.45+1.1*z.b),m.rgb*m.rgb*vec3(.8,1.,.55)*1.15,green*sst(.36,.56,z.g)),by);}}
float j=clamp((s.x-wide)/max(mix(.022,.007,by),fw)+.5,0.,1.);float far=sst(.12,.5,fw);j=mix(j,.92,far);float lip=(1.-sst(wide,wide+.075,s.x))*(1.-far);float rim=(1.-sst(wide,wide+.02,s.x))*by;
c*=1.+.2*lip+.12*rim;c*=1.-.62*crack;c=mix(joint*(.7+.6*a.a),c,j);e=mix(vec2(0.),e,j)+s.zw*(lip*mix(.55,.3,by)+rim*.75)*j;
gC=mix(gC,c,k);gS=mix(gS,vec3(e.x,0.,e.y),k);gR=mix(gR,mix(.95,mix(b.z-.2+.12*s.y,.3+.2*s.y,glaze),j),k);gH=mix(gH,j*.6,k);gO=mix(gO,mix(mix(.62,.4,by),1.,sst(-.02,.05,s.x-wide))*(1.-.4*crack),k*(1.-far));}`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
vec3 w=vW;vec2 g=w.xz;vec3 wx=dFdx(w);vec3 wy=dFdy(w);vec2 gx=wx.xz;vec2 gy=wy.xz;vec3 N0=normalize(vN);float up=N0.y;
${GRASS}
vec4 nc=wide(texture(surfA,vec3(g.yx*.27+.7,${LAYER.noise}.)));float n3=nc.b;gN=n3;float n4=na.g;
#ifdef LCOLD
float cold=sst(66.,40.,length(g-vec2(-104.,-96.))+n3*3.);
#else
const float cold=0.;
#endif
#ifdef LHOT
float hot=sst(64.,42.,length(g-vec2(130.,-74.))+n3*3.);
#else
const float hot=0.;
#endif
#ifdef LDRY
float dry=sst(46.,30.,length(g-vec2(128.,72.))+n3*4.);
#else
const float dry=0.;
#endif
float damp=sst(.55,.12,w.y+n2*.16);
vec3 tnR=grass/vec3(.135,.25,.055);
float wob=(nc.r-.5)*.55+(n3-.5)*.2;
// Paved places first: where they cover everything, the ground below is not computed at all.
float flat1=step(2.6,w.y)*step(.8,up);
#ifdef LMARKET
float mk=(1.-sst(25.3,25.65,length(g-vec2(14.,38.))+wob*.25))*flat1;
#else
const float mk=0.;
#endif
#ifdef LYARD
vec2 hd=g-vec2(-72.,40.);float hr=length(hd);float hs=min(hr-8.6,max(min(min(abs(hd.x),abs(hd.y))-1.5,17.6-hr),hr-20.4));float hm=(1.-sst(-.17,.17,hs+wob*.4))*flat1;
#else
const float hm=0.;
#endif
#ifdef LHILL
float hp=(1.-sst(13.3,13.7,length(g-vec2(24.,-62.))+wob*.3))*sst(23.,23.8,w.y);
#else
const float hp=0.;
#endif
// The festival ground: the same place as FAIR of the rules.
#ifdef LFAIR
vec2 fd=g-vec2(-6.,11.4);vec2 fe=vec2(.8*fd.x-.6*fd.y,.6*fd.x+.8*fd.y);float fo=max(abs(fe.x)-12.,abs(fe.y)-8.);float mf=(1.-sst(-.07,.07,fo+wob*.08))*flat1*(1.-mk);
#else
const float mf=0.;
#endif
// Where snow has closed over everything nobody sees what lies below, and none of it is worked out.
bool shut=false;if(airWet.y>.6){float gt=mf>.004?mf:ROADAT;shut=snowAt(airOpen(vPositionW)*(1.-hot)*(1.-cold),w.y,up,max(gt,max(mk,max(hm,hp))),n2,n3,nb.a)>SHUT;if(shut)gT=gt;}
// Nobody sees the snow under the ice.
#ifdef LPOND
float po=abs(g.x-(${POND.x}.))<14.&&abs(g.y-(${POND.z}.))<14.?offPond(g):99.;
#else
const float po=99.;
#endif
if(!shut){
if(po>-1.6&&max(mk,max(hm,max(hp,mf)))<.999){
#ifdef LMEADOW
float gr=sst(.8,1.75,w.y+n2*.8-.4)*(1.-dry*.93)*(1.-sst(.05,.6,cold))*(1.-sst(.05,.6,hot));
#else
const float gr=0.;
#endif
// Where grass, snow or ash are closed, nobody sees the sand under them, nor the grass under grass that lies the other way.
if(max(gr,max(cold*sst(.3,1.1,w.y+n2*.5),hot*sst(.2,1.,w.y+n2*.4)))<SHUT){${lay('sand', '1.', 'mix(vec3(.88,.86,.84),vec3(1.05,1.01,.95),n2)', 0.5)}}
#ifdef LMEADOW
if(gr>.003){vec3 tn=tnR;mat2 r2=mat2(.8,.6,-.6,.8);float sw=sst(.35,.65,nb.a*1.2-.2);
if(sw<1.||gr<SHUT){${lay('grass', 'gr', 'tn', 0.62)}}
if(sw>.01){vec3 c0=gC;vec3 s0=gS;float h0=gH;${lay('grass', 'gr', 'tn', 0.62, '(r2*g*.83+.37)', 'r2*gx*.83,r2*gy*.83', 'vec3(.8,0.,-.6)', 'vec3(.6,0.,.8)')}gC=mix(c0,gC,sw);gS=mix(s0,gS,sw);gH=mix(h0,gH,sw);}
// Drifts of daisies, each a handful of petals round a yellow eye.
float drift=sst(.62,.8,na.b+.18*nb.g-.06)*gr*(airYear.x+.8*airYear.y+.12*airYear.z);float fp=length(gx)+length(gy);if(drift>.01&&fp<.05){vec2 dq=g*5.2;vec2 di=floor(dq);float dk=kh(vec3(di,9.));vec2 df=dq-di-.5-.28*vec2(dk*2.-1.,fract(dk*13.)*2.-1.);float dr=length(df);float da=atan(df.y,df.x);
float on=step(1.-drift*.55,fract(dk*7.3))*(1.-sst(.02,.05,fp));float pet=sst(.2,.15,dr*(1.+.22*cos(da*6.+dk*9.)));vec3 dc=fract(dk*31.)<.72?vec3(.86,.85,.8):vec3(.82,.42,.55);gC=mix(gC,mix(dc,vec3(.85,.52,.05),sst(.075,.05,dr)),pet*on);gR=mix(gR,.7,pet*on);}}
#endif
#ifdef LCOLD
float sn=cold*sst(.3,1.1,w.y+n2*.5);${lay('snow', 'sn', 'vec3(.78,.82,.88)', 1.7)}if(sn>.004)drifts(g,gx,gy,sn);
#endif
#ifdef LHOT
float as=hot*sst(.2,1.,w.y+n2*.4);${lay('ash', 'as', 'vec3(1.05,.92,.88)', 0.8)}
// Black sand has blown over the plates and lies in their cracks.
if(as>.01&&landEnv.z>.5){float fw=length(gx)+length(gy);vec4 z=textureGrad(surfA,vec3(g*1.7+.4,${LAYER.noise}.),gx*1.7,gy*1.7);float heap=as*sst(.44,.62,nb.g*.55+n1*.25+.2*z.g+.22*(.45-gH));vec3 dust=mix(vec3(.030,.026,.030),vec3(.085,.068,.066),z.b);float chip=sst(.70,.74,z.b*.6+z.g*.4)*(1.-sst(.01,.05,fw));dust=mix(dust,vec3(.15,.115,.105),chip);
gC=mix(gC,dust,heap*.9);gS*=1.-.75*heap;gR=mix(gR,.96,heap);gH=mix(gH,.3+.3*z.b,heap);gC*=1.+.5*(z.b-.5)*(1.-heap)*as*(1.-sst(.02,.08,fw));}
#else
const float as=0.;
#endif
float cl=sst(.87,.70,up+(n3-.5)*.1)*(1.-cold*sst(.40,.58,na.g*.35+nb.r*.5+n3*.08+(up-.62)*1.1))*step(.15,w.y+n2*.3);
// Sand does not hold on the steep sides under water: a diver sees the rock of the island.
if(airTop.w>.5)cl=max(cl,sst(.74,.62,up+(n1-.5)*.34)*step(w.y,.4));
if(cl>.003){// Which way the rock is projected: along the face as it is, for at sharp cuts the smooth normal points elsewhere and the beds would be drawn out into stripes.
vec3 fn=normalize(cross(wx,wy)+vec3(0.,1e-9,0.));vec2 an=abs(N0.xz)*.6+abs(fn.xz);bool flt=abs(fn.y)>.86;float zx=flt?0.:sst(-.16,.16,an.x-an.y);vec3 rk=mix(mix(vec3(.88,.86,.86),vec3(1.12,1.06,.98),n1),vec3(.42,.34,.34),hot);rk=mix(rk,rk*vec3(.62,.86,.5),sst(.45,.75,n1)*sst(.5,.85,up)*sst(.3,.62,nb.g*.7+n3*.3)*(1.-hot)*(1.-cold));
vec2 pz=flt?w.xz:w.xy;vec2 zdx=flt?wx.xz:wx.xy;vec2 zdy=flt?wy.xz:wy.xy;vec3 zup=flt?vec3(0.,0.,1.):vec3(0.,1.,0.);vec2 px=w.zy;
${lay('rock', 'cl', 'rk', 0.95, 'pz', 'zdx,zdy', 'vec3(1.,0.,0.)', 'zup')}
if(zx>.01){vec3 c0=gC;vec3 s0=gS;${lay('rock', 'cl', 'rk', 0.95, 'px', 'wx.zy,wy.zy', 'vec3(0.,0.,1.)', 'vec3(0.,1.,0.)')}gC=mix(c0,gC,zx);gS=mix(s0,gS,zx);}
// From close by the big slabs show cracks, chips and grain of their own.
float rf=length(wx)+length(wy);float rn=(1.-sst(.014,.06,rf))*abs(zx*2.-1.)*cl;if(rn>.01){vec2 rp=zx>.5?px:pz;vec2 r1=zx>.5?wx.zy:zdx;vec2 r2=zx>.5?wy.zy:zdy;mat2 rm=mat2(.985,.174,-.174,.985)/${TILE[LAYER.chip]}.;vec3 rq=vec3(rm*rp+.37,${LAYER.chip}.);
vec4 ra=textureGrad(surfA,rq,rm*r1,rm*r2);vec2 rs=(textureGrad(surfB,rq,rm*r1,rm*r2).xy*2.-1.)*rm*3.;vec4 rg=wide(textureGrad(surfA,vec3(rp*2.3,${LAYER.noise}.),r1*2.3,r2*2.3));
float rc=ra.g*ra.g;gC*=mix(1.,rc*1.5*mix(.86,1.1,sst(.2,.8,rg.b*.6+rg.g*.4)),rn);float li=landEnv.z*rn*(1.-hot)*(1.-cold)*step(.6,w.y)*sst(.62,.72,rg.g*.5+rg.b*.22+n1*.34);gC=mix(gC,gC*mix(vec3(.98,1.12,.74),vec3(1.28,.92,.5),sst(.68,.8,n3)),li*.62);gS+=(zx>.5?vec3(0.,rs.y,rs.x):flt?vec3(rs.x,0.,rs.y):vec3(rs,0.))*3.2*rn;gH=mix(gH,gH*.5+ra.a*.6,rn);}}
float road=ROADAT;
gT=road;gD=(1.-gr)*(1.-cl)*(1.-.45*as)*(1.-road)*(1.-max(mk,max(hm,max(hp,mf))));
// Flagstones; along the edges some are missing.
#ifdef LROAD
if(road>.004){float side=g.y<16.&&g.y>-62.?alongRoad(g):99.;side=min(side,g.x>-56.&&g.x<-8.?abs(g.y-40.):99.);
vec4 s=slabs(g*.92+vec2(.3,.17));float keep=step(side+.5*s.y,2.02);
// Grass and earth creep over the outer stones, from the rim of each one inwards.
float verge=sst(.95,1.7,side+(nb.g-.5)*.9);keep*=1.-verge*(1.-.92*sst(.0,.2,s.x+(n3-.5)*.16));
${lay('grass', 'road*(1.-keep*.8)*.7', 'tnR', 0.5)}
float bald=road*(1.-keep)*sst(.42,.66,nb.r*.6+n3*.4)*.85;if(bald>.01){${lay('dirt', 'bald', 'vec3(.62,.60,.50)', 0.6)}}
pave(s,road*keep,g,gx,gy,mix(vec3(.60,.52,.41),vec3(.50,.43,.35),n1),mix(vec3(.13,.19,.06),vec3(.19,.17,.11),n3),.024,0.);}
#endif
}
#ifdef LMARKET
if(mk>.004){vec2 d=g-vec2(14.,38.);vec4 s=rings(d);float k=floor(length(d)/1.15);// Honey, grey and sand by turns, darker where many feet go.
float tone=fract(s.y*11.3);vec3 col=tone<.34?vec3(.54,.425,.315):tone<.72?vec3(.475,.41,.345):vec3(.41,.375,.34);col*=.86+.2*n1;col=mix(col,vec3(.50,.25,.17),step(abs(k-21.),.1)+step(abs(k-7.),.1));col=mix(col,vec3(.22,.38,.38),step(abs(k-14.),.1)*step(.5,fract(s.y*7.))+step(abs(k-3.),.1));
pave(s,mk,g,gx,gy,col,mix(vec3(.17,.145,.115),vec3(.15,.2,.075),sst(.42,.72,nb.b+.15*n3)),.018,0.);}
#endif
// Clay trodden hard by many feet, in a border of bricks, with lines of chalk for the tug of war.
#ifdef LFAIR
if(mf>.004){float in1=sst(-1.12,-1.02,fo);if(in1<.999){${lay('dirt', 'mf', 'mix(vec3(1.5,1.14,.88),vec3(1.95,1.54,1.18),n2)', 0.28)}
// So many feet leave few stones that stick out, and pale paths where most of them go.
vec3 even=mix(vec3(.30,.195,.12),vec3(.40,.285,.185),n1*.6+n2*.4);gC=mix(gC,even,(.45+.3*sst(.35,.7,n2+.2*n3))*mf);
float fp=length(gx)+length(gy);float rub=sst(.25,.6,n3*.6+gH*.5);vec2 ft=vec2(abs(fe.x),abs(fe.y+5.5));float chalk=max(sst(.055+fp,.045,abs(ft.x-2.))*sst(1.15,1.1,ft.y),sst(.075+fp,.06,ft.x)*sst(1.5,1.45,ft.y));gC=mix(gC,vec3(.72,.70,.64),chalk*rub*.8*mf);}
if(in1>.001){vec4 s=slabs(fe*2.3+vec2(.13,.42));s.x/=2.3;s.zw=vec2(.8*s.z+.6*s.w,.8*s.w-.6*s.z);float old=sst(.5,.8,nb.b+.2*n3);pave(s,mf*in1,g,gx,gy,mix(vec3(.62,.30,.19),vec3(.50,.27,.20),fract(s.y*9.7)),mix(vec3(.16,.13,.10),vec3(.14,.2,.07),old),.013,0.);}
gT=mf;}
#endif
#ifdef LYARD
if(hm>.004){float moss=sst(.45,.7,nb.b+.12*n3);vec3 col=mix(vec3(.55,.475,.38),vec3(.48,.40,.32),n1);vec4 s=slabs(g);
// A round court with a bean laid in coloured stone, four paths and a ring walk.
if(hr<8.6||hr>17.6){s=rings(hd);float k=floor(hr/1.15);col=mix(col,vec3(.44,.27,.20),step(abs(k-6.),.1)+step(abs(k-15.),.1));}
float gz=0.;float wj=.018;if(hr<4.6){float eg=length(vec2(hd.y/(1.32-.2*hd.x),(hd.x+.05)/1.95))-1.;vec2 ey=vec2(abs(hd.y)-.42,hd.x-.62);float eye=length(ey/vec2(.17,.27))-1.;
// Small glazed tiles: rows of waves round the bean, and the bean itself in rows of its own.
bool sea=eg>=0.&&hr<3.6;vec4 q=hr>3.6?rings(hd):sea?rings(hd*4.6):rings((hd+vec2(.05,0.))*vec2(5.,6.8)+vec2(0.,.01));if(hr<=3.6)q.x/=5.2;
float ed=min(min(abs(hr-4.6),abs(hr-3.6)),min(abs(eg)*1.3,abs(eye)*.2));s=vec4(min(ed,q.x),q.y,ed<q.x?vec2(0.):q.zw);float tk=fract(q.y*23.7);
float wave=sin(hr*8.7+1.3*sin(atan(hd.y,hd.x)*9.));vec3 blue=mix(vec3(.10,.27,.33),vec3(.24,.45,.43),sst(-.5,.7,wave));blue=tk>.93?vec3(.55,.62,.55):tk<.12?vec3(.07,.17,.28):blue*(.82+.36*tk);
vec3 gold=mix(vec3(.74,.43,.09),vec3(.84,.60,.20),tk);gold=mix(gold,vec3(.60,.27,.07),sst(-.26,-.12,eg)*.75);
col=eye<0.?vec3(.05,.04,.045)*(.7+.8*tk):eg<0.?gold:hr<3.6?blue:vec3(.60,.53,.43);if(hr<=3.6){gz=1.;wj=.007;}}
pave(s,hm,g,gx,gy,col,gz>.5?vec3(.36,.33,.28):mix(vec3(.21,.18,.13),vec3(.15,.22,.08),moss),wj,gz);}
#endif
#ifdef LHILL
if(hp>.004)pave(rings(g-vec2(24.,-62.)),hp,g,gx,gy,vec3(.50,.46,.42),vec3(.13,.13,.11),.02,0.);
#endif
gC*=.88+.24*n4;
{float fw=length(gx)+length(gy);float fin=landEnv.z*(1.-sst(.004,.016,fw))*(1.-max(max(mk,hm),max(hp,gI)))*(1.-.8*gT);if(fin>.01){vec4 z=textureGrad(surfA,vec3(g*2.9+.13,${LAYER.noise}.),gx*2.9,gy*2.9);vec2 zs=textureGrad(surfB,vec3(g*2.9+.13,${LAYER.noise}.),gx*2.9,gy*2.9).xy*2.-1.;gC*=1.+.42*(z.b*.6+z.g*.4-.5)*fin;gS+=vec3(zs.x,0.,zs.y)*.3*fin*step(.7,up);}}
// What the trees let go of lies about in drifts: petals in spring, leaves in autumn, thicker on grass than where people walk.
#ifdef LMEADOW
float shed=airYear.x*.42+airYear.z;float lf=length(gx)+length(gy);if(shed>.02&&lf<.07&&up>.8&&w.y>1.6&&cold<.5&&hot<.5){float trod=max(gT,max(mk,max(hm,hp)));float heap=sst(mix(.46,.57,airYear.x),.8,nb.a*.7+na.g*.35)*(1.-.45*trod)+mix(.05,.012,airYear.x);
for(int k=0;k<2;k++){vec2 lq=(g+float(k)*vec2(3.7,1.9))*mix(2.7,4.6,airYear.x);vec2 li=floor(lq);float lh=kh(vec3(li,11.+float(k)));if(fract(lh*7.7)>heap*shed*1.25)continue;vec2 lp=lq-li-.5-.34*vec2(lh*2.-1.,fract(lh*13.)*2.-1.);float la=lh*40.;lp=mat2(cos(la),sin(la),-sin(la),cos(la))*lp;
// Two arcs that meet in a point, with a rib down the middle.
float half0=.115*(1.-pow(abs(lp.x)/.23,2.))*mix(1.,1.25,airYear.x);float in0=sst(-.012-lf,.012+lf,half0-abs(lp.y))*step(abs(lp.x),.23);if(in0<.01)continue;float pick=fract(lh*31.);
vec3 lc=airYear.x>.5?mix(vec3(.82,.34,.46),vec3(.86,.55,.62),pick):pick<.4?vec3(.62,.30,.04):pick<.7?vec3(.56,.16,.03):pick<.88?vec3(.42,.08,.03):vec3(.36,.22,.07);
lc*=.82+.3*sst(.0,.03,abs(lp.y));in0*=1.-sst(.035,.07,lf);gC=mix(gC,lc,in0);gR=mix(gR,.75,in0);gH=mix(gH,.7,in0);gO=mix(gO,1.,in0);}}
#endif
}
// Weather: water darkens the ground and stands in hollows.
if(airWet.x+airWet.y>.004){float op=airOpen(vPositionW);float trod=max(gT,max(mk,max(hm,hp)));
float sk=snowAt(op*(1.-hot)*(1.-cold),w.y,up,trod,n2,n3,nb.a);if(sk>.004){${lay('snow', 'sk', 'mix(mix(vec3(.94,.90,.845),vec3(.93,.895,.85),airMood.x),vec3(.84,.865,.91),airSun.w)', 1.5)}drifts(g,gx,gy,sk*(1.-.7*trod));gO=mix(gO,1.,sk);gD=max(gD,sk*(1.-.7*trod));}
float wt=airWet.x*op*(1.-sk)*(1.-.65*hot)*step(0.,w.y);float dip=na.g*.45+nb.r*.55+.12*(n3-.5);gP=sst(.60,.67,dip+.07*trod)*sst(.975,.992,up)*sst(.35,1.,wt)*sst(1.2,1.7,w.y);
gC*=mix(1.,.6,wt);gR=mix(gR,min(gR,mix(.5,.3,trod)),wt*.8);gC*=mix(1.,.62,gP);gR=mix(gR,.06+.2*airMood.x,gP);gS*=1.-.94*gP;gO=mix(gO,1.,gP);gF=max(gP,wt*trod*.6);gL=1.-.34*gF;gP=max(gP,wt*trod*.35);
if(airWet.w>.03&&gP>.02&&length(gx)+length(gy)<.03){for(int k=0;k<3;k++){vec2 rq=g*(2.1+.5*float(k))+float(k)*3.7;vec2 ri=floor(rq);float rh=kh(vec3(ri,float(k)));float rt=fract(landEnv.x*1.15+rh*7.);if(rh>airWet.w)continue;vec2 rf=rq-ri-.5-.3*vec2(fract(rh*17.)-.5,fract(rh*31.)-.5);float rr=length(rf);float rw=(rr-rt*.42)*26.;gS.xz+=rf/max(rr,.02)*sin(rw)*exp(-rw*rw*.16)*(1.-rt)*.5*gP;}}}
#ifdef PRINTS
// What has walked and rolled here: pressed into snow, sand and ash. Waves wash it away.
{float pk=gD*sst(.3,.62,w.y)*sst(printAt.z,printAt.z*.7,max(abs(g.x-printAt.x),abs(g.y-printAt.y)));if(pk>.01){vec2 pq=g*printAt.w;float pe=1./float(textureSize(printMap,0).x);float p0=pressed(pq);
vec3 ps=vec3(p0-pressed(pq+vec2(pe,0.)),0.,p0-pressed(pq+vec2(0.,pe)));float pd=clamp(-p0,0.,1.)*pk;gS=gS*(1.-.6*pd)+ps*.05*printAt.w/pe*pk;
gC*=mix(vec3(1.),mix(vec3(.62,.58,.55),vec3(.66,.79,.96),clamp(gI,0.,1.)),pd);gO*=1.-.25*pd;}}
#endif
#ifdef LPOND
if(po<.6){float pk=1.-sst(-.12,.10,po+.5*(n3-.5));if(pk>.004)pondIce(g,gx,gy,vEyePosition.xyz,pk,po);}
#endif
#ifdef LSHORE
gR=mix(gR,.34,damp*.8);gC*=mix(1.,.55,damp*(1.-airTop.w));
// The end of each wave: a sheet of water runs up, white at its rim, and slides back. It leaves a thread of froth where it turned, and a sheen on what it wetted.
if(airTop.w<.5&&w.y<.62&&w.y>-.06){float run=swashRun(g,0.,landEnv.x)-.09;float age=fract(run);float gale=1.+.7*airWet.z;float size=swashSize(floor(run));float fw=length(gx)+length(gy);vec4 z=wide(textureGrad(surfA,vec3(g*.62+.3,${LAYER.noise}.),gx*.62,gy*.62));
float lip=(z.g-.5)*.09+(z.b-.5)*.05*up;float comes=sst(.9,1.,age)*swashSize(floor(run)+1.);float most=${REACH}*gale*size+lip;float edge=.012+${REACH}*gale*size*swashUp(age)+lip*(.45+.55*swashUp(age))+.03*max(comes,size*sst(.2,.0,age));float wide1=.012+fw*.5*(1.-up);
float film=sst(wide1,-wide1,w.y-edge)*step(.02,age+.02);float wetted=sst(.03,-.03,w.y-most)*step(.2,age)*(1.-sst(.3,1.,age));
float white=0.;if(max(film,wetted)>.01){vec2 lq=swashAt(g+w.y*2.*(1.-up));float big=holes(lq,landEnv.x);float small=holes(lq*2.7+3.7,landEnv.x);float fresh=max(sst(.75,.05,age)*size,comes);float lift=clamp(w.y/max(edge,.02),0.,1.);
// The same froth as on the sea beside it, thickest at the rim that runs up.
float k=(.34+.5*fresh)*.925*mix(1.,.8,lift)+.5*sst(.045,.006,edge-w.y)*(1.-sst(.2,.55,age));white=film*frothOf(k,big,small,fw*2.)*sst(.04,.4,k);
// What stays behind where it turned.
float tide=sst(.02+fw*.2,.004,abs(w.y-most))*step(.24,age)*(1.-sst(.3,.95,age));white=max(white,tide*sst(.3,.6,max(big,small*.9))*.8);}
float shine=max(film,wetted*.8);
gC*=mix(1.,.72,shine);gC=mix(gC,vec3(.80,.87,.92),white*.9);gR=mix(mix(gR,.1,shine),.8,white);gS*=1.-.9*shine;gP=max(gP,shine*(1.-white)*.75*step(.5,up));gH=mix(gH,.7,shine);}
// From above the deep swallows the bed; whoever is down there sees it as it is.
if(airTop.w<.5){gC=mix(gC,gC*vec3(.5,.72,.74),sst(.2,-.9,w.y));gC=mix(gC,vec3(.03,.09,.13),sst(-1.4,-9.,w.y));}else gC*=mix(vec3(1.),vec3(.86,.82,.74),sst(.2,-.9,w.y));
#endif
#ifdef LHOT
if(hot>.01)lava(w,wx,wy,N0);
#endif
surfaceAlbedo=gC;`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: 'normalW=normalize(normalW+gS);',
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: 'metallicRoughness.g=clamp(gR,.2,1.);',
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
// Standing water shows the sky, the low sun and the lanterns along the street.
if(gP>.01){vec3 pv=normalize(vPositionW-vEyePosition.xyz);vec3 pr=reflect(pv,normalW);pr.y=abs(pr.y)+.01;float pf=.03+.97*pow(1.-max(dot(-pv,normalW),0.),5.);vec3 pc=(airSky(pr)+airGlow(pr))*mix(1.,.5,airMood.x*.5);if(gM>.01&&airSun.w>.05)pc+=aurora(pr)*airSun.w*(1.-.97*airMood.x)*1.6*gM;
finalEmissive+=pc*pf*gP;}
// Each lantern draws a long streak towards the eye on wet stone, and a clear picture of itself in a puddle.
if(gF>.02&&landEnv.y>.5){vec3 pv=normalize(vPositionW-vEyePosition.xyz);vec3 pr=reflect(pv,normalize(vec3(gS.x*.3,1.,gS.z*.3)));vec2 ph=normalize(pr.xz+1e-4);float pe=pr.y/max(length(pr.xz),.05);float still=sst(.75,1.,gF);float ps=mix(34.,130.,still);float pt=mix(1.3,9.,still);vec3 glim=vec3(0.);
for(int i=0;i<${GLEAMS};i++){if(float(i)>=landEnv.y)break;vec3 l=gleamAt[i].xyz-vPositionW;if(l.y<0.||dot(ph,l.xz)<0.)continue;float dd=max(dot(l.xz,l.xz),.09);float side=ph.x*l.z-ph.y*l.x;side*=side*ps/dd;
// Most of them hang too far to the side for this spot.
if(side>8.)continue;float de=(l.y*inversesqrt(dd)-pe)/(.35+pe);glim+=gleamC[i].rgb*exp(-side-de*de*pt)/(1.+dd*.006);}
finalEmissive+=glim*(.17+.9*pow(1.-max(-pv.y,0.),4.))*gF;}
// Grains of ice flash one by one as the eye goes past.
if(gI>.1&&landEnv.z>.5){vec3 iv=normalize(vEyePosition.xyz-vPositionW);vec3 ih=normalize(iv+airDir.xyz);float fw=length(dFdx(vW.xz))+length(dFdy(vW.xz));float glint=0.;for(int k=0;k<2;k++){float ic=k==0?55.:19.;float seen=1.-sst(.35,1.1,fw*ic);if(seen<.01)continue;vec2 iq=vW.xz*ic;vec2 ii=floor(iq);vec3 h=vec3(kh(vec3(ii,21.)),kh(vec3(ii,22.)),kh(vec3(ii,23.)));vec3 n=normalize(vec3(h.x-.5,.75,h.y-.5));glint+=seen*pow(max(dot(n,ih),0.),900.)*step(.55,h.z)*sst(.42,.1,length(iq-ii-.5-.4*(h.xy-.5)));}
finalEmissive+=airSun.rgb*glint*gI*7.*clamp(finalDiffuse.g*1.6,0.,1.);}
float ao=gO*mix(1.,.62+.6*gH,.6);finalIrradiance*=ao;finalAmbient*=ao;
#ifdef LHOT
finalEmissive+=gV;if(gW>.01)finalEmissive+=embers(vW,gAsh);
#endif
`,
    };
  }
}
export interface LandMaterial {
  mat: PBRMaterial;
  /** `wet`: how much of the lantern light shines back from wet ground, 0 by day and on dry ground. `shines`: whether it can do so into the picture from there. */
  set(time: number, spots: readonly LampSpot[], eye: { x: number; y: number; z: number }, wet: number, shines: (s: LampSpot) => boolean): void;
}
export function landMaterial(scene: Scene, air: Air, surf: Surfaces, fine: boolean, prints: Prints | null): LandMaterial {
  const m = new PBRMaterial('land', scene);
  m.metallic = 0;
  m.roughness = 0.94;
  m.specularIntensity = 0.5;
  m.maxSimultaneousLights = 2;
  const p = new LandPlugin(m, surf, prints);
  p.fine = fine;
  breathe(m, air, { lit: 'gO*gL' });
  const near: { s: LampSpot; d: number }[] = [];
  return {
    mat: m,
    set(time, spots, eye, wet, shines) {
      p.time = time;
      p.gleams = 0;
      if (wet < 0.02) return;
      near.length = 0;
      for (const s of spots) {
        const d = Math.hypot(s.x - eye.x, s.z - eye.z);
        if (d < 48 && s.k > 0.25) near.push({ s, d });
      }
      near.sort((a, b) => a.d - b.d);
      const n = Math.min(GLEAMS, near.length);
      // The farthest one fades out before another takes its place.
      const last = near.length > GLEAMS ? near[GLEAMS].d : 48;
      for (let i = 0; i < n; i++) {
        const { s, d } = near[i];
        if (!shines(s)) continue;
        const k = wet * Math.min(1.6, s.k) * Math.min(1, ((last - d) / last) * 4);
        const c = s.c ?? PAPER;
        const most = Math.max(c[0], c[1], c[2]);
        const to = p.gleams++ * 4;
        p.gleamAt.splice(to, 3, s.x, s.y, s.z);
        p.gleamC.splice(to, 3, (c[0] / most) * k, (c[1] / most) * k, (c[2] / most) * k);
      }
    },
  };
}
