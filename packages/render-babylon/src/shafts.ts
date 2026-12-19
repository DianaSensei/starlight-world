/**
 * Sunbeams in the air (the high graphics tier, WebGL2 only).
 *
 * Afterlight's flashlight lights the dust it passes through. Out of doors the same thing happens with the sun: on a hazy
 * morning or at dusk you see the light fall in shafts between the tree crowns and the roofs, and the shadowed air beside
 * them stays clear. This draws that, in three passes after the scene and before the tone curve:
 *
 * 1. the scene is kept as it is (the first pass is where the scene is drawn, so it is also where its edges are
 *    multisampled);
 * 2. at half size, for every pixel, the air between the eye and the surface is walked in a few steps. Each step asks the
 *    sun's shadow map whether the sun reaches it, and adds that light times how thick the air is there. The air is a low
 *    layer over the ground, thickest at the bottom, with slow drifting swirls so it reads as dust, not a flat filter;
 * 3. at full size the result is softened and laid over the scene: lit air glows in the sun's colour and all air dims what
 *    lies behind it a little.
 *
 * The camera is orthographic, so every view ray is parallel and a pixel's world position comes straight from its
 * camera-space depth. The shadow map is the one the materials already use, so a crown that shades the ground also shades
 * the air under it.
 */
import '@babylonjs/core/Rendering/depthRendererSceneComponent.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore.js';
import { Matrix } from '@babylonjs/core/Maths/math.vector.js';
import { PassPostProcess } from '@babylonjs/core/PostProcesses/passPostProcess.js';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess.js';
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import type { DepthRenderer } from '@babylonjs/core/Rendering/depthRenderer.js';
import type { Scene } from '@babylonjs/core/scene.js';

/** The air layer: how tall it is (world units above the ground), how thick, and how many steps a ray takes through it. */
export const AIR = { reach: 42, height: 7, density: 0.022, steps: 20, extinction: 0.25, glow: 2.4, haze: 0.04 };

/**
 * How strongly the beams show (0..~1.3) at a time of day and weather. Low sun (the turn from day to night and back) makes
 * the warmest, clearest shafts; full day keeps a light haze; at night only the moon makes faint cold ones. Rain thickens
 * the air but there is little direct sun to light it.
 */
export function shaftStrength(night: number, rain: number): number {
  const n = Math.min(1, Math.max(0, night));
  const turn = 4 * n * (1 - n); // 1 at the middle of dusk or dawn
  const base = 0.18 * (1 - n) + 0.25 * n;
  return (base + 0.55 * turn) * (1 - 0.45 * Math.min(1, Math.max(0, rain)));
}

/** How warm the beams are: 0 the sun's own colour, 1 dusk orange. */
export const duskWarmth = (night: number): number => {
  const n = Math.min(1, Math.max(0, night));
  return Math.min(1, 4 * n * (1 - n) * 1.2);
};

const MARCH = `
precision highp float;
varying vec2 vUV;
uniform sampler2D depthSampler;
uniform highp sampler2DShadow shadowSampler;
uniform mat4 invView;
uniform mat4 lightMatrix;
uniform vec4 ortho;
uniform vec4 persp; // x tan(fov/2), y aspect, z 1 for a perspective camera
uniform vec4 air;
uniform float time;
const int STEPS = ${AIR.steps};
float swirl(vec3 p) {
  vec3 q = p * 0.42 + vec3(time * 0.21, 0.0, time * 0.13);
  float a = sin(q.x * 1.3 + sin(q.z * 0.9)) * sin(q.z * 1.1 - q.y * 0.7 + sin(q.x * 0.6));
  float b = sin(q.x * 2.9 - q.y * 1.7 + time * 0.31) * sin(q.z * 3.1 + q.x * 0.4);
  return 0.62 + 0.38 * a + 0.16 * b;
}
void main(void) {
  float z = texture2D(depthSampler, vUV).r;
  vec3 eye;
  vec3 surf;
  if (persp.z > 0.5) {
    // third person: every view ray starts at the eye and fans out; z is the camera-space depth along the view axis
    vec2 ndc = vUV * 2.0 - 1.0;
    float zd = -abs(z);
    eye = (invView * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    surf = (invView * vec4(ndc.x * persp.x * persp.y * -zd, ndc.y * persp.x * -zd, zd, 1.0)).xyz;
  } else {
    eye = (invView * vec4(mix(ortho.x, ortho.y, vUV.x), mix(ortho.z, ortho.w, vUV.y), 0.0, 1.0)).xyz;
    surf = (invView * vec4(mix(ortho.x, ortho.y, vUV.x), mix(ortho.z, ortho.w, vUV.y), z, 1.0)).xyz;
  }
  vec3 d = surf - eye;
  float len = length(d);
  if (len < 1e-3) { gl_FragColor = vec4(0.0); return; }
  d /= len;
  len = min(len, persp.w); // far ground lies outside the sun's shadow map: only the near air is walked
  float top = air.x + air.y;
  // the ray only counts from where it comes down into the layer of air
  float tIn = d.y < -1e-4 ? clamp((top - eye.y) / d.y, 0.0, len) : 0.0;
  float seg = len - tIn;
  if (seg <= 0.0) { gl_FragColor = vec4(0.0); return; }
  float dt = seg / float(STEPS);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float lit = 0.0;
  float thick = 0.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = eye + d * (tIn + (float(i) + jitter) * dt);
    float dens = exp(-max(p.y - air.x, 0.0) / (air.y * 0.42)) * swirl(p);
    vec4 lp = lightMatrix * vec4(p, 1.0);
    vec3 c = lp.xyz / lp.w * 0.5 + 0.5;
    float sun = (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) ? 1.0 : texture(shadowSampler, c);
    lit += sun * dens;
    thick += dens;
  }
  gl_FragColor = vec4(lit * dt * air.z, thick * dt * air.z, 0.0, 1.0);
}
`;

const MIX = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D sceneSampler;
uniform vec2 texel;
uniform vec4 sunLight;
uniform vec4 haze;
void main(void) {
  // a small tent blur over the half-size march hides its step pattern
  vec2 a = texture2D(textureSampler, vUV).rg * 0.25;
  a += texture2D(textureSampler, vUV + vec2(texel.x, 0.0)).rg * 0.125;
  a += texture2D(textureSampler, vUV - vec2(texel.x, 0.0)).rg * 0.125;
  a += texture2D(textureSampler, vUV + vec2(0.0, texel.y)).rg * 0.125;
  a += texture2D(textureSampler, vUV - vec2(0.0, texel.y)).rg * 0.125;
  a += texture2D(textureSampler, vUV + texel).rg * 0.0625;
  a += texture2D(textureSampler, vUV - texel).rg * 0.0625;
  a += texture2D(textureSampler, vUV + vec2(texel.x, -texel.y)).rg * 0.0625;
  a += texture2D(textureSampler, vUV + vec2(-texel.x, texel.y)).rg * 0.0625;
  vec4 scene = texture2D(sceneSampler, vUV);
  float keep = exp(-a.g * haze.w);
  vec3 rgb = scene.rgb * keep + haze.rgb * (1.0 - keep) + sunLight.rgb * a.r;
  gl_FragColor = vec4(rgb, scene.a);
}
`;

export interface Shafts {
  /** Follows the time of day and the weather (call once a frame, before the scene is drawn). */
  update(o: { night: number; rain: number; time: number; ground: number }): void;
  dispose(): void;
}

export interface ShaftsSource {
  shadows: ShadowGenerator;
  sun: DirectionalLight;
}

/** Puts the three passes on the camera. Call it before any other post-process is made, so it runs first. */
export function createShafts(scene: Scene, camera: Camera, src: ShaftsSource, samples: number): Shafts {
  const engine = scene.getEngine();
  ShaderStore.ShadersStore['shaftsMarchPixelShader'] = MARCH;
  ShaderStore.ShadersStore['shaftsMixPixelShader'] = MIX;
  const depth: DepthRenderer = scene.enableDepthRenderer(camera, false, true, Constants.TEXTURE_NEAREST_SAMPLINGMODE, true);
  // where the scene is drawn: full size, multisampled
  const keep = new PassPostProcess('shaftsScene', 1, camera, Constants.TEXTURE_BILINEAR_SAMPLINGMODE, engine, false, Constants.TEXTURETYPE_HALF_FLOAT);
  keep.samples = samples;
  const march = new PostProcess('shaftsMarch', 'shaftsMarch', {
    uniforms: ['invView', 'lightMatrix', 'ortho', 'persp', 'air', 'time'],
    samplers: ['depthSampler', 'shadowSampler'],
    size: 0.5,
    camera,
    engine,
    samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    textureType: Constants.TEXTURETYPE_HALF_FLOAT,
  });
  const mix = new PostProcess('shaftsMix', 'shaftsMix', {
    uniforms: ['texel', 'sunLight', 'haze'],
    samplers: ['sceneSampler'],
    size: 1,
    camera,
    engine,
    samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    textureType: Constants.TEXTURETYPE_HALF_FLOAT,
  });
  const invView = new Matrix();
  let state = { night: 0, rain: 0, time: 0, ground: 0 };
  march.onApplyObservable.add((effect) => {
    camera.getViewMatrix().invertToRef(invView);
    effect.setTexture('depthSampler', depth.getDepthMap());
    const map = src.shadows.getShadowMapForRendering();
    if (map) effect.setDepthStencilTexture('shadowSampler', map);
    effect.setMatrix('invView', invView);
    effect.setMatrix('lightMatrix', src.shadows.getTransformMatrix());
    effect.setFloat4('ortho', camera.orthoLeft ?? -1, camera.orthoRight ?? 1, camera.orthoBottom ?? -1, camera.orthoTop ?? 1);
    const persp = camera.mode === Camera.PERSPECTIVE_CAMERA;
    effect.setFloat4('persp', Math.tan(camera.fov / 2), engine.getRenderWidth() / Math.max(1, engine.getRenderHeight()), persp ? 1 : 0, persp ? AIR.reach : 1e6);
    effect.setFloat4('air', state.ground - 0.5, AIR.height * (1 + 0.35 * state.rain), AIR.density * (1 + 0.8 * state.rain), 0);
    effect.setFloat('time', state.time);
  });
  mix.onApplyObservable.add((effect) => {
    effect.setTextureFromPostProcess('sceneSampler', keep);
    effect.setFloat2('texel', 1 / Math.max(1, march.width), 1 / Math.max(1, march.height));
    const k = shaftStrength(state.night, state.rain) * src.sun.intensity * AIR.glow;
    const w = duskWarmth(state.night);
    const c = src.sun.diffuse;
    // dusk turns the beams orange; the sun's own colour already turns blue at night
    effect.setFloat4('sunLight', k * (c.r + (1.0 - c.r) * w), k * (c.g + (0.62 - c.g) * w), k * (c.b + (0.34 - c.b) * w), 0);
    const n = state.night;
    // the air's own colour, seen where it is thick: pale blue by day, deep blue at night, grey in rain
    const hr = 0.62 - 0.5 * n;
    const hg = 0.7 - 0.52 * n;
    const hb = 0.86 - 0.5 * n;
    const grey = state.rain * 0.5;
    effect.setFloat4('haze', hr + (0.6 - hr) * grey, hg + (0.62 - hg) * grey, hb + (0.64 - hb) * grey, AIR.extinction * AIR.haze);
  });
  return {
    update(o) {
      state = o;
    },
    dispose() {
      mix.dispose(camera);
      march.dispose(camera);
      keep.dispose(camera);
      scene.disableDepthRenderer(camera);
    },
  };
}
