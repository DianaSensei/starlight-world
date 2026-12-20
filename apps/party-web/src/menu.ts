const NAME_KEY = 'party.name';
const NAME_MAX = 16;

/** Where the party server is when the page does not say: the same machine that served the page, port 8789. */
export function defaultServerBase(loc: Pick<Location, 'protocol' | 'hostname'>): string {
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.hostname}:8789/party`;
}

/** The address of one room: `base` is `ws://host:port/party`. */
export const roomUrl = (base: string, code: string): string => `${base.replace(/\/$/, '')}/${code}`;

/** What the page shows while a name is typed: trimmed and cut to length. */
export const cleanTypedName = (raw: string): string => raw.trim().slice(0, NAME_MAX);

export function savedName(): string {
  try {
    return cleanTypedName(localStorage.getItem(NAME_KEY) ?? '');
  } catch {
    return '';
  }
}

export function saveName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Storage may be blocked; the name is just not remembered.
  }
}
