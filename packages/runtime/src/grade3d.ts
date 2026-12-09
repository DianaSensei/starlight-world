import { PostEffect } from '@pixi/3d';
import { UniformGroup } from 'pixi.js';

/**
 * Colour grading after the tone curve. ACES flattens and greys everything; this pulls the picture back toward the
 * painted look of Dofus / Wakfu and Ori: richer colour, a little more contrast, a gentle split tone (warm lights,
 * cool shadows) and a soft vignette so the middle of the screen, where the hero and the monsters stand, glows.
 */
export const GRADE = { saturation: 1.18, contrast: 1.07, warm: 0.1, vignette: 0.2 };

export class GradeEffect extends PostEffect {
  uniforms = new UniformGroup({ uGrade: { value: new Float32Array([GRADE.saturation, GRADE.contrast, GRADE.warm, GRADE.vignette]), type: 'vec4<f32>' } });
  fragment = {
    gpu: `
fn effect(uv: vec2<f32>) -> vec4<f32> {
  var c = sampleColor(uv);
  let l = dot(c.rgb, vec3<f32>(0.299, 0.587, 0.114));
  var rgb = mix(vec3<f32>(l), c.rgb, fx.uGrade.x);
  rgb = (rgb - 0.5) * fx.uGrade.y + 0.5;
  rgb = rgb + fx.uGrade.z * vec3<f32>(0.9, 0.3, -0.7) * (l - 0.45);
  let d = distance(uv, vec2<f32>(0.5, 0.52));
  rgb = rgb * (1.0 - fx.uGrade.w * smoothstep(0.35, 0.85, d));
  return vec4<f32>(max(rgb, vec3<f32>(0.0)), c.a);
}
`,
    gl: `
vec4 effect(vec2 uv) {
  vec4 c = sampleColor(uv);
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  vec3 rgb = mix(vec3(l), c.rgb, uGrade.x);
  rgb = (rgb - 0.5) * uGrade.y + 0.5;
  rgb += uGrade.z * vec3(0.9, 0.3, -0.7) * (l - 0.45);
  float d = distance(uv, vec2(0.5, 0.52));
  rgb *= 1.0 - uGrade.w * smoothstep(0.35, 0.85, d);
  return vec4(max(rgb, vec3(0.0)), c.a);
}
`,
  };
  constructor() {
    super({ stage: 'afterToneMapping' });
  }
}
