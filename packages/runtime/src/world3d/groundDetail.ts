/**
 * Real surface grain on the painted ground. The painted map only has 32 pixels a tile, so up close it smears like
 * thick paint. This adds photographs (grass, earth) and the road picture at the screen's own resolution on top of it:
 * the map keeps the colour and the shapes, the photographs give blades, crumbs and crisp stones.
 */
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { CLEAN } from './look';
import dryGroundUrl from '../ground/dry_ground_01.webp';
import leafyGrassUrl from '../ground/leafy_grass.webp';
import rockUrl from '../ground/rock_wall_08.webp';
import roadCobbleUrl from '../ground/road_cobble.webp';

/** How strongly the grain's light and shade tilts the ground's normal (0 flat). */
const BUMP_DEFAULT = 0.08;
/** `?bump=0` (or another strength) in the address, to compare the ground with and without relief. */
const BUMP = CLEAN ? 0 : typeof location === 'undefined' ? BUMP_DEFAULT : Number(new URLSearchParams(location.search).get('bump') ?? BUMP_DEFAULT) || 0;

/** `?water=0` in the address turns the moving water off (the painted pond alone), to compare. */
/** The clean look keeps the broad colour patches of the meadow but drops the photograph's fine grain (1 keeps it all). */
const FINE = CLEAN ? 0.2 : 1;
const WATER = typeof location === 'undefined' ? 1 : new URLSearchParams(location.search).get('water') === '0' ? 0 : 1;

/** The sun the water mirrors: the direction it travels and how bright it is now (0 at night, the moon glints dimly). */
const sun = { x: 0, y: -1, z: 0, power: 1 };
export function setWaterSun(x: number, y: number, z: number, power: number): void {
  sun.x = x;
  sun.y = y;
  sun.z = z;
  sun.power = power;
}

class GroundDetailPlugin extends MaterialPluginBase {
  private readonly grass: Texture;
  private readonly earth: Texture;
  private readonly road: Texture;
  private readonly rock: Texture;

  constructor(material: PBRMaterial, scene: Scene, private mask: BaseTexture, private grassOnly = false) {
    super(material, 'groundDetail', 200);
    const load = (url: string): Texture => {
      const t = new Texture(url, scene, false, false);
      t.anisotropicFilteringLevel = 4;
      return t;
    };
    this.grass = load(leafyGrassUrl);
    this.earth = load(dryGroundUrl);
    this.road = load(roadCobbleUrl);
    this.rock = load(rockUrl);
    this._enable(true);
  }

  override getClassName(): string {
    return 'GroundDetailPlugin';
  }

  override isReadyForSubMesh(): boolean {
    return [this.grass, this.earth, this.road, this.rock, this.mask].every((t) => t.isReady());
  }

  override getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return { ubo: [{ name: 'gdTime', size: 1, type: 'float' }, { name: 'gdSun', size: 4, type: 'vec4' }], fragment: 'uniform float gdTime;\nuniform vec4 gdSun;' };
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('gdMask', 'gdGrass', 'gdEarth', 'gdRoad', 'gdRock');
  }

  override bindForSubMesh(uniforms: UniformBuffer): void {
    uniforms.updateFloat('gdTime', (performance.now() / 1000) % 3600);
    uniforms.updateFloat4('gdSun', sun.x, sun.y, sun.z, sun.power);
    uniforms.setTexture('gdMask', this.mask);
    uniforms.setTexture('gdGrass', this.grass);
    uniforms.setTexture('gdEarth', this.earth);
    uniforms.setTexture('gdRoad', this.road);
    uniforms.setTexture('gdRock', this.rock);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        uniform sampler2D gdMask;
        uniform sampler2D gdGrass;
        uniform sampler2D gdEarth;
        uniform sampler2D gdRoad;
        uniform sampler2D gdRock;
        // the surface's relief, read back from the grain's light and shade: the lights then rake across blades, clods and stones
        float gdH = 1.0;
        // how much of this pixel is water (0 land .. 1 water), from the mask's alpha
        float gdWater = 0.0;
        // slope of the water surface: a few travelling sines of different length, direction and speed
        vec2 gdWaves(vec2 p, float t) {
          vec2 g = vec2(0.0);
          g += vec2(0.92, 0.38) * cos(dot(p, vec2(0.92, 0.38)) * 3.3 + t * 0.60) * 0.099;
          g += vec2(-0.35, 0.94) * cos(dot(p, vec2(-0.35, 0.94)) * 4.7 + t * 0.70) * 0.103;
          g += vec2(0.60, -0.80) * cos(dot(p, vec2(0.60, -0.80)) * 7.1 + t * 0.90) * 0.099;
          g += vec2(-0.97, -0.25) * cos(dot(p, vec2(-0.97, -0.25)) * 10.5 + t * 1.10) * 0.095;
          g += vec2(0.15, 0.99) * cos(dot(p, vec2(0.15, 0.99)) * 15.0 + t * 1.40) * 0.075;
          return g * ${(0.65).toFixed(2)};
        }
        // how much lighter or darker a photograph is here than on average, at two sizes so the repeat does not show
        vec3 gdGrain(sampler2D t, vec2 p, float tiles) {
          vec3 mean = max(textureLod(t, vec2(0.5), 16.0).rgb, vec3(0.02));
          vec3 a = texture2D(t, p / tiles).rgb / mean;
          vec3 b = texture2D(t, vec2(p.y, -p.x) / (tiles * 2.7) + 0.37).rgb / mean;
          return a * 0.65 + b * 0.35;
        }
      `,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
        {
          vec4 gdM = ${this.grassOnly ? 'vec4(1.0, 0.0, 0.0, 1.0)' : 'texture2D(gdMask, vAlbedoUV)'};
          vec3 gdW = gdM.rgb;
          gdWater = ${WATER}.0 * smoothstep(0.3, 0.7, 1.0 - gdM.a);
          // the map's own tile coordinates (tile 0 is centred on 0)
          vec2 gdP = vPositionW.xz + 0.5;
          vec3 gdF = vec3(1.0);
          vec3 g = gdGrain(gdGrass, gdP, 2.6);
          // (a grass photograph is very even, so its light and shade are stretched; its straw and green are kept)
          float gl = dot(g, vec3(0.333));
          gdF = mix(gdF, pow(gl, 2.8) * mix(vec3(1.0), g / gl, 0.8), gdW.r);
          gdF = mix(vec3(1.0), gdF, ${FINE.toFixed(2)});
          // broad patches of lusher and drier grass, so a meadow is never one flat colour (the photograph at a huge repeat)
          vec3 gm = gdGrain(gdGrass, gdP + 11.0, 38.0);
          float gml = dot(gm, vec3(0.333));
          gdF *= mix(vec3(1.0), pow(gml, 2.6) * mix(vec3(1.0), gm / gml, 0.6), gdW.r * 0.9);
          vec3 e = gdGrain(gdEarth, gdP, 2.2);
          gdF = mix(gdF, vec3(pow(dot(e, vec3(0.333)), 1.6)), gdW.g);
          // the road: put back the sharpness the painted map lost, from the same picture at the same place
          vec2 r = gdP / 5.0;
          vec3 fine = texture2D(gdRoad, r).rgb;
          vec3 soft = texture2D(gdRoad, r, 2.0).rgb;
          float sharp = dot(fine + 0.04, vec3(0.333)) / dot(soft + 0.04, vec3(0.333));
          vec3 k = gdGrain(gdRock, gdP, 1.7);
          gdF = mix(gdF, vec3(pow(sharp, 1.1) * pow(dot(k, vec3(0.333)), 1.3)), gdW.b);
          gdF = clamp(gdF, 0.45, 1.6);
          // far off, where a pixel covers many blades, the grain only shimmers: it fades to the mean, the same on the map and on the land beyond it
          float gdAf = 1.0 - smoothstep(0.03, 0.16, length(dFdx(vPositionW)) + length(dFdy(vPositionW)));
          gdF = mix(vec3(1.0), gdF, gdAf);
          gdH = dot(gdF, vec3(0.3333));
          surfaceAlbedo *= mix(gdF, vec3(1.0), gdWater);
          // water: a little clearer and cooler than the painted colour
          surfaceAlbedo = mix(surfaceAlbedo, surfaceAlbedo * vec3(0.82, 0.92, 1.0), gdWater);
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        {
          // the sun's glitter on the waves: a tight highlight plus a soft glow around it
          vec3 gdL = normalize(-gdSun.xyz);
          vec3 gdHv = normalize(gdL + viewDirectionW);
          float gdNH = max(dot(normalW, gdHv), 0.0);
          float gdSp = pow(gdNH, 700.0) * 1.8 + pow(gdNH, 140.0) * 0.07;
          finalColor.rgb += gdWater * gdSp * gdSun.w * vec3(1.0, 0.93, 0.78);
        }
      `,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `
        // smooth like water: the sky and the sun are mirrored in the waves
        metallicRoughness.g = mix(metallicRoughness.g, 0.12, gdWater);
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        {
          // screen-space bump: tilt the normal by the height's slope along the surface (no tangents or extra textures)
          vec3 gdDx = dFdx(vPositionW);
          vec3 gdDy = dFdy(vPositionW);
          vec3 gdR1 = cross(gdDy, normalW);
          vec3 gdR2 = cross(normalW, gdDx);
          float gdDet = dot(gdDx, gdR1);
          vec3 gdGrad = sign(gdDet) * (dFdx(gdH) * gdR1 + dFdy(gdH) * gdR2);
          // one pixel of ground is the finest detail the grain can show: past that it would only shimmer
          float gdPx = length(gdDx) + length(gdDy);
          float gdFade = (1.0 - smoothstep(0.035, 0.09, gdPx)) * (1.0 - gdWater);
          normalW = normalize(abs(gdDet) * normalW - ${BUMP.toFixed(2)} * gdFade * gdGrad);
          // the waves tilt the water's normal (fading out when a pixel is wider than a ripple)
          vec2 gdWg = gdWaves(vPositionW.xz, gdTime) * gdWater * (1.0 - smoothstep(0.06, 0.14, gdPx));
          normalW = normalize(normalW + vec3(-gdWg.x, 0.0, -gdWg.y));
        }
      `,
    };
  }
}

/** Adds the grain to the ground's material (`grassOnly`: the land past the map, which is all meadow and has no mask to read). The WebGPU path has no shader for it and keeps the painted map alone. */
export function addGroundDetail(material: PBRMaterial, scene: Scene, mask: BaseTexture, grassOnly = false): void {
  if (scene.getEngine().isWebGPU) return;
  new GroundDetailPlugin(material, scene, mask, grassOnly);
}
