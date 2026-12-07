/**
 * The hero (male): one rigged model of our own (Tripo mesh and rig, Mixamo clips retargeted, 65 joints,
 * 24 clips of its own; see assets/pipeline/SOURCES.md) in place of the KayKit stand-in for the player.
 * Weapons and tools sit in its `handslot.r` joint (added in the second export of the model).
 * If the file fails to load the game keeps the KayKit figure.
 */
import type { Scene3DSource } from '@pixi/3d';
import { Assets } from 'pixi.js';
import heroUrl from '../../../assets/runtime/characters/Hero_m.glb?inline';
import type { Character3D } from './chars3d';
import { buildRig } from './rigged';

let loaded: Scene3DSource | null = null;
let loading: Promise<boolean> | null = null;

export function loadHero(): Promise<boolean> {
  if (loaded) return Promise.resolve(true);
  loading ??= (async () => {
    try {
      loaded = await Assets.load<Scene3DSource>({ src: heroUrl, alias: 'hero:m' });
      return true;
    } catch (e) {
      console.warn('hero model unavailable, using the stand-in', e);
      return false;
    }
  })();
  return loading;
}
export const heroReady = (): boolean => loaded !== null;
/** The hero's loaded model file (for a portrait), or null. */
export const heroSource = (): Scene3DSource | null => loaded;

/**
 * The model stands 1 m tall in the file. The residents' heights (realChars.ts) run 1.4 to 1.8; the hero is an ordinary
 * young adult among them, not the tallest, so 1.55 (it was 1.7 and read as a giant next to the villagers).
 */
const HEIGHT = 1.55;

export function buildHero(weapon?: string): Character3D | null {
  return loaded ? buildRig(loaded, { scale: HEIGHT, hand: 'handslot.r', weapon }) : null;
}
