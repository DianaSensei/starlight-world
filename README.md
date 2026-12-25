# Phố Đậu (Starlight World)

A 3D game about building things that really work. A storm put out the lanterns on a chain of islands. You take delivery orders and decide **how** the goods get there: carry them, bridge the canal, drive, sail, fly, throw, or send a machine with nobody on board. Every story order lights another part of the islands.

The game text is Vietnamese; code and commits are English.

## What is in it

- 61 parts that snap together on a half-metre grid: frames, wheels, joints, pulleys, winches, fans, propellers, sails, a rudder, balloons, batteries, turbines, sensors, logic gates, radios, clamps, bells, iceboxes, a stall, a reactor and more.
- Real physics (Rapier): mass, centre of gravity, joints that break, buoyancy, thrust, wind, heat.
- Real chemistry: 27 reactions and recipes to find, each with its equation. Metals and glass come from the reactor; food and drinks from the stove, and they change what a bean can do.
- Ropes tie to anything, friends included. They hang over edges, run through pulleys and wind up on a winch, so hoists, counterweights, lifts and cable cars come out of the physics.
- Bronze bells are pendulums with a smaller one inside. A hand, a wire, a rope, a throw or a gale rings them, each stroke is a signal, and bells of the same note hum along.
- Soap and rice glue can be smeared on any part. Soap makes it slip, so one bean can push 70 kg; glue holds light goods even on walls.
- Your own stalls: townsfolk buy what the weather and the hour make them want, distant islands pay more, and goods for them have to be crated and carried there. Put the stall on wheels and it is a food cart.
- 13 story orders, endless side orders, a sandbox, 18 ready-made drawings, and share codes for your own.
- Hold and drag to lay a whole row, floor or wall. Before anything is placed the game tells how much weight it will carry, whether a loaded cart gets over, and where a bridge needs its next pier.
- Beans can lift, stack, throw, feed, soap and glue each other, and a clamp on a machine can pick a bean up too. The town keeps the record for the longest throw.
- Keyboard and mouse, or fingers: on a phone or tablet a thumb stick, a look area and buttons for whatever is in reach replace the keys.
- Play alone in the browser, or up to 8 people in one town over WebSocket.

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev       # game on http://localhost:5188
npm run server    # shared towns on ws://127.0.0.1:8790 (optional)
```

`npm run build` writes the static site to `apps/web/dist`; `npm run preview` serves it on port 5189.

### With friends on the same network

```bash
npm run lan       # builds the game and runs it for this machine and everybody on its network
```

It prints two addresses: one for this machine (`http://localhost:5189`) and one for the others (such as `http://192.168.1.20:5189`). Their start screen lists the towns that are being played, and the pause menu of a shared town has a link that leads straight into it. Two ports are open while it runs: 5189 for the page (`PAGE`) and 8791 for the towns (`PORT`). Anybody on the network who knows the address can come in; there is no password. Every start keeps a copy of the towns beside them (`data/rooms-play-before-…`), so a town that was taken apart can be put back. While somebody plays, a Mac does not fall asleep by itself (its screen may go dark; closing the lid still ends the game for all). A server that goes away is started again, and its log says when and why. Pages that lose it, or their network, find their way back into the town by themselves. If the page does not open on another machine, look at the firewall of this one, and whether the Wi-Fi keeps guests apart.

Checks: `npm run typecheck`, `npm test`.

## Layout

| Path | What it does |
| --- | --- |
| `packages/sim` | Rules and physics. No DOM, runs in the page, on the server and in tests. |
| `packages/net` | Messages, the `Host` that runs a town and the `Mirror` that shows it. |
| `apps/web` | Babylon.js client: picture, controls, panels, sound. |
| `apps/server` | WebSocket rooms with autosave. |
| `tools/art` | Blender scripts that build every model (`apps/web/public/kit.bin`, packed; `apps/web/src/gfx/pack.ts` reads it). What only dresses the town up (`d_*`) lies in `dress.bin`, loaded after the first picture; `--late` builds that alone and `kit.sh` builds both. |
| `tools/play` | A scripted player that drives the game in Chrome. |
| `tools/lan.mjs` | Builds the game and runs it for a whole network. |
| `docs` | Design notes, in Vietnamese. |

## Server settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8790` | Port to listen on. |
| `HOST` | `127.0.0.1` | Address to listen on. |
| `ALLOWED_ORIGINS` | none | Pages that may connect: comma-separated origins, or `near` for those that come from the machine the server runs on. Required when `HOST` is open to a network. |
| `MAX_ROOMS` | `12` | Towns running at the same time. |
| `DATA_DIR` | `data/rooms` | Where towns are saved. |
| `AWAKE` | none | `1` keeps the machine from falling asleep while somebody plays, and ten minutes longer (macOS). `npm run lan` sets it. |

The client reads two addresses at build time: `VITE_PHO_SERVER` and `VITE_ARCADE_URL` (Starlight Arcade). The first is a whole address (`wss://pho.example.com`), or only a port (`:8791`) when the server runs on the machine the page comes from: then the same build works under every name and number that machine has. On localhost both fall back to the local servers; elsewhere the feature stays off until its address is set.

## Earlier work

- The arcade party games live in [starlight-arcade](https://github.com/DianaSensei/starlight-arcade).
- The village RPG is on the `archive/mmo-rpg` branch.

## Licenses

- Code: MIT (`LICENSE`).
- Content: see `LICENSE-CONTENT`.
