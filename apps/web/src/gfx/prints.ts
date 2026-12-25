import '@babylonjs/core/Engines/AbstractEngine/abstractEngine.alpha';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { EffectRenderer, EffectWrapper } from '@babylonjs/core/Materials/effectRenderer';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Viewport } from '@babylonjs/core/Maths/math.viewport';
import type { Scene } from '@babylonjs/core/scene';
import type { Vec } from '@starlight/sim';

/** Shapes that can be pressed into soft ground: a shoe, a bowl, a tyre, the toes of a bird, a hoof, a paw, the groove of a runner. */
export const SHAPE = { shoe: 0, bowl: 1, tyre: 2, bird: 3, hoof: 4, paw: 5, groove: 6 } as const;
export interface Print {
  shape: number;
  x: number;
  z: number;
  /** Which way it points, as faces do. */
  yaw: number;
  /** Half its length and half its width, m. */
  long: number;
  wide: number;
  /** How deep, 0..1. */
  deep: number;
}
interface Kept extends Print {
  /** How much had been filled in when it was made; an old track is never filled in. */
  born: number;
  still: boolean;
}

/** The map is cut into this many squares each way; every square shows the piece of the world that lies nearest. */
const CUT = 8;
/** So many prints are remembered, for whoever comes back. */
const KEEP = 6000;

/** r: prints that fill in again, g: old tracks. Deeper ones win, so that a row of them becomes a trail. */
const STAMP = `precision highp float;varying vec2 vUV;uniform vec4 s;uniform vec4 t;uniform vec4 o;
float bar(vec2 p,vec2 b,float r){float h=clamp(dot(p,b)/dot(b,b),0.,1.);return 1.-smoothstep(.35*r,r,length(p-b*h));}
float dot2(vec2 p,vec2 c,vec2 r){return 1.-smoothstep(.45,1.,length((p-c)/r));}
void main(){if(o.x<-.5){gl_FragColor=vec4(o.y,0.,0.,0.);return;}
vec2 p=(vUV*2.-1.)*s.z;vec2 q=vec2(p.x*s.y-p.y*s.x,p.x*s.x+p.y*s.y);vec2 e=q/t.xy;float l=length(e);float v=0.;float k=s.w;
if(k<.5){float w=mix(.8,1.,smoothstep(-.6,.3,e.y))-.1*exp(-pow((e.y+.22)*4.,2.));v=1.-smoothstep(.62,1.,length(vec2(e.x/w,e.y)));v*=1.-.3*smoothstep(.12,.05,abs(e.y+.2));}
else if(k<1.5)v=max(0.,1.-l*l);
else if(k<2.5)v=(1.-smoothstep(.72,1.,abs(e.x)))*(1.-smoothstep(.7,1.,abs(e.y)))*(.55+.45*smoothstep(.3,.5,abs(fract((q.y+o.y)*7.+abs(e.x)*.5)-.5)*2.));
else if(k<3.5){for(int i=-1;i<2;i++){float a=float(i)*.62;v=max(v,bar(q+vec2(0.,t.y*.3),vec2(sin(a),cos(a))*t.y*1.2,t.x*.34));}v=max(v,bar(q+vec2(0.,t.y*.3),vec2(0.,-t.y*.6),t.x*.3));}
else if(k<4.5)v=max(dot2(e,vec2(-.45,.1),vec2(.5,.95)),dot2(e,vec2(.45,.1),vec2(.5,.95)));
else if(k<5.5){v=dot2(e,vec2(0.,-.35),vec2(.62,.5));for(int i=0;i<4;i++){float a=(float(i)-1.5)*.5;v=max(v,dot2(e,vec2(sin(a)*.8,cos(a)*.72-.06),vec2(.27,.27)));}}
else v=(1.-e.x*e.x)*(1.-smoothstep(.8,1.,abs(e.y)));
v*=t.z;gl_FragColor=t.w>.5?vec4(0.,v,0.,1.):vec4(v,0.,0.,1.);}`;

/** GLSL: height of soft ground at a point, in the depth of a print: it wells up a little along the rim and goes down inside. */
export const PRESSED = `uniform highp sampler2D printMap;
float pressed(vec2 q){vec2 m=texture(printMap,q).rg;float a=max(m.r,m.g);return a<.28?.34*sin(a*11.22):-(a-.28)*1.389;}`;

/** Prints in snow, sand and ash around the eye. They are drawn into a map of the ground, which wraps round as one walks on. */
export class Prints {
  readonly map: RenderTargetTexture;
  /** Middle of what the map shows, how far it reaches, and one over its side. */
  readonly area = [0, 0, 0, 1];
  private readonly span: number;
  private readonly tile: number;
  private readonly pass: EffectRenderer;
  private readonly flow: EffectWrapper;
  private readonly view = new Viewport(0, 0, 1, 1);
  private readonly own = new Int32Array(CUT * CUT * 2).fill(-1e6);
  private kept: Kept[] = [];
  private fresh: Kept[] = [];
  /** How much has been filled in since the start; a print is gone after 1. */
  private filled = 0;
  private owed = 0;

  constructor(private readonly scene: Scene, private readonly n: number, span: number) {
    this.span = span;
    this.tile = span / CUT;
    this.map = new RenderTargetTexture('prints', n, scene, { generateMipMaps: true, type: Constants.TEXTURETYPE_UNSIGNED_BYTE, format: Constants.TEXTUREFORMAT_RG, generateDepthBuffer: false, samplingMode: Constants.TEXTURE_TRILINEAR_SAMPLINGMODE });
    this.map.wrapU = this.map.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
    this.map.anisotropicFilteringLevel = 8;
    this.pass = new EffectRenderer(scene.getEngine());
    this.flow = new EffectWrapper({ engine: scene.getEngine(), name: 'prints', fragmentShader: STAMP, uniformNames: ['s', 't', 'o'], samplerNames: [] });
    this.area[2] = span / 2 - this.tile / 2;
    this.area[3] = 1 / span;
  }

  /** Presses something into the ground. `still`: an old track that stays. */
  add(p: Print, still = false): void {
    const k: Kept = { ...p, born: this.filled, still };
    this.fresh.push(k);
    this.kept.push(k);
    if (this.kept.length > KEEP) {
      const i = this.kept.findIndex((o) => !o.still);
      if (i >= 0) this.kept.splice(i, 1);
    }
  }

  /** Follows the eye, which looks towards `f`; `life`: seconds until a print is filled in. */
  run(eye: Vec, f: { x: number; z: number }, dt: number, life: number): void {
    if (!this.flow.isReady()) return;
    const { area, tile, own } = this;
    const l = Math.hypot(f.x, f.z) || 1;
    area[0] = eye.x + (f.x / l) * area[2] * 0.6;
    area[1] = eye.z + (f.z / l) * area[2] * 0.6;
    this.owed += (dt / life) * 255;
    const fill = this.owed >= 2 ? Math.min(255, Math.floor(this.owed)) : 0;
    const turned: [number, number, number, number][] = [];
    for (let j = 0; j < CUT; j++)
      for (let i = 0; i < CUT; i++) {
        // The square of the world that this square of the map has to show: of all that fall on it, the one nearest to the middle.
        const wx = i + CUT * Math.round((area[0] / tile - 0.5 - i) / CUT);
        const wz = j + CUT * Math.round((area[1] / tile - 0.5 - j) / CUT);
        const o = (j * CUT + i) * 2;
        if (own[o] === wx && own[o + 1] === wz) continue;
        own[o] = wx;
        own[o + 1] = wz;
        turned.push([i, j, wx, wz]);
      }
    if (!fill && !turned.length && !this.fresh.length) return;
    const engine = this.scene.getEngine() as Engine;
    const gl = (engine as unknown as { _gl: WebGL2RenderingContext })._gl;
    const e = this.flow.effect;
    this.pass.saveStates();
    engine.bindFramebuffer(this.map.renderTarget!);
    this.pass.setViewport();
    this.pass.applyEffectWrapper(this.flow);
    // Blending only by way of the engine: it remembers what it last asked for, and what is switched behind its back stays on for whoever draws next.
    if (fill) {
      this.owed -= fill;
      this.filled += fill / 255;
      engine.setAlphaMode(Constants.ALPHA_ONEONE);
      engine.setAlphaEquation(Constants.ALPHA_EQUATION_REVERSE_SUBTRACT);
      e.setFloat4('o', -1, fill / 255, 0, 0);
      this.pass.draw();
      // A change of mode puts the sum back without a word to this, and the next call would do nothing.
      engine.setAlphaEquation(Constants.ALPHA_EQUATION_ADD);
      this.kept = this.kept.filter((k) => k.still || this.filled - k.born < 1);
    }
    if (turned.length) {
      gl.enable(gl.SCISSOR_TEST);
      const s = this.n / CUT;
      for (const [i, j, wx, wz] of turned) {
        gl.scissor(i * s, j * s, s, s);
        engine.setAlphaMode(Constants.ALPHA_DISABLE);
        this.pass.setViewport();
        e.setFloat4('o', -1, 0, 0, 0);
        this.pass.draw();
        this.press(engine, this.kept.filter((k) => {
          const r = Math.hypot(k.long, k.wide);
          return k.x + r > wx * tile && k.x - r < (wx + 1) * tile && k.z + r > wz * tile && k.z - r < (wz + 1) * tile;
        }), i, j);
      }
      gl.disable(gl.SCISSOR_TEST);
    }
    // What was not drawn along with a new square.
    if (this.fresh.length) this.press(engine, this.fresh.filter((k) => Math.max(Math.abs(k.x - area[0]), Math.abs(k.z - area[1])) < this.span / 2));
    this.fresh = [];
    engine.setAlphaMode(Constants.ALPHA_DISABLE);
    engine.unBindFramebuffer(this.map.renderTarget!);
    this.pass.setViewport();
    this.pass.restoreStates();
  }

  /** Draws stamps, each into its own small window; those over the edge of the map show on its other side as well. */
  private press(engine: Engine, all: readonly Kept[], i?: number, j?: number): void {
    if (!all.length) return;
    const { span, view } = this;
    const e = this.flow.effect;
    engine.setAlphaMode(Constants.ALPHA_MAX);
    const wrap = (v: number): number => ((v % span) + span) % span;
    for (const k of all) {
      const left = k.still ? 1 : 1 - (this.filled - k.born);
      if (left <= 0) continue;
      const r = Math.hypot(k.long, k.wide);
      const [u, v] = [wrap(k.x), wrap(k.z)];
      e.setFloat4('s', Math.sin(k.yaw), Math.cos(k.yaw), r, k.shape);
      e.setFloat4('t', k.wide, k.long, k.deep * left, k.still ? 1 : 0);
      e.setFloat4('o', 0, k.x * Math.sin(k.yaw) + k.z * Math.cos(k.yaw), 0, 0);
      for (const du of [0, u < r ? span : u > span - r ? -span : NaN])
        for (const dv of [0, v < r ? span : v > span - r ? -span : NaN]) {
          if (Number.isNaN(du) || Number.isNaN(dv)) continue;
          view.x = (u + du - r) / span;
          view.y = (v + dv - r) / span;
          view.width = view.height = (2 * r) / span;
          if (i !== undefined && j !== undefined && (view.x > (i + 1) / CUT || view.x + view.width < i / CUT || view.y > (j + 1) / CUT || view.y + view.height < j / CUT)) continue;
          this.pass.setViewport(view);
          this.pass.draw();
        }
    }
  }
}
