/**
 * What happens to the picture after the scene is drawn, in order: the tone curve (Khronos PBR Neutral, in half float so
 * bright lights keep their glow), a light natural grade, then smooth edges (FXAA or MSAA on the scene).
 *
 * The grade is deliberately restrained for the semi-realistic look: saturation and contrast stay close to the physical
 * image, the split tone only nudges warm lights and cool shadows, the vignette is very soft, and there are no ink lines.
 * Seasons shift the mood gently. The shader is written twice, GLSL for WebGL and WGSL for WebGPU.
 */
import '@babylonjs/core/Engines/Extensions/engine.multiRender.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage.js';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore.js';
import { ImageProcessingPostProcess } from '@babylonjs/core/PostProcesses/imageProcessingPostProcess.js';
import { FxaaPostProcess } from '@babylonjs/core/PostProcesses/fxaaPostProcess.js';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess.js';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer.js';
import '@babylonjs/core/Layers/effectLayerSceneComponent.js';
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent.js';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { createShafts, type Shafts, type ShaftsSource } from './shafts.js';

/** `?look=clean`: the stylized look, with livelier colour (see runtime/world3d/look.ts). */
const CLEAN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('look') === 'clean';

/** Natural grade: saturation, contrast, warm(+)/cool(-) split tone, vignette. */
export const GRADE = { saturation: 1.02, contrast: 1.05, warm: 0.02, vignette: 0.05 };

/** Per season (spring, summer, autumn, winter): saturation, contrast, warm(+)/cool(-) split tone, vignette, hue shift. Kept subtle and natural. */
export const MOODS: readonly (readonly [number, number, number, number, number])[] = [
  [1.3, 1.12, 0.05, 0.08, 0],
  [1.32, 1.12, 0.06, 0.08, 0.03],
  [1.16, 1.08, 0.08, 0.06, 0.4],
  [1.04, 1.05, -0.06, 0.05, -0.04],
];

/** Night grade: how much darker the picture gets at full night, and how far the shadows lean toward the moon's blue. Kept mild: warm lights do the work. */
export const NIGHT_DIM = 0.12;
export const NIGHT_TINT = 0.25;

const GLSL = `
precision highp float;
const float NIGHT_DIM = ${NIGHT_DIM.toFixed(2)};
const float NIGHT_TINT = ${NIGHT_TINT.toFixed(2)};
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec4 uGrade;
uniform vec4 uHue;
uniform vec2 uPx;
uniform vec2 uMote;
uniform vec4 uFilm; // x grain, y lens fringe, z shallow focus, w film tone
uniform vec4 uCine; // x letterbox bar (share of the height), y halation, z focus line (0 top .. 1 bottom)
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(void) {
  vec2 px = uPx;
  vec2 cd = vUV - vec2(0.5);
  // lens: the red and blue images drift apart toward the corners
  vec2 fr = cd * dot(cd, cd) * uFilm.y;
  vec4 c = vec4(texture2D(textureSampler, vUV + fr).r, texture2D(textureSampler, vUV).g, texture2D(textureSampler, vUV - fr).b, texture2D(textureSampler, vUV).a);
  // shallow focus: sharp around the hero's line, the far air and the near foreground go soft (a disc of taps)
  float far = smoothstep(0.10, 0.62, uCine.z - vUV.y);
  float nea = smoothstep(0.22, 0.42, vUV.y - uCine.z) * 0.6;
  float soft = uFilm.z * max(far, nea);
  if (soft > 0.02) {
    vec3 acc = c.rgb;
    float wsum = 1.0;
    for (int i = 0; i < 8; i++) {
      float fi = float(i) + 0.5;
      float a = fi * 2.39996;
      vec2 o = vec2(cos(a), sin(a)) * sqrt(fi / 8.0) * soft * 9.0;
      acc += texture2D(textureSampler, vUV + o * px).rgb;
      wsum += 1.0;
    }
    c.rgb = mix(c.rgb, acc / wsum, clamp(soft * 1.6, 0.0, 1.0));
  }
  // halation: bright edges bleed a warm glow, as film does
  if (uCine.y > 0.001) {
    vec3 hal = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0472;
      hal += max(texture2D(textureSampler, vUV + vec2(cos(a), sin(a)) * px * 14.0).rgb - vec3(0.72), vec3(0.0));
    }
    c.rgb += uCine.y * (hal / 6.0) * vec3(1.0, 0.62, 0.38) * 1.6;
  }
  vec3 ta = texture2D(textureSampler, vUV + vec2(-px.x, -px.y)).rgb;
  vec3 tb = texture2D(textureSampler, vUV + vec2(px.x, -px.y)).rgb;
  vec3 tc = texture2D(textureSampler, vUV + vec2(-px.x, px.y)).rgb;
  vec3 td = texture2D(textureSampler, vUV + vec2(px.x, px.y)).rgb;
  // unsharp mask (the high tier): the centre pushed away from the average of its four corners
  c.rgb = max(c.rgb + uHue.z * (c.rgb - (ta + tb + tc + td) * 0.25), vec3(0.0));
  c = vec4(c.r + uHue.x * max(c.g - c.r, 0.0), c.g, max(c.b - uHue.x * 0.5 * max(c.g - c.r, 0.0), 0.0), c.a);
  float l = luma(c.rgb);
  vec3 rgb = mix(vec3(l), c.rgb, uGrade.x);
  rgb = (rgb - 0.5) * uGrade.y + 0.5;
  rgb += uGrade.z * vec3(0.9, 0.3, -0.7) * (l - 0.45);
  rgb *= mix(vec3(1.0), vec3(0.82, 0.93, 1.18), uHue.y * (1.0 - smoothstep(0.55, 0.9, l)));
  // golden hour: the low sun's glow comes in from the upper left (where the sun stands), and far air takes a warm haze
  float gd = distance(vUV * vec2(1.6, 1.0), vec2(0.2, -0.1));
  float glow = pow(clamp(1.0 - gd / 1.4, 0.0, 1.0), 2.0);
  rgb += uHue.w * glow * vec3(0.5, 0.25, 0.09);
  float dayw = clamp(1.0 - 2.0 * uHue.y, 0.0, 1.0); // full by day, none from dusk on
  rgb += dayw * glow * vec3(0.10, 0.075, 0.03); // morning sun on the upper left
  rgb = mix(rgb, vec3(0.80, 0.88, 0.97) * (0.5 + l), dayw * 0.12 * (1.0 - vUV.y)); // cool air hazes the far (upper) part
  rgb = mix(rgb, vec3(1.0, 0.70, 0.52) * (0.3 + l), uHue.w * 0.18 * (1.0 - vUV.y));
  rgb *= 1.0 - NIGHT_DIM * uHue.y;
  rgb = mix(rgb, vec3(l) * vec3(0.55, 0.72, 1.25) + rgb * 0.35, NIGHT_TINT * uHue.y * (1.0 - smoothstep(0.1, 0.5, l))); // shadows take the moon's blue, lit parts keep their colour
  // dust and pollen turning gold in the low sun: two layers of slowly rising specks (only around dusk)
  if (uMote.y > 0.01) {
    float asp = uPx.y / uPx.x;
    float m = 0.0;
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      vec2 g = vec2(vUV.x * asp, vUV.y) * (22.0 - 8.0 * fi);
      g.y += uMote.x * (0.25 + 0.15 * fi);
      g.x += sin(uMote.x * 0.5 + fi * 2.0) * 0.6;
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float r1 = fract(sin(dot(id, vec2(12.9898, 78.233)) + fi * 17.0) * 43758.5453);
      float r2 = fract(sin(dot(id, vec2(39.346, 11.135)) + fi * 5.0) * 24634.6345);
      float dd = length(f - (vec2(r1, r2) - 0.5) * 0.6);
      float tw = 0.5 + 0.5 * sin(uMote.x * (1.5 + r1 * 2.0) + r2 * 6.28);
      m += step(0.82, r1) * smoothstep(0.09, 0.0, dd) * tw;
    }
    rgb += uMote.y * m * vec3(1.0, 0.78, 0.42) * 0.9;
  }
  // the cinema grade: teal in the shadows, amber in the lights, a lifted black and a soft shoulder
  if (uFilm.w > 0.001) {
    float lf = luma(rgb);
    rgb += uFilm.w * (vec3(-0.018, 0.012, 0.04) * (1.0 - smoothstep(0.0, 0.45, lf)) + vec3(0.04, 0.02, -0.03) * smoothstep(0.35, 1.0, lf));
    rgb = mix(rgb, rgb * rgb * (3.0 - 2.0 * rgb), 0.35 * uFilm.w * 4.0);
    rgb = rgb * (1.0 - 0.02 * uFilm.w * 4.0) + vec3(0.012, 0.014, 0.02) * uFilm.w * 4.0;
  }
  float d = distance(vUV, vec2(0.5, 0.52));
  rgb *= 1.0 - uGrade.w * smoothstep(0.35, 0.85, d);
  // grain: finer in the lights than in the shadows, moving every frame
  rgb += (hash12(vUV / px + fract(uMote.x * 7.13) * 91.7) - 0.5) * uFilm.x * (1.0 - 0.5 * luma(rgb));
  float edge = min(vUV.y, 1.0 - vUV.y);
  rgb *= step(uCine.x, edge);
  gl_FragColor = vec4(max(rgb, vec3(0.0)), c.a);
}
`;

const WGSL = `
const NIGHT_DIM: f32 = ${NIGHT_DIM.toFixed(2)};
const NIGHT_TINT: f32 = ${NIGHT_TINT.toFixed(2)};
varying vUV: vec2f;
var textureSamplerSampler: sampler;
var textureSampler: texture_2d<f32>;
uniform uGrade: vec4f;
uniform uHue: vec4f;
uniform uPx: vec2f;
uniform uMote: vec2f;
uniform uFilm: vec4f;
uniform uCine: vec4f;
fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.299, 0.587, 0.114)); }
fn hash12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.xyx) * 0.1031); p3 = p3 + dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
fn look(uv: vec2f) -> vec4f { return textureSampleLevel(textureSampler, textureSamplerSampler, uv, 0.0); }
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
  let uv = input.vUV;
  let px = uniforms.uPx;
  let cd = uv - vec2f(0.5);
  let fr = cd * dot(cd, cd) * uniforms.uFilm.y;
  var c = vec4f(look(uv + fr).r, look(uv).g, look(uv - fr).b, look(uv).a);
  let far = smoothstep(0.10, 0.62, uniforms.uCine.z - uv.y);
  let nea = smoothstep(0.22, 0.42, uv.y - uniforms.uCine.z) * 0.6;
  let soft = uniforms.uFilm.z * max(far, nea);
  if (soft > 0.02) {
    var acc = c.rgb;
    var wsum = 1.0;
    for (var i = 0; i < 8; i++) {
      let fi = f32(i) + 0.5;
      let a = fi * 2.39996;
      let o = vec2f(cos(a), sin(a)) * sqrt(fi / 8.0) * soft * 9.0;
      acc = acc + look(uv + o * px).rgb;
      wsum = wsum + 1.0;
    }
    c = vec4f(mix(c.rgb, acc / wsum, clamp(soft * 1.6, 0.0, 1.0)), c.a);
  }
  if (uniforms.uCine.y > 0.001) {
    var hal = vec3f(0.0);
    for (var i = 0; i < 6; i++) {
      let a = f32(i) * 1.0472;
      hal = hal + max(look(uv + vec2f(cos(a), sin(a)) * px * 14.0).rgb - vec3f(0.72), vec3f(0.0));
    }
    c = vec4f(c.rgb + uniforms.uCine.y * (hal / 6.0) * vec3f(1.0, 0.62, 0.38) * 1.6, c.a);
  }
  let ta = look(uv + vec2f(-px.x, -px.y)).rgb;
  let tb = look(uv + vec2f(px.x, -px.y)).rgb;
  let tc = look(uv + vec2f(-px.x, px.y)).rgb;
  let td = look(uv + vec2f(px.x, px.y)).rgb;
  c = vec4f(max(c.rgb + uniforms.uHue.z * (c.rgb - (ta + tb + tc + td) * 0.25), vec3f(0.0)), c.a);
  c = vec4f(c.r + uniforms.uHue.x * max(c.g - c.r, 0.0), c.g, max(c.b - uniforms.uHue.x * 0.5 * max(c.g - c.r, 0.0), 0.0), c.a);
  let l = luma(c.rgb);
  var rgb = mix(vec3f(l), c.rgb, uniforms.uGrade.x);
  rgb = (rgb - 0.5) * uniforms.uGrade.y + 0.5;
  rgb = rgb + uniforms.uGrade.z * vec3f(0.9, 0.3, -0.7) * (l - 0.45);
  rgb = rgb * mix(vec3f(1.0), vec3f(0.82, 0.93, 1.18), uniforms.uHue.y * (1.0 - smoothstep(0.55, 0.9, l)));
  let gd = distance(uv * vec2f(1.6, 1.0), vec2f(0.2, -0.1));
  let glow = pow(clamp(1.0 - gd / 1.4, 0.0, 1.0), 2.0);
  rgb = rgb + uniforms.uHue.w * glow * vec3f(0.5, 0.25, 0.09);
  let dayw = clamp(1.0 - 2.0 * uniforms.uHue.y, 0.0, 1.0);
  rgb = rgb + dayw * glow * vec3f(0.10, 0.075, 0.03);
  rgb = mix(rgb, vec3f(0.80, 0.88, 0.97) * (0.5 + l), dayw * 0.12 * (1.0 - uv.y));
  rgb = mix(rgb, vec3f(1.0, 0.70, 0.52) * (0.3 + l), uniforms.uHue.w * 0.18 * (1.0 - uv.y));
  rgb = rgb * (1.0 - NIGHT_DIM * uniforms.uHue.y);
  rgb = mix(rgb, vec3f(l) * vec3f(0.55, 0.72, 1.25) + rgb * 0.35, NIGHT_TINT * uniforms.uHue.y * (1.0 - smoothstep(0.1, 0.5, l)));
  if (uniforms.uMote.y > 0.01) {
    let asp = uniforms.uPx.y / uniforms.uPx.x;
    var m = 0.0;
    for (var i = 0; i < 2; i++) {
      let fi = f32(i);
      var g = vec2f(uv.x * asp, uv.y) * (22.0 - 8.0 * fi);
      g.y = g.y + uniforms.uMote.x * (0.25 + 0.15 * fi);
      g.x = g.x + sin(uniforms.uMote.x * 0.5 + fi * 2.0) * 0.6;
      let id = floor(g);
      let f = fract(g) - 0.5;
      let r1 = fract(sin(dot(id, vec2f(12.9898, 78.233)) + fi * 17.0) * 43758.5453);
      let r2 = fract(sin(dot(id, vec2f(39.346, 11.135)) + fi * 5.0) * 24634.6345);
      let dd = length(f - (vec2f(r1, r2) - 0.5) * 0.6);
      let tw = 0.5 + 0.5 * sin(uniforms.uMote.x * (1.5 + r1 * 2.0) + r2 * 6.28);
      m = m + step(0.82, r1) * smoothstep(0.09, 0.0, dd) * tw;
    }
    rgb = rgb + uniforms.uMote.y * m * vec3f(1.0, 0.78, 0.42) * 0.9;
  }
  if (uniforms.uFilm.w > 0.001) {
    let lf = luma(rgb);
    rgb = rgb + uniforms.uFilm.w * (vec3f(-0.018, 0.012, 0.04) * (1.0 - smoothstep(0.0, 0.45, lf)) + vec3f(0.04, 0.02, -0.03) * smoothstep(0.35, 1.0, lf));
    rgb = mix(rgb, rgb * rgb * (3.0 - 2.0 * rgb), 0.35 * uniforms.uFilm.w * 4.0);
    rgb = rgb * (1.0 - 0.02 * uniforms.uFilm.w * 4.0) + vec3f(0.012, 0.014, 0.02) * uniforms.uFilm.w * 4.0;
  }
  let d = distance(uv, vec2f(0.5, 0.52));
  rgb = rgb * (1.0 - uniforms.uGrade.w * smoothstep(0.35, 0.85, d));
  rgb = rgb + (hash12(uv / px + fract(uniforms.uMote.x * 7.13) * 91.7) - 0.5) * uniforms.uFilm.x * (1.0 - 0.5 * luma(rgb));
  let edge = min(uv.y, 1.0 - uv.y);
  rgb = rgb * step(uniforms.uCine.x, edge);
  fragmentOutputs.color = vec4f(max(rgb, vec3f(0.0)), c.a);
}
`;

/** What the extras cost: 0 none, 1 bloom, 2 bloom and contact shading. The scene steps this up while the frame rate has room and down when it does not. */
export type ExtrasLevel = 0 | 1 | 2;

/** The film look: how much of each effect goes into the picture (0 is none). */
export interface FilmLook {
  /** Grain, about 0.03. */
  grain: number;
  /** Colour fringing toward the corners, about 0.01. */
  fringe: number;
  /** Shallow focus on the far air and the near foreground, 0..1. */
  focus: number;
  /** Cinema grade (teal shadows, amber lights), about 0.02. */
  tone: number;
  /** Warm bleed around bright edges, about 0.35. */
  halation: number;
  /** Letterbox bars, share of the height each (0.12 is about 2.39:1 on 16:9). */
  bars: number;
  /** Screen height (0 top .. 1 bottom) of the line that stays sharp: where the hero stands. */
  focusLine: number;
}

export const FILM: FilmLook = { grain: 0.03, fringe: 0.007, focus: 0.4, tone: 0.022, halation: 0.35, bars: 0, focusLine: 0.62 };

export interface Post {
  /** Switches the costly extras on or off by level. */
  setExtras(level: ExtrasLevel): void;
  /** Eases the grade toward the season's mood (call once a frame). */
  mood(season: number, k?: number): void;
  /** 0 by day to 1 at night: the picture takes a blue moonlight wash and loses a little colour. */
  setNight(night: number): void;
  /** The film look (3D view): see {@link FilmLook}. Pass `null` to switch it off. */
  setFilm(look: Partial<FilmLook> | null): void;
  /** The sunbeams, when they were asked for and this engine can draw them. */
  readonly shafts: Shafts | null;
  dispose(): void;
}

export interface PostOptions {
  /** Tone mapping exposure. */
  exposure: number;
  /** Skip the grade and smoothing (the lite profile). */
  lite: boolean;
  /** Smooth edges with FXAA; a screen drawn at 1.5x or more is sharp enough without the extra full-screen pass. */
  fxaa?: boolean;
  /** Multisample the scene's edges (the high tier: 4). Replaces FXAA, which blurs the textures along with the edges. */
  msaa?: number;
  /** Unsharp mask after the tone curve, 0 none (the high tier: about 0.3). */
  sharpen?: number;
  /** Sunbeams in the air (the high tier, WebGL2 only): the sun and its shadows. */
  shafts?: ShaftsSource | null;
}

/** Only things that really glow (lanterns, windows, forge mouths, eyes) are drawn into the glow layer: left alone it redraws every mesh in view (about 300 extra draw calls) to light a few dozen. */
const GLOW_MIN = 0.9;
function glowsOnly(layer: GlowLayer): void {
  const thin = (layer as unknown as { _thinEffectLayer?: { _shouldRenderMesh(m: AbstractMesh): boolean } })._thinEffectLayer;
  if (!thin?._shouldRenderMesh) return;
  const base = thin._shouldRenderMesh.bind(thin);
  thin._shouldRenderMesh = (m) => {
    const x = m.material as { emissiveTexture?: unknown; emissiveColor?: { r: number; g: number; b: number }; emissiveIntensity?: number; metadata?: { lift?: boolean } | null } | null;
    if (!x || x.metadata?.lift) return false; // figures borrow their colour as an emissive map to keep shaded sides from going grey: that is not a light
    const c = x.emissiveColor;
    return (!!x.emissiveTexture || (!!c && (x.emissiveIntensity ?? 1) * (c.r + c.g + c.b) > GLOW_MIN)) && base(m);
  };
}

/** Builds the chain on a camera. */
export function createPost(scene: Scene, camera: Camera, o: PostOptions): Post {
  const engine = scene.getEngine();
  const wgsl = engine.isWebGPU;
  const lang = wgsl ? ShaderLanguage.WGSL : ShaderLanguage.GLSL;
  const store = wgsl ? ShaderStore.ShadersStoreWGSL : ShaderStore.ShadersStore;
  store['gradePixelShader'] = wgsl ? WGSL : GLSL;
  const samples = Math.max(1, o.msaa ?? 1);
  // the beams come first: their first pass is where the scene is drawn
  const shafts = o.shafts && !wgsl && !o.lite ? createShafts(scene, camera, o.shafts, samples) : null;

  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true;
  ip.toneMappingType = 2; // Khronos PBR neutral
  ip.exposure = o.exposure;
  const tone = new ImageProcessingPostProcess('tone', 1, camera, undefined, engine, false, Constants.TEXTURETYPE_HALF_FLOAT, ip);
  if (!shafts && samples > 1) tone.samples = samples;
  // Lanterns, windows and forge mouths bleed light into their surroundings (Pixi's bloom, threshold 1.15).
  const glowLayer = o.lite ? null : new GlowLayer('glow', scene, { mainTextureSamples: 1, blurKernelSize: 24, mainTextureFixedSize: 512 });
  if (glowLayer) {
    glowLayer.intensity = 0.45;
    glowLayer.isEnabled = false;
    glowsOnly(glowLayer);
  }
  let ssao: SSAO2RenderingPipeline | null = null;
  let ssaoOn = false;
  const post: PostProcess[] = [tone];
  const cur: number[] = [...MOODS[0]];
  let grade: PostProcess | null = null;
  let night = 0;
  const lanes = new Float32Array([GRADE.saturation, GRADE.contrast, GRADE.warm, GRADE.vignette]);
  const hue = new Float32Array([0, 0, 0, 0]);
  const film = new Float32Array([0, 0, 0, 0]);
  const cine = new Float32Array([0, 0, 0.62, 0]);
  const px = new Float32Array([1 / 1280, 1 / 720]);
  const sharpen = o.sharpen ?? 0;
  if (!o.lite) {
    grade = new PostProcess('grade', 'grade', {
      uniforms: ['uGrade', 'uHue', 'uPx', 'uMote', 'uFilm', 'uCine'],
      camera,
      engine,
      size: 1,
      samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
      shaderLanguage: lang,
    });
    grade.onApplyObservable.add((effect) => {
      px[0] = 1 / Math.max(1, grade!.width);
      px[1] = 1 / Math.max(1, grade!.height);
      effect.setFloat4('uGrade', lanes[0], lanes[1], lanes[2], lanes[3]);
      effect.setFloat4('uHue', hue[0], night, sharpen, 4 * night * (1 - night)); // w: 1 at the middle of dusk or dawn
      effect.setFloat2('uPx', px[0], px[1]);
      effect.setFloat4('uFilm', film[0], film[1], film[2], film[3]);
      effect.setFloat4('uCine', cine[0], cine[1], cine[2], cine[3]);
      effect.setFloat2('uMote', (performance.now() / 1000) % 600, 4 * night * (1 - night));
    });
    post.push(grade);
  }
  if (o.fxaa !== false && samples <= 1) post.push(new FxaaPostProcess('fxaa', 1, camera, undefined, engine));
  return {
    shafts,
    setFilm(look) {
      const f = look ? { ...FILM, ...look } : null;
      film[0] = f?.grain ?? 0;
      film[1] = f?.fringe ?? 0;
      film[2] = f?.focus ?? 0;
      film[3] = f?.tone ?? 0;
      cine[0] = f?.bars ?? 0;
      cine[1] = f?.halation ?? 0;
      cine[2] = f?.focusLine ?? 0.62;
    },
    setExtras(level) {
      if (glowLayer) glowLayer.isEnabled = level >= 1;
      const want = !o.lite && level >= 2;
      if (want === ssaoOn) return;
      ssaoOn = want;
      if (want) {
        if (!ssao) {
          // half-size passes: contact shading is soft anyway
          ssao = new SSAO2RenderingPipeline('ssao', scene, { ssaoRatio: 0.5, blurRatio: 0.5 }, [camera]);
          ssao.radius = 0.9;
          ssao.totalStrength = 1.6;
          ssao.samples = 12;
          ssao.expensiveBlur = false;
          ssao.maxZ = 45; // far hills and trees are fogged anyway; occlusion there only draws dark halos around them
        } else scene.postProcessRenderPipelineManager.attachCamerasToRenderPipeline('ssao', camera);
        // contact shading draws the scene through the pre-pass: the edges are multisampled there, not in the first post-process
        if (samples > 1 && scene.prePassRenderer) scene.prePassRenderer.samples = samples;
      } else if (ssao) scene.postProcessRenderPipelineManager.detachCamerasFromRenderPipeline('ssao', camera);
    },
    setNight(n) {
      night = n;
    },
    mood(season, k = 0.04) {
      const t = MOODS[Math.max(0, Math.min(3, Math.floor(season)))];
      for (let i = 0; i < 5; i++) cur[i] += (t[i] - cur[i]) * k;
      for (let i = 0; i < 4; i++) lanes[i] = cur[i];
      lanes[0] *= 1 - 0.22 * night;
      if (CLEAN) lanes[0] *= 1.12;
      lanes[1] *= 1 + 0.08 * night; // a little more contrast: the dark parts go deeper
      lanes[3] *= 1 + 2.5 * night; // and the edges close in, so the eye stays on the lit part
      lanes[2] *= 1 - night; // the season's warmth belongs to the daylight
      const turn = 4 * night * (1 - night); // the golden hour warms the light, lifts the colour and closes the edges
      lanes[0] *= 1 + 0.1 * turn;
      lanes[1] *= 1 + 0.06 * turn;
      lanes[2] += 0.12 * turn;
      lanes[3] += 0.06 * turn;
      hue[0] = cur[4];
    },
    dispose() {
      shafts?.dispose();
      ssao?.dispose();
      glowLayer?.dispose();
      for (const p of post) p.dispose(camera);
    },
  };
}
