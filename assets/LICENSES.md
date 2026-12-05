# Asset licenses

One row per asset or asset pack. Nothing enters `assets/runtime` without a row here.

| Asset | Source | License | Redistribution OK | Evidence |
| --- | --- | --- | --- | --- |
| KayKit character/prop packs | KayKit (Kay Lousberg) | CC0 (to be re-verified at import) | yes | TODO |
| Poly Haven HDR/props | polyhaven.com | CC0 | yes | TODO |
| Ground detail textures `packages/runtime/src/ground/*.webp` (256 px, from the owner's `fantasy-today-2026-12-03` pack, `assets/output/env/terrain/layers`): `leafy_grass` (Charlotte Baglioni), `withered_grass` (Charlotte Baglioni), `dry_ground_01` (Rob Tuytel), `rock_wall_08` (Amal Kumar), `coast_sand_01` (Rob Tuytel), `farm_soil` (source not recorded in the pack) | polyhaven.com (`farm_soil`: unverified) | CC0-1.0 (Poly Haven; `farm_soil` unverified) | yes (`farm_soil` to confirm) | authors from the Poly Haven API, 2026-12-04; the pack's terrain.json records `CC0-1.0` for the layers it uses |
| Original models built by `assets/pipeline` scripts (monsters, story characters) | this project | CC BY 4.0 | yes, as long as no third-party mesh or texture is baked in (to verify per model) | scripts in `assets/pipeline` |
| Mixamo-rigged characters (GLB with baked clips) | Adobe Mixamo | Mixamo terms (no standalone redistribution of raw clips) | only baked into characters | TODO |
| Tripo models | - | Knight dropped (free plan). Future Tripo models only on a paid plan | only if paid plan | - |

Notes:
- The story characters start from a merged NPC body set and Mixamo clips. Before any of those GLBs enters `assets/runtime`, confirm where the body mesh came from and that the baked animation is allowed to be redistributed inside a game asset (Mixamo allows use in projects but not resharing raw clips).
- Tripo: the Knight was made on the free plan and is excluded. Future Tripo models only enter this public repo if made on a paid plan.
- Status 2026-12-04: `assets/runtime/characters` (16) and `assets/runtime/monsters` (39) are in the repo. The 12 NPC bodies they start from are the project's own blockout geometry (original). The animation in them is Mixamo-retargeted and baked in; raw Mixamo FBX are not in the repo. Mixamo's full terms were not found, so redistribution of baked clips in a public repo is accepted by the owner (2026-12-04) and still unverified.
| Village pack buildings (house small/large, barn, well, fence section) | environment asset set `fantasy-today-2026-12-03` (Blender-generated models, Poly Haven textures) | CC0 per the set's own notes, TO VERIFY before release | yes (`packages/runtime/src/pack`, textures re-encoded to JPEG, meshopt/WebP removed) | TODO |
