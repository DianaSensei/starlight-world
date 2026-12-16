# Kiến trúc đồ họa Starlight World

**Trạng thái:** đã duyệt và đã làm F0–F6 (đợt đầu; bảng trạng thái ở mục "Trạng thái thực hiện" bên dưới). Mục 1 là quyết định chốt 2026-12-16.
**Mục đích:** cố định hướng, kiến trúc, quy tắc nền tảng, ngân sách và cách đánh giá trước khi đi vào chi tiết.
Chi tiết triển khai và hướng đi sâu sẽ quyết định theo từng tình huống, trong khuôn khổ tài liệu này.

## 1. Quyết định đã chốt (2026-12-16)

1. **Phong cách:** semi-realistic — ánh sáng, vật liệu, chi tiết tự nhiên có nền tảng PBR; không còn hướng Dofus "viền mực, bão hoà mạnh" làm mặc định.
2. **Camera:** mặc định **2.5D isometric** (giữ nguyên cảm giác và toán học hiện tại); hỗ trợ thêm **chế độ camera 3D** (góc nhìn phối cảnh, xoay/nghiêng/zoom), người chơi chuyển được.
3. **Nền tảng:** chỉ trình duyệt desktop. Không hỗ trợ mobile. **Bỏ DevTool plugin** (`apps/devtool-plugin` và các ràng buộc chỉ tồn tại vì plugin).
4. **Ưu tiên:** chất lượng hình ảnh (ánh sáng, vật liệu, hậu kỳ, chi tiết) là ưu tiên hàng đầu, nhưng phải giữ hiệu năng tốt trên trình duyệt desktop.
5. **Asset:** ưu tiên **Blender** để dựng, sửa và tối ưu trước. **Tripo chỉ là fallback**, mỗi lần dùng phải được duyệt thủ công và ghi chi phí.
6. **Cách làm:** từng PR nhỏ, có test/CI và đo hiệu năng; không big-bang rewrite.
7. **Không giữ 2D:** bỏ hoàn toàn chế độ Pixel và đường render/pixel-art 2D (chân dung pixel sẽ thay bằng chân dung 3D). Lớp phủ thông tin (tên, thanh máu, chữ nổi, telegraph) không phải chế độ render 2D: nó là UI overlay mỏng trên nền 3D, toạ độ đi qua `ViewProjection`, có thể chuyển dần sang HTML/đối tượng 3D.
8. **Bỏ hẳn phong cách Dofus**, không giữ làm tuỳ chọn.
9. **Tone mapping & grade:** Khronos PBR Neutral + grade tự nhiên (chi tiết §5); các con số ban đầu sẽ tinh chỉnh bằng ảnh thực tế ở F2.

Ngoài phạm vi giai đoạn này: mobile, thay đổi luật chơi/cốt truyện, WebGPU bắt buộc, kinh tế online.

## 2. Nguyên tắc nền tảng (core rules)

1. **Ranh giới gói giữ nguyên** (`CONVENTIONS.md`): `sim`/`content` thuần luật và dữ liệu; `render-babylon` chỉ biết Babylon; `runtime` điều phối; `ui` là HUD React; `apps/web` là vỏ web. Mọi thứ mới về đồ họa nằm ở `render-babylon`/`runtime`, không kéo luật game vào renderer.
2. **Một nguồn sự thật cho camera/projection.** Render, picking và lớp 2D overlay (tên, thanh máu, chữ nổi, telegraph) phải dùng chung một `ViewProjection`. Không nhân bản công thức chiếu ở nhiều nơi.
3. **Luật chơi ở toạ độ ô (tile), trình bày ở không gian màn hình.** `sim` không biết camera; mọi phụ thuộc góc nhìn đi qua `ViewProjection`.
4. **Chất lượng là dữ liệu, không rải rác.** Mọi tham số đồ họa (bóng, hậu kỳ, LOD, texture, ánh sáng) đọc từ một `QualityProfile` theo tier; cờ `?gfx=high` chỉ còn là công cụ dev.
5. **Asset có hợp đồng rõ ràng:** manifest + kích thước/tri/material/texture/LOD/clip budget; QA bằng Blender + test; không đưa asset chưa qua QA vào `assets/runtime`.
6. **Đo trước, sửa sau.** Mỗi thay đổi hình ảnh/hiệu năng phải kèm số đo trước–sau và ảnh so sánh; không chấp nhận vượt ngân sách mà không có lý do và phương án bù.
7. **Đổi dần có cờ và đường lùi.** Mỗi thay đổi lớn có feature flag/query param để so sánh; xong, xác nhận rồi mới xoá đường cũ (không để code chết).
8. **Shader tuỳ biến viết cả GLSL và WGSL** khi WebGPU còn được hỗ trợ thử nghiệm; vòng lặp khung hình không cấp phát object mới.
9. **Không phụ thuộc CDN**; asset tĩnh cùng bản build, có hash và cache lâu dài.

## 3. Kiến trúc tổng thể

```
apps/web  ── vỏ web: entry, tải asset tĩnh, cài đặt người chơi, benchmark
   │
packages/ui  ── HUD React (không biết 3D; nhận dữ liệu đã chiếu sẵn khi cần)
   │
packages/runtime  ── vòng chơi, Scene3D, Renderer overlay, nhân vật/quái/thời tiết
   │   ├─ ViewProjection (mới)      ← camera 2.5D hoặc 3D chiếu toạ độ
   │   ├─ WorldChunks / loader (mới) ← nạp theo vùng, LOD, shadow caster theo chunk
   │   ├─ QualityProfile (mới)      ← cấu hình tier dùng chung
   │   └─ overlay 2D (tên, máu, FX) dùng ViewProjection
   │
packages/render-babylon  ── engine, stage, camera rig, vật liệu, ánh sáng, hậu kỳ, VFX
   │   ├─ camera/ (mới): IsoCamera, PerspectiveCamera + đổi chế độ
   │   ├─ post/, skyLight/, shafts/, fx/ (mở rộng theo tier)
   │   └─ materials/ (mới): hợp đồng vật liệu PBR dùng chung
   │
packages/sim, content  ── luật và dữ liệu thuần, KHÔNG đổi vì đồ họa
packages/platform  ── lưu trữ/IO trình duyệt (bỏ nhánh DevTool)
```

**Luồng một khung hình (mục tiêu):**
cập nhật camera → chọn chunk/LOD/tài nguyên cần vẽ → cập nhật overlay qua `ViewProjection` → render (shadow → IBL/đèn → opaque → trong suốt → SSAO → sunbeam/fog → tonemap → grade → AA) → overlay 2D vẽ đè.

**Bỏ DevTool plugin kéo theo:**
- Không còn ràng buộc một file `bundle.mjs`: GLB/texture không cần base64 inline; được phát thành file tĩnh có hash, nạp song song, cache.
- Gỡ `apps/devtool-plugin`, `packages/platform/src/devtool.tsx`, `tools/build/makePluginConfig.mjs`, phần alias/plugin build liên quan.
- `packages/platform` vẫn giữ vai trò ghép lưu trữ trình duyệt, có thể rút gọn sau.

## 4. Hệ camera và projection (nền tảng cho 2.5D + 3D)

Hiện trạng cần xử lý: `packages/sim/src/world/iso.ts` giữ trạng thái toàn cục (góc xoay, zoom, pivot, elevation) và được `renderer.ts`, `combatFx.ts`, `npcMotion.ts`, `sprites.ts`... import trực tiếp; `Scene3D` chuyển pose sang `isoPose`/`isoFrustum`. Cách này chạy tốt cho 2.5D nhưng không còn đúng khi có camera phối cảnh, và dễ phát sinh trạng thái ẩn giữa các hệ.

**Thiết kế:**
- Tạo `ViewProjection` (hợp đồng thuần, không phụ thuộc Babylon):
  - `projectGround(x, y, h=0)` → điểm CSS px; `unprojectGround(sx, sy)` → toạ độ ô (giải theo địa hình).
  - `screenDelta(dx, dy)`, `sideOf(dx, dy)`, `depthOf(x, y, h)` — hướng/độ sâu trên màn hình cho thứ tự vẽ, quay nhân vật, mũi tên.
  - `scaleAt(x, y, h)` — đổi đơn vị pixel (nhãn, thanh máu, telegrap) theo khoảng cách/góc nhìn.
  - `ray(sx, sy)` — tia từ camera cho picking (dùng ở `GameCanvas`).
- Hai bản cài đặt:
  - `IsoProjection`: bọc đúng công thức hiện có; **kết quả pixel phải giống hệt bản cũ** (test vàng: tile→screen, screen→tile, các góc xoay, zoom, đồi cao).
  - `PerspectiveProjection`: sinh từ ma trận camera Babylon mỗi khung hình; unproject bằng giao tia với mặt đất/terrain.
- `Scene3D` (hoặc camera rig) cập nhật projection mỗi khung hình; `renderer`/`combatFx` nhận projection qua tham số/context thay vì gọi global `iso.ts`.
- Không còn fallback render 2D: mọi hiển thị thế giới đi qua Babylon. Lớp overlay hiện có (`renderer.ts`) chỉ vẽ thông tin/hiệu ứng phủ và cũng phải dùng `ViewProjection`.
- `sim/world/iso.ts`: giữ hằng số và công thức nền cho 2D; trạng thái toàn cục được giảm dần, không thêm phụ thuộc mới vào nó từ lớp trình bày.

**Hai chế độ camera:**
- `cameraMode: '2.5d' | '3d'`, mặc định `'2.5d'`, lưu theo người chơi. Đổi qua cài đặt; debug bằng `?camera=3d`.
- 2.5D: giữ nguyên camera trực giao 30°/45°, xoay 90° (Shift+Q/E), zoom; mọi thứ như hiện nay.
- 3D: camera phối cảnh quỹ đạo quanh mục tiêu (đi theo người chơi): yaw tự do 360°, pitch giới hạn ~25°–70°, khoảng cách/FOV giới hạn; nội suy mượt; có thể thêm va chạm camera sau.
- Ảnh hưởng kiến trúc khi bật 3D (phải xử lý trong cùng hệ, không vá riêng lẻ):
  - **Picking/overlay:** dùng `ViewProjection` như trên; HUD cố định không đổi.
  - **Bầu trời/chân trời/sương mù:** 2.5D gần như không thấy đường chân trời; 3D cần sky dome/horizon, fog theo khoảng cách, nền xa (dãy núi/mây) có ngân sách.
  - **Culling/fade:** `CULL` và logic prop che nhân vật (`DUCK_ALONG/ACROSS`, fade) đang giả định hướng camera isometric. 3D cần culling theo frustum + khoảng cách, fade dựa trên tia từ camera tới nhân vật (hoặc giữ đơn giản có kiểm chứng).
  - **LOD:** ngưỡng LOD theo kích thước màn hình, không theo khoảng cách cố định.
  - **Bóng đổ:** vùng bóng phải theo frustum camera và xa hơn khi camera 3D nhìn xa (cascade hoặc nhiều mức).
- Tiêu chí xong: 2.5D không đổi một pixel; 3D chơi được cùng luật, picking/nhãn/telegraph khớp; có test cho projection và chuyển đổi chế độ.

## 5. Pipeline render, ánh sáng và vật liệu (semi-realistic)

**Tone mapping và grade (chốt phương án, tinh chỉnh số bằng ảnh ở F2):**
- Tone mapping: **Khronos PBR Neutral** (`TONEMAPPING_KHR_PBR_NEUTRAL`) — giữ đúng màu vật liệu, không bệt vùng tối, hợp PBR semi-realistic. Exposure khởi điểm 0.96.
- Grade tự nhiên: saturation 1.00, contrast 1.02, split-tone ấm/lạnh nhẹ (warm 0.02), vignette 0.05 (rất nhẹ), sharpen chỉ ở tier High/Ultra (0.25). **Bỏ hoàn toàn viền mực Sobel.** Bloom tiết chế để không tạo viền sáng giả.
- Mood theo mùa chỉ dịch chuyển nhẹ, tự nhiên; khởi điểm (saturation, contrast, warm, vignette, hue): xuân `[1.00, 1.02, 0.01, 0.05, 0]`, hạ `[1.02, 1.03, 0.03, 0.05, 0.03]`, thu `[1.02, 1.03, 0.08, 0.06, 0.40]`, đông `[0.96, 1.02, -0.06, 0.05, -0.04]`.
- Chuỗi hậu kỳ theo tier: tonemap → grade → bloom → SSAO/contact shading → sunbeam/atmosphere (tier cao) → AA (MSAA hoặc FXAA).

**Ánh sáng:**
- Mặt trời (directional) + bầu trời IBL theo giờ/thời tiết (đã có nền tảng `skyLight.ts`), bù sáng nhẹ.
- Bóng đổ: giữ PCF/PCSS chất lượng theo tier; bản đồ bóng lớn hơn hoặc cascade cho 3D; danh sách vật đổ bóng theo chunk/khoảng cách; giữ prune vật quá nhỏ.
- Đèn điểm: clustered cho tier cao; giới hạn số đèn theo tier, tránh biên dịch lại shader khi đổi số đèn.
- Bổ sung khi cần: contact shadow/SSAO tinh chỉnh, fog/aerial perspective, sky dome cho 3D, ánh sáng cửa sổ/lò rèn nhấp nháy tiết chế.

**Vật liệu:**
- Hợp đồng PBR metallic-roughness chuẩn: albedo, normal, roughness/metallic/AO (đóng gói ORM), emissive, alpha; màu sắc lấy theo tham chiếu tự nhiên, tránh bão hoà quá mức.
- Dùng chung material theo nhóm (catalog); không tạo material riêng cho từng prop; giới hạn số material/asset.
- Vật liệu thủ tục/palette hiện có được giữ cho prop phụ, nhưng asset chính (nhân vật, nhà, cây, đá, đất) chuyển dần sang texture set.
- Shader tuỳ biến (nước, cây, wear, thời tiết) là `MaterialPlugin` hoặc shader riêng có kiểm soát, viết GLSL + WGSL, có test phần thuần.

**VFX:**
- Lớp hiệu ứng dùng chung trong `render-babylon/fx` + `runtime/skillFx`: particle/quad/shader, có pool, ngân sách hạt/draw call theo tier, không cấp phát trong vòng lặp. FX lab shockwave đang dở là khởi điểm (sẽ chốt giữ/bỏ trước khi làm PR).

## 6. Pipeline asset (Blender-first)

**Nguyên tắc:** mọi asset runtime đi theo một đường ống lặp lại được:
`game_assets/` (nguồn thô, ngoài git) → Blender 5.3 headless + script trong `tools/asset-work`/`blender-agent-skills` → GLB/texture đã tối ưu → `assets/runtime/` (Git LFS) + `manifest.json` (bytes, sha256) → test hợp đồng → runtime.

**Ngân sách đề xuất (chốt lại sau khi đo baseline):**

| Loại | Tam giác | Material | Texture | Ghi chú |
| --- | --- | --- | --- | --- |
| Nhân vật chính | LOD0 15–25k, LOD1 ~50%, LOD2 ~20% | ≤ 2 | Bộ PBR: albedo + normal + ORM; 2K cho hero, 1K cho còn lại; KTX2 | LOD theo chiều cao màn hình; bỏ clip không dùng hoặc dùng chung thư viện clip/rig |
| NPC/thường dân | 10–15k + LOD | 1–2 | 1K, KTX2 | Dùng chung rig/clip với nhân vật khi có thể |
| Quái/boss | 8–25k + LOD | 1–2 | 1–2K | Tỉ lệ theo tầm quan trọng |
| Prop/nhà | 0.5–5k | 1 (atlas/chung) | 512–1K | Gộp mesh tĩnh theo chunk khi có thể |
| Cây/bụi/cỏ | 0.5–3k + billboard/impostor | 1 | 512–1K, alpha test | Instancing theo lô, LOD xa |
| Đất/nước | — | — | Tile 512–1K, splat/atlas | Tránh texture 3072×6912 đơn khối |

**Quy tắc asset:**
- Mọi nhân vật/nhóm asset lớn phải có LOD chain, texture đúng chuẩn, clip animation cần thiết (không nhân bản 72–84 clip trong từng file như hiện nay — 49 nhân vật nặng 79 MB, mỗi người ~2,1 MB, 30k tam giác).
- Gộp material (ví dụ `Lira_ghost.glb` hiện 11 material / 5,7 MB).
- QA bắt buộc trước khi vào `assets/runtime`: `blender-asset-qa` (z-fighting, normals, UV, scale), kiểm ngân sách tam giác/material/texture, cập nhật manifest + test đối chiếu sha256, ảnh review nhiều góc.
- Tripo: chỉ dùng khi không thể dựng/sửa bằng Blender; phải được duyệt thủ công, ghi chi phí, và luôn qua bước làm sạch/tối ưu bằng Blender trước khi vào game.
- Không đưa file nguồn lớn vào git; không commit secret/license chưa rõ.

## 7. Thế giới, streaming và LOD

Hiện trạng: cả thế giới dựng một lần (đo 10/12: 4,3–5,5 s), 148 GLB cảnh/prop/cây được inline (38,8 MB nhị phân → bundle JS 56 MB / 33,2 MB gzip), 49 nhân vật tải khi cần (79 MB). Camera 3D nhìn xa hơn sẽ càng cần streaming/culling.

**Thiết kế:**
- Chia thế giới thành **chunk** theo lưới (ví dụ 16×16 hoặc 24×24 ô, chốt theo đo): mỗi chunk quản lý prop, instance, cây, cỏ/hoa, đèn, vật đổ bóng, hiệu ứng nền; trạng thái `unloaded → loading → ready → evicted`.
- **AssetManager** dùng manifest: tải theo ưu tiên (khu vực quanh camera trước, vùng kế cận sau), giới hạn tải đồng thời, cache dùng chung, sự kiện tiến độ cho màn hình tải; lỗi asset có fallback khối/tạm và không làm hỏng cả game.
- Web build: phát asset tĩnh có hash + cache vĩnh viễn; **không inline GLB vào JS** (đã bỏ ràng buộc plugin); JS tách chunk cho phần không cần ngay (WebGPU, chân dung, benchmark...).
- Vòng đời tài nguyên: tài nguyên dùng chung có đếm tham chiếu; khi evict chunk thì giải phóng instance/mesh riêng, giữ texture/material dùng chung; theo dõi VRAM ước lượng và JS heap.
- Dựng thế giới không chặn main thread quá ngân sách (đã có cơ chế cắt lát `SLICE_MS`); mục tiêu: vào chơi được khu vực đầu sau màn hình tải ngắn, phần còn lại nạp nền.

**Mục tiêu hiệu năng đề xuất (chốt sau baseline):**
- Thời gian tới lúc chơi được: ≤ 3 s trên desktop mạng nhanh (đo lại thực tế); bundle JS ban đầu ≤ ~1,5 MB gzip; không tải trước asset ngoài khu vực khởi đầu.
- FPS: ổn định 60 fps ở tier High trên laptop GPU tích hợp (hoặc ít nhất 30 fps ổn định ở tier thấp); 30 fps sàn tuyệt đối.
- Draw call: 300–700 (Low), 1.000–2.000 (High); texture memory: ≤ 512 MB (Low), ≤ 1 GB (High); CPU ≤ 10 ms/khung; đo cả GPU frame time.
- Không reload trang vì hết bộ nhớ trên Safari; chế độ lite vẫn là van an toàn cuối.

## 8. Chất lượng, tier và cài đặt

- Một `QualityProfile` duy nhất (dữ liệu có kiểu) gồm: độ phân giải nội bộ/tỉ lệ render, AA (MSAA/FXAA), kích thước + lọc bóng đổ, SSAO, bloom, sunbeam, số đèn/cluster, LOD bias, kích thước/mip texture, chi tiết thời tiết, hậu kỳ, bầu trời/fog.
- 4 tier đã chốt: **Lite** (kế thừa chế độ lite an toàn), **Standard**, **High**, **Ultra**. Không còn phong cách "Pixel" hay thang chất lượng 2D nào.
- Tự nhận diện tier lúc khởi động (loại GPU, WebGL caps, DPR, trình duyệt, bộ nhớ thiết bị), cho người chơi đổi và ghi nhớ; muốn chất lượng cao hơn thì chọn tay, không tự tắt hiệu ứng theo FPS (giữ quyết định 10/12). Tự động điều chỉnh độ phân giải trong `quality.ts` vẫn giữ cho trường hợp thiếu fill-rate.
- Cài đặt: preset + một vài tuỳ chọn nâng cao có ý nghĩa (độ phân giải, bóng, SSAO, bloom, sunbeam, LOD, camera mode). Không phơi hàng chục cờ kỹ thuật cho người chơi.

## 9. Đánh giá và benchmark

**Bộ chỉ số bắt buộc ghi cho mọi thay đổi đồ họa:**
- Tải/khởi động: tổng byte tải về (JS/asset), thời gian tới lúc chơi được, thời gian dựng thế giới, số request, kích thước JS ban đầu.
- Khung hình: FPS trung bình, CPU ms/khung, GPU frame time (nếu đo được), số giật (hitch), draw call, tam giác, active mesh, material.
- Bộ nhớ: texture VRAM ước tính, JS heap, số lần rơi vào lite/crash guard.
- Hình ảnh: ảnh chụp trước–sau cùng camera/giờ/thời tiết/mùa; checklist semi-realistic (ánh sáng, vật liệu, viền, màu da, độ tương phản, bóng).

**Bộ cảnh đo:** làng ban ngày, làng ban đêm (đèn), rừng/rìa làng, đánh nhau có VFX, mưa/tuyết, góc camera 3D, thêm người chơi online (bench hiện có).

**Công cụ:**
- Mở rộng `docs/online/bench/render` hoặc thêm trang bench riêng: tham số tier/camera/cảnh/thời tiết, xuất JSON, tự chụp ảnh; chạy tay trên Chrome/Safari/Firefox/Edge với GPU thật.
- Headless Playwright (SwiftShader) chỉ dùng cho so sánh tương đối; không thay thế số trên GPU thật.
- CI: test đơn vị cho phần thuần (projection, tier, LOD, asset budget), kiểm kích thước bundle/asset nếu rẻ; số hiệu năng chốt bằng đo tay có ghi ngày/máy.
- Kết quả lưu trong tài liệu (ví dụ `docs/game/PERF_BASELINE.md`, cập nhật mỗi mốc), không để số trong đầu.

**Baseline cần đo ở Giai đoạn 0** (số hiện biết từ build/đo cũ, sẽ đo lại có hệ thống):
- JS web 56 MB (33,2 MB gzip), 148 GLB inline 38,8 MB, dist 135 MB.
- 49 nhân vật 79,1 MB; 39 quái 12,5 MB; nhân vật mẫu ~2,1 MB, 30k tam giác, 72–84 clip, 1 JPEG 160 KB.
- Dựng thế giới 4,3–5,5 s (M1 Pro, dev, 10/12); 720–1.040 draw call trong làng; GPU 17,5–21,9 ms có SSAO / 8,7 ms không SSAO (canvas 2328×1375, 10/12).

## 10. Trình tự thực hiện (mỗi giai đoạn vài PR nhỏ)

| GĐ | Nội dung | Tiêu chí xong |
| --- | --- | --- |
| **F0** | Chốt tài liệu này; dọn working copy (FX lab, PR đang mở); dựng trang bench + ghi baseline; đặt ngân sách cụ thể | Có số baseline, ngân sách từng tier, quy trình đo |
| **F1** | Nền tảng: `ViewProjection` + test vàng giữ 2.5D y hệt; bỏ DevTool plugin và ràng buộc single-file; web phát asset tĩnh; khung `QualityProfile`; gỡ chế độ Pixel và đường pixel-art 2D (chân dung pixel → chân dung 3D) | 2.5D không đổi; plugin và 2D đã gỡ; JS ban đầu giảm mạnh; CI xanh |
| **F2** | Đổi look semi-realistic trên cảnh làng (hậu kỳ: bỏ viền mực, grade tự nhiên, Khronos PBR Neutral; bóng, IBL, sửa lại bảng màu/ánh sáng) + ảnh so sánh | Ảnh trước–sau được duyệt; vẫn đạt FPS ngân sách Standard/High |
| **F3** | Camera 3D: `PerspectiveProjection`, camera quỹ đạo, chuyển chế độ, sky/horizon/fog, culling/fade/LOD cho 3D | Chơi được cả hai chế độ; picking/nhãn/FX khớp; 2.5D mặc định giữ nguyên |
| **F4** | Asset pipeline + Blender đợt đầu (hero + vài NPC + nhà/cây tiêu biểu): LOD, texture set, clip gọn, KTX2, manifest/QA | Giảm ≥50% dung lượng nhân vật; LOD hoạt động; test asset xanh |
| **F5** | Streaming chunk, load theo vùng, ưu tiên tài sản, giải phóng bộ nhớ, giảm thời gian vào chơi | Đạt ngân sách thời gian tải/khởi động và bộ nhớ; không giật khi vào vùng |
| **F6** | VFX/weather/môi trường, bảng cài đặt chất lượng, tối ưu draw call/LOD, đo lại toàn bộ, cập nhật tài liệu (ART_RULES, HANDOFF...) | Đạt ngân sách tất cả tier; tài liệu khớp hiện trạng |

Thứ tự có thể đổi khi tình huống đòi hỏi, nhưng F0 và F1 nên xong trước để tránh làm lại.

### Trạng thái thực hiện (cập nhật 2026-12-16)

| GĐ | Trạng thái | PR tiêu biểu | Ghi chú |
| --- | --- | --- | --- |
| **F0** | ✅ xong | #333, #334 | Tài liệu kiến trúc + trang bench/runner + baseline. |
| **F1** | ✅ xong | #335–#339, #336 | Bỏ DevTool plugin, tách GLB tĩnh khỏi JS (55,8 MB → 4,15 MB JS), `ViewProjection` + test vàng, gỡ Pixel/2D, 4 tier dữ liệu (`Lite/Standard/High/Ultra`). |
| **F2** | ✅ xong (đợt đầu) | #340 | Khronos PBR Neutral, grade tự nhiên, bỏ Sobel ink, ánh sáng bớt tím, bloom mềm; người chơi chưa có ảnh tham chiếu semi-realistic nên đây là đợt đầu, tinh chỉnh tiếp theo ảnh thực tế. |
| **F3** | ✅ xong | #342 | `PerspectiveProjection` + camera quỹ đạo (chuột phải kéo xoay/nghiêng, cuộn zoom, Shift+Q/E), chuyển chế độ trong Cài đặt hoặc `?camera=3d`, fog/horizon/sea, picking/nhãn/telegraph dùng chung `ViewProjection`; 2.5D mặc định giữ nguyên; 693 test. |
| **F4** | ✅ xong (đợt 1–2) | #341, #343 | Blender + gltfpack: 33 nhân vật khôi phục PBR maps, 37 nhân vật có LOD0/1/2 trong cùng GLB, clip 40/18, texture 512/384, tổng nhân vật 79,1 → 35,6 MB (−55%), `manifest.json`/test xanh, tài liệu pipeline trong `tools/asset-work/README.md`. KTX2 và nhóm tĩnh/quái còn để sau. |
| **F5** | ◐ một phần | #344 | Sơn nền song song bằng worker (ground stage 5,9 s → 1,85 s, `sceneMs` 9,5 s → 5,55 s); `Scene3D.lastBuild`/bench `buildStages`; texture VRAM Standard 498 MB/High 627 MB trong ngân sách. Chưa làm: chunk streaming đầy đủ/giải phóng theo vùng, lazy-load model cảnh (models 1,9 s), bench lặp nhiều lần. |
| **F6** | ◐ một phần | #345 + tài liệu này | High đạt 60 fps ngày/đêm/tuyết (đưa MSAA 4x + sunbeam sang Ultra, High dùng FXAA + sharpen, giữ bóng 4K/cluster/wear); camera mode trong menu; tài liệu ART_RULES/PERF_BASELINE/HANDOFF cập nhật. Còn lại: p95 rain/wide/crowd (High) và wide/crowd (Standard), draw call wide, KTX2/2K cho Ultra, full chunk streaming, VFX lab shockwave chưa nối. |

## 11. Rủi ro chính và cách giảm

| Rủi ro | Giảm thiểu |
| --- | --- |
| Tụt FPS trên GPU tích hợp/Safari, hết VRAM | Tier rõ ràng, đo trên máy thật, texture KTX2/LOD, lite fallback, ngân sách bắt buộc mỗi PR |
| Camera 3D làm lệch picking/nhãn/FX | `ViewProjection` dùng chung + test vàng + cờ chuyển chế độ |
| Làm asset thủ công tốn thời gian | Blender script hoá, ưu tiên nhóm asset tác động lớn (nhân vật, cây, nhà), QA tự động; không làm lại toàn bộ một lượt |
| Chi phí Tripo phát sinh | Blender-first; Tripo chỉ khi duyệt tay, ghi log |
| Pháp lý asset (Mixamo/Tripo/ảnh) | Giữ quy trình `assets/LICENSES.md`, không đưa nguồn chưa rõ lên repo công khai |
| Phình phạm vi, code chết | Từng PR nhỏ, xoá đường cũ sau khi chuyển xong, cập nhật tài liệu mỗi mốc |
| Tài liệu lệch hiện trạng (README/CONTEXT/ART_RULES) | Cập nhật trong cùng đợt có thay đổi liên quan |

## 12. Câu hỏi mở (quyết định sau khi có baseline/ảnh thử)

- Tên và số tier cuối cùng; ngưỡng tự nhận diện máy.
- Tinh chỉnh con số grade/tonemap theo ảnh thực tế (phương án chốt: Khronos PBR Neutral + grade tự nhiên như §5).
- Tham chiếu hình ảnh semi-realistic cụ thể (hiện chưa có; sẽ dựa trên ảnh trước–sau tự đánh giá).
- Điều khiển camera 3D chi tiết (pitch/zoom/FOV, va chạm camera).
- Mức độ dùng KTX2 (fallback WebP cho trình duyệt cũ) và ngân sách texture theo tier.
