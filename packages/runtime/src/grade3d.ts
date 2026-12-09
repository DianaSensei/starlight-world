import { PostEffect } from '@pixi/3d';
import { UniformGroup } from 'pixi.js';

/**
 * Colour grading after the tone curve. ACES flattens and greys everything; this pulls the picture back toward the
 * painted look of Dofus / Wakfu and Ori: richer colour, a little more contrast, a gentle split tone (warm lights,
 * cool shadows) and a soft vignette so the middle of the screen, where the hero and the monsters stand, glows.
 */
/** Ink lines: a Sobel on brightness after grading; only strong edges (a figure against the ground) are darkened. */
export const INK = { strength: 0.6, threshold: 0.34 };
export const GRADE = { saturation: 1.18, contrast: 1.07, warm: 0.1, vignette: 0.2 };

/** Per season (spring, summer, autumn, winter): saturation, contrast, warm(+)/cool(-) split tone, vignette. Autumn burns orange like Dofus' Amakna, winter goes icy blue. */
const MOODS: [number, number, number, number, number][] = [
  [1.18, 1.07, 0.1, 0.2, 0],
  [1.22, 1.08, 0.12, 0.2, 0.08],
  [1.2, 1.08, 0.2, 0.22, 1.0],
  [1.06, 1.06, -0.1, 0.18, -0.05],
];

export class GradeEffect extends PostEffect {
  private cur: number[] = [...MOODS[0]];
  /** Eases the grade toward the season's mood (call once a frame). */
  mood(season: number, k = 0.04): void {
    const t = MOODS[Math.max(0, Math.min(3, Math.floor(season)))];
    const lanes = this.uniforms.uniforms.uGrade as Float32Array;
    for (let i = 0; i < 5; i++) this.cur[i] += (t[i] - this.cur[i]) * k;
    for (let i = 0; i < 4; i++) lanes[i] = this.cur[i];
    (this.uniforms.uniforms.uHue as Float32Array)[0] = this.cur[4];
  }

  uniforms = new UniformGroup({
    uGrade: { value: new Float32Array([GRADE.saturation, GRADE.contrast, GRADE.warm, GRADE.vignette]), type: 'vec4<f32>' },
    uHue: { value: new Float32Array([0, 0, 0, 0]), type: 'vec4<f32>' },
    uInk: { value: new Float32Array([1 / 1280, 1 / 720, INK.strength, INK.threshold]), type: 'vec4<f32>' },
  });
  fragment = {
    gpu: `
fn effect(uv: vec2<f32>) -> vec4<f32> {
  var c = sampleColor(uv);
  c = vec4<f32>(c.r + fx.uHue.x * max(c.g - c.r, 0.0), c.g, max(c.b - fx.uHue.x * 0.5 * max(c.g - c.r, 0.0), 0.0), c.a);
  let l = dot(c.rgb, vec3<f32>(0.299, 0.587, 0.114));
  var rgb = mix(vec3<f32>(l), c.rgb, fx.uGrade.x);
  rgb = (rgb - 0.5) * fx.uGrade.y + 0.5;
  rgb = rgb + fx.uGrade.z * vec3<f32>(0.9, 0.3, -0.7) * (l - 0.45);
  let px = fx.uInk.xy;
  let la = dot(sampleColor(uv + vec2<f32>(-px.x, -px.y)).rgb, vec3<f32>(0.299, 0.587, 0.114));
  let lb = dot(sampleColor(uv + vec2<f32>(px.x, -px.y)).rgb, vec3<f32>(0.299, 0.587, 0.114));
  let lc = dot(sampleColor(uv + vec2<f32>(-px.x, px.y)).rgb, vec3<f32>(0.299, 0.587, 0.114));
  let ld = dot(sampleColor(uv + vec2<f32>(px.x, px.y)).rgb, vec3<f32>(0.299, 0.587, 0.114));
  let edge = abs(la - ld) + abs(lb - lc);
  rgb = rgb * (1.0 - fx.uInk.z * smoothstep(fx.uInk.w, fx.uInk.w + 0.25, edge));
  let d = distance(uv, vec2<f32>(0.5, 0.52));
  rgb = rgb * (1.0 - fx.uGrade.w * smoothstep(0.35, 0.85, d));
  return vec4<f32>(max(rgb, vec3<f32>(0.0)), c.a);
}
`,
    gl: `
vec4 effect(vec2 uv) {
  vec4 c = sampleColor(uv);
  c = vec4(c.r + uHue.x * max(c.g - c.r, 0.0), c.g, max(c.b - uHue.x * 0.5 * max(c.g - c.r, 0.0), 0.0), c.a);
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  vec3 rgb = mix(vec3(l), c.rgb, uGrade.x);
  rgb = (rgb - 0.5) * uGrade.y + 0.5;
  rgb += uGrade.z * vec3(0.9, 0.3, -0.7) * (l - 0.45);
  vec2 px = uInk.xy;
  float la = dot(sampleColor(uv + vec2(-px.x, -px.y)).rgb, vec3(0.299, 0.587, 0.114));
  float lb = dot(sampleColor(uv + vec2(px.x, -px.y)).rgb, vec3(0.299, 0.587, 0.114));
  float lc = dot(sampleColor(uv + vec2(-px.x, px.y)).rgb, vec3(0.299, 0.587, 0.114));
  float ld = dot(sampleColor(uv + vec2(px.x, px.y)).rgb, vec3(0.299, 0.587, 0.114));
  float edge = abs(la - ld) + abs(lb - lc);
  rgb *= 1.0 - uInk.z * smoothstep(uInk.w, uInk.w + 0.25, edge);
  float d = distance(uv, vec2(0.5, 0.52));
  rgb *= 1.0 - uGrade.w * smoothstep(0.35, 0.85, d);
  return vec4(max(rgb, vec3(0.0)), c.a);
}
`,
  };
  /** The frame's size in pixels, so the ink lines are one pixel wide. */
  setSize(w: number, h: number): void {
    const u = this.uniforms.uniforms.uInk as Float32Array;
    u[0] = 1 / Math.max(1, w);
    u[1] = 1 / Math.max(1, h);
  }
  constructor() {
    super({ stage: 'afterToneMapping' });
  }
}
