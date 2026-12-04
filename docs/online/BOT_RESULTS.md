# Bot load test results (online M3b)

Tool: `npm run bots -- <bots> <seconds>` in the [starlight-game-server](https://github.com/DianaSensei/starlight-game-server) repo (`apps/server/src/bots.ts`; the server code moved there after these measurements, with the rules pinned as a submodule). N bots connect over real WebSockets to an in-process host (1 Hz world tick), then walk 5 times a second and send a farm command every 2 seconds. All bots stand in the same village, so everyone sees everyone (worst case for presence traffic).

Machine: a shared cloud container (not the planned mini PC). Treat as relative numbers; re-run on the real hardware before opening a load stage (plan D.0).

| Bots | Tick p50 | Tick p99 | Bytes per client per s | Snapshot share | Presence share |
| --- | --- | --- | --- | --- | --- |
| 100 | 8 ms | 15 to 22 ms | 12.9 KB | 53 % | 47 % |
| 200 | 26 ms | 36 ms | 19.2 KB | 36 % | 63 % |
| 300 | 43 ms | 58 ms | 25.4 KB | 28 % | 72 % |

## What this says

- **CPU is fine for now.** The tick costs about 0.14 ms per player and grows roughly linearly. At a 1 s tick, 300 players use about 4 % of one core. The 500 CCU target is not CPU-bound at this tick rate.
- **Bandwidth is the first problem.** Per-client traffic grows with the number of players in view, so total traffic grows with the square. 300 clustered players already send about 7.6 MB/s (about 61 Mbps) in total. Extrapolating to 500 clustered players gives roughly 35 KB/s per client and about 140 Mbps, close to the 150 Mbps upload cap of the planned home line.
- **Two causes, both known and fixable in M6b:**
  1. Presence sends the full list of nearby players each time any of them moves. Fix: cap the list to the nearest players (interest management), send only changes, and use a compact binary or array encoding.
  2. A full 5.8 KB `snapshot` is sent whenever the player's state changes. Fix: send deltas of the fields that changed.
- Real players are rarely all in one spot, so clustered bots are a pessimistic case. Crowd events (a boss, the beacon) are the realistic version of it.

## Caveats

- Bots do not fight (combat is not on the server yet, M4), so tick cost will rise.
- The server and the bots share the machine here, which inflates tick times a little.
- Not measured: memory over hours, reconnect storms, the real network path.
