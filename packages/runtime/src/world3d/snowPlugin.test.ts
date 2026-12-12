import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Scene } from '@babylonjs/core/scene.js';
import { describe, expect, it } from 'vitest';
import { snowy } from './snowPlugin';

describe('snow on a material', () => {
  it('survives the material being cloned', () => {
    const engine = new NullEngine();
    const mat = new PBRMaterial('roof', new Scene(engine));
    snowy(mat);
    const copy = mat.clone('roof-copy');
    expect(copy?.pluginManager?.getPlugin('Snow')).toBeTruthy();
    engine.dispose();
  });
});
