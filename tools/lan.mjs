// npm run lan : builds the game and runs it for this machine and everybody on its network, until Ctrl+C.
// PAGE and PORT are the two ports that are open meanwhile, DATA_DIR is where the towns are kept.
import { cpSync, existsSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { build as bundle } from 'esbuild';
import { build, preview } from 'vite';
import { keep } from './keep.mjs';

const root = path.resolve(import.meta.dirname, '..');
process.chdir(root);
const env = process.env;
const [page, port] = [Number(env.PAGE || 5189), Number(env.PORT || 8791)];
const configFile = path.join(root, 'apps/web/vite.config.ts');
// Folders of its own: whatever else is built or served from here stays as it is.
const outDir = path.join(root, 'dist/lan');
const server = path.join(root, 'dist/server-lan.mjs');

const tryPort = (n, host) => new Promise((done) => {
  const s = createServer().once('error', (e) => done(e.code)).once('listening', () => s.close(() => done('free')));
  s.listen(n, host);
});
// One after another: what listens on localhost alone does not keep us from the port, but browsers on this machine would reach it in our place.
async function free(n) {
  if ((await tryPort(n, '0.0.0.0')) !== 'free') return false;
  for (const own of ['127.0.0.1', '::1']) if ((await tryPort(n, own)) === 'EADDRINUSE') return false;
  return true;
}
// Asked first, so that nothing is built over a game that is running.
for (const [name, n] of [['PAGE', page], ['PORT', port]]) if (!(await free(n))) {
  console.error(`Port ${n} is taken, so the game may be running already: look at http://localhost:${page}/. Otherwise choose another port with ${name}=.`);
  process.exit(1);
}

// Only a port: every machine calls the server under the name it called the page.
env.VITE_PHO_SERVER = `:${port}`;
console.log('Building ...');
await Promise.all([
  build({ configFile, logLevel: 'error', build: { outDir, emptyOutDir: true } }),
  bundle({ entryPoints: ['apps/server/src/main.ts'], bundle: true, platform: 'node', format: 'esm', external: ['ws', '@dimforge/rapier3d-compat'], tsconfig: 'tsconfig.json', outfile: server, logLevel: 'error' }),
]);
Object.assign(env, { HOST: '0.0.0.0', PORT: String(port), ALLOWED_ORIGINS: 'near', DATA_DIR: env.DATA_DIR || 'data/rooms-play', AWAKE: env.AWAKE || '1' });
// Anybody on the network can take a town apart; this brings it back as it was.
if (existsSync(env.DATA_DIR)) cpSync(env.DATA_DIR, `${env.DATA_DIR}-before-${new Date().toLocaleString('sv-SE').replace(' ', '-').replaceAll(':', '')}`, { recursive: true });
const game = keep([process.execPath, server]);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => void game.stop().then(() => process.exit(0)));
const web = await preview({ configFile, build: { outDir }, preview: { host: '0.0.0.0', port: page, strictPort: true } });
web.printUrls();
