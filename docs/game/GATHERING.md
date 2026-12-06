# Timed gathering

Every wood chop, rock/ore mining and herb/grain pick is a **job with a duration**, not an instant click.

- **Duration** = `workMs` (per node type in `packages/content/src/gathering.json`) × tool factor × skill factor, never below `minMs` (1.2 s).
  Base: wood/ash 3.0 s, stone 3.2 s, ore 4.0 s, grain 1.5 s, herb 1.2 s.
  Tool factor: 0.85 with the matching tool (axe for trees, pick for rock and ore), −0.10 per tool upgrade level.
  Skill factor: 1 − 0.03 × (gathering level − 1), not below 0.6.
- **Flow**: tap a node (the hero walks over first) → `gatherStart` (range, stock, stamina are checked, **nothing is spent**) → the hero loops the work pose with a progress bar over the head for the whole duration → `gather` completes it: stock, stamina, yield (bonus roll) and skill XP are applied **once, at completion**.
- **Cancel**: walk away, press Esc or tap the node again → `gatherCancel`. Nothing is consumed or yielded (no partial credit).
- **Shared nodes** (online/LAN): the stock is taken at completion, so arrival order decides. If someone emptied the node while you worked: "Người khác đã lấy trước rồi." and nothing is spent.
- **Server** (LAN): the server records when each player started (its own clock) and refuses a completion earlier than ~90 % of the duration; range and the per-player rate limit still apply; moving away from the node drops the job.
- **Offline** uses the same sim rules (the sim clock is coarse, so it allows `slackMs` = 1 s).
- Sim: `gatherStart`, `gather`, `gatherCancel` in `packages/sim/src/village.ts`; helper `gatherNow` runs a whole job for tests and the bot. Tests: `packages/sim/src/gatherWork.test.ts`.
