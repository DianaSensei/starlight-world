import { createEngine } from '@starlight/render-babylon/engine';
import { Hud } from './hud';
import { LocalGame } from './game';
import { Keyboard } from './input';
import { createView } from './view';

/** A seed for a new round. The simulation itself never draws random numbers outside the seed. */
const freshSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0];

async function main(): Promise<void> {
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const hudRoot = document.getElementById('hud') as HTMLElement;
  // Fixed draw size: no automatic resolution changes.
  const { engine } = await createEngine(canvas, 'webgl');
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5));

  const query = new URLSearchParams(location.search);
  const game = new LocalGame(freshSeed, Number(query.get('bots') ?? 0));
  const keys = new Keyboard();
  keys.onRestart = () => game.restart();
  keys.attach(window);
  canvas.focus();

  const view = createView(engine);
  const hud = new Hud(hudRoot);
  if (query.get('debug') === '1') (window as unknown as { __party: unknown }).__party = { game, keys };

  let last = performance.now();
  engine.runRenderLoop(() => {
    const now = performance.now();
    const frameSec = (now - last) / 1000;
    last = now;
    game.update(frameSec, () => keys.take());
    view.render(game, frameSec);
    hud.update(game, engine.getFps());
    view.scene.render();
  });
  window.addEventListener('resize', () => engine.resize());
}

void main();
