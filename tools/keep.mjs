// node tools/keep.mjs <command …> : runs a program and starts it again whenever it goes away, until this one is told to stop.
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const time = () => new Date().toLocaleString('sv-SE');
/** Waits so long before the next try, ms: longer each time, and short again after it has run for a while. */
const [FIRST, MOST, WELL] = [500, 30_000, 60_000];

/** `stop` ends it for good and is done when it has ended. */
export function keep(command, { env = process.env, say = (s) => console.log(`${time()} ${s}`), first = FIRST } = {}) {
  let child;
  let timer;
  let over = false;
  let wait = first;
  let gone = () => {};
  const start = () => {
    const at = Date.now();
    child = spawn(command[0], command.slice(1), { stdio: 'inherit', env });
    let done = false;
    const end = (why) => {
      if (done) return;
      done = true;
      child = undefined;
      if (over) return gone();
      if (Date.now() - at > WELL) wait = first;
      say(`ended by itself (${why}), starts again in ${wait / 1000} s`);
      timer = setTimeout(start, wait);
      wait = Math.min(MOST, wait * 2);
    };
    child.on('error', (e) => end(e.message));
    child.on('exit', (code, signal) => end(signal ?? `code ${code}`));
  };
  start();
  return {
    get pid() {
      return child?.pid;
    },
    stop: (signal = 'SIGTERM') => new Promise((done) => {
      over = true;
      clearTimeout(timer);
      if (!child) return done();
      gone = done;
      child.kill(signal);
      // It has had time enough to save.
      setTimeout(() => child?.kill('SIGKILL'), 10_000).unref();
    }),
  };
}

// Called by its name and not taken in by another script; the name may lead here through a link.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const it = keep(process.argv.slice(2));
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => void it.stop().then(() => {
    console.log(`${time()} stopped (${s})`);
    process.exit(0);
  }));
}
