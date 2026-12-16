/**
 * Shockwave: a ring that bursts outward over the ground. One flat quad, one shader; the ring's shape, the
 * dissolve and the glow come from a noise mask and a few uniforms, so a new look is a parameter change, not new art.
 * Additive and unlit: it adds light, it does not need any.
 */
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { noiseMask } from './masks.js';

ShaderStore.ShadersStore['shockwaveVertexShader'] = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUV;
void main() {
  vUV = uv;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

ShaderStore.ShadersStore['shockwaveFragmentShader'] = /* glsl */ `
precision highp float;
varying vec2 vUV;
uniform sampler2D mask;
uniform float progress; // 0 start .. 1 gone
uniform vec3 color;
uniform float width;    // ring thickness at the start, 0..1 of the radius
void main() {
  vec2 p = vUV - 0.5;
  float r = length(p) * 2.0;               // 0 centre .. 1 quad edge
  float ang = atan(p.y, p.x);
  float ease = 1.0 - pow(1.0 - progress, 3.0);   // fast out, slow settle
  float radius = mix(0.08, 0.92, ease);
  float w = width * (1.0 - progress * 0.75);     // the ring thins as it travels
  float d = abs(r - radius);
  float ring = 1.0 - smoothstep(0.0, w, d);
  // the leading edge is hot, the trailing side fades off
  ring *= mix(0.55, 1.0, step(0.0, r - radius));
  // ragged dissolve: the mask (scrolled by angle and radius) eats the ring as time passes
  float n = texture2D(mask, vec2(ang * 0.3183 + r * 1.3, r * 2.0 - progress * 0.4)).r;
  float cut = smoothstep(progress * 1.1 - 0.15, progress * 1.1 + 0.05, n);
  float fade = 1.0 - smoothstep(0.55, 1.0, progress);
  float a = ring * cut * fade;
  vec3 hot = mix(color, vec3(1.0), ring * ring * 0.6);
  gl_FragColor = vec4(hot * a, a);
}`;

export interface ShockwaveOpts {
  /** Ground point (world units) and height above the ground (a little, to stay clear of it). */
  position: Vector3;
  /** Final radius, world units. */
  radius?: number;
  /** Seconds the whole burst lasts. */
  duration?: number;
  color?: Color3;
  /** Ring thickness at the start, 0..1 of the radius. */
  width?: number;
}

const noises = new WeakMap<Scene, Texture>();

/**
 * Plays one shockwave and removes it when it ends. Returns a function that cancels it early.
 * The shared mask is cached per scene; the material and quad are made per call and disposed at the end.
 */
export function spawnShockwave(scene: Scene, o: ShockwaveOpts): () => void {
  let mask = noises.get(scene);
  if (!mask) noises.set(scene, (mask = noiseMask(scene)));
  const radius = o.radius ?? 4;
  const duration = o.duration ?? 0.7;
  const quad: Mesh = MeshBuilder.CreateGround('shockwave', { width: radius * 2, height: radius * 2 }, scene);
  quad.position.copyFrom(o.position);
  quad.isPickable = false;
  quad.renderingGroupId = 0;
  const mat = new ShaderMaterial('shockwave', scene, 'shockwave', {
    attributes: ['position', 'uv'],
    uniforms: ['worldViewProjection', 'progress', 'color', 'width'],
    samplers: ['mask'],
    needAlphaBlending: true,
  });
  mat.setTexture('mask', mask);
  mat.setColor3('color', o.color ?? new Color3(1, 0.72, 0.3));
  mat.setFloat('width', o.width ?? 0.28);
  mat.setFloat('progress', 0);
  mat.alphaMode = Constants.ALPHA_ONEONE; // additive
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  quad.material = mat;
  let t = 0;
  let done = false;
  const stop = (): void => {
    if (done) return;
    done = true;
    scene.onBeforeRenderObservable.remove(obs);
    mat.dispose(false, false); // keep the shared mask
    quad.dispose();
  };
  const obs = scene.onBeforeRenderObservable.add(() => {
    t += scene.getEngine().getDeltaTime() / 1000;
    if (t >= duration) return stop();
    mat.setFloat('progress', t / duration);
  });
  return stop;
}
