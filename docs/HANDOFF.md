# Bàn giao (cập nhật 2026-12-16 sau đợt nâng cấp đồ hoạ)

## Trạng thái
- `starlight-world`: tất cả thay đổi đợt nâng cấp đồ hoạ đã ở `main` (F0–F6, xem bảng trạng thái trong
  `docs/game/GRAPHICS_ARCHITECTURE.md`): bỏ DevTool plugin, tách GLB tĩnh khỏi JS, 4 tier chất lượng
  (`Lite/Standard/High/Ultra`), look semi-realistic đợt đầu, camera 2.5D + 3D tự do, nhân vật PBR + LOD0/1/2,
  sơn nền song song, tier High đạt 60 fps ngày/đêm trên M1 Pro. 699 test world đều qua.
- `starlight-game-server`: không thay đổi trong đợt này (vẫn trỏ submodule world; cần cập nhật submodule nếu muốn
  theo bản world mới).
- Nhánh `wip/fx-lab-shockwave` vẫn để riêng, chưa nối vào game, chưa review (trang thử FX + sóng xung kích).

## Chạy local
- Web dev: `npx vite --config apps/web/vite.config.ts` (hoặc `npm run dev` nếu script còn).
- Web build/preview: `npx vite build --config apps/web/vite.config.ts` rồi
  `npx vite preview --config apps/web/vite.config.ts --port 5198`.
- Server online: trong `starlight-game-server`, `npm run host` (ws cổng 8788); cập nhật submodule trước.
- Kiểm tra: `npx tsc --noEmit -p tsconfig.json`, `npx vitest run` (699 test), `npm run build:web`.
- Bench đồ hoạ: `npm run bench:render -- --tiers=standard,high --scenes=day,night,rain,snow,wide,crowd --secs=4`
  (thêm `--camera=3d` cho camera 3D, `--shots=/tmp/shots` để chụp ảnh sạch, `--out` để lưu JSON). Số đo mới nhất ở
  `docs/game/PERF_BASELINE.md` §7.

## Camera & điều khiển mới
- Mặc định 2.5D isometric; đổi sang 3D ở Esc → Cài đặt → Camera (lưu localStorage, tải lại trang) hoặc `?camera=3d`.
- 3D: chuột phải + kéo để xoay/nghiêng, cuộn chuột zoom, Shift+Q/E xoay 90°; picking/nhãn/telegraph dùng chung `ViewProjection`.

## Asset pipeline
- `tools/asset-work/README.md` (mục `characters/`): `batch.py` + `optimize.py` + `sources.json` chạy Blender + gltfpack
  để khôi phục PBR, cắt clip, tạo LOD0/1/2, nén texture và cập nhật manifest; kiểm tra trước khi ghi file.
- Nguồn thô nằm ở `game_assets/` (không backup, chỉ đọc, không sửa/xoá nếu chưa được duyệt). Tripo/AssetFurnace tốn credit
  phải xin duyệt trước.
- Tài liệu đồ hoạ: `docs/game/GRAPHICS_ARCHITECTURE.md` (kiến trúc + trạng thái F0–F6), `docs/game/ART_RULES.md`
  (luật art semi-realistic hiện tại; bản pixel-art cũ ở `docs/game/archive/`), `docs/game/PERF_BASELINE.md` (baseline F0 +
  cập nhật F6).

## Việc còn treo (đề xuất, chưa được đồng ý)
- Tối ưu p95 rain/wide/crowd (High) và wide/crowd (Standard); giảm draw call wide; đo bản production + bench lặp median.
- F5 nốt: streaming chunk đầy đủ (nạp/giải phóng theo vùng), lazy-load model cảnh, giảm preload 3,7–4,3 s.
- F4/F6 nốt: KTX2 cho texture nhân vật, 2K hero ở Ultra, nhóm 39 file quái + nhân vật tĩnh chưa đụng tới.
- VFX lab `shockwave` chưa nối; các việc cũ về kinh tế/audit cốt truyện/choáng quái vẫn như bàn giao 2026-12-14.
