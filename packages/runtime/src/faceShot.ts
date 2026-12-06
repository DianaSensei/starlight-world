/**
 * The player's face for the HUD avatar: the character's own model, photographed once. A small separate 3D
 * view (a throwaway canvas, one light, the camera on the head) draws the hero (realistic style) or the
 * KayKit Rogue (chibi style) and the picture is kept as a data URL, so the avatar always matches the figure
 * in the world and nothing runs per frame. If anything fails the HUD keeps its drawn portrait.
 */
import { DirectionalLight, Model3D, View3D } from '@pixi/3d';
import { Application } from 'pixi.js';
import { heroSource, loadHero } from './heroChar';
import { kayCharacter, kayReady, loadKay } from './kay';
import { setFace, setNpcFace } from './faceStore';
import { realPortrait } from './realChars';
import { KAY_LOOKS } from './kayChars';
import { patchPixiForCsp } from './unsafeEval';

export type FaceStyle = 'real' | 'chibi';

const SIZE = 96;
let shotFor: FaceStyle | null = null;
let busy: FaceStyle | null = null;

/** Frame: where the head's middle is, as a share of the model's height from its top, and the half-height of the shot. */
const FRAME: Record<FaceStyle, { down: number; half: number }> = { real: { down: 0.17, half: 0.2 }, chibi: { down: 0.25, half: 0.27 } };

interface Studio {
  app: Application;
  view: View3D;
}
let studio: Studio | null = null;
/** One photograph at a time: they share one throwaway view. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * The throwaway view, built once and kept. Tearing a view down (`app.destroy`) after a portrait destroyed geometry
 * the world's own characters share with the model (the KayKit sources), and the main 3D scene then died with
 * "reading 'aNormal'" the next time it drew a character, which showed as the world freezing or dropping to 2D after
 * clicking a resident. Nothing here is ever destroyed, so shared geometry cannot be.
 */
async function getStudio(w: number, h: number): Promise<Studio> {
  if (studio) {
    const gl = (studio.app.renderer as { gl?: WebGLRenderingContext }).gl;
    if (gl?.isContextLost?.()) studio = null; // the GPU took its context back: build a new one (the old is left alone)
  }
  if (!studio) {
    patchPixiForCsp();
    const app = new Application();
    await app.init({ width: w, height: h, backgroundColor: 0x27323f, antialias: true, resolution: 2, preference: 'webgl' });
    app.ticker.stop();
    const view = new View3D({ autoResize: false, toneMapping: 'aces', exposure: 1, environment: { skyColor: 0xdfe8ff, groundColor: 0x6a5a40, intensity: 1.1 }, background: 0x27323f });
    view.camera.mode = 'orthographic';
    view.camera.near = 0.01;
    view.camera.far = 50;
    app.stage.addChild(view);
    const sun = new DirectionalLight({ color: 0xfff0d8, intensity: 2.6 });
    sun.rotation.set(-0.35, 0.4, 0);
    view.root.addChild(sun);
    studio = { app, view };
  }
  studio.app.renderer.resize(w, h);
  studio.view.setSize(w, h);
  return studio;
}

/** Photographs a model's head into a data URL: the throwaway view, one light, the camera on the head. */
function photograph(model: Model3D, w: number, h: number, f: { down: number; half: number }): Promise<string> {
  const job = queue.then(async () => {
    const { app, view } = await getStudio(w, h);
    view.root.addChild(model);
    try {
      const b = model.getLocalBounds();
      const mh = b.max.y - b.min.y;
      const cy = b.max.y - mh * f.down;
      const cx = (b.min.x + b.max.x) / 2;
      const cz = (b.min.z + b.max.z) / 2;
      view.camera.orthographicSize = mh * f.half;
      view.camera.position.set(cx, cy, cz + mh * 2);
      view.camera.lookAt({ x: cx, y: cy, z: cz });
      app.render();
      return (app.canvas as HTMLCanvasElement).toDataURL('image/png');
    } finally {
      view.root.removeChild(model);
    }
  });
  queue = job.catch(() => undefined);
  return job;
}

async function shoot(style: FaceStyle): Promise<string | null> {
  let model: Model3D | null = null;
  if (style === 'real') {
    await loadHero();
    const source = heroSource();
    if (source) model = new Model3D({ source, autoUpdate: false });
  } else {
    await loadKay();
    if (kayReady()) model = kayCharacter('Rogue')?.model ?? null;
  }
  return model ? photograph(model, SIZE, SIZE, FRAME[style]) : null;
}

// ── Residents ──────────────────────────────────────────────────────────────
const asked = new Set<string>();
const askedReal = new Set<string>();
let chain: Promise<void> = Promise.resolve();

/** Takes a resident's portrait from the model they wear in the world (once each, one at a time). Safe to call often. */
export function requestNpcFace(id: string): void {
  if (typeof document === 'undefined') return;
  chain = chain.then(async () => {
    try {
      // The realistic style: photograph the same Tripo model the resident wears in the world.
      if (!askedReal.has(id)) {
        const real = await realPortrait(id);
        if (real) {
          askedReal.add(id);
          const model = new Model3D({ source: real.source, autoUpdate: false });
          setNpcFace(id, await photograph(model, 144, 168, real));
          return;
        }
      }
      if (asked.has(id) || !KAY_LOOKS[id]) return;
      asked.add(id);
      await loadKay();
      const look = KAY_LOOKS[id];
      const model = kayReady() ? kayCharacter(look.char, look.tint)?.model : null;
      if (model) setNpcFace(id, await photograph(model, 144, 168, FRAME.chibi));
      else asked.delete(id);
    } catch (e) {
      console.warn('[starlight-world] portrait unavailable, keeping the drawn one', id, e);
    }
  });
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
