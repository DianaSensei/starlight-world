# Starlight World

Village RPG: a 2.5D/3D village life-sim with a long story ("Khế ước mười hai cổng") that runs in desktop browsers.

The game moved here from `DianaSensei/developer-desktop-miniapp` (`plugins/village-rpg`), history preserved. The DevTool plugin build was removed on 2026-12-16; only the browser build remains. See `docs/MIGRATION_PLAN.md` for the move.

## Layout

| Path | Purpose |
| --- | --- |
| `packages/sim` | Rules engine, pure TypeScript, no DOM |
| `packages/content` | Story and game data (JSON), schema and validator |
| `packages/runtime` | Babylon.js 3D world (`world3d/`), 2D overlay/HUD effects, loaders |
| `packages/ui` | React HUD and panels |
| `packages/render-babylon` | Babylon engine/stage, sky light, 2.5D and 3D camera projections |
| `packages/net-protocol` | Wire protocol (types and parsing only), shared with the server |
| `packages/client-net` | WebSocket game client, interpolation, prefs sync |
| `packages/save` | Save format, migration and validation |
| `packages/platform` | Storage/HTTP browser adapter |
| `apps/web` | Standalone browser/desktop build |
| `apps/server` | Dependency-free reference server (one JSON file, accounts); the real game server is the `starlight-game-server` repo |
| `assets/runtime` | Optimized GLB the game loads (Git LFS) |
| `assets/pipeline` | Model pipeline scripts, briefs, `SOURCES.md` |
| `docs` | Story bible, art/UI rules, plans |

Boundaries: `sim` and `content` never import `runtime`/`ui`/DOM; `runtime` and `ui` reach storage/HTTP through `platform`.

## Licenses

- Code: MIT (`LICENSE`).
- Story, docs and original assets: CC BY 4.0 (`LICENSE-CONTENT`). The names and logos "Starlight World" and "Village RPG" are reserved.
- Third-party assets keep their own licenses, listed in `assets/LICENSES.md`.

Never commit secrets, tokens, `.env` files or personal paths. Large raw sources stay outside the repo.

## World layout rules

Roads stay clear, set dressing does not crowd them, NPCs are spread out: see [`docs/WORLD_LAYOUT_RULES.md`](docs/WORLD_LAYOUT_RULES.md) (enforced by `packages/runtime/src/layoutRules.test.ts`).
