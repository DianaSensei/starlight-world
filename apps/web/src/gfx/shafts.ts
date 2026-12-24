import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import type { SkyState } from './sky';

/*
 * Shafts of light: whoever looks towards a low sun sees the haze shine between leaves, posts and roofs. What is bright close to the
 * sun is drawn out away from it, on a small picture, and laid over the finished one.
 */
Effect.ShadersStore.pdShaftFragmentShader = `precision highp float;varying vec2 vUV;uniform sampler2D textureSampler;uniform vec4 sun;
void main(){vec2 asp=vec2(sun.z,1.);vec2 way=sun.xy-vUV;float far=length(way*asp);
// All the way to the sun, in steps that grow short towards it, where a gap between leaves is small. Each pixel starts a little further on, which hides them.
float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));float s=0.;
for(int i=0;i<STEPS;i++){float u=1.-(float(i)+a)/float(STEPS);vec2 q=way*u*u;float r=dot(q*asp,q*asp);
vec3 c=texture2D(textureSampler,clamp(sun.xy-q,.002,.998)).rgb;s+=smoothstep(sun.w,sun.w+.4,dot(c,vec3(.35,.5,.15)))*(.6*exp(-r*11.)+1.1*exp(-r*300.));}
s/=float(STEPS);
// Around the sun itself the sky is bright enough already.
gl_FragColor=vec4(vec3(s)*exp(-far*far*1.3)*(1.-.6*exp(-far*far*70.)),1.);}`;
Effect.ShadersStore.pdShaftOnFragmentShader = `precision highp float;varying vec2 vUV;uniform sampler2D textureSampler;uniform sampler2D scene;uniform vec4 tint;uniform vec2 px;
void main(){vec4 c=texture2D(scene,vUV);
// Four taps between the pixels of the small picture take its grain away.
float k=.25*(texture2D(textureSampler,vUV+px).r+texture2D(textureSampler,vUV-px).r+texture2D(textureSampler,vUV+vec2(px.x,-px.y)).r+texture2D(textureSampler,vUV+vec2(-px.x,px.y)).r);
vec3 l=tint.rgb*k*tint.a;gl_FragColor=vec4(c.rgb+l*(1.-c.rgb*.85),c.a);}`;

const STEPS = 20;
const SMALL = 0.25;

/** On the camera only while the sun or moon stands in the picture or just outside of it, and free otherwise. */
export class Shafts {
  private posts?: readonly [rays: PostProcess, on: PostProcess];
  private worn = false;
  private idle = 0;
  private k = 0;
  private readonly dir = new Vector3(0, 1, 0);
  private readonly on = { x: 0, y: 0, from: 0.5 };
  private tint: readonly number[] = [1, 1, 1];

  constructor(private readonly camera: FreeCamera) {}

  /** `clear`: how much of the sun gets through the weather, 0..1; 0 as well when nothing of this kind may be drawn. */
  frame(s: SkyState, clear: number, dt: number): void {
    this.dir.copyFrom(s.dir);
    let want = 0;
    if (clear > 0 && this.aim()) {
      const out = Math.max(0, Math.abs(this.on.x - 0.5) - 0.5, Math.abs(this.on.y - 0.5) - 0.5);
      // Low over the land its light comes through much more haze than at noon.
      const low = 1 - Math.min(1, Math.max(0, (s.dir.y - 0.2) / 0.6));
      want = clear * Math.max(0, 1 - out / 0.22) * (0.2 + 0.8 * low * low) * (1 - 0.45 * s.night);
    }
    this.k += (want - this.k) * Math.min(1, dt * 6);
    this.tint = s.sun;
    this.on.from = 0.56 - 0.2 * s.night;
    this.idle = this.k < 0.015 ? this.idle + dt : 0;
    const on = this.worn ? this.idle < 1.5 : this.k > 0.02;
    if (on === this.worn) return;
    this.worn = on;
    if (!on) for (const p of this.posts!) this.camera.detachPostProcess(p);
    else if (this.posts) for (const p of this.posts) this.camera.attachPostProcess(p);
    else this.posts = this.make();
  }

  /** Finds the sun in the picture as the camera stands now; false when it is behind. */
  private aim(): boolean {
    const m = this.camera.getTransformationMatrix().m;
    const { x, y, z } = this.dir;
    // Endlessly far away: where the camera stands does not matter.
    const w = x * m[3] + y * m[7] + z * m[11];
    if (w < 0.05) return false;
    this.on.x = 0.5 + (0.5 * (x * m[0] + y * m[4] + z * m[8])) / w;
    this.on.y = 0.5 + (0.5 * (x * m[1] + y * m[5] + z * m[9])) / w;
    return true;
  }

  private make(): readonly [PostProcess, PostProcess] {
    // The size of a step is that of the picture it reads: the second one asks for a small picture, so the first one paints a small one.
    const rays = new PostProcess('shaft', 'pdShaft', ['sun'], null, 1, this.camera, Texture.BILINEAR_SAMPLINGMODE, undefined, false, `#define STEPS ${STEPS}\n`);
    rays.onApply = (e) => {
      // Once more, because by now the camera stands where this very picture was taken from.
      this.aim();
      e.setFloat4('sun', this.on.x, this.on.y, rays.width / rays.height, this.on.from);
    };
    const on = new PostProcess('shaftOn', 'pdShaftOn', ['tint', 'px'], ['scene'], SMALL, this.camera, Texture.BILINEAR_SAMPLINGMODE);
    on.onApply = (e) => {
      e.setTextureFromPostProcess('scene', rays);
      const [r, g, b] = this.tint;
      const top = Math.max(r, g, b, 1e-3);
      e.setFloat4('tint', r / top, g / top, b / top, this.k * 0.62);
      e.setFloat2('px', 0.75 / on.width, 0.75 / on.height);
    };
    return [rays, on];
  }
}
