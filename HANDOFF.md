# Bàn giao (HANDOFF) — cập nhật 2026-12-10

Mục đích: chuyển toàn bộ công việc từ Cowork về máy local mà không mất ngữ cảnh. Tài liệu viết tay, cập nhật lần cuối khi chuyển. Người dùng viết tiếng Việt.

## 1. Repo và nhánh

| Repo | Vai trò | Ghi chú |
| --- | --- | --- |
| `DianaSensei/starlight-world` | Game chính (monorepo `packages/*`, `apps/web`, `apps/devtool-plugin`, `apps/server`). Công khai | Nhánh `main`, mọi việc qua PR, squash merge khi CI xanh (người dùng cho phép tự merge). GLB chạy game lưu bằng Git LFS (`assets/runtime/**`) |
| `DianaSensei/starlight-game-server` | Máy chủ trực tuyến (Global/LAN), chạy `sim` của starlight-world | Nhánh `main`, ghim phiên bản starlight-world (`bump-world`) |
| `DianaSensei/developer-desktop-miniapp` | Bản cũ plugin `village-rpg` (còn nguyên, KHÔNG xóa, KHÔNG sửa) | Đã có thông báo chuyển repo |
| `DianaSensei/developer-desktop-utils` | App DevTool. Không đổi gì liên quan game | Catalog cũ giữ nguyên (quyết định của người dùng) |

Nhánh `claude/*` cũ đã được dọn ngày 2026-12-10: cả hai repo chỉ còn `main` trên remote. Quy tắc từ giờ: mọi PR merge xong phải xóa nhánh (`gh pr merge --squash --delete-branch`). Commit đầu của các nhánh chưa merge đã xóa (ví dụ `chop-pose-wip`, `resume-last-mode`) không lưu trong repo; phần việc dở của chúng đã bỏ.

## 2. Chạy local

```bash
git clone https://github.com/DianaSensei/starlight-world.git   # cần git-lfs: brew install git-lfs && git lfs install
cd starlight-world && npm install
npm test            # vitest, gồm test luật bố cục và chơi lại cốt truyện
npm run typecheck
npm run build:web   # bản web; xem apps/web để chạy dev (vite)
npm run build:plugin
```

Máy chủ tham chiếu: `apps/server/server.mjs` (chạy bằng `node`). Máy chủ thật nằm ở repo `starlight-game-server`.

## 3. Quy tắc làm việc (từ người dùng)

- Quy tắc bố cục thế giới: `docs/WORLD_LAYOUT_RULES.md` (đường thông, NPC không chắn đường, không ai bị che). Test tự kiểm.
- Phong cách đồ họa: `docs/game/ART_RULES.md`; đang chuyển sang "kiểu Dofus" (màu sơn tay, viền mực, bóng tím lạnh).
- Việc tốn tiền hoặc lâu (Tripo, chạy dài) phải lên kế hoạch cho người dùng duyệt trước.
- Giấy phép: MIT cho code, CC BY 4.0 cho truyện và tài sản tự làm, tài sản bên thứ ba theo `assets/LICENSES.md`. Báo cáo kiểm toán: `docs/license/BAO_CAO_LICENSE.md`.
- Không bao giờ commit khóa API, token, `.env`, đường dẫn cá nhân. Mô hình Tripo bản miễn phí (Knight) đã bỏ, không đưa vào repo công khai.

## 4. Trạng thái hiện tại

Đã vào `main` tới PR #182 (2026-12-10; #181 và #182 chỉ là tài liệu): Mùa 0-4 hoàn chỉnh, Mùa 5 chơi được 3 chương (PR #172), kỹ năng theo vũ khí, chiêu của boss, hiệu ứng trúng đòn, host reset máy chủ, và ba đợt chỉnh hình ảnh kiểu Dofus (cảnh A mặt đất, B cây, B2+C cây vẽ tay và nước). Chi tiết truyện: `docs/game/STORY_STATUS.md`.

Máy chủ (`starlight-game-server`): PR #28 (2026-12-10) giới hạn cửa sổ thời gian khi kiểm `move` (3 giây) và kiểm đường đi với cú nhảy dài, host chỉ nhận khi `Origin` trống hoặc là loopback, kiểm tra biến môi trường khi khởi động (`HOST` ngoài loopback bắt buộc có `ALLOWED_ORIGINS`), đóng socket không `hello` sau 10 giây. PR #29 ghim `starlight-world` ở `f5fce66`. **LAN host dùng `HOST=0.0.0.0` phải đặt `ALLOWED_ORIGINS`** (hoặc `*`).

## 5. Việc đang dở

1. **Mùa 5, chương 5.4 Isolde** (Thánh Thành, thư viện Lọc Hỏa, ống hút công trình ngầm 5/6): chưa làm. Dàn ý ở `docs/game/STORY_S5_S12.md`.
2. **Bão cát** (đếm ngược), **thuê lạc đà**, trạm đá chống bão, "Một Giờ Trả Lại": chưa làm.
3. **Bố cục bản đồ theo Dofus**: mới xong phần màu sắc/cây/nước (cảnh A, B, B2, C). Phần bố cục (ô, khối, đường) chưa đổi. Hãy làm theo `docs/WORLD_LAYOUT_RULES.md`.
4. **Mô hình Tripo còn lại**: Brin (làm sau); Ayla, Elric, Vua giả đã có GLB nhưng chưa gắn vào NPC; Zahir, Sahrem còn dùng màu tạm. Gói Pro khoảng 6000 credit (người dùng xác nhận 2026-12-10); điều khoản Tripo mục 5.2.2 cho phép dùng thương mại nội dung tạo khi đang có gói trả phí (xem `assets/LICENSES.md`, mục "Review 2026-12-10"; cần giữ hóa đơn Pro có ngày mua trước 2026-12-04 05:59 UTC). Đối chiếu qua API Studio ngày 2026-12-10: 45 lệnh multiview, 41 lệnh rig (2 hết hạn), 1 text-to-model, 1 segment, tức khoảng 2890 credit theo giá 45/20/45/40 (cần so với Activity của Tripo). Số ghi trước đó ("khoảng 1745 tính tới 2026-12-07", trần 2700) đã lỗi thời. Số đối chiếu mới nằm trong `TRIPO_COST_LOG.md` (mục 7). Giá thật: tạo mô hình có texture và PBR 45, rig 20, tách phần 40.
5. **Trực tuyến**: Global (máy chủ ở Việt Nam), LAN, Offline. Mục tiêu 500 người chơi cùng lúc, trần chi phí cứng (số tiền chưa chốt), kinh tế game chưa cân bằng. Đã làm ở máy chủ: kiểm tốc độ và địa hình khi di chuyển, chống reset giả mạo, giới hạn kết nối. Chưa làm: tài khoản và xác thực (khóa `resume` hiện là bí mật do client tự sinh), kiểm kết quả chiến đấu phía máy chủ (M4), tối ưu băng thông (xem `docs/online/BOT_RESULTS.md`). Chưa chốt: loại tài khoản, hiển thị "bóng" quái riêng tư, điều khoản dịch vụ.
6. **Không còn PR mở.** #57 (Mùa 5 phần 1) đã đóng vì Mùa 5 vào `main` qua #172; #6 (kế hoạch co-op) đã merge. "Mở lại game vào thẳng nhân vật lần trước" đã có trong `main` (PR #62, `packages/ui/src/resume.ts`); phần "nhớ cả chế độ offline hay online" của nhánh `resume-last-mode` cũ chưa xác minh và nhánh đã bị xóa.
7. **Giấy phép chưa chốt**: clip Mixamo nướng sẵn trong GLB ở repo công khai là vùng xám (Adobe General Terms 3.6 cấm phân phối độc lập). Ba hướng ở `assets/LICENSES.md`: giữ rủi ro, hỏi Adobe bằng văn bản, hoặc chuyển `assets/runtime` sang repo riêng tư.

## 6. Tài liệu chính

`docs/CONTEXT.md` (tổng quan), `docs/game/STORY_BIBLE.md`, `STORY_SEASONS.md`, `STORY_STATUS.md`, `CHARACTER_CANON*.md`, `MONSTER_BRIEF.md`, `docs/online/`, `docs/assets/KE_HOACH_AP_ASSET.md`, `docs/MIGRATION_PLAN.md`.

## 7. Chỉ có trên máy Mac, không nằm trong GitHub

- `~/Documents/GitHub/starlight/game_assets` (trước đây ghi nhầm là `~/Documents/game_assets`; nguồn gốc: model thô, concept, Tripo export, pipeline Blender, `TRIPO_COST_LOG.md`, `character-design`). Quá lớn cho git thường. Không phải git repo và **không sao lưu: người dùng đã quyết định (2026-12-10) là không cần**. Rủi ro đã nói một lần: mất thư mục thì phải gen lại model Tripo. Chỉ GLB đã tối ưu mới vào repo qua LFS (`assets/runtime`).
- Các file xem trước (HTML review, ảnh chụp) trong Project files của Cowork: không có giá trị lâu dài, tải về nếu cần.
