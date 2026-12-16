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
import dryGroundUrl from '../ground/dry_ground_01.webp';
import leafyGrassUrl from '../ground/leafy_grass.webp';
import rockUrl from '../ground/rock_wall_08.webp';
import roadCobbleUrl from '../ground/road_cobble.webp';

/** How strongly the grain's light and shade tilts the ground's normal (0 flat). */
const BUMP_DEFAULT = 0.08;
/** `?bump=0` (or another strength) in the address, to compare the ground with and without relief. */
const BUMP = typeof location === 'undefined' ? BUMP_DEFAULT : Number(new URLSearchParams(location.search).get('bump') ?? BUMP_DEFAULT) || 0;

class GroundDetailPlugin extends MaterialPluginBase {
  private readonly grass: Texture;
  private readonly earth: Texture;
  private readonly road: Texture;
  private readonly rock: Texture;

  constructor(material: PBRMaterial, scene: Scene, private mask: BaseTexture) {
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

  override getSamplers(samplers: string[]): void {
    samplers.push('gdMask', 'gdGrass', 'gdEarth', 'gdRoad', 'gdRock');
  }

  override bindForSubMesh(uniforms: UniformBuffer): void {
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
          vec3 gdW = texture2D(gdMask, vAlbedoUV).rgb;
          // the map's own tile coordinates (tile 0 is centred on 0)
          vec2 gdP = vPositionW.xz + 0.5;
          vec3 gdF = vec3(1.0);
          vec3 g = gdGrain(gdGrass, gdP, 2.6);
          // (a grass photograph is very even, so its light and shade are stretched; its straw and green are kept)
          float gl = dot(g, vec3(0.333));
          gdF = mix(gdF, pow(gl, 2.8) * mix(vec3(1.0), g / gl, 0.8), gdW.r);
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
          gdH = dot(gdF, vec3(0.3333));
          surfaceAlbedo *= gdF;
        }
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
          float gdFade = 1.0 - smoothstep(0.035, 0.09, gdPx);
          normalW = normalize(abs(gdDet) * normalW - ${BUMP.toFixed(2)} * gdFade * gdGrad);
        }
      `,
    };
  }
}

/** Adds the grain to the ground's material. The WebGPU path has no shader for it and keeps the painted map alone. */
export function addGroundDetail(material: PBRMaterial, scene: Scene, mask: BaseTexture): void {
  if (scene.getEngine().isWebGPU) return;
  new GroundDetailPlugin(material, scene, mask);
}
