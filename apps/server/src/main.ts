import RAPIER from '@dimforge/rapier3d-compat';
import { version } from '../../../package.json';
import { Awake, holdOf } from './awake';
import { readConfig } from './config';
import { startServer } from './server';

const say = (words: string): void => console.log(`${new Date().toLocaleString('sv-SE')} ${words}`);

const config = readConfig(process.env);
await RAPIER.init();
const server = await startServer(RAPIER, config);
say(`Phố Đậu ${version} server on ws://${config.host}:${server.port}, saves in ${config.data}`);

const hold = config.awake ? holdOf(process.platform) : undefined;
const awake = hold && new Awake(hold);
let folk = 0;
const watch = setInterval(() => {
  const n = server.rooms.list().reduce((sum, t) => sum + t.folk.length, 0);
  if (n !== folk) say(`${n} playing`);
  folk = n;
  if (!awake) return;
  const was = awake.on;
  awake.look(n > 0, Date.now());
  if (awake.on !== was) say(was ? 'this machine may sleep again' : 'keeps this machine awake');
}, 5000);

let closing = false;
/** Every town is saved before it ends, and the log tells what ended it. */
function shut(why: string, code: number): void {
  if (closing) return;
  closing = true;
  say(`closes: ${why}, ${folk} playing`);
  clearInterval(watch);
  awake?.rest();
  setTimeout(() => process.exit(1), 8000).unref();
  void server.close().then(() => process.exit(code));
}
// The last one comes when the window it runs in is closed: without a word for it here, nothing would be saved.
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, () => shut(s, 0));
process.on('uncaughtException', (e) => {
  console.error(e);
  shut('an error', 1);
});
