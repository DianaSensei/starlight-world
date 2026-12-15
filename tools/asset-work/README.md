# Script ráp và xử lý model

Các script đã dùng để đưa model và hoạt ảnh vào game. Đây là công cụ làm tay, không nằm trong build hay CI.
Blender chạy dạng `Blender -b -P script.py -- <tham số>`; dòng đầu mỗi file ghi tham số.

## studio/ (AssetFurnace)
- `get.py`: gọi API studio. Đọc token từ `~/.claude.json`; địa chỉ lấy từ `ASSETFURNACE_URL`.
- `driver.py`: chạy hàng đợi tạo model theo `items.json`. Cần repo image-to-3dlab (`I3DLAB`, mặc định `~/image-to-3dlab`).
- `fetch.py`, `list.py`, `raw.py`, `wait_run.py`: tải bản đã xong / bản thô, chờ studio rảnh.
- `keep.py`: giữ UV gốc, giảm tam giác, đặt chân model về gốc.
- `straighten.py`, `fine.py`: dựng model thẳng, giảm tam giác, bake lại (`fine` chi tiết hơn).
- `mirror.py`, `shear.py`, `turn.py`, `base.py`, `arrange.py`, `cluster.py`: sửa hình dạng.
- `flame.py`, `torch_flame.py`, `glow.py`, `recolor_pumpkin.py`: chỉnh riêng từng model.
- `sheet.py`, `top.py`: ảnh soát model.

## repaint/ (làm phẳng màu, bỏ bóng)
- `flat.py` / `flat2.py` (bản nhẹ tay hơn), `batch.py` chạy hàng loạt, `inject.py` thay ảnh màu vào GLB,
  `strip.py` chỉ bỏ map bóng, `flatview.py`, `montage.py` để so sánh, `towebp.py` đổi định dạng ảnh.

## anim/
- `hoe.py`: ghi clip `dig` (cuốc) vào GLB nhân vật.
- `tool_strokes.py`: ghi clip `mine` và `chop`.
- `view.py`, `viewt.py`, `vtex.py`, `frames_dig.py`, `sheet.py`, `grid.py`: ảnh soát khung hình.

## check/
- `clips.cjs <repo> <clip,...>`, `drift.cjs <repo>`: phân tích clip trong GLB (độ dài, độ trôi).
- `glb_bounds.py`: in kích thước model. `mksheet.py`: ghép ảnh khung hình bằng ffmpeg.

## characters/ (F4 asset pass: PBR + clip trim + LOD0)
- `batch.py`: orchestrator for `assets/runtime/characters`. Imports a raw GLB (with baseColor, metallicRoughness and normal
  maps) or the current runtime GLB, keeps only the clips the game requests (40 for heroes, 18 for NPCs/bosses), scales
  textures to 512 px (heroes) or 384 px (NPCs), decimates the skinned mesh to LOD0 ≤ 21 600 triangles, duplicates it into a
  LOD1 (~50%) and LOD2 (~20%) mesh sharing the same skeleton/clips, exports JPEG textures and packs with
  `gltfpack -cc -kn -km -ke -af 30`; overwrites the runtime GLB and updates `manifest.json` (bytes, sha256, clips). All
  characters are validated and staged before any runtime file or the manifest is replaced. Raw sources are never modified.
- `optimize.py`: the Blender side (run by `batch.py`). `--inject=<raw.glb>` adds the raw PBR maps onto a runtime model that
  has newer clips than the raw file (Hero_m / Hero_f). The LOD level travels in the node's glTF extras (`lod: 0/1/2`) and
  gltfpack keeps it on the wrapper node; `--lod=0` exports a single mesh (Lira_ghost).
- `sources.json`: character name → raw source under `../game_assets` and mode (`raw` uses the raw mesh and maps,
  `inject` keeps the runtime mesh and adds the raw maps, `runtime` only trims clips).
- Run: `python3 tools/asset-work/characters/batch.py [--only=Name,...] [--dry-run] [--force]`; override paths with
  `GAME_ASSETS`, `BLENDER_PATH`, `GLTFPACK`. Already processed characters carry `F4 pass` in their manifest `source` and
  are skipped unless `--force` is given.
- State after the LOD pass (2026-12-16): 38 of 49 characters processed (33 with restored PBR maps, 37 with LOD0/LOD1/LOD2,
  5 bosses/ghost with trimmed clips only, Lira_ghost single mesh); characters folder 79 MB → 36 MB (−55%), manifest
  79.1 → 35.6 MB; Lira_ghost 5.66 MB → 0.53 MB. Static characters (statues, Zeph, BoneKing, the small static NPCs) are
  untouched. Runtime picks the LOD from on-screen height (bias in `QualityProfile.lodBias`).
