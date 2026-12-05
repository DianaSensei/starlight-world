# Asset sources (outside the repo)

Raw sources, zips and intermediate outputs stay off-repo (the author's machine, or Releases for chosen finals). Record each final asset here: origin, tool and version, date, sha256.

| Asset set | Where it lives now | Made with | Status |
| --- | --- | --- | --- |
| 39 monsters and bosses | `assets/runtime/monsters/` (Git LFS), as exported from the Mac `fantasy-character-pipeline-refine/assets/output-game` on 2026-12-03 | `monsters/blender/*.py` | in repo, unchanged, 0.07-0.45 MB each; not yet wired into the game |
| 16 story characters | `assets/runtime/characters/` (Git LFS); originals on the Mac `character-kit/out` (about 11 MB each) | `characters/`, then gltf-transform `resample`, `prune`, `dedup`, `meshopt --level high` (all 84 clips kept; 60 MB total) | in repo, optimized; not yet wired into the game. Checksums in each `manifest.json` |
| Mixamo animation clips (84) | author's Mac `mocap/` | Adobe Mixamo, retargeted by `retarget_mixamo.py` | never committed as raw clips |
| Knight (Tripo) | author's Mac `test-output/tripo-knight` | Tripo free plan | excluded, do not add |
| KayKit packs (current game) | `packages/runtime/src/kay/*.glb` (in git, 6.7 MB) | third party | license row TODO in `LICENSES.md` |
| Hero (male) | `assets/runtime/characters/Hero_m.glb` (Git LFS), from the character thread's `Hero_m_uncompressed.glb` (sha256 `c35d734d...cf52`, 3.7 MB), then the second export with `handslot.r` and `handslot.l` (sha256 `e13585fd...5ba4`) | Tripo multiview HD v3.5 + Tripo rig, 24 Mixamo clips via `retarget_tripo.py`; gltfpack `-cc -kn -km` (0.93 MB) | in repo and wired as the player model (`packages/runtime/src/heroChar.ts`); held things sit in `handslot.r` (the skinned mesh's own transform carries the quantization scale, so they are children of it); glove glyph and hero-f still to do. Third export: 26 clips, `dig` (Mixamo Dig And Plant Seeds) and `pickUp` (Mixamo Picking Up) added from `Hero_m_slots_uncompressed.glb` with `retarget_tripo.py` (no cape/skin steps re-run), gltfpack `-cc -kn -km` (1.0 MB, sha256 `2cc0d3c6...`); `chop` and `mine` still need Mixamo clips |
