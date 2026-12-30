import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import { expect, test } from 'vitest';
import { traitsOf } from './material';
import { lightShade } from './shade';

test('the shaders of the engine still are what the lighter shadows are cut out of', () => {
  lightShade();
  const store = ShaderStore.IncludesShadersStore;
  for (const name of ['lightFragment', 'lightUboDeclaration', 'lightVxUboDeclaration', 'lightFragmentDeclaration', 'lightVxFragmentDeclaration', 'shadowsVertex']) {
    // Whatever is still named must also be handed on: only the maps that are not cascaded do that now.
    const text = store[name].replace(/#elif defined\(SHADOW\{X\}\) && !defined[\s\S]*/, '').replace(/#(?:elif defined\(SHADOWCUBE\{X\}\)|else)\s*\n(?:uniform samplerCube[^\n]*\n)?#else[\s\S]*/, '');
    expect(text, name).not.toMatch(/vPositionFromCamera|vPositionFromLight\{X\}\[/);
  }
  expect(store.shadowsVertex).toContain('vDeep{X}=');
  // Once more changes nothing: every engine that is started asks for it.
  const { lightFragment } = store;
  lightShade();
  expect(store.lightFragment).toBe(lightFragment);
});

test('a model carries the code of rocks, leaves and moving things only when it has some', () => {
  const of = (...rough: number[]): string => [...traitsOf(Float32Array.from(rough.flatMap((r) => [r, 0, 0, 0])))].sort().join();
  expect(of(0.72, 0.45, 0.95, 0.8)).toBe('');
  expect(of(0.72, 209 / 255)).toBe('KITLEAF,KITLIVE');
  expect(of(200 / 255)).toBe('KITLEAF,KITLIVE');
  expect(of(251 / 255)).toBe('KITROCK');
  expect(of(249 / 255, 209 / 255)).toBe('KITLEAF,KITLIVE,KITROCK');
  // Every kind that the shader moves, as the file holds it.
  for (const x of [0.82, 0.875, 0.785, 0.665, 0.2314, 0.2902]) expect(of(0.72, Math.round(x * 255) / 255)).toContain('KITLIVE');
  expect([...traitsOf(new Float32Array(4), true)]).toEqual(['KITLEAF']);
});
