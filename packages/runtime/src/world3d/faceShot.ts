/**
 * Faces for the HUD: the character's own model, photographed once. A small separate 3D view (a throwaway canvas, one
 * light, the camera on the head) draws the hero (realistic style), the KayKit Rogue (chibi style) or a resident, and the
 * picture is kept as a data URL, so the avatar always matches the figure in the world and nothing runs per frame. If
 * anything fails the HUD keeps its drawn portrait.
 *
 * The view has its own engine and its own copy of each model it photographs, so it never touches what the world draws.
 */
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js';
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Scene } from '@babylonjs/core/scene.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Models } from '@starlight/render-babylon/world/index';
import { rgb } from '@starlight/render-babylon/world/index';
import heroUrl from '../../../../assets/runtime/characters/Hero_m.glb?inline';
import { setFace, setNpcFace } from '../faceStore';
import { KAY_LOOKS } from './kayData';
import { portraitOf } from './realData';
import { KAY_CHAR_URLS, base } from './rigAssets';
import { getCharStyle } from './style';

export type FaceStyle = 'real' | 'chibi';

const SIZE = 96;
let shotFor: FaceStyle | null = null;
let busy: FaceStyle | null = null;

/** Frame: where the head's middle is, as a share of the model's height from its top, and the half-height of the shot. */
const FRAME: Record<FaceStyle, { down: number; half: number }> = { real: { down: 0.17, half: 0.2 }, chibi: { down: 0.25, half: 0.27 } };

interface Studio {
  canvas: HTMLCanvasElement;
  engine: Engine;
  scene: Scene;
  camera: FreeCamera;
  models: Models;
}
let studio: Studio | null = null;
/** One photograph at a time: they share one throwaway view. */
let queue: Promise<unknown> = Promise.resolve();

/** The throwaway view, built once and kept (nothing in it is ever destroyed, so shared geometry cannot be). */
function getStudio(w: number, h: number): Studio {
  if (!studio) {
    const canvas = document.createElement('canvas');
    // the GPU took its context back: build a new view next time (the old one is left alone)
    canvas.addEventListener('webglcontextlost', () => (studio = null));
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, antialias: true, stencil: false }, false);
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    scene.clearColor = Color4.FromHexString('#27323fff');
    scene.imageProcessingConfiguration.toneMappingEnabled = true;
    scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
    sky.intensity = 0.7;
    sky.diffuse = rgb(0xdfe8ff);
    sky.groundColor = rgb(0x6a5a40).scale(0.6);
    const sun = new DirectionalLight('sun', new Vector3(-0.35, -0.6, -0.7).normalize(), scene);
    sun.intensity = 2.2;
    sun.diffuse = rgb(0xfff0d8);
    const camera = new FreeCamera('cam', new Vector3(0, 0, 5), scene);
    camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
    camera.minZ = 0.01;
    camera.maxZ = 50;
    studio = { canvas, engine, scene, camera, models: new Models(scene, null) };
  }
  studio.canvas.width = w;
  studio.canvas.height = h;
  studio.engine.setSize(w, h);
  return studio;
}

/** Photographs a model's head into a data URL: the throwaway view, one light, the camera on the head. */
function photograph(load: (s: Studio) => Promise<TransformNode | null>, w: number, h: number, f: { down: number; half: number }): Promise<string | null> {
  const job = queue.then(async () => {
    const s = getStudio(w, h);
    const model = await load(s);
    if (!model) return null;
    try {
      model.computeWorldMatrix(true);
      const { min, max } = model.getHierarchyBoundingVectors(true);
      const mh = max.y - min.y;
      const cy = max.y - mh * f.down;
      const cx = (min.x + max.x) / 2;
      const cz = (min.z + max.z) / 2;
      const half = mh * f.half;
      const aspect = w / h;
      s.camera.orthoTop = half;
      s.camera.orthoBottom = -half;
      s.camera.orthoLeft = -half * aspect;
      s.camera.orthoRight = half * aspect;
      s.camera.position.set(cx, cy, cz + mh * 2);
      s.camera.setTarget(new Vector3(cx, cy, cz));
      await s.scene.whenReadyAsync(); // a mesh whose shader is still compiling is skipped by the first draw
      s.scene.render();
      return s.canvas.toDataURL('image/png');
    } finally {
      model.dispose(false, false); // its geometry and materials are shared with the next photograph
    }
  });
  queue = job.catch(() => undefined);
  return job;
}

/** The first instance of a loaded file, upright in the studio. */
function instance(s: Studio, key: string, tint?: number): TransformNode | null {
  const rig = s.models.rig(key, { cloneMaterials: tint !== undefined });
  if (!rig) return null;
  if (tint !== undefined) for (const m of rig.root.getChildMeshes(false)) if (m.material instanceof PBRMaterial) m.material.albedoColor = rgb(tint);
  for (const g of rig.groups.values()) g.dispose();
  return rig.root;
}

async function shoot(style: FaceStyle): Promise<string | null> {
  if (style === 'real') return photograph(async (s) => ((await s.models.load('hero', heroUrl)) ? instance(s, 'hero') : null), SIZE, SIZE, FRAME.real);
  return photograph(async (s) => ((await s.models.load('kay:Rogue', KAY_CHAR_URLS.Rogue)) ? instance(s, 'kay:Rogue') : null), SIZE, SIZE, FRAME.chibi);
}

// ── Residents ──────────────────────────────────────────────────────────────
/** Which style each resident's portrait on screen was taken in; a changed style takes a new one. */
const taken = new Map<string, FaceStyle>();
const tries = new Map<string, number>();
let chain: Promise<void> = Promise.resolve();

/**
 * Takes a resident's portrait from the model they wear in the world (once per style, one at a time). Safe to call often.
 * The realistic style photographs the same Tripo model the resident wears; when that photograph fails the drawn bust
 * stays (a chibi photograph would show someone the world does not) and it is tried again a few seconds later.
 */
export function requestNpcFace(id: string): void {
  if (typeof document === 'undefined') return;
  const style: FaceStyle = getCharStyle() === 'real' && portraitOf(id) ? 'real' : 'chibi';
  if (taken.get(id) === style) return;
  taken.set(id, style); // claimed now, so the many calls while the dialog draws do not queue it again
  chain = chain.then(async () => {
    try {
      let url: string | null = null;
      if (style === 'real') {
        const real = portraitOf(id)!;
        url = await photograph(async (s) => ((await s.models.load(`real:${real.file}`, `${base()}characters/${real.file}.glb`)) ? instance(s, `real:${real.file}`) : null), 144, 168, real);
      } else {
        const look = KAY_LOOKS[id];
        if (look) {
          const key = `kay:${look.char}`;
          url = await photograph(async (s) => ((await s.models.load(key, (KAY_CHAR_URLS as Record<string, string>)[look.char])) ? instance(s, key, look.tint) : null), 144, 168, FRAME.chibi);
        }
      }
      if (url) setNpcFace(id, url);
      else retry(id);
    } catch (e) {
      console.warn('[starlight-world] portrait unavailable, keeping the drawn one', id, e);
      retry(id);
    }
  });
}

function retry(id: string): void {
  const n = (tries.get(id) ?? 0) + 1;
  tries.set(id, n);
  // stays claimed meanwhile, so the dialog's redraws do not ask again at once
  if (n < 3)
    window.setTimeout(() => {
      taken.delete(id);
      requestNpcFace(id);
    }, 4000 * n);
}

/** Takes the portrait for this style (once; a changed style takes a new one). Safe to call often. */
export async function requestFace(style: FaceStyle): Promise<void> {
  if (typeof document === 'undefined' || shotFor === style || busy === style) return;
  busy = style;
  try {
    const u = await shoot(style);
    if (busy === style && u) {
      shotFor = style;
      setFace(u);
    }
  } catch (e) {
    console.warn('[starlight-world] avatar portrait unavailable, keeping the drawn one', e);
  } finally {
    if (busy === style) busy = null;
  }
}
