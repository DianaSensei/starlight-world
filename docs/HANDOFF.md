# Bàn giao (cập nhật 2026-12-16)

Bản cũ 2026-12-10 nằm ở `docs/game/archive/HANDOFF_2026-12-10.md` (còn mục Tripo, giấy phép, trực tuyến). Đọc thêm `CONVENTIONS.md`, `docs/game/ART_RULES.md`, `docs/game/GRAPHICS_ARCHITECTURE.md`, `docs/game/COMBAT.md`.

## Trạng thái
- `starlight-world`: toàn bộ đợt nâng cấp đồ hoạ ở `main` (F0–F6, bảng trạng thái trong `GRAPHICS_ARCHITECTURE.md`): bỏ DevTool plugin, tách GLB tĩnh khỏi JS, 4 tier chất lượng (`Lite/Standard/High/Ultra`), look semi-realistic đợt đầu, camera 2.5D + 3D tự do, nhân vật PBR + LOD0/1/2. Sau đó: làm lại chiến đấu (`docs/game/COMBAT.md`), sửa luật tầm với của server, ô đặc do trang trí, Luống đất. 722 test qua.
- `starlight-game-server`: submodule `vendor/starlight-world` ghim theo `main` của world (đã bump tới #352 qua server #68). Sau mỗi PR world nên bump lại, typecheck + test, rồi restart host.
- Nhánh `wip/fx-lab-shockwave`: trang thử FX + sóng xung kích, chưa nối vào game, chưa review.

## Chạy local
- Web dev: `npx vite --config apps/web/vite.config.ts`.
- Web build/preview: `npx vite build --config apps/web/vite.config.ts` rồi `npx vite preview --config apps/web/vite.config.ts --port 5198 --strictPort`. Build lại khi đang mở game làm hỏng chunk lazy: tải lại bằng Cmd+Shift+R.
- Server online: trong `starlight-game-server`, `npm run host` (ws://127.0.0.1:8788/ws). LAN: `HOST=0.0.0.0 ALLOWED_ORIGINS=...`.
- Kiểm tra: `npx tsc --noEmit -p tsconfig.json`, `npx vitest run`, `npx vite build --config apps/web/vite.config.ts`. Không dùng `pnpm`.
- Bench đồ hoạ: `npm run bench:render -- --tiers=standard,high --scenes=day,night,rain,snow,wide,crowd --secs=4` (`--camera=3d`, `--shots=<thư mục>`, `--out`). Số đo ở `docs/game/PERF_BASELINE.md` §7.

## Camera và điều khiển
- Mặc định 2.5D isometric; 3D ở Esc → Cài đặt → Camera hoặc `?camera=3d`. 3D: chuột phải kéo xoay/nghiêng, cuộn zoom, Shift+Q/E xoay 90°.
- Chiến đấu: nhấn một quái để khoá mục tiêu (`LOCK_RANGE = 10`), phím 1 là kỹ năng của vũ khí đang cầm. Chi tiết ở `COMBAT.md`.

## Asset pipeline
- Blender trước (`tools/asset-work/README.md`, `characters/batch.py` + `optimize.py` + `sources.json`: khôi phục PBR, cắt clip, LOD0/1/2, nén texture, cập nhật manifest).
- Nguồn thô ở `game_assets/` (~13 GB, không phải git, không backup): không sửa/xoá nếu chưa được duyệt. Tripo/AssetFurnace/Draw Things chỉ chạy khi người dùng đồng ý (tốn credit hoặc máy).
- Phong cách là semi-realistic PBR (Khronos PBR Neutral, không viền mực). Các hướng "vẽ tay", "Dofus", "phẳng mờ" trước 2026-12-16 đã bị thay.

## Việc còn treo (đề xuất, chưa được đồng ý)
Gameplay (từ bàn giao 2026-12-14/15):
- 7 kỹ năng vũ khí hiện gần như miễn phí: cho chúng tốn thể lực/hồi chiêu trở lại.
- Quái bị "Choáng!" quá nhiều: giảm stagger.
- Sửa các điểm của audit cốt truyện; các pha còn lại của audit tương tác.
- Màu biến thể quái, dơi sáng hơn; cân lại kinh tế.
- Bỏ mua nhanh bằng nhấp đúp; nối FX `shockwave` (nhánh `wip/fx-lab-shockwave`).
- Client chưa áp dụng `correct` của server cho vị trí, nên vị trí có thể lệch. Nếu bán/giao đồ vẫn báo "Đứng gần hơn", xem đây trước.

Đồ hoạ:
- p95 rain/wide/crowd (High) và wide/crowd (Standard); giảm draw call cảnh rộng; đo bản production và bench lặp lấy median.
- F5: streaming chunk đầy đủ, lazy-load model cảnh, giảm preload 3,7–4,3 s. F4/F6: KTX2, 2K hero ở Ultra, 39 file quái + nhân vật tĩnh chưa đụng.

Truyện và trực tuyến: Mùa 5 chương 5.4, bão cát, thuê lạc đà (`STORY_STATUS.md`); tài khoản/xác thực, kiểm kết quả chiến đấu phía server (M4), Global (`docs/online/`). Giấy phép Mixamo vẫn là vùng xám (`assets/LICENSES.md`).

## Chưa kiểm trong game thật
Giao bảng nhiệm vụ từ xa, các ô vừa mở đi được, đặt/trồng/phá Luống đất, đồng bộ vị trí với server. Test đơn vị và CI đều qua, nhưng chưa ai chơi thử.
