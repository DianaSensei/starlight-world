import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';

export const NOISE = `
float kh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float kn(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(kh(i),kh(i+vec3(1,0,0)),f.x),mix(kh(i+vec3(0,1,0)),kh(i+vec3(1,1,0)),f.x),f.y),mix(mix(kh(i+vec3(0,0,1)),kh(i+vec3(1,0,1)),f.x),mix(kh(i+vec3(0,1,1)),kh(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;

/** Surface data travels in vertex attributes, so every model of the game shares this one material. */
class KitPlugin extends MaterialPluginBase {
  glow = 1;
  time = 0;
  constructor(m: PBRMaterial, private readonly detail: boolean) {
    super(m, 'Kit', 200, { KIT: false });
    this._enable(true);
  }
  getClassName(): string {
    return 'KitPlugin';
  }
  prepareDefines(d: Record<string, unknown>): void {
    d.KIT = true;
  }
  getAttributes(a: string[]): void {
    a.push('kCol', 'kSurf', 'iPaint', 'iFx');
  }
  getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return { ubo: [{ name: 'kitEnv', size: 4, type: 'vec4' }], fragment: 'uniform vec4 kitEnv;' };
  }
  bindForSubMesh(u: UniformBuffer): void {
    u.updateFloat4('kitEnv', this.glow, this.time, 0, 0);
  }
  getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex')
      return {
        CUSTOM_VERTEX_DEFINITIONS: 'attribute vec3 kCol;attribute vec4 kSurf;attribute vec4 iPaint;attribute vec4 iFx;varying vec3 vK;varying vec4 vS;varying vec4 vP;varying vec4 vF;varying vec3 vL;',
        CUSTOM_VERTEX_MAIN_END: 'vK=kCol;vS=kSurf;vP=iPaint;vF=iFx;vL=position;',
      };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `varying vec3 vK;varying vec4 vS;varying vec4 vP;varying vec4 vF;varying vec3 vL;${NOISE}`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
surfaceAlbedo=vK*mix(vec3(1.),vP.rgb,vS.w);
${this.detail ? `
if(abs(vS.x-.72)<.012){float g=kn(vL*vec3(9.,46.,46.));float g2=kn(vL.zxy*vec3(7.,30.,30.)+4.);surfaceAlbedo*=.84+.22*g+.12*g2;}
else if(vS.x>.93){surfaceAlbedo*=.86+.26*kn(vL*21.);}
else if(abs(vS.x-.85)<.012){surfaceAlbedo*=.93+.1*kn(vL*vec3(40.,9.,40.));}
` : ''}
vec3 hot=vF.x<.5?mix(vec3(.05,.55,.35),vec3(1.,.72,.1),vF.x*2.):mix(vec3(1.,.72,.1),vec3(1.,.08,.05),min(1.,vF.x*2.-1.));
surfaceAlbedo=mix(surfaceAlbedo,hot,vF.x>0.?.78:0.);
surfaceAlbedo=mix(surfaceAlbedo,vec3(1.),vF.y*.5);`,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: 'metallicRoughness=vec2(vS.y,vS.x);',
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
vec3 kc=vK*mix(vec3(1.),vP.rgb,vS.w);
finalEmissive+=kc*vS.z*vP.w*kitEnv.x;
if(vF.x>0.)finalEmissive+=mix(vec3(0.),vec3(.8,.1,.03),clamp(vF.x*1.6-.8,0.,1.))*(.6+.4*sin(kitEnv.y*7.));
finalEmissive+=vec3(vF.y*.25);`,
    };
  }
}

export interface KitMaterial {
  mat: PBRMaterial;
  set(glow: number, time: number): void;
}
export function kitMaterial(scene: Scene, lights: number, detail: boolean, name = 'kit'): KitMaterial {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.White();
  m.metallic = 0;
  m.roughness = 1;
  m.maxSimultaneousLights = lights;
  m.environmentIntensity = 1;
  const p = new KitPlugin(m, detail);
  return {
    mat: m,
    set(glow, time) {
      p.glow = glow;
      p.time = time;
    },
  };
}

/** Colour of meadow at world point `w`; the lawn and the ground below it share this. */
export const GRASS = `
mat3 rt=mat3(.8,.36,-.48,-.6,.48,-.64,0.,.8,.6);
float n1=kn(w*.09)*.7+kn(rt*w*.21)*.3;float n2=kn(w*.5)*.6+kn(rt*w*1.3)*.4;
vec3 grass=mix(vec3(.10,.27,.09),vec3(.25,.42,.12),n1*.75+n2*.35);grass=mix(grass,vec3(.36,.42,.14),sst(.62,.8,n2)*.45);`;

/** Ground colours come from height, slope and climate, computed per pixel. */
class LandPlugin extends MaterialPluginBase {
  constructor(m: PBRMaterial) {
    super(m, 'Land', 200, { LAND: false });
    this._enable(true);
  }
  getClassName(): string {
    return 'LandPlugin';
  }
  prepareDefines(d: Record<string, unknown>): void {
    d.LAND = true;
  }
  getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: 'varying vec3 vW;varying vec3 vN;', CUSTOM_VERTEX_MAIN_END: 'vW=position;vN=normal;' };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `varying vec3 vW;varying vec3 vN;${NOISE}
float sst(float a,float b,float x){return smoothstep(a,b,x);}
float ring(vec2 p,vec2 c,float r,float w){return 1.-sst(r-w,r+w,length(p-c));}
vec3 pave(vec2 p,vec2 c,vec3 a,vec3 b){vec2 d=p-c;float r=length(d);float t=atan(d.y,d.x);float k=floor(r/1.15);float n=max(6.,floor(k*5.2));float u=t/6.28318*n+k*.5;float e=min(fract(r/1.15),1.-fract(r/1.15))*1.15;float s=min(fract(u),1.-fract(u))*r*6.28/n;float j=sst(.0,.07,min(e,s));return mix(b,a*(.82+.3*kh(vec3(floor(u),k,3.))),j);}`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
vec3 w=vW;vec2 g=w.xz;float up=normalize(vN).y;
${GRASS}
vec3 wf=rt*w;float n3=kn(wf*2.7)*.42+kn(rt*wf*6.1)*.33+kn(wf*15.)*.25;
float cold=sst(66.,40.,length(g-vec2(-104.,-96.)));float hot=sst(64.,42.,length(g-vec2(130.,-74.)));float dry=sst(46.,30.,length(g-vec2(128.,72.)));
vec3 sand=mix(vec3(.68,.55,.33),vec3(.80,.68,.45),n2);
vec3 rock=mix(vec3(.24,.23,.24),vec3(.42,.39,.37),n2*.6+n3*.4);
vec3 snow=mix(vec3(.74,.82,.93),vec3(.95,.97,1.),n2);
vec3 ash=mix(vec3(.10,.085,.09),vec3(.24,.19,.18),n2*.7+n3*.3);
grass=mix(grass,sand,dry*.85);
vec3 c=mix(sand,grass,sst(.7,1.7,w.y+n2*.7-.35));
c=mix(c,snow,cold*sst(.2,1.2,w.y));c=mix(c,ash,hot*sst(.1,1.,w.y));
float cliff=sst(.86,.68,up+n3*.06);c=mix(c,mix(rock,ash*1.3,hot),cliff*(1.-cold*.4));
float wob=(kn(w*1.7)-.5)*.55+(n3-.5)*.12;
float hp=ring(g,vec2(24.,-62.),13.5,2.5);
float mk=ring(g,vec2(14.,38.),25.5+wob*.3,.09);float hm=ring(g,vec2(-72.,40.),20.5+wob,.14);
float road=(1.-sst(1.95,2.3,abs(g.x-22.-2.*sin(g.y*.08))+wob*.7))*sst(-62.,-58.,g.y)*sst(15.,12.,g.y);
road=max(road,(1.-sst(1.85,2.15,abs(g.y-40.)+wob*.7))*sst(-54.,-51.,g.x)*(1.-sst(-10.,-8.,g.x)));
vec3 dirt=mix(vec3(.44,.32,.2),vec3(.58,.45,.29),n2*.6+n3*.4);
c=mix(c,dirt,road*.85*sst(2.4,2.9,w.y));
if(w.y>2.6){vec3 pm=pave(g,vec2(14.,38.),vec3(.52,.47,.46),vec3(.26,.22,.22));c=mix(c,pm,mk);
vec3 yard=mix(vec3(.53,.42,.28),vec3(.62,.51,.35),n2);vec2 q=abs(fract(g/2.)-.5);yard*=.86+.14*sst(.0,.03,.5-max(q.x,q.y));c=mix(c,yard,hm*.92);}
c=mix(c,pave(g,vec2(24.,-62.),vec3(.5,.49,.5),vec3(.25,.24,.26)),hp*sst(23.,23.8,w.y));
c=mix(c,c*vec3(.42,.5,.5),sst(.45,-.15,w.y));c=mix(c,vec3(.03,.09,.13),sst(-1.,-9.,w.y));
float lava=sst(9.,6.,length(g-vec2(146.,-86.)))*sst(40.,20.,w.y+20.*step(length(g-vec2(146.,-86.)),9.));
c*=.9+.2*n3;surfaceAlbedo=c;`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
float lr=length(vW.xz-vec2(146.,-86.));if(lr<8.){float q=kn(vW*vec3(1.2,.2,1.2));finalEmissive+=mix(vec3(1.6,.25,.03),vec3(3.2,1.3,.2),q)*smoothstep(8.,5.5,lr)*smoothstep(.25,.6,q+.2);}
float cr=smoothstep(.76,.8,kn(vW*.35+7.))*smoothstep(44.,20.,length(vW.xz-vec2(142.,-84.)))*step(7.,vW.y);finalEmissive+=vec3(1.4,.28,.04)*cr;`,
    };
  }
}
export function landMaterial(scene: Scene, lights: number): PBRMaterial {
  const m = new PBRMaterial('land', scene);
  m.metallic = 0;
  m.roughness = 0.94;
  m.specularIntensity = 0.35;
  m.maxSimultaneousLights = lights;
  new LandPlugin(m);
  return m;
}
