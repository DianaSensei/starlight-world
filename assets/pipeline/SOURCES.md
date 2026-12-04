# Asset sources (outside the repo)

Raw sources, zips and intermediate outputs stay off-repo (the author's machine, or Releases for chosen finals). Record each final asset here: origin, tool and version, date, sha256.

| Asset set | Where it lives now | Made with | Status |
| --- | --- | --- | --- |
| 39 monsters and bosses | author's Mac `fantasy-character-pipeline-refine/assets/output-game` | `monsters/blender/*.py` | not in repo; GLBs 0.07-0.7 MB each; not yet wired into the game |
| 16 story characters | author's Mac `character-kit/out` (about 9 MB each before optimizing) | `characters/` | not in repo; need optimizing before `assets/runtime` |
| Mixamo animation clips (84) | author's Mac `mocap/` | Adobe Mixamo, retargeted by `retarget_mixamo.py` | never committed as raw clips |
| Knight (Tripo) | author's Mac `test-output/tripo-knight` | Tripo free plan | excluded, do not add |
| KayKit packs (current game) | `packages/runtime/src/kay/*.glb` (in git, 6.7 MB) | third party | license row TODO in `LICENSES.md` |
