import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';

/** How far the shade reaches, m, how little of a gap casts none, and how flat a bend: the ground is made of large triangles. */
const REACH = 1.1;
const BIAS = 0.012;
const FLAT = 0.13;
const STRONG = 6.4;
/** From here on the air between fills it with light, until nothing is left of it, m. */
const NEAR = 18;
const FAR = 90;
/** On the screen it reaches no further than this, in pixels of half size: right before the eye it would look at half the picture. */
const MOST = 110;
const TAPS = 10;

// The view from the eye: x right, y up, z ahead, all in metres. `lens` holds the width of the view and what turns a depth into metres.
const VIEW = 'uniform vec4 lens;vec3 ray(vec2 uv){return vec3((uv*2.-1.)*lens.xy,1.);}';
const AHEAD = 'uniform highp sampler2D depthSampler;float ahead(ivec2 p){return lens.z/(lens.w-texelFetch(depthSampler,p,0).r);}';
const HEAD = 'precision highp float;precision highp int;varying vec2 vUV;uniform sampler2D textureSampler;';

// Half as wide and high: which way the surface faces, and how far it is. Of four pixels the furthest: whatever is thinner than two
// of them, a rope or a blade of grass, would come and go with every step of the eye.
Effect.ShadersStore.pdCreaseLookFragmentShader = `${HEAD}${VIEW}${AHEAD}
void main(){
  ivec2 size=textureSize(depthSampler,0);ivec2 q=ivec2(gl_FragCoord.xy);ivec2 p=min(q*2,size-2);ivec2 o=p;float z=ahead(p);
  for(int i=1;i<4;i++){ivec2 t=p+ivec2(i&1,i>>1);float d=ahead(t);if(d>z){z=d;o=t;}}
  if(z>${FAR.toFixed(1)}){gl_FragColor=vec4(0.,0.,-1.,z);return;}
  vec2 one=1./vec2(size);vec2 uv=(vec2(o)+.5)*one;
  float l=ahead(max(o-ivec2(1,0),ivec2(0))),r=ahead(min(o+ivec2(1,0),size-1)),d=ahead(max(o-ivec2(0,1),ivec2(0))),u=ahead(min(o+ivec2(0,1),size-1));
  vec3 c=ray(uv)*z;
  vec3 x=abs(l-z)<abs(r-z)?c-ray(uv-vec2(one.x,0.))*l:ray(uv+vec2(one.x,0.))*r-c;
  vec3 y=abs(d-z)<abs(u-z)?c-ray(uv-vec2(0.,one.y))*d:ray(uv+vec2(0.,one.y))*u-c;
  vec3 n=normalize(cross(x,y));
  gl_FragColor=vec4(dot(n,c)>0.?-n:n,z);
}`;

// How much of what lies around stands in the light's way, after the Scalable Ambient Obscurance of McGuire, Mara and Luebke.
// Sixteen neighbours each look into other directions; the blur after it covers exactly four by four of them.
Effect.ShadersStore.pdCreaseShadeFragmentShader = `${HEAD}${VIEW}uniform vec4 size;uniform vec2 much;
const int TURN[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy);vec4 c=texelFetch(textureSampler,q,0);
  if(c.w>${FAR.toFixed(1)}||much.x<=0.){gl_FragColor=vec4(1.,c.w,0.,1.);return;}
  ivec2 end=ivec2(size.xy)-1;vec3 at=ray((vec2(q)+.5)*size.zw)*c.w;
  float wide=min(${REACH.toFixed(2)}*much.y/c.w,${MOST.toFixed(1)});float r=wide*c.w/much.y;float rr=r*r;
  float k=float(TURN[(q.y&3)*4+(q.x&3)]);float sum=0.;float edge=${BIAS.toFixed(3)}+.0008*c.w;
  for(int i=0;i<${TAPS};i++){
    float s=(float(i)+(k+.5)/16.)/${TAPS.toFixed(1)};float a=float(i)*2.39996+k*.392699;
    ivec2 t=clamp(q+ivec2(round(vec2(cos(a),sin(a))*s*wide)),ivec2(0),end);
    vec3 v=ray((vec2(t)+.5)*size.zw)*texelFetch(textureSampler,t,0).w-at;
    float vv=dot(v,v);float f=max(0.,rr-vv);
    sum+=f*f*f*max(0.,(dot(v,c.xyz)-edge-${FLAT.toFixed(2)}*sqrt(vv))/(vv+.01));
  }
  float dark=much.x*sum*${STRONG.toFixed(1)}/(rr*rr*rr*${TAPS.toFixed(1)});
  dark*=1.-smoothstep(${NEAR.toFixed(1)},${FAR.toFixed(1)},c.w);
  gl_FragColor=vec4(exp(-dark),c.w,0.,1.);
}`;

// Along one line and then the other, and only over what lies in the same plane.
Effect.ShadersStore.pdCreaseBlurFragmentShader = `${HEAD}${VIEW}uniform vec4 size;uniform vec2 way;uniform sampler2D lookSampler;
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy);ivec2 w=ivec2(way);vec4 c=texelFetch(lookSampler,q,0);
  if(c.w>${FAR.toFixed(1)}){gl_FragColor=vec4(1.,c.w,0.,1.);return;}
  vec3 to=ray((vec2(q)+.5)*size.zw);vec3 grow=vec3(way*2.*size.zw*lens.xy,0.);float plane=dot(c.xyz,to)*c.w;
  float sum=texelFetch(textureSampler,q,0).r*4.,all=4.,off=1./(.03+.012*c.w);ivec2 end=ivec2(size.xy)-1;
  for(int i=-3;i<4;i++){
    if(i==0)continue;ivec2 t=q+w*i;if(any(lessThan(t,ivec2(0)))||any(greaterThan(t,end)))continue;
    vec2 o=texelFetch(textureSampler,t,0).rg;float flat_=plane/dot(c.xyz,to+grow*float(i));
    float k=(4.-abs(float(i)))*max(0.,1.-min(abs(o.g-flat_),abs(o.g-c.w))*off);
    sum+=o.r*k;all+=k;
  }
  gl_FragColor=vec4(sum/all,c.w,0.,1.);
}`;

// Onto the picture. Every pixel asks those of the four around it that are as far away as itself.
// Creases are found in depths, which know nothing of see-through things: water, clouds and falls would wear the creases of what
// lies behind them. Those add their cover to the alpha of the picture, above the 1 of solid things, and so does the mist before a thing.
/** `crease(p, uv, c)`: what the colour `c` of the pixel `p` is to be multiplied with. */
export const CREASED = `${VIEW}${AHEAD}uniform sampler2D shadeSampler;
vec3 crease(ivec2 p,vec2 uv,vec4 c){
  float z=ahead(p);if(z>=${FAR.toFixed(1)})return vec3(1.);
  ivec2 end=textureSize(shadeSampler,0)-1;vec2 at=uv*vec2(end+1)-.5;ivec2 b=ivec2(floor(at));vec2 f=at-vec2(b);float sum=0.,all=0.;
  for(int i=0;i<4;i++){
    ivec2 k=ivec2(i&1,i>>1);vec2 o=texelFetch(shadeSampler,clamp(b+k,ivec2(0),end),0).rg;vec2 e=mix(1.-f,f,vec2(k));
    float w=(e.x*e.y+.02)/(.02+.01*z+abs(o.g-z));sum+=o.r*w;all+=w;
  }
  float shade=mix(sum/all,1.,clamp(c.a-1.,0.,1.));
  // Light that has found its way in goes from side to side and takes on their colour: creases are deeper in colour, not grey (Jimenez et al. 2016).
  vec3 hue=c.rgb*.65/max(max(c.r,c.g),max(c.b,1e-4));
  return max(vec3(shade),((shade*(2.0404*hue-.3324)-4.7951*hue+.6417)*shade+2.7552*hue+.6903)*shade);
}`;

const HALF = Constants.TEXTURETYPE_HALF_FLOAT;
const NEAREST = Constants.TEXTURE_NEAREST_SAMPLINGMODE;
/** Holds the picture as it is painted, with the depth of everything in it. */
class Painted extends PostProcess {
  override resize(...a: Parameters<PostProcess['resize']>): void {
    super.resize(...a);
    const to = this.inputTexture;
    if (to._depthStencilTexture) return;
    to.createDepthStencilTexture(0, false, false, 1, Constants.TEXTUREFORMAT_DEPTH32_FLOAT, 'depth of the picture');
    to.resolveMSAADepth = true;
  }
}

/** Soft shade where things meet, found in nothing but the depth of the picture: nothing is drawn a second time for it. The last pass lays it on. */
export class Crease {
  /** 0 leaves it out. */
  strength = 1;
  readonly painted: PostProcess;

  /** `samples`: of every pixel of the picture, for smooth edges. */
  constructor(private readonly camera: Camera, samples: number) {
    const make = (name: string, code: string, size: number, format: number, uniforms: string[], samplers: string[], kind = PostProcess, mode = NEAREST): PostProcess =>
      new kind(`crease ${name}`, code, ['lens', ...uniforms], samplers, size, camera, mode, camera.getEngine(), false, null, HALF, undefined, undefined, false, format);
    const { TEXTUREFORMAT_RGBA: RGBA, TEXTUREFORMAT_RG: RG } = Constants;
    const painted = (this.painted = make('look', 'pdCreaseLook', 1, RGBA, [], ['depthSampler'], Painted, Constants.TEXTURE_BILINEAR_SAMPLINGMODE));
    painted.samples = samples;
    const look = make('shade', 'pdCreaseShade', 0.5, RGBA, ['size', 'much'], []);
    const [across, along] = ['across', 'along'].map((name) => make(name, 'pdCreaseBlur', 0.5, RG, ['size', 'way'], ['lookSampler']));
    for (const p of [painted, look, across, along]) p.onApplyObservable.add((e) => this.lens(e));
    painted.onApplyObservable.add((e) => this.depth(e));
    for (const p of [look, across, along]) p.onApplyObservable.add((e) => e.setFloat4('size', p.width, p.height, 1 / p.width, 1 / p.height));
    look.onApplyObservable.add((e) => e.setFloat2('much', this.strength, look.height / 2 / Math.tan(camera.fov / 2)));
    for (const [p, x, y] of [[across, 1, 0], [along, 0, 1]] as const) p.onApplyObservable.add((e) => {
      e.setFloat2('way', x, y);
      e.setTextureFromPostProcess('lookSampler', look);
    });
  }
  /** Gives a pass what `CREASED` asks for; `after`: the pass that comes right behind these, and so holds the finished shade. */
  lay(e: Effect, after: PostProcess): void {
    this.lens(e);
    this.depth(e);
    e.setTextureFromPostProcess('shadeSampler', after);
  }
  private depth(e: Effect): void {
    e._bindTexture('depthSampler', this.painted.inputTexture._depthStencilTexture);
  }
  private lens(e: Effect): void {
    const { camera: c } = this;
    const high = Math.tan(c.fov / 2);
    e.setFloat4('lens', high * c.getEngine().getAspectRatio(c), high, (c.minZ * c.maxZ) / (c.maxZ - c.minZ), c.maxZ / (c.maxZ - c.minZ));
  }
}
