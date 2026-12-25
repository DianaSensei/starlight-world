import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Scene } from '@babylonjs/core/scene';
import { MAP, MAP_D, MAP_W, type Terrain } from '@starlight/sim';
import { AIR_ALL, AIR_UNIFORMS, bindAir, type Air } from './air';
import { RIP, Ripples } from './ripple';
import type { SkyState } from './sky';
import { SWASH } from './swash';

/** Each wave: direction, waves per metre (radians) and height. Most run with the wind, some across it. */
const WAVES = Array.from({ length: 17 }, (_, i) => {
  const a = 0.7 + 1.9 * Math.sin(i * 12.9898);
  return [Math.sin(a), Math.cos(a), 0.42 * 1.36 ** i, 0.7 ** i];
});
const table = WAVES.map((w) => `vec4(${w.map((v) => v.toFixed(5)).join()})`).join();
Effect.ShadersStore.pdSeaVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 viewProjection;uniform vec3 eye;varying vec3 vW;void main(){vec3 w=position;w.xz+=floor(eye.xz/8.)*8.;vW=w;gl_Position=viewProjection*vec4(w,1.);}';
Effect.ShadersStore.pdSeaFragmentShader = `precision highp float;varying vec3 vW;uniform sampler2D bed;uniform vec3 eye;uniform vec4 p;uniform vec4 area;uniform sampler2D lampMap;uniform sampler2D rip;uniform sampler2D grain;uniform vec4 ripAt;${AIR_ALL}${SWASH}
float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 q){vec2 i=floor(q);vec2 f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
// The same out of a picture of random dots, a quarter of the work. It moves in steps of 1/256: too coarse to bend the short waves with, fine for everything else.
float n1(vec2 q){vec2 i=floor(q);vec2 f=q-i;return textureLod(grain,(i+f*f*(3.-2.*f)+.5)/256.,0.).r;}
float bedAt(vec2 u){return texture2D(bed,u).r*10.-8.;}
// Peaked waves: each one pulls the next towards its crest. Waves finer than a pixel fade out. Gives the slope and the height of the crest.
const vec4 WAVE[${WAVES.length}]=vec4[${WAVES.length}](${table});
// The small ones wind about and come in patches: straight ones would cross in a lattice wherever the sun glints.
// Crests of the two longest wind about too, over a stone's throw. How far behind such a crest a place lies, 0 to 1, stays in spill.
vec2 spill=vec2(0.);
// Froth behind a crest that goes over: thick at its edge, less and less after it. Where it is weak it is narrow too, so a cap ends in a point.
float capOf(float r,float force,float foot){return smoothstep(0.,.03+.08*foot,r)*(1.-smoothstep(.1*force,.02+.42*force,r))*min(1.,force*1.6);}
vec3 waves(vec2 q,float foot){q+=(vec2(n2(q*.019+3.),n2(q.yx*.017+47.))-.5)*15.+(vec2(n2(q.yx*.061+11.),n2(q*.057+23.))-.5)*3.6;vec2 g=vec2(0.);float top=0.;float s=p.x*(.95+.5*airWet.z);vec2 b=foot<.3?vec2(n2(q*.8+p.x*.11),n2(q*.7-p.x*.09+31.)):vec2(.5);vec2 bend=(b-.5)*.28;float wind=airWet.z>.15?(n1(q*.23+p.x*.05)-.5)*1.7+(n1(q.yx*.71-p.x*.07)-.5)*.6:0.;
for(int i=0;i<${WAVES.length};i++){vec4 a=WAVE[i];float m=a.z*foot;if(m>3.)break;if(i>6){q+=bend.yx*(i%2==0?1.:-1.)+bend*.4;a.w*=.25+1.5*(i%2==0?b.x:b.y);}float x=dot(a.xy,q)*a.z+s+float(i)*1.7;float y=exp(sin(x)-1.);if(i<6)top+=y*a.w;if(i<2)spill[i]=fract((x-1.05+wind)/6.2832);vec2 e=a.xy*(y*cos(x)*a.w);g+=e*(a.z/(1.+m*m));q-=e*.34;s*=1.13;}
return vec3(g,top);}
// The finest ripples, a hand wide and less. They hardly move the picture of the sky, but break the sun into sparks.
vec2 fine(vec2 q){vec2 g=vec2(0.);float a=1.;for(int k=0;k<3;k++){vec2 o=q+vec2(p.x*(.5+.3*float(k)),-p.x*.37);vec2 i=floor(o);vec2 f=o-i;vec2 u=f*f*(3.-2.*f);vec2 d=6.*f*(1.-f);float A=h2(i),B=h2(i+vec2(1,0)),C=h2(i+vec2(0,1)),D=h2(i+vec2(1,1));
g+=a*d*vec2(mix(B-A,D-C,u.y),mix(C-A,D-B,u.x));q=mat2(.8,.6,-.6,.8)*q*1.9;a*=.8;}return g;}
// From afar the waves that throw the sun back are smaller than a pixel: here one flashes and there one, each a few pixels wide. Each lies somewhere else in its square, and the squares are turned, or they would stand in rows.
float glitter(vec2 w,float foot,vec3 v,vec2 sl,vec3 sunDir,float rough){float o=log2(max(foot,.01)*3.8);float k=floor(o);float sum=0.;
for(int j=0;j<2;j++){float m=k+float(j);float turn=m*2.4+.5;vec2 q=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*w*exp2(-m);vec2 i=floor(q);float a=h2(i+m*7.);float b=h2(i.yx+31.7+m*3.);float t=p.x*(.5+.5*a)+b*9.;
vec2 s=(vec2(a,b)-.5)*.34*rough+vec2(sin(t*1.7),cos(t*1.3))*.05;float hit=dot(reflect(-v,normalize(vec3(-sl.x-s.x,1.,-sl.y-s.y))),sunDir);vec2 f=q-i-.5-.4*(fract(vec2(a,b)*vec2(17.,23.))-.5);
sum+=smoothstep(.970,.997,hit)*smoothstep(.31,.1,length(f))*(j==0?1.-fract(o):fract(o));}return sum;}
/** Rings of falling drops. */
vec2 drops(vec2 q){vec2 g=vec2(0.);for(int k=0;k<3;k++){vec2 c=q*(1.5+.45*float(k))+float(k)*3.7;vec2 i=floor(c);float h=h2(i+float(k)*9.1);if(h>airWet.w)continue;float t=fract(p.x*1.05+h*7.);vec2 f=c-i-.5-.3*vec2(fract(h*17.)-.5,fract(h*31.)-.5);float r=length(f);float w=(r-t*.42)*24.;g+=f/max(r,.02)*sin(w)*exp(-w*w*.16)*(1.-t);}return g;}
void main(){vec3 sunDir=airDir.xyz;float shade=airCloud(vW.xz);vec3 sunCol=airSun.rgb*p.z*(1.-.7*shade);vec3 v=eye-vW;float dist=length(v);v/=dist;
float up=abs(v.y);float foot=dist*.0016/sqrt(max(up,.02));
// Wind lies unevenly on the water: long smooth lanes, lighter than the rest, and dark patches where a breath of it raises ripples and runs on.
vec2 along=vec2(dot(vW.xz,vec2(.644,.765)),dot(vW.xz,vec2(-.765,.644)));float lie=n1(vW.xz*.017+5.)+.35*n1(vW.xz*.061);float calm=smoothstep(.52,.70,n1(along*vec2(.0075,.050)+lie*2.2)*.64+n1(along*vec2(.030,.17)+lie*3.4)*.36)*(1.-smoothstep(.1,.5,airWet.z));
float paw=smoothstep(.5,.78,n1(along*vec2(.016,.030)-vec2(p.x*.045,lie))*.62+n1(along*vec2(.07,.11)-vec2(p.x*.09,0.))*.38)*(1.-calm);
float gust=(.55+.75*n1(vW.xz*.021+p.x*.018))*(1.-mix(.15,.6,smoothstep(.02,.07,foot))*calm)*(1.+.45*paw);vec3 wv=waves(vW.xz,foot);float gale=airWet.z;vec2 sl=wv.xy*.105*gust*(1.+1.5*gale);if(airWet.w>.03&&foot<.035)sl+=drops(vW.xz)*.32*smoothstep(.035,.012,foot);
// What things in the water do to it.
vec2 ru=(vW.xz-ripAt.xy)*ripAt.z;vec4 wake=vec4(0.);float brim=min(min(ru.x,ru.y),min(1.-ru.x,1.-ru.y));if(ripAt.w>0.&&brim>.01){float e=ripAt.w;wake=texture2D(rip,ru)*smoothstep(.01,.17,brim);
sl+=vec2(texture2D(rip,ru+vec2(e,0.)).x-texture2D(rip,ru-vec2(e,0.)).x,texture2D(rip,ru+vec2(0.,e)).x-texture2D(rip,ru-vec2(0.,e)).x)*${(0.5 / RIP).toFixed(4)}/(1.+foot*foot*60.);}
vec3 n=normalize(vec3(-sl.x,1.,-sl.y));
if(eye.y<0.){vec3 d=-v;vec3 o=refract(d,-n,1.33);vec3 c=airSea(d)*1.25;if(dot(o,o)>.01){float win=smoothstep(.0,.3,o.y);c=mix(c,airSky(o)*.95+sunCol*pow(max(dot(o,sunDir),0.),70.)*1.6,win);}
vec4 hz=airHaze(vW,eye);gl_FragColor=vec4(mix(c,hz.rgb,hz.a),1.);return;}
vec2 uv=(vW.xz-area.xy)/area.zw;vec2 rim=smoothstep(vec2(0.),vec2(.03),min(uv,1.-uv));float inside=rim.x*rim.y;float depth=max(0.,-mix(-12.,bedAt(uv),inside));// The map of the bed ends at 8 m, past that it is as deep as the open sea around it.
depth+=4.*smoothstep(6.8,8.,depth)*inside;
float day=1.-p.y;vec3 light=airMid.rgb*.9+airTop.rgb*.7+vec3(.012,.016,.02)+sunCol*.42*day;light*=1.-.2*shade;
// Light loses red first, then green, on its way down to the bed and back to the eye.
float path=depth/sqrt(1.-(1.-up*up)*.565);vec3 tr=exp(-path*vec3(.5,.13,.1));
// The bed that shines through lies on the straight line of sight, which is longer. From close by it can be made out down to the reefs.
float see=max(dot(exp(-depth/max(up,.04)*vec3(.95,.26,.2)),vec3(.34,.33,.33))*smoothstep(7.9,5.,depth),exp(-path*.1)*.9*smoothstep(.1,.45,up)*smoothstep(41.,20.,dist)*inside*(1.-.75*smoothstep(.2,.8,gale)));
vec3 deep=mix(vec3(.022,.26,.27),vec3(.006,.075,.155),1.-exp(-depth*.3));vec3 body=(deep*(1.-tr)+vec3(.5,.45,.34)*.5*tr)*light;
body*=1.+clamp(dot(sl,sunDir.xz+vec2(.3,.2))*2.6,-.35,.6);
body*=1.+vec3(.21,.24,.18)*calm-.22*paw;body+=body*texture2D(lampMap,uv).rgb*inside*.4;
float lost=1.-1./(1.+foot*foot*30.);float fr=.02+.98*pow(1.-max(dot(n,v),0.),5.)*mix(1.,.72,lost);vec3 r=reflect(-v,n);r.y=abs(r.y)+.02*lost;
vec3 c=mix(body,airSky(r),fr);
float g=max(dot(normalize(r),sunDir),0.);float close=smoothstep(.13,.05,foot);float disc=pow(g,mix(900.,150.,lost))*mix(6.,4.,lost);
if(close>0.&&g>.7){vec2 f=fine(vW.xz*7.)*.13*gust;vec3 rs=reflect(-v,normalize(vec3(-sl.x-f.x,1.,-sl.y-f.y)));// The moon is soft: slivers with a bright heart, no white scraps.
float hit=dot(rs,sunDir);float moon=smoothstep(.986,.9998,hit);disc=mix(disc,mix(smoothstep(.9978,.9995,hit)*9.,moon*moon*moon*1.5,p.y),close);}
if(close<1.&&g>.75&&airMood.x<.7)disc=mix(disc*.07+min(2.4,glitter(vW.xz,foot,v,sl,sunDir,.5+.5*gust)*7.),disc,close);
float dull=smoothstep(.1,.7,airMood.x);c+=sunCol*(disc*(1.-dull)+pow(g,48.)*mix(.15,.06,close)*(1.-.7*dull))*mix(1.,.55,p.y);
// Lanterns in the water: the mirrored line of sight is followed to the height at which lamps hang, and the picture of all lamps read there.
float run=max(length(r.xz),.05);vec2 away=r.xz/run;float rise=max(r.y,.012)/run;float high=3.6;vec3 glim=vec3(0.);
for(int i=0;i<3;i++){float far=high/rise;vec2 lu=(vW.xz+away*far-area.xy)/area.zw;if(far>90.||lu.x<0.||lu.y<0.||lu.x>1.||lu.y>1.){high+=2.2;continue;}vec4 m=texture2D(lampMap,lu);float l=m.r+m.g+m.b;if(l>.7){float gap=(m.a/l-high)*.55;float hot=l-.7;glim+=m.rgb/l*hot*hot*exp(-gap*gap)*exp(-far*.022);}high+=2.2;}
float gl=dot(glim,vec3(.34));c+=glim/(1.+gl*1.1)*(fr+.02)*mix(.3,1.5,smoothstep(-.05,.07,dot(sl,away)))*p.w;
float foam=0.;float froth=wake.z;
// A gale tears the crests into white caps. They come in sets, break here and there along a crest, and hard wind draws the old froth out into lanes.
if(gale>.15){vec2 q=mat2(.8,.6,-.6,.8)*vW.xz;float set=n1(q*.021+p.x*.02)*.65+n1(q.yx*.05-p.x*.03+9.)*.35;float torn=n1(q*.095+p.x*.06)*.6+n1(q*.33-p.x*.1)*.4;float lim=mix(.80,.53,gale)+(.5-set)*.36;
float cap=max(capOf(spill.x,smoothstep(lim-.05,lim+.24,torn),foot),capOf(spill.y,smoothstep(lim+.08,lim+.34,1.-torn),foot)*.45);
float lane=n1(vec2(dot(vW.xz,vec2(.765,-.644))*.62+n1(q*.045)*4.+n1(q*.19+5.)*1.5,dot(vW.xz,vec2(.644,.765))*.07+p.x*.03));cap=max(cap,smoothstep(.70,.98,lane)*smoothstep(.45,.95,gale)*smoothstep(.35,.75,torn)*set*.6);
froth=max(froth,cap*smoothstep(.15,.5,gale)*.92*smoothstep(.4,2.,depth));}float rag=n1(vW.xz*3.1+7.);float coast=0.;if(inside>.5&&depth<3.){vec2 px=vec2(1.2)/area.zw;vec2 sg=vec2(bedAt(uv+vec2(px.x,0.))-bedAt(uv-vec2(px.x,0.)),bedAt(uv+vec2(0.,px.y))-bedAt(uv-vec2(0.,px.y)))/2.4;float shore=depth/max(length(sg),.1);
if(shore<4.5){float grit=n1(vW.xz*4.3+p.x*.15);float wide=.05+foot*2.;
// Waves run in, each with a crisp front and froth that thins out behind it.
float bent=.12*(n1(vW.xz*.9)-.5);float run=swashRun(vW.xz,shore,p.x)+bent;float ph=fract(run);float size=swashSize(floor(run+.2));float near=smoothstep(4.2,1.,shore)*smoothstep(2.4,.9,depth);float front=smoothstep(wide,0.,abs(ph-.09)-.03*grit*near)*smoothstep(.18,.5,grit+near*.3);
// At the edge it is white while a wave breaks there. Then the froth thins out until the next one comes.
float age=fract(swashRun(vW.xz,0.,p.x)+bent-.09);float fresh=max(smoothstep(.75,.05,age),smoothstep(.9,1.,age))*size;
coast=smoothstep(1.6,.5,shore);
foam=front*near*.9*min(1.,size*1.3)*smoothstep(.05,.6,shore);froth=max(froth,max(smoothstep(.8,.1,ph)*step(.09,ph)*near*.62*size,max(smoothstep(1.3,.1,shore)*(.26+.4*fresh),smoothstep(.5,.0,shore)*(.34+.5*fresh))*smoothstep(2.4,.9,depth)));}}
// Froth: dense where it is fresh, then full of holes.
vec3 white=vec3(.93,.96,.97);if(froth>.03){vec2 lq=mix(vW.xz*2.7+sl*.9+vec2(n1(vW.xz*1.3),rag)*.8,swashAt(vW.xz),coast);float big=holes(lq,p.x);float fine=holes(lq*2.7+3.7,p.x);float thick=froth*(.5+.85*mix(rag,.5,coast*.8));
foam=max(foam,frothOf(thick,big,fine,foot*3.)*smoothstep(.04,.4,froth)*mix(.72+.28*fine,.9,lost));white*=.86+.2*mix(fine,.5,lost);
c+=vec3(.05,.2,.2)*light*min(froth,1.)*(1.-foam);}
// The moon lights froth as it lights the sand beside it.
c=mix(c,white*((light+sunCol*1.15*p.y)*.92+.03),foam*.88);
float alpha=max(max(1.-see,fr),foam);
vec4 hz=airHaze(vW,eye);float f=smoothstep(260.,800.,dist);c=mix(mix(c,hz.rgb,hz.a),airFar(-v,eye),f);alpha=mix(alpha,1.,max(hz.a,f));
gl_FragColor=vec4(c,alpha);}`;

/** The sea: peaked waves, colour from how far light travels in it, foam along every shore, and the view from below. */
export class Sea {
  private readonly mat: ShaderMaterial;
  /** Rings, wakes and foam around things in the water. */
  readonly wake: Ripples | null;
  constructor(scene: Scene, t: Terrain, private readonly air: Air) {
    const m = CreateGround('sea', { width: 1700, height: 1700, subdivisions: 1 }, scene);
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    // Before smoke, mist and lantern glow, which would vanish behind it otherwise.
    m.alphaIndex = 1;
    const bed = new Uint8Array(t.heights.length);
    for (let i = 0; i < bed.length; i++) bed[i] = Math.max(0, Math.min(255, ((t.heights[i] + 8) / 10) * 255));
    const tex = new RawTexture(bed, t.w, t.d, Constants.TEXTUREFORMAT_R, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
    tex.wrapU = tex.wrapV = 0;
    this.mat = new ShaderMaterial('sea', scene, 'pdSea', { attributes: ['position'], uniforms: ['viewProjection', 'eye', 'p', 'area', 'ripAt', ...AIR_UNIFORMS], samplers: ['bed', 'lampMap', 'rip', 'grain'], needAlphaBlending: true });
    this.mat.backFaceCulling = false;
    this.mat.setTexture('bed', tex);
    // Well mixed: with a plain row of random numbers each line of dots resembles the one above.
    const dots = Uint8Array.from({ length: 256 * 256 }, (_, i) => {
      let h = Math.imul(i + 1, 0x9e3779b1);
      h = Math.imul(h ^ (h >>> 15), 0x85ebca77);
      h = Math.imul(h ^ (h >>> 13), 0xc2b2ae3d);
      return (h ^ (h >>> 16)) & 255;
    });
    this.mat.setTexture('grain', new RawTexture(dots, 256, 256, Constants.TEXTUREFORMAT_R, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE));
    if (air.lamps) this.mat.setTexture('lampMap', air.lamps.map);
    this.mat.setVector4('area', { x: MAP.x0, y: MAP.z0, z: MAP_W, w: MAP_D } as never);
    m.material = this.mat;
    this.wake = Ripples.make(scene, tex);
    this.mat.setTexture('rip', this.wake?.map ?? tex);
  }
  update(s: SkyState, eye: Vector3, time: number, dt: number): void {
    const m = this.mat;
    m.setVector3('eye', eye);
    bindAir(m, this.air);
    m.setVector4('p', { x: time, y: s.night, z: s.power * 0.4, w: 1.15 } as never);
    const { wake } = this;
    wake?.run(dt);
    if (wake) m.setTexture('rip', wake.map);
    m.setVector4('ripAt', { x: wake?.area[0] ?? 0, y: wake?.area[1] ?? 0, z: wake?.area[2] ?? 0, w: wake?.awake ? wake.area[3] : 0 } as never);
  }
}
