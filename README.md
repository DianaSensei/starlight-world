# Starlight party games

Small online mini-games for friends: join a room by code, pick a game, play with bean characters. Web (Babylon.js) with a WebSocket server.

Games: **Sàn sụp** (floor collapse), **Tranh sao** (star grab), **Thanh quét** (sweeper). Design and decisions: `docs/party/MILESTONE_1.md`.

The earlier village RPG (MMO) is kept on the `archive/mmo-rpg` branch; nothing of it is built from here.

## Layout

| Path | Purpose |
| --- | --- |
| `packages/party-sim` | Deterministic simulation: arena, beans, shove, the three games, bots. Pure TypeScript, no DOM |
| `packages/party-net` | Wire protocol, `PartyRoom` (server side), `PartyClient` (prediction, interpolation), network simulator and its tests |
| `packages/render-babylon` | Babylon engine setup (only `engine.ts` is used by the party game; the rest is left over from the RPG) |
| `apps/party-web` | The browser game: menu, lobby, view, HUD |
| `tools/build` | Shared Vite aliases |

The online server lives in the `starlight-game-server` repo (`npm run party`) and pins this repo as a submodule.

## Run

    npm install
    npm run party          # dev server on http://localhost:5199
    npm test               # all tests
    npm run typecheck

## Licenses

- Code: MIT (`LICENSE`).
- Content: see `LICENSE-CONTENT`.
