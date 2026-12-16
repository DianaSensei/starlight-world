# Kế hoạch chuyển Village RPG sang `DianaSensei/starlight-world`

Trạng thái: **đã thực hiện** (game chuyển sang repo này từ 2026-12-04, lịch sử giữ nguyên). Phần dưới là kế hoạch gốc viết 2026-12-03, giữ để tra cứu quyết định; số liệu và tên nhánh có thể đã đổi.

## 1. Hiện trạng (đã khảo sát)

| Thứ | Nằm ở đâu | Cỡ |
| --- | --- | --- |
| Code game | `developer-desktop-miniapp`, nhánh `claude/keen-cori-x9mkgf`, `plugins/village-rpg/` (202 commit, toàn bộ lịch sử là game cộng khung plugin) | 12 MB (6,7 MB là 18 GLB KayKit) |
| Cốt truyện review S5-12 | cùng repo, nhánh `claude/project-thread-0q0wos`, **PR #109** (đang mở, 7 file docs, +742 dòng). Lưu ý: PR 109 là bản review truyện, không phải nhánh keen-cori | nhỏ |
| `developer-desktop-utils` | Không có code game. Chỉ là app host (Tauri) cài plugin lúc chạy | không liên quan |
| `starlight-world` | Repo public, **trống hoàn toàn** (chưa có commit, không có nhánh main thật) | 0 |
| Model, pipeline | Mac `~/Documents/game_assets/` (fantasy-character-pipeline-refine, character-kit, character-design). Project files có thêm 3 zip lớn: character-kit 71 MB, characters_glb 68 MB, fantasy-today 246 MB | hàng trăm MB |
| Ghi chú | `/mnt/project-files/notes/` (village-rpg-context.md, story/*) | nhỏ |

Điểm quan trọng: game **chưa nhập model nào** từ pipeline (vẫn KayKit và quái dựng bằng code). Vì vậy bây giờ là lúc chuyển rẻ nhất, trước khi hàng trăm MB GLB đổ vào.

### Những chỗ game đang dính vào repo cũ (phải xử lý khi tách)
- `@/platform` (3 file: `VillageRpg.tsx`, `GameScreen.tsx`, `data/localRepository.ts`, `remoteRepository.ts`, `farm/useUpdates.ts` dùng `sdk`/platform) cung cấp `sdk.storage`, `sdk.http`, secrets của app DevTool.
- `shared/design-system`, `shared/components` của repo miniapp.
- Build: `plugins/village-rpg/vite.config.ts` gọi `scripts/makePluginConfig.mjs`; còn `build-release.mjs`, `merge-catalog-entry.mjs`, `catalog.json`, `lint-manifests.mjs` phục vụ việc phát hành plugin.
- Hai script riêng của game ở gốc repo: `scripts/story-map.ts`, `scripts/story-plan-doc.ts`.
- Phụ thuộc ngoài: `pixi.js`, `@pixi/3d`, `react`, `vitest`.

## 2. Đề xuất cấu trúc repo mới (monorepo, boundary rõ)

```
starlight-world/
  packages/
    sim/            # rules engine thuần TS (ui/sim), không DOM, server dùng chung. Test: sim, modules, combat
    content/        # JSON cốt truyện/dữ liệu (ui/content/*.json), schema và validator (content.ts), story-map, story-plan
    runtime/        # PixiJS + @pixi/3d: renderer, scene3d, loader GLB, worldgen, props, farm3d
    ui/             # React HUD/bảng (ui/farm, GameScreen)
    platform/       # lớp bọc nền tảng: interface Storage/Http; adapter "browser" (localStorage/IndexedDB) và adapter "devtool-plugin"
  apps/
    web/            # bản chạy trên trình duyệt/desktop (Vite) — đích chính của dự án ("chơi trên mọi trình duyệt")
    devtool-plugin/ # vỏ mỏng để vẫn phát hành thành plugin DevTool nếu còn cần
    server/         # server online tham chiếu (server.mjs) chạy sim
  assets/
    runtime/        # CHỈ GLB đã tối ưu mà game nạp (KayKit tạm, quái, nhân vật chibi), kèm manifest
    pipeline/       # pipeline Blender/Tripo/Mixamo (scripts, brief, QA), mã nguồn không chứa file nặng
  docs/             # STORY_BIBLE, SEASONS, STATUS, ART_RULES, UI_RULES, MONSTER_BRIEF, notes/story, kế hoạch
  tools/            # story-map, story-plan, build-kay-assets.py, kiểm tra asset
```

Quy tắc boundary: `sim` và `content` không import `runtime`/`ui`/DOM; `runtime` chỉ đọc `sim` qua kiểu dữ liệu; `ui` và `runtime` chỉ chạm nền tảng qua `platform`. Có thể thêm lint import để giữ boundary. `@/platform` hiện tại là mối nối cần làm trước tiên, vì đó là thứ duy nhất gắn game vào DevTool.

## 3. File nặng (GLB, zip)

Phương án đề xuất: **tách 3 lớp**.
1. `assets/runtime/` (vài chục MB, GLB đã nén Draco/meshopt và giảm texture): đưa vào repo bằng **Git LFS** (`*.glb`, `*.png` lớn, `*.hdr`). Số lượng: khoảng 21 quái khớp + 16 nhân vật truyện, mỗi nhân vật hiện ~9 MB thô, mục tiêu dưới 1–2 MB sau tối ưu.
2. Nguồn thô và sản phẩm trung gian (zip, output-refined v1-v4, tripo-knight v1-v8, raw FBX/mocap): **không vào repo**. Giữ trên Mac, sao lưu ngoài (Releases của repo cho bản chốt, hoặc ổ đĩa/R2). Repo chỉ giữ `assets/pipeline/SOURCES.md` ghi nguồn, phiên bản, checksum.
3. Zip trong Project files (character-kit, characters_glb, fantasy-today 246 MB): chỉ là bản chuyển giao, không commit.

Lý do chọn LFS thay vì để thẳng trong git: lịch sử git phình không xoá được; LFS của GitHub có hạn mức băng thông miễn phí (1 GB/tháng cho gói free), nên cần tối ưu GLB trước và giữ asset runtime nhỏ. Nếu hạn mức thành vấn đề, phương án B là đặt asset trên CDN/R2 và repo chỉ giữ manifest.

## 4. Lịch sử git

Đề xuất: **`git filter-repo` giữ lịch sử riêng của `plugins/village-rpg/`** (202 commit, chỉ nhiều ở thư mục này, lịch sử gốc 'Initial import: Redis/RabbitMQ' của khung plugin sẽ được lọc bỏ khi không đụng tới file game). Lọc trên bản clone tạm, sau đó đẩy sang starlight-world, rồi một commit "restructure" tách thư mục theo mục 2 (dùng `git mv` để `git log --follow` còn truy được).

Phương án thay thế: copy sạch một commit "import từ miniapp@5cd949d". Nhanh hơn, mất lịch sử, nhưng PR/commit cũ vẫn còn tra được ở repo miniapp. Cần bạn chọn (câu hỏi 2).

Kiểm tra trước khi đẩy: `filter-repo` không mang theo PR (#109 vẫn ở repo cũ), chỉ mang commit.

## 5. Thứ tự di chuyển (mỗi bước một PR nhỏ, có thể duyệt riêng)

0. Duyệt kế hoạch này và trả lời câu hỏi mục 7. Đóng băng nhánh: merge hoặc quyết định PR #109 (truyện S5-12) vào miniapp trước khi lọc lịch sử, để docs không bị bỏ lại.
1. Khởi tạo `starlight-world`: README, license, `.gitattributes` LFS, CI (typecheck, test), cấu hình workspace (pnpm/npm workspaces).
2. Nhập lịch sử đã lọc từ `plugins/village-rpg/` vào `main`; CI xanh với cấu trúc cũ (chưa tách).
3. Cắt mối nối nền tảng: tạo `packages/platform` (interface) + adapter devtool; thay `@/platform`, shared design-system bằng bản nội bộ hoặc bản rút gọn. Đây là bước rủi ro nhất.
4. Tách `sim`, `content`, `runtime`, `ui` theo mục 2, chuyển test và script story-map/story-plan, thêm lint boundary.
5. Thêm `apps/web` (chạy độc lập trên trình duyệt) và `apps/server`; `apps/devtool-plugin` giữ lại tuỳ quyết định.
6. Chuyển docs và notes (`notes/story/*`, `village-rpg-context.md`, bản dàn ý, brief); sửa `MONSTER_BRIEF.md` theo phong cách chibi (đang lệch, đã ghi trong context).
7. Nhập pipeline model: scripts và `SOURCES.md`; tối ưu GLB; đưa 21 quái khớp id + nhân vật truyện vào `assets/runtime` qua LFS, viết loader GLB riêng.
8. Ở repo miniapp: để lại thông báo "đã chuyển sang starlight-world" trong README plugin; chỉ xoá `plugins/village-rpg` sau khi bản mới chạy được và bạn đồng ý (bước không thể hoàn tác dễ dàng nên cần bạn duyệt riêng).

## 6. Rủi ro

- Gắn kết `@/platform`/design-system lớn hơn dự kiến, bước 3 có thể kéo dài. Giảm rủi ro: làm adapter trước, giữ nguyên hành vi.
- Mất đồng bộ nhánh: miniapp còn nhánh `keen-cori-x9mkgf` và PR #109 mở; nếu có commit mới sau khi lọc sẽ phải cherry-pick. Giảm: chọn một mốc đóng băng.
- LFS hết băng thông, hoặc GLB thô 9 MB/nhân vật làm repo nặng. Giảm: tối ưu trước khi đưa vào.
- Lịch sử git lỡ chứa file lớn (kay GLB 6,7 MB, docs 2 MB): chấp nhận được.
- Plugin DevTool đang cài ở người dùng: khi xoá khỏi miniapp, catalog/build-release phải được quyết định (câu hỏi 4).
- Repo `starlight-world` public (đã chốt): xem mục 9 về license asset, secret, lịch sử.

## 7. Thread/việc đang chạy trên Mac cần phối hợp

| Việc | Ảnh hưởng | Cách phối hợp |
| --- | --- | --- |
| Knight Tripo (v1-v8, bản rig v1-v4, concepts) | Sản phẩm trung gian, nằm ngoài repo | Không đổi chỗ. Khi chốt, chỉ GLB cuối vào `assets/runtime`; ghi nguồn vào `SOURCES.md` |
| Thiết kế nhân vật (character-design, character-kit, artifact "character room") | Phụ thuộc `notes/story/CHARACTER_CANON_FOR_DESIGN.md` | Giữ canon ở `docs/` mới; thread thiết kế đọc từ đường dẫn mới sau bước 6. Trước đó không đổi đường dẫn |
| Kiểm tra zip world (fantasy-today 246 MB) | Chỉ là kiểm tra, không commit | Chạy xong và báo kết quả trước khi chốt `SOURCES.md` |
| Thread truyện (S5-12, Brin/Ovan) | PR #109 ở miniapp | Merge hoặc chốt PR trước bước 2 |

Không có thread nào cần dừng. Chỉ cần: trong lúc di chuyển (bước 2-6), các thread trên **không đẩy thẳng vào miniapp**; sau bước 6 thì trỏ sang starlight-world.

## 8. Câu hỏi cần bạn quyết

1. **Phạm vi**: chuyển cả code game (`plugins/village-rpg`) + docs + pipeline model, hay chỉ game và docs, còn pipeline Blender để ở Mac? (đề xuất: cả ba, nhưng asset thô ngoài repo.)
2. **Lịch sử**: ĐÃ CHỐT 2026-12-03: giữ 202 commit bằng filter-repo.
3. **File nặng**: Git LFS cho `assets/runtime`, nguồn thô ngoài repo; hay để asset trên CDN/R2? (đề xuất: LFS + tối ưu GLB.)
4. **DevTool plugin**: ĐÃ CHỐT 2026-12-03: starlight-world vẫn phát hành thành plugin DevTool, ngoài bản web. Vì vậy `apps/devtool-plugin` là bắt buộc (không còn là tuỳ chọn), `@/platform` giữ làm mối nối với DevTool (adapter `devtool-plugin` của `packages/platform`), và giữ manifest, `makePluginConfig`, `build-release`, `catalog` trong repo mới (bước 5). Cần nói rõ với app DevTool chỗ lấy bản phát hành (câu hỏi 11).
5. **PR #109** (truyện S5-12): merge vào miniapp trước khi chuyển, hay bỏ qua và chuyển nhánh `project-thread-0q0wos` thẳng sang repo mới?
6. **Repo cũ**: sau khi chạy ổn thì xoá `plugins/village-rpg` khỏi miniapp, hay giữ nguyên? (đề xuất: để lại thông báo, quyết định xoá sau.)
7. **Công khai**: ĐÃ CHỐT 2026-12-03: `starlight-world` tạm thời public. Xem mục 9 (quy tắc cho repo public).
8. Công cụ workspace: npm workspaces (như hiện tại) hay pnpm?

## 9. Quy tắc cho repo public (bắt buộc trước và trong khi chuyển)

Vì repo public và lịch sử git không xoá được, mọi thứ lỡ đưa vào đều coi như đã lộ.

1. **Không đưa vào repo**: secret, token, API key (Tripo, Mixamo, GitHub...), file `.env`, đường dẫn/thông tin riêng (tên máy, email, thư mục cá nhân), session log. Thêm `.gitignore` và quét bằng gitleaks (hoặc trufflehog) trên cả lịch sử đã lọc **trước khi push** lần đầu, cộng một bước CI quét mỗi PR.
2. **Quét lịch sử filter-repo**: sau khi lọc, grep toàn lịch sử tìm token, email, đường dẫn `/Users/...`, `sk-`, `ghp_`. Nếu có thì lọc lại trước khi đẩy, không sửa sau.
3. **Kiểm kê license trước khi chuyển asset** (file `assets/LICENSES.md`, mỗi asset một dòng: nguồn, giấy phép, được phép phân phối lại không, nơi lưu bằng chứng):
   - KayKit (6,7 MB GLB trong game): thường CC0, cần xác nhận lại trang gốc và ghi attribution nếu cần.
   - Poly Haven (HDR, props): CC0, ok.
   - Mixamo (rig và 84 clip mocap): được dùng trong game, nhưng **không được phân phối lại nguyên file nguồn FBX/animation độc lập**. Chỉ đưa GLB đã gắn vào nhân vật, không đưa thư viện clip thô.
   - Tripo (Knight và concepts): phụ thuộc gói/điều khoản tài khoản; gói miễn phí thường là CC BY, gói trả phí thì sở hữu riêng. Cần kiểm tra gói của bạn.
   - Model tự làm bằng Blender/bpy: ok, ghi là original.
   - Font, texture, âm thanh, icon (96 icon): kiểm kê từng cái; thiếu nguồn rõ ràng thì không chuyển.
4. **Tạm giữ ngoài repo (chưa public) cho tới khi kiểm tra xong**: mọi asset chưa rõ license, nguồn thô Mixamo/Tripo, zip trong Project files, `Fantasy Adventure Character Pack.png` và các pack mua/tải về.
5. **Git LFS và public**: bandwidth LFS của repo public vẫn tính vào hạn mức của chủ repo; người clone tải GLB sẽ tốn quota. Giữ asset runtime nhỏ, hoặc dùng Releases cho bản lớn.
6. **Cốt truyện và nội dung**: public nghĩa là spoiler mở. Nếu muốn giấu, tách `docs/story` sang repo private hoặc để ngoài; cần bạn xác nhận (câu hỏi 9).
7. File license cho code (MIT/Apache) và cho asset riêng (CC BY/CC0 hoặc "all rights reserved") phải chọn trước khi mở: câu hỏi 10.
8. Thêm vào bước 1 của thứ tự di chuyển: bật secret scanning và push protection trên repo; thêm `SECURITY.md`.

Câu hỏi bổ sung:
9. Cốt truyện (STORY_*, canon nhân vật): ĐÃ CHỐT 2026-12-03: public (spoiler mở, chấp nhận).
10. License: ĐÃ CHỐT 2026-12-03: MIT cho code; CC BY 4.0 cho cốt truyện và asset tự làm. Tên và logo "starlight-world"/"Village RPG" giữ làm trademark (không cấp theo CC). Người khác được dùng lại và bán phái sinh thương mại với ghi công, nên docs/story không dùng BY-NC. Asset bên thứ ba (KayKit, Poly Haven, phần Mixamo/Tripo...) GIỮ license riêng của nguồn, ghi trong `assets/LICENSES.md`, không phủ license của repo lên chúng. Knight Tripo đã BỎ (tạo bằng gói miễn phí) nên không chuyển vào repo; model Tripo về sau chỉ vào repo public nếu tạo bằng gói trả phí.

11. Plugin: ĐÃ CHỐT 2026-12-03: giữ nguyên id `village-rpg` để người đã cài tự cập nhật. Còn lại: thời điểm catalog của DevTool trỏ sang Releases của repo mới (đề xuất: sau bước 5, khi bản mới chạy được; giữ bản cũ trong miniapp tới lúc đó, tăng version để cập nhật tự động).


Ghi chú 2026-12-03: Knight Tripo (v1-v8, rig v1-v4, concepts) bị loại khỏi phạm vi chuyển. Bỏ dòng Knight khỏi bảng mục 7 khi thực hiện.

## 10. Quyết định chốt 2026-12-04 (người dùng duyệt kế hoạch)
- Phạm vi: toàn bộ (code, docs, pipeline), asset thô ngoài repo.
- File nặng: Git LFS cho assets/runtime.
- PR #109: chuyển thẳng nhánh project-thread-0q0wos sang repo mới, không merge vào miniapp trước.
- Công cụ workspace: npm workspaces (giữ như hiện tại).
- Bắt đầu bước 1 (khởi tạo repo) trên nhánh claude/project-thread-4s20ib.

## 11. Progress log (2026-12-04)
- Step 1 scaffold, step 2 history import: merged (#1).
- Steps 3-6: platform seam, package split, builds (web + DevTool bundle), release pipeline ported (dry-run only, no release published), docs moved: PR #2.
- Step 7 (model pipeline, runtime GLB via LFS): not started. Needs the Mac pipeline sources (refine/Blender), the license audit in `assets/LICENSES.md`, and the KayKit GLB LFS move.
- PR #2 merged 2026-12-04. Step 8: notice PR miniapp#110 (README only, nothing deleted, base keen-cori-x9mkgf).
