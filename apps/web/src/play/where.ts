/** The parts of an address that count here; `location` has them all. */
type Page = Pick<Location, 'protocol' | 'hostname' | 'port' | 'pathname'>;

const HERE = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Whether this page was opened on the machine that serves it. */
export const atHome = (page: Pick<Page, 'hostname'>): boolean => HERE.has(page.hostname);

/**
 * Address of the server that runs the shared towns, '' when there is none.
 * The build gives a whole one (`wss://pho.example.com`) or only a port (`:8791`). A port means that the server runs on the machine this page came from, by whatever name or number that machine was called: so one build serves the machine itself and everybody on its network.
 */
export function serverAt(given: string | undefined, page: Pick<Page, 'protocol' | 'hostname'>): string {
  const at = given ?? (atHome(page) ? ':8790' : '');
  return at.startsWith(':') ? `${page.protocol === 'https:' ? 'wss' : 'ws'}://${page.hostname}${at}` : at;
}

/** What a town is called in its address: three to ten letters or digits. What people type is brought to that, with accents, gaps and all; '' when too little is left. */
export function codeOf(typed: string): string {
  const c = typed.normalize('NFD').replace(/đ/gi, 'd').replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 10);
  return c.length < 3 ? '' : c;
}

/** What to send a friend, who is one click away from that town with it. `at` is the number of this machine on its network: a page that was opened on the machine itself does not know it. '' when there is no way in for others. */
export function linkTo(code: string, page: Page, at: string): string {
  const host = atHome(page) ? at : page.hostname;
  return host && `${page.protocol}//${host}${page.port && `:${page.port}`}${page.pathname}?pho=${code}`;
}

/** A town somebody is in at this moment. */
export interface OpenTown {
  code: string;
  folk: string[];
  full: boolean;
}

/** Asks the server of this network who plays where. One that is open to the whole world does not tell, so it is not asked. */
export class Neighbours {
  /** Number of the machine on its network, '' while it is not known. */
  at = '';
  private readonly url: string;

  constructor(given: string | undefined, page: Pick<Page, 'protocol' | 'hostname'>) {
    this.url = given?.startsWith(':') ? `${serverAt(given, page).replace(/^ws/, 'http')}/towns` : '';
  }
  async ask(): Promise<OpenTown[]> {
    if (!this.url) return [];
    try {
      const r = await fetch(this.url, { signal: AbortSignal.timeout(3000) });
      if (!r.ok) return [];
      const got = (await r.json()) as { at?: unknown; towns?: OpenTown[] };
      this.at = typeof got.at === 'string' ? got.at : '';
      return Array.isArray(got.towns) ? got.towns.filter((t) => codeOf(t.code) === t.code && Array.isArray(t.folk)) : [];
    } catch {
      return [];
    }
  }
}
