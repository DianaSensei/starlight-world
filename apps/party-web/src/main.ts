import { createEngine } from '@starlight/render-babylon/engine';
import { Hud } from './hud';
import { PartyClient } from '@starlight/party-net';
import { LocalGame } from './game';
import { Keyboard } from './input';
import { createLoopback } from './loopback';
import { OnlineGame } from './online';
import type { Playable } from './playable';
import { defaultServerBase, roomUrl, savedName, showMenu } from './menu';
import { SocketLink } from './socket';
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
  const randomName = () => `Bean ${Math.floor(Math.random() * 90 + 10)}`;
  let name = (query.get('name') ?? '').trim().slice(0, 16) || randomName();
  let game: Playable;
  let online = query.get('online');
  const sim = query.get('sim');
  let roomNote: string[] = [];
  const explicit = online !== null || sim !== null || query.has('bots');
  if (!explicit) {
    // No mode in the address: ask. A shared link carries ?room=CODE.
    const choice = await showMenu(hudRoot, {
      initialName: (query.get('name') ?? '').trim().slice(0, 16) || savedName(),
      initialCode: query.get('room') ?? '',
      random: Math.random,
    });
    if (choice.kind === 'online') {
      name = choice.name;
      online = roomUrl(query.get('server') ?? defaultServerBase(location), choice.code);
      const link = new URL(location.href);
      link.search = `?room=${choice.code}`;
      roomNote = [`Mã phòng: ${choice.code}`, `Link mời: ${link.href}`];
      history.replaceState(null, '', link.search);
    }
  }
  if (online) {
    // ?online=wss://host/path: a party on a server (or a room chosen in the menu).
    const link: { current: SocketLink | null } = { current: null };
    const client = new PartyClient({ name, now: () => performance.now(), send: (raw) => link.current?.send(raw) });
    link.current = new SocketLink(online, client);
    link.current.start();
    game = new OnlineGame(client, (_f, read) => client.update(read), roomNote);
    document.addEventListener('visibilitychange', () => client.setAway(document.hidden));
  } else if (sim !== null) {
    // ?sim=200: the same netcode against a room and computer players inside this page, with 200 ms ping.
    const lb = createLoopback({ name, rttMs: Math.max(0, Number(sim) || 100), bots: Number(query.get('bots') ?? 3), seed: freshSeed() });
    game = new OnlineGame(lb.client, (f, read) => lb.step(f, read));
    document.addEventListener('visibilitychange', () => lb.client.setAway(document.hidden));
  } else {
    game = new LocalGame(freshSeed, Number(query.get('bots') ?? 0));
  }
  const keys = new Keyboard();
  keys.onRestart = () => game.primary();
  keys.attach(window);
  canvas.focus();

  const view = createView(engine);
  const hud = new Hud(hudRoot);
  if (query.get('debug') === '1') (window as unknown as { __party: unknown }).__party = { game, keys, engine, view };

  // ?prof=1 records, per frame, the time between frames and the CPU time of each step (window.__prof).
  const prof = query.get('prof') === '1' ? { gap: [] as number[], update: [] as number[], view: [] as number[], hud: [] as number[], render: [] as number[] } : null;
  if (prof) (window as unknown as { __prof: unknown }).__prof = prof;
  let last = performance.now();
  engine.runRenderLoop(() => {
    const now = performance.now();
    const frameSec = (now - last) / 1000;
    last = now;
    if (!prof) {
      game.update(frameSec, () => keys.take());
      view.render(game, frameSec);
      hud.update(game, engine.getFps());
      view.scene.render();
      return;
    }
    const t0 = performance.now();
    game.update(frameSec, () => keys.take());
    const t1 = performance.now();
    view.render(game, frameSec);
    const t2 = performance.now();
    hud.update(game, engine.getFps());
    const t3 = performance.now();
    view.scene.render();
    const t4 = performance.now();
    prof.gap.push(frameSec * 1000);
    prof.update.push(t1 - t0);
    prof.view.push(t2 - t1);
    prof.hud.push(t3 - t2);
    prof.render.push(t4 - t3);
  });
  window.addEventListener('resize', () => engine.resize());
}

void main();
