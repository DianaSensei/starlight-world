# Baseline hiệu năng và kích thước (F0)

Ghi ngày **2026-12-16** (giờ máy: 00:36). Đây là số đo *trước* khi làm F1+ (chưa gỡ plugin, chưa tách bundle, chưa tối ưu asset, chưa đổi camera/hậu kỳ).
Dùng để so sánh sau từng giai đoạn; cập nhật bằng số mới khi hoàn thành mỗi mốc.

## 1. Cách đo

**Runtime (render):**
```bash
npm run bench:render -- --tiers=standard,high --scenes=day,night,rain,snow,wide,crowd --secs=4 \
  --out=/tmp/starlight-bench.json --shots=/tmp/starlight-bench-shots
```
- Trang `apps/web/bench.html` dựng làng thật bằng `Scene3D` (10 nhân vật thật + 8 quái + các cảnh thêm), chạy Vite dev, Chrome headless qua CDP (không cần cài Playwright).
- Máy: **MacBook Apple M1 Pro**; Chrome 159 headless, `ANGLE Metal Renderer: Apple M1 Pro`; viewport 1440×813 CSS, DPR 1, WebGL2; cửa sổ 1440×900.
- Headless không có vsync: runner bật `--disable-frame-rate-limit --disable-gpu-vsync`. Vì vậy **fps là mức trần (không bị chặn 60)**; thước đo chính để so là `frameMsP50/P95` và `cpuMs`: muốn đạt 60 fps thì p95 ≤ 16,7 ms.
- Mỗi tier là một lần tải trang riêng; trước khi đo có **preload** chờ toàn bộ model nhân vật/quái thật tải xong, rồi warm-up 2 s; mỗi cảnh đo 4 s sau warm-up.
- Cảnh: `day` (làng trưa), `night` (đêm, đèn lồng), `rain` (mưa ướt), `snow` (đông/tuyết), `wide` (zoom 0,55× xem xa), `crowd` (thêm 40 nhân vật).
- `textureMB` là ước lượng từ `engine.getLoadedTexturesCache()` (w×h×4×1,34), `heapMB` là `performance.memory` của Chrome.

**Tĩnh (bundle/asset):** `npm run build:web` (Vite 6.4.6), đo trực tiếp `apps/web/dist` và các GLB trong `assets/runtime` + `packages/runtime/src`.

## 2. Số đo tĩnh

| Hạng mục | Hiện tại |
| --- | --- |
| Bundle JS chính (`apps/web/dist/assets/index-*.js`) | **55,8 MB** (gzip **33,2 MB**) |
| Tổng `apps/web/dist` | **135 MB**, 314 file, 48 GLB (77 MB) |
| GLB nhúng inline trong JS | **148 GLB** (160 import `?inline`), 38,8 MB nhị phân → ~51,7 MB base64 |
| `assets/runtime/characters` | **49 GLB, 79,1 MB** (mỗi file ~2,1 MB; riêng `Lira_ghost` 5,7 MB) |
| `assets/runtime/monsters` | 39 GLB, 12,5 MB |
| Nhân vật mẫu (`Lira.glb`, `Hero_m.glb`, `BogMatron.glb`) | 30.000 tam giác, 1 material, 1 texture JPEG ~160 KB, **72 clip animation** mỗi file |
| `Lira_ghost.glb` | 5,7 MB, 11 material, 17.340 tam giác, 84 clip, không ảnh |
| Build plugin (tài liệu cũ, chưa đo lại) | một file ~30 MB (14 MB gzip); sẽ bỏ |

## 3. Runtime baseline (M1 Pro, 1440×813, DPR 1, WebGL2, dev server)

**Build/preload:** `worldMs` ~100 ms; `sceneMs` **9,1–9,5 s**; `preloadMs` **4,2–4,8 s**; tổng ~13–14 s (dev/headless; tài liệu 10/12 từng đo dựng làng 4,3–5,5 s trên Chrome thường — cần đo lại bản build ở F1/F5).

### Standard (`?gfx=standard`, extras = bloom + SSAO)

| Cảnh | fps | frame p50 | p95 | CPU avg/p95 | Draw call | Active mesh | Tam giác | Texture MB | Heap MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| day | 83,3 | 11,9 | 13,2 | 11,8 / 13,1 | 567 | 617 | 3,18 M | 529,1 | 1188 |
| night | 83,8 | 12,0 | 13,4 | 11,8 / 13,2 | 571 | 620 | 3,18 M | 529,1 | 1193 |
| rain | 71,2 | 10,5 | 29,2 | 13,8 / 28,4 | 587 | 637 | 3,26 M | 529,1 | 1196 |
| snow | 83,2 | 11,8 | 13,3 | 11,8 / 13,1 | 578 | 628 | 3,30 M | 529,1 | 1187 |
| wide | 63,5 | 15,1 | 16,0 | 15,6 / 15,7 | 955 | 1261 | 5,14 M | 529,1 | 1210 |
| crowd | 52,0 | 19,0 | 23,7 | 19,0 / 20,8 | 650 | 775 | 5,85 M | 529,1 | 1284 |

### High (`?gfx=high`: MSAA 4x, shadow 4096, 32 đèn clustered, sunbeam, IBL, wear, sharpen)

| Cảnh | fps | frame p50 | p95 | CPU avg/p95 | Draw call | Active mesh | Tam giác | Texture MB | Heap MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| day | 36,9 | 26,6 | 32,6 | 26,9 / 30,1 | 863 | 617 | 5,28 M | 671,3 | 1203 |
| night | 35,2 | 28,5 | 32,9 | 28,1 / 31,1 | 867 | 620 | 5,28 M | 671,3 | 1202 |
| rain | 33,0 | 24,5 | 55,0 | 29,8 / 48,5 | 883 | 637 | 5,36 M | 671,3 | 1202 |
| snow | 34,9 | 28,6 | 36,0 | 28,4 / 30,9 | 874 | 628 | 5,40 M | 671,3 | 1200 |
| wide | 35,0 | 26,4 | 35,9 | 28,3 / 34,0 | 1583 | 1261 | 9,10 M | 671,3 | 1195 |
| crowd | 26,5 | 37,9 | 55,0 | 37,2 / 43,9 | 994 | 775 | 8,68 M | 671,4 | 1270 |

Ảnh baseline: `--shots` sinh ra `standard-day.png`, `high-day.png`, `standard-night.png`, `high-night.png` (không commit vào repo; chạy lại lệnh trên khi cần so trước–sau).

## 4. Nhận xét chính

1. **High hiện chưa đạt 60 fps** ngay trên M1 Pro ở 1440×813 DPR 1: ~35 fps (26,5 fps khi đông), p95 32–55 ms. High đang tốn gấp ~2,2–2,5× thời gian khung so với Standard (26–38 ms so với 12–19 ms). Cần profile từng thành phần (MSAA, bóng 4096, clustered lights, sunbeam, SSAO, bloom, wear, sharpen) để cắt đúng chỗ, đồng thời chốt lại nội dung từng tier.
2. **Standard ổn ở cảnh thường** (~83 fps, p95 13 ms) nhưng bắt đầu chật ở cảnh rộng/đông: wide 63 fps (955 draw call, 5,14 M tam giác), crowd 52 fps (p95 23,7 ms). Rain làm p95 tăng 29 ms.
3. **Tam giác High cao hơn Standard** (5,28 M so với 3,18 M) dù cùng 617 active mesh — cần làm rõ khi profile (nghi do pass phụ/SSAO prepass hoặc cách đếm `getActiveIndices`); chưa dùng số này để kết luận vội.
4. **Bộ nhớ texture** ước tính 529 MB (Standard) / 671 MB (High), heap ~1,2 GB; tiến sát/vượt ngân sách đề xuất nếu thêm chi tiết. Cần KTX2, giảm kích thước texture, LOD và giải phóng theo vùng.
5. **Tải/khởi động là nút thắt lớn nhất cho trải nghiệm web**: JS 55,8 MB (gzip 33,2 MB) do 148 GLB inline; nhân vật 79 MB với 72–84 clip và 30k tam giác mỗi file; dựng thế giới 9 s + preload 4,5 s (dev).
6. High tier hiện chưa có FPS đo trên GPU tích hợp/máy yếu; mọi ngân sách dưới đây chỉ là đề xuất để chốt sau khi tối ưu.

## 5. Ngân sách đề xuất (chốt sau F2/F5, dùng làm đích tạm)

| Chỉ số | Lite | Standard | High | Ultra |
| --- | ---: | ---: | ---: | ---: |
| p95 frame time (khung 60 fps = 16,7 ms) | ≤ 33 ms (30 fps) | ≤ 16,7 ms | ≤ 16,7 ms (M1 Pro; cần tối ưu từ 33 ms) | ≤ 16,7 ms trên máy mạnh hơn |
| Draw call | ≤ 500 | ≤ 1.000 | ≤ 1.500 | ≤ 2.500 |
| Texture VRAM (ước tính) | ≤ 256 MB | ≤ 512 MB | ≤ 1 GB | ≤ 1,5 GB |
| JS ban đầu (sau F1) | — | ≤ 1,5 MB gzip (mục tiêu) | ≤ 1,5 MB gzip | ≤ 1,5 MB gzip |
| Nhân vật | LOD2/nhẹ | LOD0/1 | LOD0 + texture 2K | LOD0 + texture 2K |

Ghi chú: ngân sách JS/asset và thời gian vào chơi sẽ chốt cứng sau F1 (khi bỏ DevTool plugin/tách asset tĩnh) và F4–F5 (khi tối ưu asset/streaming).

## 6. việc tiếp theo

- F1: `ViewProjection` + test vàng; gỡ DevTool plugin + web phát asset tĩnh (JS giảm mạnh); `QualityProfile`; gỡ 2D/Pixel.
- Profile High tier để biết chi phí từng hiệu ứng trước khi đổi look semi-realistic (F2).
- Dùng `npm run bench:render` sau mỗi PR đồ họa để điền lại bảng trên.
