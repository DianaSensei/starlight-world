import type { IncomingMessage, ServerResponse } from 'node:http';
import { checkTown, cleanText, townOf } from '@starlight/net';
import type { Rooms } from './rooms';

/** A town of five thousand parts is about a megabyte. */
const MOST = 6 * 1024 * 1024;
/** One town after the other, with a breath in between, ms: opening one takes the time of many steps of the others. */
const REST = 2000;

interface Brought {
  key?: unknown;
  name?: unknown;
  save?: unknown;
}

function read(text: string): Brought | null {
  try {
    return JSON.parse(text) as Brought | null;
  } catch {
    return null;
  }
}

/** Towns that players bring along from their own page, to go on with them together: one request each, before they join by its code. */
export class Bringing {
  private busy = false;
  private last = -REST;

  constructor(private readonly rooms: Rooms, private readonly markOf: (key: string) => string) {}

  take(code: string, req: IncomingMessage, res: ServerResponse, origin: string): void {
    const answer = (status: number, why = ''): void => {
      if (res.headersSent) return;
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': origin });
      res.end(JSON.stringify(why ? { why } : { code }));
    };
    if (this.busy || performance.now() - this.last < REST) {
      req.resume();
      return answer(429, 'Máy chủ đang mở một phố khác. Đợi vài giây rồi thử lại nhé.');
    }
    this.busy = true;
    const free = (): void => {
      if (this.busy) this.last = performance.now();
      this.busy = false;
    };
    // However it ends, the next one gets its turn.
    res.on('close', free);
    req.on('error', free);
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (d: Buffer) => {
      if ((size += d.length) > MOST) {
        chunks.length = 0;
        return answer(413, 'Phố này lớn quá, máy chủ chưa nhận được.');
      }
      chunks.push(d);
    });
    req.on('end', () => {
      if (size > MOST) return;
      try {
        const why = this.open(code, Buffer.concat(chunks).toString('utf8'));
        answer(why ? 409 : 200, why);
      } catch (e) {
        console.error(`room ${code}: bringing it along failed`, e);
        answer(500, 'Máy chủ chưa mở được phố này.');
      }
    });
  }
  private open(code: string, text: string): string | undefined {
    const raw = read(text);
    const save = checkTown(raw?.save);
    const key = typeof raw?.key === 'string' && /^[a-z0-9]{16,64}$/.test(raw.key) ? raw.key : '';
    if (!save || !key) return 'Máy chủ không đọc được phố này.';
    return this.rooms.bring(code, townOf(save, cleanText(raw?.name, 16) || 'Đậu', this.markOf(key)));
  }
}
