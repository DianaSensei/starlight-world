/**
 * Wind in the trees: the crowns lean and spring back in the vertex shader, more the higher a vertex is above the foot
 * of the tree, so trunks stay planted and the leaf tops move. Every instance of a tree model moves together (a gust
 * passing through), with small differences along the height so it never looks like one rigid block. The shader is
 * written for WebGL; on WebGPU the trees stand still.
 */
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer.js';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore.js';
import type { Scene } from '@babylonjs/core/scene.js';

/** `?sway=0` in the address turns it off, to compare. */
const OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('sway') === '0';

class WindSwayPlugin extends MaterialPluginBase {
  constructor(material: PBRMaterial) {
    super(material, 'windSway', 210);
    this._enable(true);
  }

  override getClassName(): string {
    return 'WindSwayPlugin';
  }

  override getUniforms(): { ubo: { name: string; size: number; type: string }[]; vertex: string } {
    return { ubo: [{ name: 'swTime', size: 1, type: 'float' }], vertex: 'uniform float swTime;' };
  }

  override bindForSubMesh(uniforms: UniformBuffer): void {
    uniforms.updateFloat('swTime', (performance.now() / 1000) % 3600);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'vertex') return null;
    return {
      CUSTOM_VERTEX_UPDATE_POSITION: `
        float swH = max(positionUpdated.y, 0.0);
        float swK = swH * swH * 0.0035;
        float swA = swTime * 1.1 + swH * 0.18;
        positionUpdated.x += swK * (sin(swA) * 0.7 + sin(swTime * 2.3 + swH * 0.5) * 0.3);
        positionUpdated.z += swK * (sin(swA * 0.8 + 1.7) * 0.5);
      `,
    };
  }
}

// a cloned material rebuilds its plugins by class name
RegisterClass('BABYLON.WindSwayPlugin', WindSwayPlugin);

/** Lets the material's mesh sway in the wind (a tree's leaves and bark). */
export function addWindSway(material: PBRMaterial, scene: Scene): void {
  if (OFF || scene.getEngine().isWebGPU) return;
  new WindSwayPlugin(material);
}
