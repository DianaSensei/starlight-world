import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { FxaaPostProcess } from '@babylonjs/core/PostProcesses/fxaaPostProcess';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import { CREASED, type Crease } from './crease';

/*
 * From the picture as it was painted, as bright as it is, to the one on the screen. A card spends most of its time here on carrying
 * whole pictures to and fro, so there is a single pass over all pixels, and it does everything at once: soft shade, the glow around bright
 * things, exposure, darker corners, tones, contrast, colour, sharpness.
 */

/** What is brighter than this once it is exposed glows, and how strongly. */
const BRIGHT = 0.914;
const GLOW = 0.42;
/** The glow is found on a picture this much smaller, and spreads so far there, pixels: as standard deviation, and at most. */
const SMALL = 0.25;
const SPREADS = 2.33;
const REACH = 6;
const CONTRAST = 0.12;
const SHARP = 0.22;
/** The corners: how quickly they grow dark, which colour they take on, and how far they follow the shape of the screen. */
const CORNER = 2.8;
const DUSK = 'vec3(.05,.02,.12)';
const ROUND = 0.6;

const HEAD = 'precision highp float;precision highp int;varying vec2 vUV;uniform sampler2D textureSampler;';
// Each of the four taps lies between four pixels, so all sixteen of them have their say. Bright is what still is with the soft shade on it.
Effect.ShadersStore.pdGlowFragmentShader = `${HEAD}uniform sampler2D sceneSampler;uniform float bright;float shade=1.;
vec3 lit(vec2 uv){vec4 c=texture2D(sceneSampler,uv);c.rgb*=mix(shade,1.,clamp(c.a-1.,0.,1.));return c.rgb*step(bright,dot(c.rgb,vec3(.2126,.7152,.0722)));}
void main(){
#ifdef CREASE
  shade=texture2D(textureSampler,vUV).r;
#endif
  vec2 o=1./vec2(textureSize(sceneSampler,0));gl_FragColor=vec4(.25*(lit(vUV+o)+lit(vUV-o)+lit(vUV+vec2(o.x,-o.y))+lit(vUV+vec2(-o.x,o.y))),1.);
}`;

/** Two neighbours are read at once, from between them. */
const TAPS = ((): readonly (readonly [at: number, much: number])[] => {
  const bell = (i: number): number => Math.exp(-(i * i) / (2 * SPREADS * SPREADS));
  const l: [number, number][] = [[0, bell(0)]];
  for (let i = 1; i < REACH; i += 2) {
    const [a, b] = [bell(i), bell(i + 1)];
    for (const s of [1, -1]) l.push([(s * (i * a + (i + 1) * b)) / (a + b), a + b]);
  }
  const all = l.reduce((n, [, k]) => n + k, 0);
  return l.map(([at, k]) => [at, k / all]);
})();
Effect.ShadersStore.pdGlowOutFragmentShader = `${HEAD}uniform vec2 way;
void main(){gl_FragColor=vec4(${TAPS.map(([at, k]) => `texture2D(textureSampler,vUV+way*${at.toFixed(4)}).rgb*${k.toFixed(5)}`).join('+')},1.);}`;

// Tones after the neutral mapping of Khronos. Sharpness compares each pixel with its four neighbours as they will look, and shade and glow
// are the same for all five: they change slowly.
Effect.ShadersStore.pdFinishFragmentShader = `${HEAD}uniform sampler2D sceneSampler;uniform vec4 tone;
#ifdef CREASE
${CREASED}
#endif
vec3 done(vec3 c){
  float x=min(c.r,min(c.g,c.b));c-=x<.08?x-6.25*x*x:.04;float top=max(c.r,max(c.g,c.b));
  if(top>.76){float t=1.-.0576/(top-.52);c=mix(vec3(t),c*(t/top),1./(.15*(top-t)+1.));}
  c=clamp(pow(max(c,0.),vec3(1./2.2)),0.,1.);c=mix(c,c*c*(3.-2.*c),${CONTRAST});
  return mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,tone.y);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);ivec2 end=textureSize(sceneSampler,0)-1;vec4 c=texelFetch(sceneSampler,p,0);
  vec2 off=(vUV*2.-1.)*tone.zw;vec3 k=tone.x*mix(${DUSK},vec3(1.),pow(1.+dot(off,off),-${CORNER}));
  vec3 glow=texture2D(textureSampler,vUV).rgb*k*${GLOW};
#ifdef CREASE
  k*=crease(p,vUV,c);
#endif
  vec3 round_=done(texelFetch(sceneSampler,ivec2(max(p.x-1,0),p.y),0).rgb*k+glow)+done(texelFetch(sceneSampler,ivec2(min(p.x+1,end.x),p.y),0).rgb*k+glow)
    +done(texelFetch(sceneSampler,ivec2(p.x,max(p.y-1,0)),0).rgb*k+glow)+done(texelFetch(sceneSampler,ivec2(p.x,min(p.y+1,end.y)),0).rgb*k+glow);
  gl_FragColor=vec4(max(done(c.rgb*k+glow)*${(1 + 4 * SHARP).toFixed(3)}-round_*${SHARP},0.),1.);
}`;

const SOFT = Constants.TEXTURE_BILINEAR_SAMPLINGMODE;
export class Finish {
  exposure = 1.15;
  /** 1 leaves colours as they are. */
  colour = 1.2;
  private readonly painted: PostProcess;

  /** `samples`: of every pixel, for smooth edges; with 1 of them they are smoothed at the end instead. */
  constructor(camera: Camera, samples: number, crease?: Crease) {
    const engine = camera.getEngine();
    const { textureHalfFloatRender, textureFloatRender } = engine.getCaps();
    // Some phones paint only into bytes. Then nothing is brighter than white, but there is a picture.
    const type = textureHalfFloatRender ? Constants.TEXTURETYPE_HALF_FLOAT : textureFloatRender ? Constants.TEXTURETYPE_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE;
    const defines = crease ? '#define CREASE\n' : null;
    const make = (name: string, code: string, size: number, uniforms: string[], samplers: string[]): PostProcess =>
      new PostProcess(`finish ${name}`, code, uniforms, samplers, size, camera, SOFT, engine, false, defines, type);
    const glow = make('glow', 'pdGlow', crease ? 0.5 : 1, ['bright'], ['sceneSampler']);
    const painted = (this.painted = crease?.painted ?? glow);
    this.samples = samples;
    const [across, along] = ['across', 'along'].map((n) => make(n, 'pdGlowOut', SMALL, ['way'], []));
    const last = make('all', 'pdFinish', SMALL, ['tone', 'lens'], ['sceneSampler', 'shadeSampler', 'depthSampler']);
    for (const p of [glow, last]) p.onApplyObservable.add((e) => e.setTextureFromPostProcess('sceneSampler', painted));
    glow.onApplyObservable.add((e) => e.setFloat('bright', BRIGHT / this.exposure));
    across.onApplyObservable.add((e) => e.setFloat2('way', 1 / across.width, 0));
    along.onApplyObservable.add((e) => e.setFloat2('way', 0, 1 / along.height));
    last.onApplyObservable.add((e) => {
      const y = Math.tan(0.25);
      const x = (y * painted.width) / painted.height;
      const mid = Math.sqrt(x * y) * ROUND;
      e.setFloat4('tone', this.exposure, this.colour, x * (1 - ROUND) + mid, y * (1 - ROUND) + mid);
      crease?.lay(e, glow);
    });
    if (samples === 1 && !crease) new FxaaPostProcess('finish edges', 1, camera, SOFT);
    // The materials leave all of this to the passes here.
    camera.getScene().imageProcessingConfiguration.applyByPostProcess = true;
  }
  set samples(n: number) {
    if (this.painted.samples !== n) this.painted.samples = n;
  }
}
