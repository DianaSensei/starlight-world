import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Effect } from '@babylonjs/core/Materials/effect';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';

/*
 * The view through a cloth tied over the eyes: lamps and fire are warm blots behind a weave, nothing has a shape. Beside the nose
 * the cloth stands off a little, as it does in life, and whoever looks down there sees the ground at the own feet.
 */
Effect.ShadersStore.pdClothFragmentShader = `precision highp float;varying vec2 vUV;uniform sampler2D textureSampler;uniform vec4 cloth;uniform vec2 screen;
void main(){vec2 uv=vUV;float asp=screen.x/screen.y;float x=(uv.x-.5)*asp;float t=cloth.y;
float nose=.135*exp(-x*x*16.)+.012*sin(x*7.+t*.5)-.02+cloth.z;float low=mix(1.12,nose,cloth.x);float k=smoothstep(low-.004,low+.012,uv.y);
vec3 see=texture2D(textureSampler,uv).rgb;
if(k<.003){gl_FragColor=vec4(see*mix(1.,.5+.5*smoothstep(0.,.07,low-uv.y),cloth.x),1.);return;}
// Far out of focus: a spiral of samples, turned from pixel to pixel so that no rings show.
float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;vec3 c=vec3(0.);float s=0.;
for(int i=0;i<TAPS;i++){float f=(float(i)+.5)/float(TAPS);float r=.1*sqrt(f);float b=a+float(i)*2.39996;vec2 p=uv+vec2(cos(b)/asp,sin(b))*r;vec3 q=texture2D(textureSampler,clamp(p,.002,.998)).rgb;float w=.25+dot(q,q);c+=q*w;s+=w;}
c/=s;
// Threads over and under, as wide as five pixels of a small screen, with a pinhole between each four.
vec2 q=vec2(x,uv.y+.012*sin(x*5.))*132.;vec2 f=fract(q)-.5;float over=mod(floor(q.x)+floor(q.y),2.);float th=1.-3.2*(over>.5?f.x*f.x:f.y*f.y);float pin=smoothstep(.3,.5,abs(f.x))*smoothstep(.3,.5,abs(f.y));
float fold=.8+.2*sin(x*6.+sin(uv.y*4.+x)*1.4+.15*sin(t*.4));
float lit=dot(c,vec3(.3,.55,.15));vec3 glow=mix(vec3(lit),c,.45);
vec3 col=vec3(.034,.007,.006)*th*fold+glow*glow*vec3(1.15,.34,.17)*(.34+.4*th)*fold+glow*vec3(.5,.3,.22)*pin*.55;
// Its lower hem is doubled and lets in light from below.
float hem=smoothstep(low+.03,low+.012,uv.y);col=col*(1.-.45*hem)+vec3(.13,.03,.02)*smoothstep(low+.02,low,uv.y)*dot(see,vec3(.33));
gl_FragColor=vec4(mix(see*.5,col,k),1.);}`;

/** Lies over the finished picture for as long as somebody wears it, and costs nothing otherwise. */
export class Cloth {
  private post?: PostProcess;
  private k = 0;
  private lift = 0;

  /** `taps`: samples of the blur behind the weave. */
  constructor(private readonly camera: Camera, private readonly taps: number) {}

  /** `on` puts it over the eyes; `step` is how fast its bean walks, m/s, which makes it bob. */
  frame(on: boolean, step: number, time: number, dt: number): void {
    this.k = Math.max(0, Math.min(1, this.k + (on ? dt / 0.45 : -dt / 0.25)));
    this.lift += (Math.abs(Math.sin(time * 5.5)) * Math.min(1, step / 4) * 0.02 - this.lift) * Math.min(1, dt * 10);
    this.time = time;
    if (this.k > 0 === this.worn) return;
    // Kept for the next time: thrown away while its shader is still being made it would trouble the engine.
    this.worn = this.k > 0;
    if (!this.worn) this.camera.detachPostProcess(this.post!);
    else if (this.post) this.camera.attachPostProcess(this.post);
    else this.post = this.make();
  }
  private worn = false;
  private time = 0;
  private make(): PostProcess {
    const p = new PostProcess('cloth', 'pdCloth', ['cloth', 'screen'], null, 1, this.camera, Texture.BILINEAR_SAMPLINGMODE, undefined, false, `#define TAPS ${this.taps}\n`);
    p.onApply = (e) => {
      const k = this.k * this.k * (3 - 2 * this.k);
      e.setFloat4('cloth', k, this.time, this.lift, 0);
      e.setFloat2('screen', p.width, p.height);
    };
    return p;
  }
}
