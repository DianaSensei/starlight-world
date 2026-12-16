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

> Cập nhật 2026-12-16: tier **Ultra đã bỏ** (còn Lite / Standard / High). Cột Ultra dưới đây là lịch sử.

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

## 7. Cập nhật sau F1–F6 (2026-12-16)

Đo lại sau khi gỡ DevTool plugin/tách asset tĩnh (F1), đổi look + camera 3D (F2/F3), tối ưu nhân vật/LOD (F4), sơn nền song song (F5)
và chỉnh tier High (F6). Cùng máy M1 Pro, bench dev/headless 1440×813 DPR 1 nếu không ghi khác.

### 7.1 Tĩnh

| Hạng mục | Baseline F0 | Hiện tại (F6) |
| --- | ---: | ---: |
| JS chính | 55,8 MB / 33,2 MB gzip | **4,15 MB / 1,09 MB gzip** (asset GLB tách tĩnh) |
| `apps/web/dist` | 135 MB, 314 file | **79 MB**, 191 GLB (72,2 MB) + worker nền 4,88 kB |
| `assets/runtime/characters` | 49 GLB, 79,1 MB | **49 GLB, 35,6 MB (−55%)**; 33 nhân vật có PBR (base/metalRough/normal), 37 có LOD0/1/2, clip 40 (hero)/18 (NPC), texture 512/384 px; `Lira_ghost` 5,66 → 0,53 MB |
| `assets/runtime/monsters` | 39 GLB, 12,5 MB | chưa đổi (12,5 MB) |
| GLB cảnh/prop/cây (`packages/runtime/src/{pack,nature,kay,figures,animals}`) | 148 GLB, 38,8 MB inline | **147 GLB, 36,6 MB tĩnh** (129 file đã meshopt + WebP, phần lớn có sẵn từ trước) |
| Nhân vật mẫu | 30k tam giác, 1 JPEG 160 KB, 72–84 clip | LOD0 21,6k / LOD1 10,8k / LOD2 4,3k, 3 map JPEG, 18–40 clip |

### 7.2 Build / tải (dev/headless)

| Chỉ số | F0 | F6 |
| --- | ---: | ---: |
| `worldMs` | ~100 ms | ~100 ms |
| `sceneMs` | 9,1–9,5 s | **5,55 s** (standard day), 6,04 s (high day) |
| `preloadMs` (bench chờ model thật + shader) | 4,2–4,8 s | 3,75–4,3 s |
| Chia `sceneMs` (standard day) | — | models 1,88 s · ground 1,85 s (trước 5,9 s) · props 0,83 s · scatter 0,29 s · warm-up 0,55 s |

`buildStages` có trong JSON của bench từ F5. Nền được sơn song song bằng worker pool (tối đa 8 worker); fallback main-thread nếu trình duyệt không có Worker.

### 7.3 Runtime (M1 Pro, 1440×813, DPR 1, WebGL2, dev)

| Tier / cảnh | fps | p50 ms | p95 ms | Draw call | Texture MB | Ghi chú |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Standard day | 80,5 | 12,3 | 14,2 | 789 | 498 | đạt p95 ≤ 16,7 |
| High day | 69,9 | 14,2 | 15,6 | 624 | 627 | đạt p95 ≤ 16,7; MSAA 4x + sunbeam đã chuyển sang Ultra |
| High night | 69,8 | 14,2 | 15,7 | 627 | 627 | đạt |
| High snow | 66,7 | 14,8 | 16,8 | 635 | 627 | sát ngưỡng |
| High rain | 59,2 | 11,7 | 33,8 | 644 | 627 | p95 vượt (đỉnh rải rác) |
| High wide | 57,9 | 16,5 | 34,0 | 1012 | 627 | p95 vượt; draw call > 1000 |
| High crowd | 47,3 | 19,8 | 36,2 | 871 | 627 | p95 vượt |
| High 3D day (`--camera=3d`) | 66,8 | 14,9 | 15,9 | 991 | 627 | đạt p95 ≤ 16,7 |

Lưu ý:
- Số giữa các lần chạy headless lệch nhau khoảng 10–30% (đo một lần, chưa lặp/median). Dùng p50/p95 và xu hướng, không so tuyệt đối từng fps.
- Standard rain/wide/crowd trước đây cũng có p95 vượt (rain 29 ms, crowd 23,7 ms); các đỉnh này là mục tiêu F6 tiếp theo.
- Ultra giữ MSAA 4x + sunbeam + 48 đèn clustered + ngân sách điểm ảnh 5M; profile cũ tương đương tốn ~27–34 ms/khung trên M1 Pro nên Ultra hướng tới GPU mạnh hơn (ngân sách p95 ≤ 16,7 ms trên máy mạnh hơn).
- Texture VRAM trong ngân sách đề xuất (Standard ≤ 512 MB, High ≤ 1 GB); JS ban đầu 1,09 MB gzip ≤ 1,5 MB; draw call standard day 789 ≤ 1000 nhưng wide ~1352 vượt ngân sách 1000.

### 7.4 Việc còn lại

- Profile p95 của rain/wide/crowd (High) và wide/crowd (Standard) — nghi do pass bóng/weather/fog hoặc CPU overlay; đo từng pass trước khi cắt.
- Streaming chunk đầy đủ: model cảnh hiện vẫn nạp song song toàn bộ upfront (~1,9 s) và mọi prop được dựng lúc vào làng (0,83 s); chưa có unload theo vùng.
- KTX2 cho texture nhân vật (hiện JPEG/WebP), 2K cho hero ở High/Ultra; xử lý 39 file quái + nhân vật tĩnh còn lại; bench lặp nhiều lần + đo bản production.

## 8. Giai đoạn đồ họa 1: ánh sáng (2026-12-16, M1 Pro, High, headless không vsync)

Đo bằng `npm run bench:render -- --tiers=high --scenes=day,night,rain,wide --secs=4`. Thêm `--extra=sun=2&amb=1&sunx=-0.368&suny=0.84&sunz=-0.395&shadow=0.5&bump=0` để dựng lại ánh sáng cũ (so A/B cùng khung hình).

| Cảnh | Trước (fps) | Sau (fps) |
| --- | ---: | ---: |
| day | 71,2 | 81,0 |
| night | 71,2 | 81,6 |
| rain | 54,6 (p95 48,5 ms) | 59,6 |
| wide | 52,2 | 55,6 |

- Standard day 90,9 fps, Lite day 96,3 fps.
- rain và wide vẫn dưới 60 fps. Mưa chậm do **lần chuyển sang mưa đầu tiên** (lần 2-3 chạy 70,5-71,5 fps, p95 16,4 ms); wide là chi phí thật (~1.300 draw call, 5,6 triệu tam giác).
- bench.ts có thêm tham số `?probe=box` (khối thử bóng) và báo trạng thái shadow (`shadow` trong JSON).

### Giai đoạn đồ họa 2: nước và địa hình (2026-12-16, mức High)

| Cảnh | Sau GĐ1 | Sau GĐ2 |
| --- | ---: | ---: |
| day | 81,0 | 82,0 |
| night | 81,6 | 81,9 |
| rain | 59,6 (có gai 35 ms mỗi 4 khung) | 76,4 |
| wide | 55,6 | 56,8 (ổn định 17,5 ms; vẫn > 16,7) |

- Gai khi mưa bắt đầu là do `SurfaceWeather` ghi lại `roughness` lên hàng trăm vật liệu mỗi khi độ ướt đổi 0,01: mỗi lần ghi buộc kiểm tra lại shader ở lần vẽ kế tiếp. Nay màu theo độ ướt ngay (chỉ là uniform), còn độ nhám đổi theo bậc 0,25, mỗi khung một vật liệu.
- wide: chi phí ổn định của pass chính (~1.300 draw call, 5,6 triệu tam giác); thu hẹp vùng đổ bóng, tắt wear/lọc bóng không giúp. Cần gộp draw call (instancing) hoặc LOD xa.
- bench.ts có thêm `slow` (các khung > 30 ms) trong JSON để phân biệt gai và chi phí đều.
