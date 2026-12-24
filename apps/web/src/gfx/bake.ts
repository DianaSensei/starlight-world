import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture2DArray } from '@babylonjs/core/Materials/Textures/rawTexture2DArray';
import type { Scene } from '@babylonjs/core/scene';

/** Layers of the surface arrays, in the order the shader below paints them. */
export const LAYER = { grass: 0, dirt: 1, sand: 2, rock: 3, snow: 4, ash: 5, stone: 6, wood: 7, cloth: 8, noise: 9, chip: 10 } as const;
const COUNT = Object.keys(LAYER).length;
/** Metres one tile covers, by layer. */
export const TILE = [3, 3, 3, 11, 5, 4.5, 2, 1, 0.6, 1, 3] as const;

/** Every pattern wraps at the edge of the tile, so nothing shows where copies meet. */
const PAINT = `#version 300 es
precision highp float;precision highp int;
in vec2 q;layout(location=0) out vec4 outA;layout(location=1) out vec4 outB;
uniform int layer;uniform float px;
uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h3(ivec2 p,int per,int seed){p=((p%per)+per)%per;return vec3(pcg(uvec3(p,seed)))/4294967295.;}
float vn(vec2 u,int per,int seed){vec2 p=u*float(per);ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
return mix(mix(h3(i,per,seed).x,h3(i+ivec2(1,0),per,seed).x,f.x),mix(h3(i+ivec2(0,1),per,seed).x,h3(i+ivec2(1,1),per,seed).x,f.x),f.y);}
float fbm(vec2 u,int per,int oct,int seed){float a=.5;float s=0.;float t=0.;for(int k=0;k<oct;k++){s+=a*vn(u,per,seed+k);t+=a;per*=2;a*=.5;}return s/t;}
float ridge(vec2 u,int per,int oct,int seed){float a=.5;float s=0.;float t=0.;for(int k=0;k<oct;k++){s+=a*(1.-abs(2.*vn(u,per,seed+k)-1.));t+=a;per*=2;a*=.5;}return s/t;}
// x: distance to the border, y: distance to the centre, zw: random numbers of the cell; cv: the way to its centre
vec3 hc(ivec2 p,ivec2 per,int seed){p=((p%per)+per)%per;return vec3(pcg(uvec3(p,seed)))/4294967295.;}
vec2 cv;
vec4 cell(vec2 u,ivec2 per,float jit,int seed){vec2 p=u*vec2(per);ivec2 i=ivec2(floor(p));vec2 f=fract(p);float best=9.;vec2 bv=vec2(0);ivec2 bi=ivec2(0);
for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 o=ivec2(x,y);vec2 r=vec2(o)+.5+(hc(i+o,per,seed).xy-.5)*jit-f;float d=dot(r,r);if(d<best){best=d;bv=r;bi=o;}}
float e=9.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ivec2 o=bi+ivec2(x,y);vec2 r=vec2(o)+.5+(hc(i+o,per,seed).xy-.5)*jit-f;if(dot(r-bv,r-bv)>1e-4)e=min(e,dot(.5*(bv+r),normalize(r-bv)));}
vec3 id=hc(i+bi,per,seed+77);cv=bv;return vec4(e,sqrt(best),id.xy);}
// Broken faces, each tilted its own way, that run into each other along edges and not along furrows.
float facet(vec2 u,ivec2 per,int seed,float sharp,float step_,float lean){vec2 p=u*vec2(per);ivec2 i=ivec2(floor(p));vec2 f=fract(p);float s=0.;float w=0.;
for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ivec2 o=ivec2(x,y);vec3 k=hc(i+o,per,seed);vec3 z=hc(i+o,per,seed+77);vec2 r=vec2(o)+.5+(k.xy-.5)*.95-f;float g=exp(-sharp*length(r));s+=g*((z.x-.5)*step_+dot(r,vec2(z.y-.5,.35+.6*z.z))*lean);w+=g;}
return s/w;}
vec3 C(int h){return vec3(float((h>>16)&255),float((h>>8)&255),float(h&255))/255.;}
// Blades of grass drawn as tapering strokes, newest on top.
vec2 blades(vec2 u,int per,int seed,float len){vec2 p=u*float(per);ivec2 i=ivec2(floor(p));vec2 f=fract(p);vec2 best=vec2(0);
for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ivec2 o=ivec2(x,y);vec3 r=h3(i+o,per,seed);vec3 r2=h3(i+o,per,seed+31);vec2 a=vec2(o)+r.xy-f;float an=r.z*6.2832;vec2 d=vec2(cos(an),sin(an));vec2 n=vec2(-d.y,d.x);
float t=clamp(dot(-a,d)/len,0.,1.);float bend=(r2.x-.5)*.7*t*t;float w=.13*(1.-t*t)+.012;float s=abs(dot(-a,n)-bend*len);float in1=step(0.,dot(-a,d))*step(dot(-a,d),len);float k=smoothstep(w,w*.55,s)*in1;float z=.25+.75*r2.y*.6+.4*t;if(k>.3&&z>best.x)best=vec2(z,t*.75+.25*r2.z);}
return best;}
struct M{vec3 c;float h;float r;};
M paint(vec2 u){M m;m.c=vec3(.5);m.h=.5;m.r=.9;
if(layer==0){float n=fbm(u,4,4,1);float n2=fbm(u,16,3,3);vec2 b=blades(u,34,5,1.6);vec2 b2=blades(u+.37,52,9,1.5);vec2 b3=blades(u+.71,27,13,1.3);vec2 g=b3*vec2(.7,.8);g=mix(g,b2*vec2(.85,.9),step(g.x,b2.x*.85));g=mix(g,b,step(g.x,b.x));
 float t=clamp(g.y*.6+g.x*.25+n*.4-.12,0.,1.);m.c=mix(C(0x46692f),C(0x86ad4c),t);m.c=mix(m.c,C(0xb4c266),smoothstep(.62,.95,g.y)*n2*.55);float bare=smoothstep(.06,.0,g.x);m.c=mix(m.c,C(0x3c5a2b),bare*.8);m.h=mix(.12+g.x*.75,.05,bare);m.r=.82;}
else if(layer==1){float n=fbm(u,5,5,11);float f=fbm(u,40,3,15);m.c=mix(C(0x8f6b48),C(0xb9946a),n*.8+f*.35-.08);m.h=n*.35+f*.14;m.r=.95;
 for(int k=0;k<3;k++){int per=8+k*10;vec4 v=cell(u+float(k)*.21,ivec2(per),.95,20+k);float in1=v.x-.14-.16*v.w;if(v.z>(k==0?.9:.76)){float s=smoothstep(.0,.05,in1);float top=clamp(in1*3.,0.,1.);m.c=mix(m.c,mix(C(0xa08a72),C(0xc9b699),v.w)*(.86+.2*top)*(.88+.24*f),s);m.h=mix(m.h,.4+.35*sqrt(top)/float(k+1),s);m.r=mix(m.r,.8,s);m.c*=1.-.28*smoothstep(-.09,.0,in1)*(1.-s);}}}
else if(layer==2){float w=fbm(u,3,3,31);float rp=sin((u.y*11.+w*2.2+vn(u,5,33)*.8)*6.2832);float g=h3(ivec2(u*1024.),1024,35).x;float g2=vn(u,220,36);m.c=mix(C(0xdcc094),C(0xefdcb2),.5+.16*rp+(w-.5)*.6);m.c*=.93+.09*g+.07*g2;m.h=.5+.13*rp+.05*g2;m.r=.93;
 vec4 v=cell(u,ivec2(11),.9,38);if(v.z>.9){float s=smoothstep(.09,.05,v.y);m.c=mix(m.c,mix(C(0xfff3e2),C(0xe9b9a0),v.w),s);m.h+=.2*s;}}
else if(layer==3){vec2 wv=vec2(fbm(u,3,4,41)-.5,fbm(u,3,4,43)-.5);vec2 wp=u+wv*.16;vec4 a=cell(wp,ivec2(3,5),.95,44);float fa=dot(cv,vec2(a.z-.5,.9));vec4 b=cell(wp+.13,ivec2(9,13),.95,47);float fb=dot(cv,vec2(b.z-.5,.7));vec4 d=cell(wp+.4,ivec2(23,39),.95,59);float s=fbm(u,24,4,49)*.7+fbm(u,130,3,50)*.3;float st=fbm(vec2(u.x,u.y*7.),3,5,55);
 // The cliff is made of beds, one on the other. Every slab has slipped a little, so that they do not meet across its edges, and each bed bulges and is undercut.
 float v=(u.y+wv.y*.06+(a.w-.5)*.06+(b.w-.5)*.01)*13.;float f=fract(v);vec3 rr=hc(ivec2(int(floor(v)),int(a.z*31.)),ivec2(13,31),91);float shut=smoothstep(0.,.05,a.x)*smoothstep(0.,.09,b.x);float show=smoothstep(.34,.6,fbm(u,5,3,61))*shut;float flat_=smoothstep(0.,.16,f)*(1.-smoothstep(.86,1.,f));float swell=smoothstep(0.,.3,f)*(1.-smoothstep(.72,1.,f));
 vec2 fw=u+wv*.06+(s-.5)*.006;float la=facet(fw,ivec2(3,5),144,24.,.30,-.46);float lb=facet(fw+.13,ivec2(7,11),147,18.,.09,-.2);float ld=facet(fw+.4,ivec2(19,31),159,14.,.04,-.07);
 float rough=smoothstep(.3,.7,fbm(u+.6,4,3,69));m.h=.37+la+lb*(.25+.9*rough)+ld*(.2+1.*rough)+s*.13+(st-.5)*.10+(rr.x-.5)*.10*show*flat_+swell*.10*show;float t=clamp(.05+m.h*1.05+(s-.5)*.45+(st-.5)*.5,0.,1.);m.c=mix(C(0x6d6766),C(0xb0a89c),t);m.c=mix(m.c,C(0x9a8a72),smoothstep(.45,.7,fbm(u,3,4,52))*.45);
 // Some beds are darker, their upper edges are worn pale, and cracks open here and close there.
 float j=.014*(s-.5);float ra=a.x+j;float rb=b.x+j*1.8;float o1=smoothstep(.47,.66,fbm(u,4,3,63));float o2=smoothstep(.54,.7,fbm(u+.37,6,3,67));
 m.c*=(.94+.12*a.w)*(1.+.2*(rr.z-.5)*show*flat_)*(1.+.13*show*smoothstep(.62,.8,f)*(1.-smoothstep(.9,.98,f)));
 m.c*=1.-.46*show*(1.-smoothstep(.0,.13,f+(s-.5)*.12));m.c*=1.-.5*o1*(1.-smoothstep(.0,.014,ra));m.c*=1.-.34*o2*(1.-smoothstep(.0,.028,rb));m.c*=1.+.12*o1*smoothstep(.014,.028,ra)*(1.-smoothstep(.028,.07,ra));m.h-=.10*o1*(1.-smoothstep(.0,.016,ra))+.05*o2*(1.-smoothstep(.0,.03,rb));m.r=.88;}
else if(layer==4){float n=fbm(u,3,5,61);float w=fbm(u,9,4,65);float rp=sin((u.x*5.+n*3.)*6.2832);m.c=mix(C(0xd3e2f3),C(0xfbfdff),clamp(n*.9+.25+rp*.08+(w-.5)*.3,0.,1.));m.h=n*.5+rp*.05+w*.14;float sp=h3(ivec2(u*512.),512,66).x;m.r=sp>.992?.12:.78;m.c+=sp>.992?.06:0.;}
else if(layer==5){vec2 wp=u+vec2(vn(u,6,71),vn(u,6,72))*.05;vec4 a=cell(wp,ivec2(8),.85,73);vec4 b=cell(wp,ivec2(26),.95,75);float s=fbm(u,32,3,77);float cr=smoothstep(.015,.075,a.x);
 m.c=mix(C(0x37313a),C(0x625a5e),a.w*.55+s*.5)*mix(.35,1.,cr);m.c*=mix(.82,1.,smoothstep(.0,.08,b.x));m.h=(.5+.22*a.z+.12*s)*cr+.05*b.w;m.r=.9;}
else if(layer==6){float n=fbm(u,4,5,81);float s=fbm(u,48,4,85);float g=vn(u,512,86);float g2=vn(u,240,89);vec4 v=cell(u,ivec2(26),.95,87);float pit=v.z>.72?smoothstep(.1+.16*v.w,.02,v.y):0.;float scr=smoothstep(.93,.985,ridge(u,4,3,88))*n;m.c=vec3(.86+.22*(n-.5)+.2*(s-.5)+.13*(g-.5)+.12*(g2-.5));m.c*=mix(vec3(1.),vec3(1.05,1.,.93),n);m.c*=1.-.2*pit-.14*scr;m.h=.6+.22*(n-.5)+.18*(s-.5)+.07*(g2-.5)-.22*pit-.14*scr;m.r=.84;}
else if(layer==7){float n=fbm(u,2,3,91);float g=fbm(vec2(u.x,u.y*8.),4,5,93);float ph=u.y*11.+(n-.5)*1.7+(g-.5)*.5;float ring=fract(ph);ring=smoothstep(0.,.75,ring)*smoothstep(1.,.86,ring);float f=fbm(vec2(u.x,u.y*24.),5,4,96);m.c=vec3(.93-.2*ring+.2*(g-.5)+.2*(f-.5));m.c*=mix(vec3(1.03,1.,.96),vec3(.98,1.,1.01),n);float l=smoothstep(.7,.86,f);m.c*=1.-.24*l;m.h=.62-.12*ring+.22*(f-.5)-.22*l;m.r=.7;}
else if(layer==8){vec2 p=u*48.;float a=sin(p.x*6.2832)*.5+.5;float b=sin(p.y*6.2832)*.5+.5;float over=step(.5,fract((floor(p.x)+floor(p.y))*.5));float w=mix(a,b,over);float n=fbm(u,10,4,101);m.c=vec3(.88+.08*(w-.5)+.14*(n-.5));m.h=.5+.3*(w-.5)+.1*n;m.r=.9;}
else if(layer==10){// Broken stone from an arm's length: faces the size of a hand, smaller ones where it splintered, and pores.
 vec2 wv=vec2(vn(u,7,151),vn(u,7,152))-.5;vec2 p=u+wv*.03;float s=fbm(u,22,4,153);float g=vn(u,310,154);float split=smoothstep(.36,.66,fbm(u,4,3,155));
 m.h=.45+facet(p,ivec2(5,7),161,15.,.12,-.62)+facet(p+.3,ivec2(12,16),162,14.,.06,-.27)*(.3+.9*split)+facet(p+.6,ivec2(29,37),163,12.,.03,-.09)*split+(s-.5)*.12+(g-.5)*.02;
 float tone=facet(p,ivec2(5,7),161,16.,1.,0.)*.6+facet(p+.3,ivec2(12,16),162,14.,1.,0.)*.5*split;vec4 v=cell(u,ivec2(34),.95,164);float pit=v.z>.78?smoothstep(.24,.06,v.y):0.;m.h-=.05*pit;
 m.c=vec3(.82+.2*tone+.16*(s-.5)+.1*(g-.5)-.16*pit);m.r=.88;}
else{m.c=vec3(fbm(u,4,6,111),fbm(u,9,5,121),fbm(u,24,4,131));m.h=ridge(u,5,5,141);}
return m;}
void main(){vec2 u=q*.5+.5;M m=paint(u);
float hx=paint(u+vec2(px,0.)).h;float hy=paint(u+vec2(0.,px)).h;
vec2 n=clamp((m.h-vec2(hx,hy))*.006/px+.5,0.,1.);
outA=vec4(clamp(m.c,0.,1.),clamp(m.h,0.,1.));outB=vec4(n,m.r,1.);}`;

export interface Surfaces {
  /** sRGB colour and height. */
  a: RawTexture2DArray;
  /** Slope of the height in x and y, roughness. */
  b: RawTexture2DArray;
}

/** Paints all surface tiles on the graphics card once, before the first frame: nothing to download, sharp at any size. */
export function bakeSurfaces(scene: Scene, size: number): Surfaces {
  const c = document.createElement('canvas');
  c.width = c.height = 4;
  const gl = c.getContext('webgl2', { antialias: false, depth: false });
  if (!gl) throw new Error('trình duyệt không có WebGL2');
  const sh = (type: number, src: string): WebGLShader => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`surface shader: ${gl.getShaderInfoLog(s)}`);
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nout vec2 q;void main(){vec2 v=vec2(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.);q=v;gl_Position=vec4(v,0.,1.);}'));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, PAINT));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`surface shader: ${gl.getProgramInfoLog(p)}`);
  gl.useProgram(p);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  for (let i = 0; i < 2; i++) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, size, size);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
  }
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  gl.viewport(0, 0, size, size);
  gl.uniform1f(gl.getUniformLocation(p, 'px'), 1 / size);
  const one = size * size * 4;
  const out = [new Uint8Array(one * COUNT), new Uint8Array(one * COUNT)];
  for (let l = 0; l < COUNT; l++) {
    gl.uniform1i(gl.getUniformLocation(p, 'layer'), l);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (let i = 0; i < 2; i++) {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + i);
      gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, out[i].subarray(l * one, (l + 1) * one));
    }
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const tex = (d: Uint8Array): RawTexture2DArray => {
    const t = new RawTexture2DArray(d, size, size, COUNT, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
    t.wrapU = t.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 8;
    return t;
  };
  return { a: tex(out[0]), b: tex(out[1]) };
}
