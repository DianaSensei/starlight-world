// npm run lan : builds the game and runs it for this machine and everybody on its network, until Ctrl+C.
// PAGE and PORT are the two ports that are open meanwhile, DATA_DIR is where the towns are kept.
import path from 'node:path';
import { build as bundle } from 'esbuild';
import { build, preview } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
process.chdir(root);
const env = process.env;
const [page, port] = [Number(env.PAGE || 5189), Number(env.PORT || 8791)];
const configFile = path.join(root, 'apps/web/vite.config.ts');
const server = path.join(root, 'dist/server-lan.mjs');

// Only a port: every machine calls the server under the name it called the page.
env.VITE_PHO_SERVER = `:${port}`;
console.log('Building ...');
await Promise.all([
  build({ configFile, logLevel: 'error' }),
  bundle({ entryPoints: ['apps/server/src/main.ts'], bundle: true, platform: 'node', format: 'esm', external: ['ws', '@dimforge/rapier3d-compat'], tsconfig: 'tsconfig.json', outfile: server, logLevel: 'error' }),
]);
Object.assign(env, { HOST: '0.0.0.0', PORT: String(port), ALLOWED_ORIGINS: 'near', DATA_DIR: env.DATA_DIR || 'data/rooms-play' });
await import(server);
const web = await preview({ configFile, preview: { host: '0.0.0.0', port: page, strictPort: true } });
web.printUrls();
