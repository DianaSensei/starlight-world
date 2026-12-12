/**
 * Materials for the hand-built props: flat colours, a few procedural textures and glowing parts. One material per
 * look is made once and shared, so thousands of props cost a handful of shader programs.
 */
import '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { rgb } from './colour.js';

/** Lights a lit material can use at once (the sun, the fill, the sky and the warm point lights). WebGPU gives each light a uniform buffer and allows fewer. */
export let MAX_LIGHTS_PER_MATERIAL = 12;
export const setMaxLights = (n: number): void => {
  MAX_LIGHTS_PER_MATERIAL = n;
};

/** A material's look in the terms the figures are described in. */
export interface LookSpec {
  baseColor?: number;
  metallic?: number;
  roughness?: number;
  emissive?: { color: number; strength: number };
  alpha?: number;
  doubleSided?: boolean;
}

export interface TextureOptions {
  /** Pixel-art look (no smoothing). */
  nearest?: boolean;
  /** Tiles per UV unit. */
  repeat?: number;
}

/** A canvas as a texture: the top row of the canvas is at v = 1, like a glTF texture. */
export function canvasTexture(scene: Scene, canvas: HTMLCanvasElement, o: TextureOptions = {}): DynamicTexture {
  const t = new DynamicTexture('canvas', { width: canvas.width, height: canvas.height }, scene, true, o.nearest ? Texture.NEAREST_SAMPLINGMODE : Texture.TRILINEAR_SAMPLINGMODE);
  t.getContext().drawImage(canvas, 0, 0);
  t.update();
  t.wrapU = Texture.WRAP_ADDRESSMODE;
  t.wrapV = Texture.WRAP_ADDRESSMODE;
  if (o.repeat && o.repeat !== 1) {
    t.uScale = o.repeat;
    t.vScale = o.repeat;
  }
  return t;
}

/** Shared materials of one scene. */
export class Palette {
  private readonly cache = new Map<string, PBRMaterial>();
  constructor(readonly scene: Scene) {}

  private get(key: string, make: (m: PBRMaterial) => void): PBRMaterial {
    let m = this.cache.get(key);
    if (!m) {
      m = new PBRMaterial(key, this.scene);
      m.metallic = 0;
      m.roughness = 0.88;
      m.maxSimultaneousLights = MAX_LIGHTS_PER_MATERIAL;
      m.backFaceCulling = true;
      m.metadata = { palette: true };
      make(m);
      this.cache.set(key, m);
    }
    return m;
  }

  /** A material described by its look; the same look gives the same material. `unique` makes a private copy that one object may animate. */
  custom(o: LookSpec, unique = false): PBRMaterial {
    const key = `c${JSON.stringify(o)}`;
    const make = (m: PBRMaterial): void => {
      m.albedoColor = rgb(o.baseColor ?? 0xffffff);
      m.metallic = o.metallic ?? 0;
      m.roughness = o.roughness ?? 0.88;
      if (o.emissive) {
        m.emissiveColor = rgb(o.emissive.color);
        m.emissiveIntensity = o.emissive.strength;
      }
      if (o.alpha !== undefined && o.alpha < 1) {
        m.alpha = o.alpha;
        m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
      }
      if (o.doubleSided) {
        m.backFaceCulling = false;
        m.twoSidedLighting = true;
      }
    };
    if (!unique) return this.get(key, make);
    const m = new PBRMaterial(`${key}#${this.cache.size}`, this.scene);
    m.maxSimultaneousLights = MAX_LIGHTS_PER_MATERIAL;
    make(m);
    return m;
  }

  flat(color: number, roughness = 0.88): PBRMaterial {
    return this.get(`f${color}:${roughness}`, (m) => {
      m.albedoColor = rgb(color);
      m.roughness = roughness;
    });
  }

  metal(color: number, metallic: number, roughness: number): PBRMaterial {
    return this.get(`m${color}:${metallic}:${roughness}`, (m) => {
      m.albedoColor = rgb(color);
      m.metallic = metallic;
      m.roughness = roughness;
    });
  }

  textured(canvas: HTMLCanvasElement, key: string, repeat = 1, tint = 0xffffff, roughness = 0.85, smooth = false): PBRMaterial {
    return this.get(`t${key}:${repeat}:${tint}:${roughness}:${smooth}`, (m) => {
      m.albedoColor = rgb(tint);
      m.albedoTexture = canvasTexture(this.scene, canvas, { nearest: !smooth, repeat });
      m.roughness = roughness;
    });
  }

  /** A material showing a picture file (a repeating surface); `scale` is how much of the picture one face shows. */
  picture(url: string, key: string, scale = 1): PBRMaterial {
    return this.get(`p${key}:${scale}`, (m) => {
      const t = new Texture(url, this.scene);
      t.uScale = t.vScale = scale;
      m.albedoTexture = t;
      m.roughness = 0.9;
    });
  }

  /** Dark body that shines by itself: lanterns, forge mouths, windows. */
  glow(color: number, strength: number): PBRMaterial {
    return this.get(`g${color}:${strength}`, (m) => {
      m.albedoColor = rgb(0x201810);
      m.emissiveColor = rgb(color);
      m.emissiveIntensity = strength;
    });
  }

  /** Cut-out leaves: a texture with ragged edges and gaps, lit on both sides, tinted. */
  leaves(canvas: HTMLCanvasElement, key: string, tint = 0xffffff): PBRMaterial {
    return this.get(`leaf${key}:${tint}`, (m) => {
      m.metadata = { palette: false };
      m.albedoColor = rgb(tint);
      m.albedoTexture = canvasTexture(this.scene, canvas);
      m.albedoTexture.hasAlpha = true;
      m.useAlphaFromAlbedoTexture = true;
      m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
      m.alphaCutOff = 0.5;
      m.backFaceCulling = false;
      m.roughness = 1;
    });
  }

  /** A painted card with a cut-out silhouette (a tree), lit from both sides. */
  billboard(canvas: HTMLCanvasElement, key: string): PBRMaterial {
    return this.get(`bb${key}`, (m) => {
      m.metadata = { palette: false };
      const t = canvasTexture(this.scene, canvas);
      t.wrapU = Texture.CLAMP_ADDRESSMODE;
      t.wrapV = Texture.CLAMP_ADDRESSMODE;
      t.hasAlpha = true;
      m.albedoTexture = t;
      m.useAlphaFromAlbedoTexture = true;
      m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
      m.alphaCutOff = 0.5;
      m.backFaceCulling = false;
      m.twoSidedLighting = true;
      m.roughness = 1;
      // painted trees keep their colour in the dark (a lit card at night goes near black)
      m.emissiveTexture = t;
      m.emissiveIntensity = 0.3;
    });
  }

  /** Every material, for the lighting set-up that touches all of them. */
  all(): IterableIterator<PBRMaterial> {
    return this.cache.values();
  }
}
