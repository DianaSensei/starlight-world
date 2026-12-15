# Platform seam

The game talks to the browser only through `@starlight/platform` (`PlatformSdk`: storage, http, secrets).

| Host | Wiring |
| --- | --- |
| Browser (`apps/web`) | `<PlatformProvider sdk={createBrowserSdk()}>` |

Rules: game code imports `usePluginSdk` / `usePluginState` from the platform package (the `@/platform` alias points there) and never touches browser globals directly. The DevTool host adapter was removed with the plugin build on 2026-12-16.
