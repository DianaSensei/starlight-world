import type { SaveData } from '@starlight/sim';
import { codeOf } from './where';

/** A big town takes a phone a while to send, ms. */
const PATIENCE = 30_000;

/** What a town that is brought along could be called: after its keeper, with a number, for whoever knows the code may come in. */
export function codeFor(name: string, roll = crypto.getRandomValues(new Uint32Array(1))[0]): string {
  return `${(codeOf(name) || 'PHO').slice(0, 5)}${1000 + (roll % 9000)}`;
}

/** Takes the own town to the server, where it is open under that code from then on. Answers why not, '' when it is. The town at home stays as it is. */
export async function bring(server: string, code: string, town: { key: string; name: string; save: SaveData }): Promise<string> {
  let r: Response;
  try {
    // As plain text, so that no question goes ahead of it.
    r = await fetch(`${server.replace(/^ws/, 'http')}/towns/${code}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(town), signal: AbortSignal.timeout(PATIENCE) });
  } catch {
    return 'Chưa nối được tới máy chủ. Thử lại sau nhé.';
  }
  if (r.ok) return '';
  const { why } = (await r.json().catch(() => ({}))) as { why?: unknown };
  return typeof why === 'string' && why ? why : 'Máy chủ này chưa nhận phố mang tới.';
}
