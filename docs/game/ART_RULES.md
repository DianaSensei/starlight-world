# Art rules — Starlight World (semi-realistic, 2026-12-16)

> Thay thế bản pixel-art cũ (lưu lịch sử ở `docs/game/archive/ART_RULES_pixel_art.md`). Định hướng tổng thể và kiến trúc
> render nằm ở `docs/game/GRAPHICS_ARCHITECTURE.md`; số đo hiệu năng ở `docs/game/PERF_BASELINE.md`.

## 1. Định hướng

- **3D semi-realistic**: ánh sáng tự nhiên, vật liệu PBR (albedo + normal + ORM), màu hơi ấm, bóng mềm có chiều sâu.
  Không viền mực/Sobel outline kiểu hoạt hình, không pixel art, không phong cách Dofus.
- **Desktop browser**; mặc định camera **2.5D isometric**, người chơi có thể đổi sang **3D góc tự do** (Cài đặt → Camera hoặc
  `?camera=3d`). Giao diện, picking và hiệu ứng phải khớp ở cả hai camera qua `ViewProjection`.
- **Chất lượng là dữ liệu**: mọi thay đổi về bóng, hậu kỳ, LOD, texture, đèn đọc từ `QualityProfile` (Lite / Standard / High; bản Ultra đã bỏ ngày 2026-12-16, `?quality=ultra` cũ được hiểu là High).
  Không tự hạ hiệu ứng theo FPS; người chơi chọn tier.

## 2. Render, màu và ánh sáng

- Tone mapping **Khronos PBR Neutral**. Grade tự nhiên: `saturation 1.02`, `contrast 1.05`, `split-tone 0.02`, `vignette 0.05`;
  mùa thay đổi rất nhẹ (`MOODS` trong `packages/render-babylon/src/post.ts`). Không dùng Sobel ink.
- Hậu kỳ: bloom mềm (`glowLayer.intensity 0.45`); unsharp mask `0.32` ở High; SSAO + bloom bật từ Standard;
  High dùng FXAA + sharpen để giữ 60 fps trên M1 Pro; sunbeam (god rays) và MSAA 4x vẫn có trong mã nhưng không tier nào bật mặc định.
- Ánh sáng (đổi 2026-12-16): đèn hướng của Babylon PBR bị chia cho π còn sky IBL thì không, nên nắng `2.0` chỉ bằng nửa
  ánh sáng nền và ảnh bị phẳng. Nay nắng ban ngày `3.6` (`?sun=`), đêm `1.2` (`?moon=`), nền sky nhân `0.9` (`?amb=`):
  vùng sáng : vùng tối ≈ 2 : 1, độ sáng trung bình giữ nguyên. Hướng nắng đi từ trên-trái xuống (`?sunx/suny/sunz=`,
  mặc định `0.55 / 0.72 / 0.40`; +x là sang phải màn hình, +z là về phía camera) nên bóng đổ sang phải và hơi về phía
  người chơi. Trước đây nắng đi ra xa camera: mọi bóng nằm sau vật thể và bị tán cây che, mặt sáng quay hết về người xem.
  Shadow darkness `0.3` (`?shadow=`). Fill light màu trời dịu (không tím), bounce đất tự nhiên.
  Bóng đổ 2048/PCF thường ở Standard, 4096 PCF mềm ở High; tắt đèn quá xa bằng culling/cluster.
- Nước (2026-12-16): mặt đất vẫn là một mesh, nhưng kênh alpha của mặt nạ cỏ/đất/đá là mặt nạ nước (0 = nước). Shader trong
  `groundDetail.ts` cho vùng nước: sóng pháp tuyến chuyển động (5 sóng sin), độ nhám 0,12 để phản chiếu bầu trời, ánh
  mặt trời lấp lánh tự tính từ hướng nắng (`setWaterSun`), màu hơi trong và lạnh hơn. `?water=0` tắt để so sánh. Ao tự đào
  (`dugWater.ts`) vẫn là ảnh vẽ, chưa có shader này.
- Địa hình (2026-12-16): cỏ có mảng tươi/khô quy mô lớn (ảnh cỏ ở độ lặp 38 ô); bảng màu `moss`/`wild` chuyển từ xanh ngọc sang
  olive; mặt nước vẽ bớt sọc tĩnh vì sóng trong shader đảm nhiệm.
- Mặt đất có bump theo đạo hàm màn hình từ độ sáng của ảnh cỏ/đất/đá (`groundDetail.ts`, `?bump=` đổi độ mạnh, `0` tắt).
- Không dùng palette pixel-art cố định; chọn màu theo ánh sáng thực tế, giữ độ tương phản đủ đọc trên nền cỏ/đá.

## 3. Asset (Blender-first)

- **Blender-first** (`tools/asset-work/...`); Tripo/AssetFurnace chỉ là fallback và mọi chi phí/credit phải được duyệt trước.
  Không sửa trực tiếp thư mục `game_assets/` (chỉ đọc).
- **Nhân vật có rig:**
  - PBR: baseColor (màu gốc có shading, không phải bản repaint phẳng), metallicRoughness/ORM, normal map tangent-space.
  - Texture 512 px cho hero, 384 px cho NPC/boss (mục tiêu tương lai: KTX2/2K theo tier nếu cần).
  - LOD chain trong **cùng một GLB**, dùng chung skeleton/clip: LOD0 ≤ 21 600 tam giác, LOD1 ≈ 50%, LOD2 ≈ 20%
    (đánh dấu `lod: 0/1/2` trong glTF extras). Runtime chọn LOD theo chiều cao trên màn hình × `QualityProfile.lodBias`.
  - Clip: hero giữ bộ 40 clip game dùng; NPC/boss giữ 18 clip cần thiết (idle/walk/run/talk/work/combat cơ bản + fallback skill).
  - Mỗi nhân vật cập nhật `assets/runtime/characters/manifest.json` (`bytes`, `sha256`, `clips`, ghi chú nguồn) và phải qua
    `runtime-assets.test.ts`.
- **Tĩnh/quái/cảnh:** giữ file gọn (meshopt/WebP khi có thể), không thêm texture thừa; asset mới phải có ghi chú nguồn và
  kiểm tra kích thước/tam giác. Chân dung dùng ảnh 3D `faceShot` hoặc chữ cái, không dùng pixel portrait.
- **QA trước khi merge:** `tools/asset-work/characters/batch.py` tự kiểm tra clip/PBR/LOD/tam giác/kích thước và chỉ ghi
  file sau khi mọi nhân vật trong đợt hợp lệ; soát ảnh trong game (2.5D + 3D) và chạy bench.

## 4. VFX / thời tiết / UI

- Hiệu ứng đọc theo `ViewProjection` để không lệch khi xoay/zoom/đổi camera; telegraph và vòng chọn giữ quy ước màu hiện có.
- Thời tiết mưa/tuyết/đêm phải giữ p95 trong ngân sách tier tương ứng; nếu vượt, tối ưu pass tốn kém thay vì tự tắt.
- HUD là overlay 2D vẽ trên canvas; nhãn tên, thanh máu, bong bóng thoại dùng chiều cao chiếu (`tileToScreenH`/`heightPx`)
  để khớp mô hình 3D ở cả hai camera.

## 5. Checklist trước khi thêm/sửa asset hoặc hiệu ứng

1. Có nguồn rõ ràng (Blender-first; ghi chú trong manifest/README) và không đụng `game_assets/`.
2. Đúng ngân sách tam giác/texture/clip; cập nhật manifest + test asset.
3. Soát ảnh trước–sau (2.5D mặc định và 3D nếu có liên quan); không hồi quy 2.5D.
4. `npx tsc --noEmit -p tsconfig.json`, `npx vitest run`, `npm run build:web`.
5. `npm run bench:render` cho tier bị ảnh hưởng; ghi số vào `PERF_BASELINE.md` nếu là mốc mới.
