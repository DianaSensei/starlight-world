/**
 * The only surface the game needs from its host. Both hosts (browser, DevTool)
 * implement it; game code must never touch `window.__DEVTOOL_VENDOR__` or the
 * DevTool SDK directly. Shape mirrors the slice of DevTool's PluginSdk the game
 * uses today (storage, http, secrets, updates), so existing call sites keep working.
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
  /** Self-updates of the plugin. Absent in the browser and on old DevTool builds: feature-detect. */
  updates?: {
    check(): Promise<{ installed: string | null; latest: string | null; available: boolean }>;
    install(): Promise<boolean>;
  };
}
