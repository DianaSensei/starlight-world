import RAPIER from '@dimforge/rapier3d-compat';
import { readConfig } from './config';
import { startServer } from './server';

const config = readConfig(process.env);
await RAPIER.init();
const server = await startServer(RAPIER, config);
console.log(`Phố Đậu server on ws://${config.host}:${server.port}, saves in ${config.data}`);

let closing = false;
for (const s of ['SIGINT', 'SIGTERM'] as const)
  process.on(s, () => {
    if (closing) return;
    closing = true;
    void server.close().then(() => process.exit(0));
  });
