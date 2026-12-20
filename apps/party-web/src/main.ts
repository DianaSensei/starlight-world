import { createEngine } from '@starlight/render-babylon/engine';
import './ui/styles.css';
import { UiRoot } from './ui/root';
import { showMenu } from './ui/menuScreen';
import { PartyClient } from '@starlight/party-net';
import { LocalGame } from './game';
import { Keyboard } from './input';
import { createLoopback } from './loopback';
import { OnlineGame } from './online';
import type { Playable } from './playable';
import { gameFromQuery, GAMES } from './games';
import { defaultServerBase, roomUrl, savedName } from './menu';
import { SocketLink } from './socket';
import { createView } from './view';

/** A seed for a new round. The simulation itself never draws random numbers outside the seed. */
const freshSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0];

async function main(): Promise<void> {
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const uiEl = document.getElementById('ui') as HTMLElement;
  // Fixed draw size: no automatic resolution changes.
  const { engine } = await createEngine(canvas, 'webgl');
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5));

  const query = new URLSearchParams(location.search);
  const randomName = () => `Bean ${Math.floor(Math.random() * 90 + 10)}`;
  const typedName = (query.get('name') ?? '').trim().slice(0, 16);
  const server = query.get('server') ?? defaultServerBase(location);
  const sim = query.get('sim');
  const explicit = query.get('online') !== null || sim !== null || query.has('bots');
  const wantGame = gameFromQuery(query.get('game'));
  /** Back to the first screen: the simplest correct way to drop a room and its socket. */
  const leave = () => {
    history.replaceState(null, '', location.pathname);
    location.reload();
  };

  let name = typedName || randomName();
  let onlineUrl = query.get('online');
  let roomCode: string | null = null;
  let localFromMenu = false;
  if (!explicit) {
    // No mode in the address: ask. A shared link carries ?room=CODE.
    const choice = await showMenu(uiEl, { initialName: typedName || savedName(), initialCode: query.get('room') ?? '', random: Math.random });
    name = choice.name;
    localFromMenu = choice.kind === 'local';
    if (choice.kind === 'online') {
      roomCode = choice.code;
      onlineUrl = roomUrl(server, choice.code);
      history.replaceState(null, '', `?room=${choice.code}`);
    }
  }
  const inviteLink = roomCode ? `${location.origin}${location.pathname}?room=${roomCode}` : null;

  let game: Playable;
  if (onlineUrl) {
    // ?online=wss://host/path: a party on a server (or a room chosen in the menu).
    const link: { current: SocketLink | null } = { current: null };
    const client = new PartyClient({ name, now: () => performance.now(), send: (raw) => link.current?.send(raw) });
    link.current = new SocketLink(onlineUrl, client);
    link.current.start();
    // The host's choice lands once the room says who the host is; anyone else's is dropped.
    if (wantGame !== 'collapse') client.pickGame(wantGame);
    game = new OnlineGame(client, (_f, read) => client.update(read), { roomCode, inviteLink, onLeave: leave });
    document.addEventListener('visibilitychange', () => client.setAway(document.hidden));
  } else if (sim !== null) {
    // ?sim=200: the same netcode against a room and computer players inside this page, with 200 ms ping.
    const lb = createLoopback({ name, rttMs: Math.max(0, Number(sim) || 100), bots: Number(query.get('bots') ?? 3), seed: freshSeed() });
    if (wantGame !== 'collapse') lb.client.pickGame(wantGame);
    game = new OnlineGame(lb.client, (f, read) => lb.step(f, read), { roomCode: null, inviteLink: null, onLeave: leave });
    document.addEventListener('visibilitychange', () => lb.client.setAway(document.hidden));
  } else if (localFromMenu) {
    // From the menu: a hub of its own, then rounds against 3 computer players.
    game = new LocalGame(freshSeed, 3, wantGame, true, leave);
  } else {
    // ?bots=N: straight into a round (handy for testing).
    game = new LocalGame(freshSeed, Number(query.get('bots') ?? 0), wantGame, false, leave);
  }
  const ui = new UiRoot(uiEl);
  ui.attach(game);
  const keys = new Keyboard();
  keys.onRestart = () => {
    if (game.screen === 'hub') game.ready();
    else if (game.screen === 'results') game.again();
  };
  keys.onDigit = (i) => {
    if (game.screen === 'hub' && game.hub().canPick && GAMES[i]) game.pick(GAMES[i].id);
  };
  keys.onEscape = () => ui.toggleMenu();
  keys.attach(window);
  canvas.focus();

  const view = createView(engine);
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
      ui.update(engine.getFps());
      view.scene.render();
      return;
    }
    const t0 = performance.now();
    game.update(frameSec, () => keys.take());
    const t1 = performance.now();
    view.render(game, frameSec);
    const t2 = performance.now();
    ui.update(engine.getFps());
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
