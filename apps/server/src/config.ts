import { LOOPBACK } from './near';

/** Settings from the environment, checked once at start so a typo fails loudly. */
export interface Config {
  port: number;
  host: string;
  /** Web pages that may connect. `near`: those that come from the machine this server runs on. Undefined lets any page in (loopback only, unless asked for with `*`). */
  origins?: string[] | 'near';
  maxRooms: number;
  /** Folder with one save file per room. */
  data: string;
  /** Keeps the machine from falling asleep while somebody plays: for a server at home. */
  awake?: boolean;
}

function int(name: string, raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${name} must be a whole number from ${min} to ${max}, got "${raw}"`);
  return n;
}

export function readConfig(env: Record<string, string | undefined>): Config {
  const host = env.HOST || '127.0.0.1';
  const raw = env.ALLOWED_ORIGINS?.trim();
  let origins: Config['origins'];
  if (raw === 'near') origins = raw;
  else if (raw && raw !== '*') {
    origins = raw.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
    for (const o of origins) if (!URL.canParse(o) || new URL(o).origin !== o) throw new Error(`ALLOWED_ORIGINS has "${o}", which is not an origin like https://play.example.com`);
  } else if (!raw && !LOOPBACK.has(host)) {
    // Open to the network without naming the pages that may connect: a stranger's page could drive this server.
    throw new Error(`HOST=${host} opens the server to the network, so set ALLOWED_ORIGINS=near for pages that come from this machine, name them (for example https://play.example.com), or use * to accept any page on purpose`);
  }
  return { port: int('PORT', env.PORT, 8790, 1, 65535), host, origins, maxRooms: int('MAX_ROOMS', env.MAX_ROOMS, 12, 1, 200), data: env.DATA_DIR || 'data/rooms', awake: env.AWAKE === '1' };
}
