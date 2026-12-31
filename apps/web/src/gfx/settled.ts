import type { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import type { Material } from '@babylonjs/core/Materials/material';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { Scene } from '@babylonjs/core/scene';

/** What was asked for when the answer was yes. */
interface Asked {
  material: unknown;
  copies: boolean;
}
/** A thing with holes in it leaves the picture of them in the generator, for the drawing that follows. */
export interface Holes {
  _opacityTexture?: unknown;
}

/**
 * Before the engine draws a thing into one of the shadow maps, it writes out as a long text which shader that takes, only to find that it
 * has it already: at the night market 400 KB of text for every picture. Here the first yes is remembered, for as long as the thing has the
 * same material and the same way to be drawn. Things with holes are asked for every time.
 */
export function settle(g: Pick<CascadedShadowGenerator, 'isReady'>): void {
  const left = g as unknown as Holes;
  const known = new WeakMap<object, Asked>();
  const ask = g.isReady.bind(g);
  g.isReady = (part: SubMesh, copies: boolean, clear: boolean): boolean => {
    // One for each shadow map; a thing whose shape is loaded anew gets new ones.
    const was = part._getDrawWrapper();
    const k = was && known.get(was);
    if (k && k.copies === copies && k.material === part.getMaterial() && was.effect?.isReady()) {
      left._opacityTexture = null;
      return true;
    }
    const yes = ask(part, copies, clear);
    const now = part._getDrawWrapper();
    if (yes && now && !clear && !left._opacityTexture) known.set(now, { material: part.getMaterial(), copies });
    return yes;
  };
}

/**
 * The same for the picture itself: whether the shader of a thing is still the right one was found out anew for each of the hundreds of things in
 * every picture, by going through all that light, shadow and material could ask of it. The engine notes down when one of those has changed,
 * so until then the last yes holds. `stir` is called whenever it really had to look. What is drawn twice in a picture, first only its depth and
 * then its colours, has a shader for each and is asked about both times: with the first yes for both it is black.
 */
export function settleSkin(m: Pick<Material, 'isReadyForSubMesh' | 'checkReadyOnEveryCall'>, stir: () => void): void {
  const ask = m.isReadyForSubMesh.bind(m);
  m.isReadyForSubMesh = (mesh: AbstractMesh, part: SubMesh, copies?: boolean): boolean => {
    if (m.checkReadyOnEveryCall) return ask(mesh, part, copies);
    const w = part._drawWrapper;
    if (w._wasPreviouslyReady && w._wasPreviouslyUsingInstances === !!copies && part.materialDefines?.isDirty === false && w.effect?.isReady()) return true;
    stir();
    return ask(mesh, part, copies);
  };
}

/**
 * Hands the engine only the things that are there: at any time more than half are put away, and it went through them all. Those with the same
 * shader come one after the other, because every change of it means telling the card about sun, air and shadows again. What can be seen
 * through stays first and in its old order. Returns what to call when a shader has changed.
 */
export function lineUp(s: Pick<Scene, 'meshes' | 'getActiveMeshCandidates' | 'onNewMeshAddedObservable' | 'onMeshRemovedObservable'>): () => void {
  const data: AbstractMesh[] = [];
  let all: AbstractMesh[] = [];
  let stirred = true;
  const shader = (m: AbstractMesh): number => (m.material?.needAlphaBlendingForMesh(m) === false ? (m.subMeshes?.[0]?.effect?.uniqueId ?? 0) : -1);
  s.getActiveMeshCandidates = () => {
    if (stirred) {
      stirred = false;
      const keys = new Map(s.meshes.map((m) => [m, shader(m)]));
      all = [...s.meshes].sort((a, b) => keys.get(a)! - keys.get(b)!);
    }
    let length = 0;
    for (const m of all) if (m.isEnabled()) data[length++] = m;
    return { data, length };
  };
  const stir = (): void => void (stirred = true);
  // Not by their number: one gone and one come between two pictures leaves it as it was.
  s.onNewMeshAddedObservable.add(stir);
  s.onMeshRemovedObservable.add(stir);
  return stir;
}
