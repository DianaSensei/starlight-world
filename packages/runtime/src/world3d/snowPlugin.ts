/**
 * Snow that lies on the surfaces facing up: a PBR material plugin that whitens the albedo where the world normal points
 * toward the sky, so a pitched roof carries snow on its slopes and the walls stay clear, with no extra geometry. The
 * amount is one value shared by every material (set by `setSnowLevel`).
 */
import type { Material } from '@babylonjs/core/Materials/material.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer.js';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore.js';

let level = 0;
const plugins = new Set<SnowPlugin>();

/** How much snow lies on up-facing surfaces, 0 to 1. */
export function setSnowLevel(v: number): void {
  level = v;
}

class SnowPlugin extends MaterialPluginBase {
  private on = false;

  constructor(mat: Material) {
    super(mat, 'Snow', 200, { SNOW_TOP: false });
    this._enable(true);
    plugins.add(this);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines.SNOW_TOP = true;
  }

  override getClassName(): string {
    return 'SnowPlugin';
  }

  override getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return { ubo: [{ name: 'snowTop', size: 1, type: 'float' }], fragment: 'uniform float snowTop;' };
  }

  override bindForSubMesh(ub: UniformBuffer): void {
    ub.updateFloat('snowTop', level);
  }

  override getCustomCode(shader: string): Record<string, string> | null {
    if (shader !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef SNOW_TOP
{
  float up = smoothstep(0.35, 0.75, normalW.y) * smoothstep(0.0, 0.25, snowTop);
  float cover = up * clamp(snowTop * 1.3, 0.0, 1.0);
  surfaceAlbedo = mix(surfaceAlbedo, vec3(0.93, 0.96, 1.0), cover);
}
#endif`,
    };
  }
}

// Cloning a material re-creates its plugins by class name: without this, cloning a snowy material throws and the 3D world is lost.
RegisterClass('BABYLON.SnowPlugin', SnowPlugin);

/** Lets a material carry snow on its up-facing surfaces (once). */
export function snowy(mat: PBRMaterial): void {
  if (mat.pluginManager?.getPlugin('Snow')) return;
  new SnowPlugin(mat);
}
