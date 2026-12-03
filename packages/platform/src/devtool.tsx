import { createElement, type ReactNode } from 'react';
import { PlatformProvider } from './react';
import type { PlatformSdk } from './types';

/**
 * DevTool host bridge. The host attaches its real platform to
 * `window.__DEVTOOL_VENDOR__.platform` before any plugin bundle loads (see
 * apps/devtool-plugin). This is the ONLY place that reads that global; it is read
 * at call time, never captured at import time, because the plugin bundle can
 * evaluate before the host sets it.
 */
type Vendor = { platform: { usePluginSdk(): PlatformSdk } };

export function DevtoolPlatform({ children }: { children: ReactNode }) {
  const vendor = (globalThis as unknown as { __DEVTOOL_VENDOR__?: Vendor }).__DEVTOOL_VENDOR__;
  if (!vendor) throw new Error('DevtoolPlatform: window.__DEVTOOL_VENDOR__ is missing (not running inside DevTool)');
  const sdk = vendor.platform.usePluginSdk();
  return createElement(PlatformProvider, { sdk, children });
}
