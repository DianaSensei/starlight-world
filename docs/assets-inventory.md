# Asset inventory (read-only survey, 2026-12-04)

What art exists on the owner's Mac under `~/Documents/game_assets` and in this repo, what each is
good for, and what is missing. Nothing was changed, moved or deleted for this survey. Sizes are from
`ls`/`du`; triangle counts come from reading the GLB accessors (index count / 3).

## Short answer

- **There are no ground textures, sky HDRs, environment props or a generated `meadow` terrain on this
  Mac.** The folder holds characters, monsters, animation and concept art only.
- The pipeline that would produce them exists as code in
  `~/Documents/game_assets/fantasy-character-pipeline-refine` (`src/config/environment-assets.ts`,
  `src/config/terrain.ts`, `src/config/scenes.ts`, `src/pipeline/environment/buildTerrain.ts`,
  `src/cli/fetchAssets.ts`). It **downloads** the sources from Poly Haven (CC0) into `assets/source/`
  and pins them in `assets/source/sources.lock.json`. Neither `assets/source/` nor the lock file exist
  here, and no built terrain (`<name>.json` + `.bin`, `layers/*.webp`) was found. So the fetch/build
  was never run on this machine, or its output was deleted.
- The four ground layers named in the request, `dry_ground_01`, `leafy_grass`, `rock_wall_08`,
  `withered_grass`, appear **nowhere** on this Mac (searched by file name across `~/Documents`,
  `~/Downloads`, `~/Desktop`, `~/Documents/GitHub`, and by Spotlight). The pipeline config instead
  names these four (all Poly Haven ids): `aerial_grass_rock` (grass, 8 m repeat), `forest_ground_04`
  (dirt, 4 m), `rocks_ground_02` (rock, 5 m), `coast_sand_01` (sand, 5 m). Where the other four come
  from is unknown; if they are Poly Haven materials, `dry_ground_01`, `rock_wall_08` look like Poly
  Haven ids but this is a guess from the naming, not verified.
- The game already ships environment art that works today: the **KayKit** packs inlined in
  `packages/runtime/src/kay/` (CC0), and a procedural ground painted per pixel in
  `packages/runtime/src/ground3d.ts` (no texture files, so no licensing question).

## 1. In the repo (used by the game now)

| Kind | Name | Format / size | Triangles | PBR | License | Use in game |
| --- | --- | --- | --- | --- | --- | --- |
| Nature props | `kay/nature.glb` | GLB 305 KB, 26 meshes | 7 518 | no, one shared colour palette image | CC0, Kay Lousberg (`kay/LICENSE-KayKit.txt`) | trees, rocks, bushes |
| Resources | `kay/resources.glb` | GLB 593 KB, 13 meshes | 11 660 | no, palette | CC0 | wood, ore, stone piles |
| Dungeon | `kay/dungeon.glb` | GLB 663 KB, 20 meshes | 12 294 | no, palette | CC0 | ruins, wilds |
| Halloween | `kay/halloween.glb` | GLB 229 KB, 14 meshes | 4 800 | no, palette | CC0 | graveyard, dark areas |
| Platformer | `kay/platformer.glb` | GLB 181 KB, 6 meshes | 3 394 | no, palette | CC0 | misc |
| Weapons | `kay/weapons.glb` | GLB 296 KB, 15 meshes | 4 869 | no | CC0 | weapons, tools |
| Ground | `ground3d.ts` | procedural, 24 px per tile | none | albedo only, no normal map | this project | all ground kinds (grass, dirt, field, stone, sand, water ...) |
| Characters, monsters | `assets/runtime/characters` (16), `monsters` (39) | GLB 0.06–6 MB each | about 4 500–9 500 per model (samples) | no | CC BY 4.0 for the project's own geometry; baked Mixamo clips unverified (`assets/LICENSES.md`) | NPCs, monsters |

`assets/LICENSES.md` still has TODO evidence for the KayKit and Poly Haven rows.

## 2. On the Mac (`~/Documents/game_assets`, 3.0 GB, ~11 000 files)

| Folder | Size | What it is | Useful for |
| --- | --- | --- | --- |
| `character-design` | 955 MB | per-character concept images and prompts (about 45 characters, `_rejected`, `style-refs`, `creatures`) | style reference for NPCs and monsters |
| `fantasy-character-pipeline-refine` | 411 MB | Mixamo/Blender to GLB pipeline, runtime, `world.html` demo; `assets/output` (12 NPC GLB, 28 clips), `output-game` (about 51 monsters and NPCs), `library/animations.glb` (59 clips, no mesh) | characters, monsters; the terrain/environment code |
| `fantasy-npc-merged` | 12 MB | merged NPC body set | NPC bodies |
| `mocap` | 50 MB | Mixamo FBX (NPC and skill clips) | animation (Mixamo terms apply) |
| `concepts` | 7.3 MB | concept images, three Knight GLBs | reference only |
| `test-output` | 892 MB | screenshots, videos, test renders | none (can be cleaned up) |
| `bench-render` | 11 MB | bench build output | none |
| zips (`character-kit`, `characters_glb`, `mocap-retarget_glb`, `fcp-source-latest`, ...) | about 245 MB | archives of the above | backups |

File types over the whole folder: 416 png, 283 glb, 170 jpg, 105 json, 99 mp4, 84 fbx, 21 webp,
21 html. There is no `.hdr`/`.exr` and no texture set named like grass, soil, ground, sky or fence.

## 3. What the pipeline would fetch (not on disk)

All from Poly Haven, CC0, 1k resolution, md5-pinned in `sources.lock.json` (file absent).

- Props (triangle budgets after simplification): `boulder_01` (2 500), `rock_07` (500),
  `rock_09` (300), `stone_01` (300), `namaqualand_boulder_05` (2 000), `tree_stump_01` (2 000),
  `dead_tree_trunk` (2 500), `quiver_tree_02` (6 000), `shrub_03` (500), `fern_02` (800),
  `stone_fire_pit` (3 000).
- Terrain layers: `aerial_grass_rock`, `forest_ground_04`, `rocks_ground_02`, `coast_sand_01`
  (albedo + GL normal, resized and written as webp).
- Sky: `kloofendal_48d_partly_cloudy_puresky` HDRI.
- Terrain `meadow`: procedural (96 m, seed 7, hills 7 m, one 9 m clearing, two dirt paths); scene
  `meadow_camp` uses it (`src/config/scenes.ts`). Output is a heightmap plus splat map in a binary
  file; none generated here.

Note the prop list is mostly arid and dead-wood (quiver tree, dead trunk, namaqualand boulder), which
does not match a green village. Poly Haven props are scanned and realistic, so they are a poor match
for the warm low-poly look of the KayKit set the game uses.

## 4. Fit with the game's style (low-poly, warm, soft shadows)

Judged from the in-game render and the GLB data, not from opening every model:
- KayKit packs fit: flat-colour palette texture, 3k–12k triangles per pack, already lit with soft
  PCF shadows and tone mapping in `Scene3D`.
- The per-pixel painted ground matches the palette; a photoreal Poly Haven ground would clash unless
  tinted and flattened.
- Poly Haven props (see above) would clash; the CC0 "Quaternius" / "KayKit Medieval Hexagon" style
  packs would be a closer match if more houses, fences and flowers are needed.

## 5. Missing

- Houses, fences, flowers, hedges, signs as GLB (the game has some built in code; no art files).
- Sky HDR (the 3D scene uses a flat sky/ground colour environment).
- Ground normal/roughness maps, if the ground is to read as 3D.
- A license evidence row for KayKit (the `LICENSE-KayKit.txt` is only for the Adventurers pack, 2.0),
  Poly Haven, and Mixamo in `assets/LICENSES.md`.
- The origin of the four extra ground layers named above.
