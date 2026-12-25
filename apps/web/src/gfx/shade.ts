import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import { lightFragment } from '@babylonjs/core/Shaders/ShadersInclude/lightFragment';
import { lightFragmentDeclaration } from '@babylonjs/core/Shaders/ShadersInclude/lightFragmentDeclaration';
import { lightUboDeclaration } from '@babylonjs/core/Shaders/ShadersInclude/lightUboDeclaration';
import { lightVxFragmentDeclaration } from '@babylonjs/core/Shaders/ShadersInclude/lightVxFragmentDeclaration';
import { lightVxUboDeclaration } from '@babylonjs/core/Shaders/ShadersInclude/lightVxUboDeclaration';
import { shadowsVertex } from '@babylonjs/core/Shaders/ShadersInclude/shadowsVertex';

/**
 * Where a point lies in each of the shadow maps is worked out at every corner of every triangle, and handed on to every pixel: 19 numbers,
 * of which a pixel needs those of the one map it looks into. Here it gets one, how deep in the view it is, and works out those from its own place.
 */
export function lightShade(): void {
  const put = (part: { name: string; shader: string }, ...swaps: [RegExp, string][]): void => {
    let text = part.shader;
    for (const [from, to] of swaps) {
      if (!text.match(from)) throw new Error(`the engine's ${part.name} has changed: ${from}`);
      text = text.replace(from, to);
    }
    ShaderStore.IncludesShadersStore[part.name] = text;
  };
  const handed = /varying vec4 vPositionFromLight\{X\}\[[^;]*;varying float vDepthMetric\{X\}\[[^;]*;varying vec4 vPositionFromCamera\{X\};/;
  const depth = 'varying float vDeep{X};';
  for (const part of [lightVxUboDeclaration, lightVxFragmentDeclaration, lightUboDeclaration, lightFragmentDeclaration]) put(part, [handed, depth]);
  put(shadowsVertex, [/vPositionFromCamera\{X\}=view\*worldPos;for[\s\S]*?#endif\s*\}/, 'vDeep{X}=(view*worldPos).z;']);
  // The filters in use never ask for the depth measure.
  put(lightFragment, [/vPositionFromCamera\{X\}\.z/g, 'vDeep{X}'], [/vPositionFromLight\{X\}\[index\{X\}\]/g, '(lightMatrix{X}[index{X}]*vec4(vPositionW,1.))'], [/vDepthMetric\{X\}\[index\{X\}\]/g, '0.']);
}
