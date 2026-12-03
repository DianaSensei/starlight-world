import { createContext, createElement, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { readState, writeState } from './state';
import type { PlatformSdk } from './types';

const Ctx = createContext<PlatformSdk | null>(null);

/** Host entry points wrap the game in this once. */
export function PlatformProvider({ sdk, children }: { sdk: PlatformSdk; children: ReactNode }) {
  return createElement(Ctx.Provider, { value: sdk }, children);
}

/** Same name as the DevTool hook so game code keeps `import { usePluginSdk } from '@/platform'`. */
export function usePluginSdk(): PlatformSdk {
  const sdk = useContext(Ctx);
  if (!sdk) throw new Error('usePluginSdk: wrap the game in <PlatformProvider sdk={...}>');
  return sdk;
}

/** Persisted state (JSON in sdk.storage). Same call shape as DevTool's usePluginState. */
export function usePluginState<T>(
  sdk: PlatformSdk,
  key: string,
  initial: T | (() => T),
): [T, (value: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() =>
    readState(sdk, key, typeof initial === 'function' ? (initial as () => T)() : initial),
  );
  const latest = useRef(value);
  latest.current = value;
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(latest.current) : next;
      latest.current = resolved;
      setValue(resolved);
      writeState(sdk, key, resolved);
    },
    [sdk, key],
  );
  return [value, set];
}
