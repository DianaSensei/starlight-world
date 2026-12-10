# Starlight World

Village RPG: a 2.5D/3D village life-sim with a long story ("Khế ước mười hai cổng"). It runs in any browser and also ships as a plugin (`village-rpg`) for the DevTool app.

Status: repository scaffold. Game code, content and docs are being moved in from `DianaSensei/developer-desktop-miniapp` (`plugins/village-rpg`), history preserved. See `docs/MIGRATION_PLAN.md`.

## Layout

| Path | Purpose |
| --- | --- |
| `packages/sim` | Rules engine, pure TypeScript, no DOM |
| `packages/content` | Story and game data (JSON), schema and validator |
| `packages/runtime` | Canvas 2D renderer, Babylon.js 3D world (`world3d/`), loaders |
| `packages/ui` | React HUD and panels |
| `packages/platform` | Storage/HTTP interface and adapters (browser, DevTool plugin) |
| `apps/web` | Standalone browser/desktop build |
| `apps/devtool-plugin` | DevTool plugin shell (id `starlight-world`) |
| `apps/server` | Reference online server (runs `sim`) |
| `assets/runtime` | Optimized GLB the game loads (Git LFS) |
| `assets/pipeline` | Model pipeline scripts, briefs, `SOURCES.md` |
| `docs` | Story bible, art/UI rules, plans |

Boundaries: `sim` and `content` never import `runtime`/`ui`/DOM; `runtime` and `ui` reach the host only through `platform`.

## Licenses

- Code: MIT (`LICENSE`).
- Story, docs and original assets: CC BY 4.0 (`LICENSE-CONTENT`). The names and logos "Starlight World" and "Village RPG" are reserved.
- Third-party assets keep their own licenses, listed in `assets/LICENSES.md`.

Never commit secrets, tokens, `.env` files or personal paths. Large raw sources stay outside the repo.

## World layout rules

Roads stay clear, set dressing does not crowd them, NPCs are spread out: see [`docs/WORLD_LAYOUT_RULES.md`](docs/WORLD_LAYOUT_RULES.md) (enforced by `packages/runtime/src/layoutRules.test.ts`).
