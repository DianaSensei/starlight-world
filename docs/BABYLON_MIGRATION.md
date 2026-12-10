# Chuyển renderer 3D từ PixiJS (@pixi/3d) sang Babylon.js

Quyết định của chủ dự án ngày 2026-12-10. Tài liệu này là kế hoạch, kết quả đo của giai đoạn 0 và các quy tắc đã rút ra. Cập nhật mỗi khi xong một giai đoạn.

Nguồn tham khảo: bộ tài liệu `fantasy-game-docs-2026-12-10` (dự án anh em `fantasy-character-pipeline`, đã chuyển sang Babylon.js 9.39 ngày 2026-12-09: `ADR-004-babylonjs`, `QUY-UOC`, `client-architecture`, `ASSET_SPEC`). Mã Babylon của dự án đó **không có trên máy này** (hai bản `fantasy-character-pipeline-refine` và `fantasy-today-2026-12-03` trong `game_assets` vẫn là Pixi), nên ở đây chỉ dùng tài liệu và tự viết lại.

## 1. Hiện trạng

- Phần dùng Pixi: **23 file, 4.815 dòng** trong `packages/runtime/src` (trên tổng 15.363 dòng không tính test). `renderer.ts`, `sprites.ts`, `GameCanvas.tsx` (chế độ 2D) vẽ bằng Canvas 2D và **không** import Pixi.
- Điểm nối duy nhất là lớp `Scene3D` (`scene3d.ts`): `renderer.ts` tạo nó, vẽ sprite 2D làm billboard bên trong, và gọi `render(tx, ty, cssW, cssH, night, rain, time, turn)` mỗi khung. Các nơi khác gọi qua `renderer`, `faceShot`, `weather3d`, `portrait`.
- 23 file: `scene3d`, `props3d`, `farm3d`, `chars3d`, `monsters3d`, `kayChars`, `weather3d`, `nature`, `faceShot`, `treeSprite`, `sky3d`, `rigged`, `realChars`, `surface3d`, `kay`, `realMonsters`, `animals`, `grade3d`, `unsafeEval`, `pack`, `stillRig`, `decor3d`, `heroChar`.
- HUD là React (`packages/ui`) đè lên canvas. **Giữ nguyên** (ô nhập chữ HTML gõ được tiếng Việt, không cần Babylon GUI).

## 2. Kiến trúc đích

- Gói mới `packages/render-babylon` (`@starlight/render-babylon`). `packages/runtime` giữ nguyên cho tới khi Babylon đạt tương đương; sau đó xoá phần Pixi 3D.
- `Scene3DBabylon` cài đặt **cùng giao diện công khai** với `Scene3D` (begin, billboard, human, monster, end, update, render, setGroundWeather, setSky, syncFarm, resize, destroy). Chọn backend lúc chạy bằng cờ (`?r=babylon` khi phát triển), nên có thể so hai bản cạnh nhau.
- Logic thuần (`packages/sim`, `layoutRules`, `decorData`, đường đi, chiến đấu) **không đổi**. Dữ liệu toạ độ, yaw, tile không đổi: cảnh Babylon là tay phải, +Y lên, như glTF và bản Pixi.
- Chế độ 2D Canvas **giữ lại** làm dự phòng cho máy yếu (không phụ thuộc Pixi).

## 3. Ánh xạ tính năng (theo ADR-004, chỉnh theo code của dự án)

| @pixi/3d (hiện tại) | Babylon.js | Giai đoạn |
|---|---|---|
| `Application` + `View3D`, camera trực giao | `createEngine` + `createStage` (`render-babylon`), camera `FreeCamera` trực giao, công thức `isoPose` | 0 (xong) |
| `Assets.load` GLB, `Model3D` | `LoadAssetContainerAsync`, `instantiateModelsToScene` | 0 (xong) |
| `player.animationLabels`, clip theo tên | `AnimationGroup` theo tên clip, `enableBlending` để chuyển clip | 0 (xong) |
| `ParticleSystem3D`, mưa, tuyết (`weather3d`) | `ParticleSystem` / `SolidParticleSystem` | 3 |
| Sky, mây (`sky3d`) | Mesh phẳng + vật liệu, hoặc `HDRCubeTexture` | 3 |
| `ShaderBit` mặt đất ướt, tuyết (`surface3d`, `ground3d`) | `MaterialPluginBase` cho PBR, viết **cả GLSL và WGSL** | 3 |
| Hậu kỳ `grade3d` (chỉnh màu, viền mực, màu mùa) | `PostProcess` tuỳ biến + `ImageProcessing` | 3 |
| `Material3D` bóng giả (xi lanh đen), `DirectionalLight` | `ShadowGenerator` (PCF), sau đó `CascadedShadowGenerator` | 1 |
| Cây lá thẻ (`treeSprite`, `nature`) | Instancing, billboard | 1 |
| `faceShot`, chân dung | `RenderTargetTexture` hoặc engine phụ | 4 |
| Chọn đối tượng (`bodyPick`) | `scene.pick` / ray | 4 |

## 4. Các giai đoạn và tiêu chí xong

| GĐ | Nội dung | Tiêu chí xong |
|---|---|---|
| **0** | Mũi khoan: engine, GLB, clip, camera, bóng, WebGPU (PR này) | Trang `babylon-spike.html` chạy WebGL2 và WebGPU với Hero, một dân làng, một boss; số đo ghi ở mục 5 |
| 1 | Cảnh tĩnh tương đương: mặt đất (`paintGround`), prop, cây, nhà, ánh sáng ngày đêm, đèn điểm, mờ khi che nhân vật | Ảnh chụp cùng một điểm nhìn giống bản Pixi (so bằng mắt và ảnh tham chiếu) |
| 2 | Nhân vật: hero, dân (`realChars`), quái (`monsters3d`), thú, KayKit; clip theo `riggedClip`, vũ khí gắn xương | Mọi nhân vật hiện đúng và chạy đúng clip trong `game` |
| 3 | Thời tiết, bầu trời, bề mặt ướt và tuyết, hậu kỳ (chỉnh màu, viền mực) | Cảnh mưa, tuyết, đêm giống bản cũ |
| 4 | Chân dung, chọn bằng chuột, nối `GameCanvas`, mức chất lượng | Chơi được cả màn hình `GameScreen` bằng Babylon |
| 5 | Đo hiệu năng và ngân sách (mục 6), LOD, KTX2, tự chọn mức đồ hoạ | `docs/online/bench/render` chạy trên cả hai backend; đạt ngân sách |
| 6 | Chuyển mặc định sang Babylon, giữ Pixi một bản phát hành | Không lỗi mới trong một vòng chơi thử |
| 7 | Gỡ `@pixi/3d`, `unsafeEval.ts`, alias `pixi-unsafe-*`; cập nhật tài liệu | `npm ls @pixi/3d` trống, CI xanh |

Mỗi giai đoạn là một hoặc vài PR nhỏ. Cờ chọn backend giữ Pixi làm mặc định cho tới giai đoạn 6.

## 5. Kết quả giai đoạn 0 (đo ngày 2026-12-10, Chrome trên Mac Apple Silicon)

Trang `apps/web/babylon-spike.html` (chạy `npx vite --config apps/web/vite.config.ts`, mở `/babylon-spike.html`, thêm `?renderer=webgpu` để thử WebGPU).

| Hạng mục | Kết quả |
|---|---|
| Babylon | `@babylonjs/core` và `loaders` 9.39.0 (bản mới nhất, ghim cứng) |
| WebGL2 | chạy, 116 đến 121 FPS (kịch trần màn hình), 7 draw call, 3 model nạp trong 1,0 đến 1,2 giây (lần đầu) |
| WebGPU | chạy ngay, `fallbackReason` rỗng, hình giống WebGL2, 120 FPS, model nạp 226 ms |
| GLB nén meshopt + lượng tử hoá (cả bộ `assets/runtime`) | nạp được, đủ 72 clip của Hero |
| Camera | công thức iso của `Scene3D` đã tách thành hàm thuần `isoPose` có test; `orthographicSize` của Pixi là **nửa chiều rộng**, không phải chiều cao |
| Kích thước gói (build thật, trang thử) | chunk chính 2,4 MB (586 KB gzip); toàn bộ chunk 4,0 MB (khoảng 950 KB gzip); bộ giải nén meshopt phát ra như một asset của bản build. Để so: `index.js` hiện tại của bản build Pixi là 21,6 MB (do nhúng sẵn GLB) |

### Quy tắc và bẫy đã gặp (đọc trước khi làm giai đoạn 1)
1. **Babylon tải bộ giải nén meshopt từ CDN theo mặc định.** Game không được phụ thuộc CDN: `useLocalMeshoptDecoder()` trỏ Babylon tới file của gói `meshoptimizer` đi cùng bản build.
2. **Cảnh tay phải đảo chiều quay mặt.** Vật liệu GLB phải đặt `sideOrientation = CounterClockWise` (`faceOutwards` trong `character.ts`); mesh dựng bằng code (mặt đất) phải tắt `backFaceCulling`. Nếu sai, nhân vật biến mất hoặc hiện mặt trong tối. Đã xác nhận bằng ảnh.
3. **Dùng import theo đường dẫn sâu** (`@babylonjs/core/...`) ngay từ đầu để cây loại bỏ mã thừa; một số tính năng cần import phụ (ví dụ `Ray`, `shadowGeneratorSceneComponent`), lỗi sẽ báo rõ.
4. `npm install` có thể gỡ nhị phân tuỳ chọn của rollup trên Mac (lockfile sinh trên máy khác): chạy lại `npm install --no-save @rollup/rollup-darwin-arm64@<phiên bản trong lockfile>`.
5. Model dùng `?inline` (Hero_m) cần được đưa cho Babylon bằng URL; các model còn lại đã có `characters/` tĩnh (`tools/build/charactersStatic.mjs`).

## 6. Ngân sách áp dụng từ bộ tài liệu (`client-architecture.md` mục 7, `QUY-UOC.md`)

| Hạng mục | Thấp (WebGL2, GPU tích hợp) | Trung bình | Cao |
|---|---|---|---|
| FPS | 30 ổn định | 60 | 60+ |
| CPU mỗi khung | ≤ 16 ms | ≤ 10 ms | ≤ 10 ms |
| Draw call | 300–700 | 1.000–2.000 | 1.000–2.500 |
| Bộ nhớ texture | ≤ 512 MB | ≤ 1 GB | 1–2 GB |

- Nhân vật: LOD0 15–25 nghìn tam giác, LOD1 khoảng 50%, LOD2 khoảng 20%; tối đa 2 vật liệu; atlas 1024 (Thấp/Trung bình) hoặc 2048 (Cao), KTX2. Hiện **mọi nhân vật là 30.000 tam giác, 1 vật liệu, texture 1024, không LOD** (xem kết quả kiểm tra model): cần LOD trước khi đông NPC.
- Nên chọn mức đồ hoạ tự động theo phần cứng và tự hạ khi FPS thấp; WebGL2 mặc định mức Thấp.
- Quy ước toạ độ và tên: `QUY-UOC.md` mục 1 và 2. Shader tuỳ biến luôn có cả GLSL và WGSL.

## 7. Quyết định mặc định (đổi được nếu bạn muốn)

| # | Quyết định | Lý do |
|---|---|---|
| D1 | Giữ HUD React, không dùng Babylon GUI | HUD đã có và gõ được tiếng Việt; ADR-004 chọn Babylon GUI vì dự án kia không có HUD web |
| D2 | Giữ chế độ 2D Canvas làm dự phòng | Máy yếu, không phụ thuộc Pixi; đã tách khỏi phần cần chuyển |
| D3 | WebGL2 mặc định, WebGPU khi chọn (`?renderer=webgpu`) cho tới khi đo ở giai đoạn 5 | WebGPU chạy tốt ở GĐ0 nhưng chưa đo trên máy yếu; đổi mặc định theo số đo |
| D4 | Mỗi giai đoạn qua PR riêng, Pixi vẫn là mặc định tới GĐ6 | Không làm vỡ game đang chơi được |

## 8. Việc khác rút ra từ bộ tài liệu (không thuộc di chuyển renderer)

- `tools/mmorpg/balance_calc.py`, `economy_sim.py`, `validate_data.py` cho cân bằng và kiểm dữ liệu; áp dụng khi chỉnh các lệch kinh tế đã tìm thấy (hàng rào 6,0 vàng/phút/ô).
- Quy ước ADR cho mỗi quyết định kiến trúc (mẫu `templates/adr.md`): tài liệu này đóng vai trò ADR của việc chuyển renderer.
- Chuyển dữ liệu gameplay sang bảng JSON theo `data-schema.md`, kiểm bằng `validate_data.py` trước khi build (dự án này đã dùng JSON trong `packages/content`).

## Cập nhật 2026-12-10: bỏ Pixi hoàn toàn, port mới

Chủ dự án quyết định không giữ Pixi làm dự phòng: viết lại sang Babylon rồi gỡ hết PixiJS (chế độ 2D Canvas vẫn giữ). Mã mới nằm cạnh mã cũ (`packages/render-babylon` cho phần dùng chung, `packages/runtime/src/r3/` cho phần của game), không nối vào game cho tới giai đoạn 4; giai đoạn 6 xoá mã Pixi cũ và đổi tên `r3`.

### Giai đoạn 1 (xong): cảnh tĩnh
Trang thử: `apps/web/babylon-world.html` (làng thật, WASD đi, Q/E xoay, lăn chuột zoom, N đêm, R mưa, `?x=&y=` chọn ô, `?renderer=webgpu`).
- Mặt đất từ `paintGround` (canvas), lưới địa hình có đồi, bãi cỏ ngoài biên, cỏ và hoa bằng thin instance theo ô 16×16.
- Prop: nhà, hàng rào, giếng, kho từ gói làng; cây, đá, quặng, bụi từ bộ nature; còn lại dựng từ hình khối nguyên thuỷ (instance theo vật liệu: mọi tấm ván của mọi nhà vẽ trong một lệnh). Cây thường là thẻ vẽ tay xoay theo camera.
- Đồ trang trí KayKit/nature (`decor.ts`), công trình người chơi xây (`syncStructures`), mờ dần khi che nhân vật (`FadeHandle`: vật liệu dùng chung, chỉ nhân bản khi đang mờ).
- Ánh sáng: mặt trời + bóng đổ, đèn nền bán cầu, đèn tím bù, 8 đèn điểm gần nhất (ban đêm sáng hơn), tone mapping ACES.
- Đo (Chrome, Mac, dev server): dựng làng 4,3 giây, 60 FPS, 537–969 draw call tuỳ chỗ nhìn.

Bài học:
- Ảnh canvas phải nạp với `invertY` mặc định (dòng trên cùng ở v=1, như glTF); mặt đất đặt `v = 1 - j/H`.
- Mesh nhân bản (`clone`) thừa hưởng `isVisible=false` của bản mẫu: đặt lại `true`.
- Số đèn bật cùng lúc đổi thì shader biên dịch lại: giữ đủ 8 đèn điểm, đèn thừa để cường độ 0. Mỗi vật liệu `maxSimultaneousLights = 12`.
- Bản gốc Pixi cũng để mặt trời chiếu từ phía camera nên bóng đổ ra sau vật; giữ nguyên cho giống.
- Việc còn lại của giai đoạn 1 chuyển sang 3 và 5: thời tiết bề mặt (tuyết, ướt), mây, hậu kỳ; mờ dần bằng thuộc tính theo instance thay vì nhân bản vật liệu.

### Giai đoạn 2 (xong): nhân vật, quái, thú, nông trại
Mã trong `packages/runtime/src/r3/` (`character`, `human`, `codeMonsters`, `rigged`, `kayHuman`, `animals`, `farm`, `people`) và `packages/render-babylon/src/clips.ts`. Trang thử đã có hàng người và quái (phím 1–5: đứng, đi, chạy, vung, trúng đòn).
- `ClipPlayer`: một bộ trộn clip dùng chung (clip mong muốn vào dần, các clip khác ra dần; clip một lần chạy lại khi hành động mới bắt đầu và chỉ phát đoạn cần; đi và chạy theo tốc độ). Có test.
- Người có rig (hero, cư dân thực tế, boss): `Models.rig` nhân bản khung xương và clip; vũ khí/dụng cụ bám khớp `handslot.r` bằng ma trận xương mỗi khung hình (cầm đứng với giáo, trượng, búa).
- Nhân vật KayKit dùng chung một file clip: `Models.retarget` dựng clip theo yêu cầu, trỏ vào khớp cùng tên của từng nhân vật.
- Người và quái dựng từ hình khối giữ nguyên (fallback); mỗi mảnh là mesh riêng (không dùng instance) để nhân vật đổi vật liệu khi nháy trúng đòn.
- Sprite billboard (xoay quanh trục đứng, neo theo điểm neo của sprite), bóng tròn dưới chân, ruộng, cây trồng, chuồng, rương.
- Bẫy: instance không đổi được vật liệu riêng → nhân vật dùng mesh riêng; nháy trúng đòn bằng cách hoán vật liệu.

### Giai đoạn 3 (xong): thời tiết, bầu trời, hậu kỳ
- `r3/weather.ts` (tuyết, ướt, vũng nước, vệt nắng: năm lớp mờ phủ lên địa hình, dùng chung hình học, nhiễu vẽ bằng canvas), `r3/surface.ts` (mưa làm tối, tuyết trắng và có mũ tuyết trên mái, cây, đá), `r3/sky.ts` (mây trôi theo gió và bóng mây).
- `render-babylon/src/post.ts`: chuỗi hậu kỳ ACES (half float) → grade (độ bão hoà, tương phản, ánh ấm/lạnh, tông theo mùa, nét mực Sobel, vignette) → FXAA. Shader viết hai bản GLSL và WGSL.
- Bẫy: texture có kênh alpha phải đặt `hasAlpha = true` thì `useAlphaFromAlbedoTexture` mới có tác dụng (thiếu thì lớp trong suốt thành đen đặc).
- Bẫy: chỉ vật liệu của `Palette` mới nhận ánh sáng lạnh khi có tuyết (cờ `metadata.palette`); thẻ cây và vật liệu glTF thì không.
- Chưa làm: SSAO và bloom (Pixi có); dành cho giai đoạn 5 để đo giá trị so với chi phí (GlowLayer cho bloom, SSAO2 cho bóng tiếp xúc).
- WebGPU (`?renderer=webgpu`) vẫn thử nghiệm. Đã sửa: giới hạn 8 đèn mỗi vật liệu, bộ đệm trọng số xương dạng byte (nới thành float khi nạp). Còn một lỗi: khung hình treo ở trang thử khi bật hậu kỳ; WebGL2 là mặc định (D3) nên để giai đoạn 5 điều tra.

### Giai đoạn 4 (xong, kèm cắt chuyển): nối vào game, chân dung, gỡ Pixi
Vì chủ dự án bỏ phương án dự phòng Pixi, giai đoạn 4 làm luôn việc cắt chuyển (các giai đoạn 6 và 7 gộp vào đây):
- `GameCanvas` và `renderer` dùng `world3d/scene.ts` (lớp `Scene3D`, cùng giao diện cũ). Chọn đối tượng, nhãn tên, thanh máu, chữ nổi vẫn là lớp 2D trên canvas, nên không cần đổi.
- Chân dung HUD (`world3d/faceShot.ts`): một engine riêng, bản sao model riêng; chờ `whenReadyAsync()` trước khi vẽ (không thì khung đầu tiên bỏ qua mesh đang biên dịch shader).
- Xoá toàn bộ mã Pixi (`scene3d`, `props3d`, `chars3d`, `monsters3d`, `farm3d`, `kay*`, `nature`, `pack`, `sky3d`, `weather3d`, `surface3d`, `grade3d`, `unsafeEval`, `pixiInternals.d.ts`...), gỡ `pixi.js` và `@pixi/3d`, bỏ alias `pixi-unsafe-*`; `meshoptimizer` thành phụ thuộc rõ ràng của `render-babylon`. Thư mục `r3` đổi tên `world3d`.
- Đã chạy thử trong Chrome: vào làng, nói chuyện, đi bộ bằng chuột, nhãn tên đúng đầu người, minimap, hotbar, chân dung. Bản build plugin không còn `eval` hay `new Function` (đúng yêu cầu CSP của ứng dụng chủ).
- Bản build plugin hiện 30 MB (14 MB gzip), một file `bundle.mjs`.

### Giai đoạn 5 (xong một phần): hiệu năng và chất lượng
Đo trên Chrome, Mac Apple Silicon, WebGL2, bản dev (làng thật, 10×8 tuổi trung tâm làng, 1.000+ prop):
- Dựng thế giới 4,3–5,5 giây (lần đầu sau khi Vite tối ưu phụ thuộc có thể 20–30 giây; đó là chi phí của máy dev, không phải của bản build).
- 58–60 FPS ở làng ban đêm (có glow, grade, FXAA, 8 đèn điểm, bóng đổ 2048), 720–1.040 draw call; rừng dày 969 draw call 60 FPS.
- Thêm `GlowLayer` (bloom cho đèn lồng, cửa sổ, lò rèn) cho chế độ không lite: tốn khoảng 2 FPS và ~300 draw call.
- Bản build plugin 30 MB một file (14 MB gzip): GLB inline chiếm phần lớn; Babylon không còn tải gì từ CDN (bộ giải nén meshopt đi kèm).
- Chưa làm (có đo thì mới làm): SSAO (Pixi có), mờ cây bằng thuộc tính theo instance thay cho nhân bản vật liệu, thin instance cho thẻ cây, LOD và KTX2 cho nhân vật (hiện 30k tam giác, 1 vật liệu, bản đồ 1024, chưa LOD; ngân sách đích: LOD0 15–25k), WebGPU.
- WebGPU: khung hình phải bọc trong `beginFrame/endFrame` khi game tự lái vòng lặp (đã làm). Trang thử WebGPU vẫn ra màn hình trống dù không còn lỗi trong console và có công việc GPU; WebGL2 là mặc định nên để lại, điều tra khi cần.

### Sau khi chơi thử (2026-12-10): giảm giật, cây theo lô, SSAO, viền cho người bị che
Người chơi thấy giật (54 FPS, 2× độ phân giải, 2.000 draw call ban đêm). Đã sửa:
- Tắt MSAA của engine (đã có FXAA), trần điểm ảnh 3D 4,5 M → 3,2 M, 4 đèn điểm thay vì 8 (mỗi đèn tính trên mọi vật liệu), vùng đổ bóng 34 → 28 ô.
- Cây vẽ tay thành 12 lô thin instance (theo kiểu tranh) thay vì 1.000 mesh; mỗi instance mang góc xoay theo camera và ghi lại khi xoay góc nhìn. Cây đang mờ rời lô và vẽ bằng một mesh riêng có vật liệu trong suốt. Ban đêm cây có ánh sáng riêng của màu nó (thông không còn đen kịt).
- Bloom và SSAO (half-res, 8 mẫu) không còn bật cứng: bộ điều tốc đo khoảng thời gian khung hình mỗi 3 giây, đủ dư (≥ 57 FPS) thì bật dần (bloom, rồi SSAO), chậm thì tắt và giữ tắt 1 phút. Máy yếu sẽ không thấy SSAO; đây là ý định.
- Người, quái bị prop mờ che có viền sáng nhẹ (`HighlightLayer`, nét liền) để còn nhận ra.
- Bẫy: `Mesh.clone()` dùng chung bộ đệm thin instance với bản gốc, nên mọi lô sẽ vẽ cùng một dữ liệu. Mỗi lô tự tạo thẻ riêng.
- Bẫy: trang thử phải gọi `setElevation` như `GameCanvas`, không thì prop nằm dưới đồi.
