# Asset licenses

One row per asset or asset pack. Nothing enters `assets/runtime` without a row here.

| Asset | Source | License | Redistribution OK | Evidence |
| --- | --- | --- | --- | --- |
| KayKit character/prop packs | KayKit (Kay Lousberg) | CC0 (to be re-verified at import) | yes | TODO |
| Poly Haven HDR/props | polyhaven.com | CC0 | yes | TODO |
| Original models built by `assets/pipeline` scripts (monsters, story characters) | this project | CC BY 4.0 | yes, as long as no third-party mesh or texture is baked in (to verify per model) | scripts in `assets/pipeline` |
| Mixamo-rigged characters (GLB with baked clips) | Adobe Mixamo | Mixamo terms (no standalone redistribution of raw clips) | only baked into characters | TODO |
| Tripo models | - | Knight dropped (free plan). Future Tripo models only on a paid plan | only if paid plan | - |

Notes:
- The story characters start from a merged NPC body set and Mixamo clips. Before any of those GLBs enters `assets/runtime`, confirm where the body mesh came from and that the baked animation is allowed to be redistributed inside a game asset (Mixamo allows use in projects but not resharing raw clips).
- Tripo: the Knight was made on the free plan and is excluded. Future Tripo models only enter this public repo if made on a paid plan.
