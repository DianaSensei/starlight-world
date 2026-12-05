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
import { setFace } from './faceStore';
import { patchPixiForCsp } from './unsafeEval';

export type FaceStyle = 'real' | 'chibi';

const SIZE = 96;
let shotFor: FaceStyle | null = null;
let busy: FaceStyle | null = null;

/** Frame: where the head's middle is, as a share of the model's height from its top, and the half-height of the shot. */
const FRAME: Record<FaceStyle, { down: number; half: number }> = { real: { down: 0.17, half: 0.2 }, chibi: { down: 0.25, half: 0.27 } };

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
  if (!model) return null;
  patchPixiForCsp();
  const app = new Application();
  try {
    await app.init({ width: SIZE, height: SIZE, backgroundColor: 0x27323f, antialias: true, resolution: 2, preference: 'webgl' });
    app.ticker.stop();
    const view = new View3D({ autoResize: false, toneMapping: 'aces', exposure: 1, environment: { skyColor: 0xdfe8ff, groundColor: 0x6a5a40, intensity: 1.1 }, background: 0x27323f });
    view.camera.mode = 'orthographic';
    view.camera.near = 0.01;
    view.camera.far = 50;
    app.stage.addChild(view);
    view.setSize(SIZE, SIZE);
    const sun = new DirectionalLight({ color: 0xfff0d8, intensity: 2.6 });
    sun.rotation.set(-0.35, 0.4, 0);
    view.root.addChild(model, sun);
    const b = model.getLocalBounds();
    const f = FRAME[style];
    const h = b.max.y - b.min.y;
    const cy = b.max.y - h * f.down;
    const cx = (b.min.x + b.max.x) / 2;
    const cz = (b.min.z + b.max.z) / 2;
    view.camera.orthographicSize = h * f.half;
    view.camera.position.set(cx, cy, cz + h * 2);
    view.camera.lookAt({ x: cx, y: cy, z: cz });
    app.render();
    return (app.canvas as HTMLCanvasElement).toDataURL('image/png');
  } finally {
    app.destroy(true, { children: true });
  }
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
