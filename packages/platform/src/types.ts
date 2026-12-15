/**
 * The only surface the game needs from its host (the browser). Game code talks
 * to storage, HTTP and secrets through this interface, never to browser globals
 * directly, so the save/online layers stay testable in Node.
 */
export interface PlatformSdk {
  readonly id: string;
  storage: {
    get(key: string): string | null;
    set(key: string, value: string): void;
    remove(key: string): void;
    /** Full namespaced key. */
    key(key: string): string;
  };
  http: { fetch(input: string, init?: RequestInit): Promise<Response> };
  secrets: {
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
    delete(key: string): Promise<void>;
  };
}
