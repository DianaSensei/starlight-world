# Model pipeline (Blender + Python)

Generators for the game's own 3D models. Sources only: no GLB, FBX, textures or zips live here (see `SOURCES.md`).

| Folder | What | Run with |
| --- | --- | --- |
| `monsters/blender` | 39 monsters and bosses (chibi style, Mixamo-compatible rig): `build_monsters.py`, `build_bosses.py`, `build_game.py`, `build_game_refined.py`, `organic_remesh.py`, `texture_atlas.py`, `build_characters.py` | `blender -b -P <script>` (Blender 4.x, bpy) |
| `monsters/tools` | `decompress_glb.mts`, `render_clips.mjs`: inspect and preview exported GLB | Node |
| `characters` | Story characters kit (Lira, Rook, Kael, ...): `charkit/` library, `specs/*.json` per character, `custom/` hand-built ones (Zeph, Veyra, Ordun), `pipeline/` retarget, manifest and preview scripts, `build_all.sh` | Blender + `build_all.sh` |

## Inputs you must provide (kept outside the repo)

- Mixamo animation FBX files (retargeted onto the characters; see `characters/pipeline/retarget_mixamo.py`).
- The merged NPC body set the story characters start from.
- Environment variables replace the machine paths the scripts used to hardcode: `FCP_ROOT` (monsters), `SRC_MANIFEST`/`OUT_DIR` (`build_manifest.py`), `SRC_DIR`/`NEW_DIR` (`render_compare.py`).

## Not imported on purpose

- The older TypeScript/Mixamo pipeline (`src/`, demo pages): superseded by the Blender scripts, not used by the game.
- Intermediate output and experiments (refine v1-v4, Tripo Knight): see `assets/LICENSES.md` for why the Knight is excluded.

## Rule for adding a model to the game

1. Build it here (or record where a third-party model came from).
2. Add a row to `assets/LICENSES.md` and `SOURCES.md` (origin, tool and version, sha256).
3. Optimize (meshopt/Draco, small textures), put the final GLB in `assets/runtime/` (Git LFS), then wire it in `packages/runtime`.
