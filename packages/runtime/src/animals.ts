/**
 * Farm animals as animated models from the owner's `fantasy-today-2026-12-03` asset set (CC0): cow, sheep,
 * pig and chicken, each with a skeleton and its own clips (idle, walk, eat…). The files were run through
 * `tools/glb_unwebp.mjs` (WebP textures to PNG/JPEG, 384 px max). Each animal gets its own player so they
 * do not move in step. If a model fails to load the game keeps the hand-built figure for that kind.
 */
import { AnimationPlayer, Container3D, Model3D, type AnimationState, type Scene3DSource } from '@pixi/3d';
import { Assets } from 'pixi.js';
import chicken from './animals/Chicken.glb?inline';
import cow from './animals/Cow.glb?inline';
import pig from './animals/Pig.glb?inline';
import sheep from './animals/Sheep.glb?inline';

const URLS = { chicken, cow, pig, sheep } as const;
/** Body length in tiles (the larger of width and depth, so it holds whichever way the model faces). */
const LENGTH: Record<keyof typeof URLS, number> = { cow: 1.05, sheep: 0.78, pig: 0.78, chicken: 0.42 };
export type AnimalKind = keyof typeof URLS;

let loaded: Record<string, Scene3DSource> | null = null;
let loading: Promise<boolean> | null = null;

export function loadAnimals(): Promise<boolean> {
  if (loaded) return Promise.resolve(true);
  loading ??= (async () => {
    const out: Record<string, Scene3DSource> = {};
    for (const [k, u] of Object.entries(URLS)) {
      try {
        out[k] = await Assets.load<Scene3DSource>({ src: u, alias: `animal:${k}` });
      } catch (e) {
        console.warn(`[starlight-world] animal model "${k}" unavailable`, e);
      }
    }
    loaded = out;
    return Object.keys(out).length > 0;
  })();
  return loading;
}

export const animalReady = (kind: string): boolean => !!loaded?.[kind];

export interface GlbAnimal {
  root: Container3D;
  /** Advance the clips by `dt` seconds; `moving` blends idle to walk. */
  update(dt: number, moving: boolean): void;
}

/** One animated animal standing on the ground at the origin, facing +z. Null when its model is not loaded. */
export function buildGlbAnimal(kind: string, seed = 0): GlbAnimal | null {
  const source = loaded?.[kind];
  if (!source) return null;
  const model = new Model3D({ source, autoUpdate: false, castShadow: true, receiveShadow: true });
  const player = new AnimationPlayer({ target: model, animations: source.animations, autoPlay: false, autoUpdate: false });
  const b = model.getLocalBounds();
  const size = b.getSize();
  const k = LENGTH[kind as AnimalKind] / Math.max(1e-6, Math.max(size.x, size.z));
  const inner = new Container3D();
  inner.addChild(model);
  inner.scale.set(k, k, k);
  model.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  const root = new Container3D();
  root.addChild(inner);

  const names = new Set(Object.keys(source.animations));
  const states = new Map<string, { st: AnimationState; w: number }>();
  const start = (name: string): { st: AnimationState; w: number } | null => {
    if (!names.has(name)) return null;
    let e = states.get(name);
    if (!e) {
      const st = player.getState(name);
      st.loop = true;
      st.weight = 0.0001;
      st.gotoAndPlay((seed * 0.37 % 1) * st.animation.duration);
      e = { st, w: 0 };
      states.set(name, e);
    }
    return e;
  };
  let t = 0;
  return {
    root,
    update(dt, moving) {
      t += dt;
      // Now and then a standing animal looks around or grazes instead of only breathing.
      const rest = names.has('eat') && Math.floor(t / 5 + seed) % 3 === 0 ? 'eat' : 'idle';
      const want = moving ? 'walk' : rest;
      start(want);
      for (const [n, e] of states) {
        e.w += ((n === want ? 1 : 0) - e.w) * Math.min(1, dt * 6);
        e.st.weight = Math.max(0.0001, e.w);
        if (n !== want && e.w < 0.03) {
          e.st.stop();
          states.delete(n);
        }
      }
      player.update({ deltaMS: dt * 1000 } as never);
    },
  };
}
