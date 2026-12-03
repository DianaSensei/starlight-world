# Platform seam

The game talks to its host only through `@starlight/platform` (`PlatformSdk`: storage, http, secrets, optional updates).

| Host | Wiring |
| --- | --- |
| Browser (`apps/web`) | `<PlatformProvider sdk={createBrowserSdk()}>` |
| DevTool plugin (`apps/devtool-plugin`) | `<DevtoolPlatform>` (reads `window.__DEVTOOL_VENDOR__` at call time) |

Rules: game code imports `usePluginSdk` / `usePluginState` from the platform package (the `@/platform` alias points there) and never touches the DevTool SDK or the vendor global. Today only three game files use it: `VillageRpg.tsx`, `GameScreen.tsx`, `farm/useUpdates.ts`.

To verify when step 4 moves the game in: `usePluginState` here stores JSON via `sdk.storage`; DevTool's own hook may use a different encoding or debounce, so saves from already-installed plugins must be read back in a test before switching the plugin build to this package.
