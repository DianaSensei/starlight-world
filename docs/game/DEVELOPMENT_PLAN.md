# Kế hoạch phát triển: áp bộ tài liệu MMORPG vào Làng Ngọn Đèn

Viết 10/12/2026. Nguồn: bộ `fantasy-game-docs-2026-12-10` (`game-design.md`, `roadmap.md`, `client-architecture.md`, `common-problems.md`) đối chiếu với trạng thái thật của repo này. Bộ tài liệu đó viết cho dự án asset `fantasy-character-pipeline`, nên chỉ lấy khung và con số tham chiếu; trạng thái game lấy từ `STORY_STATUS.md`, `CONTEXT.md` và số đo trong `BABYLON_MIGRATION.md`.

## 1. Cốt truyện đã có, không viết lại

Cốt truyện "Khế ước mười hai cổng" đã đủ bộ (`STORY_BIBLE.md`, `STORY_SEASONS.md`, `STORY_S5_S12.md`). Việc còn lại là cài thành nội dung chơi được:

| Phần | Tình trạng | Việc tiếp |
| --- | --- | --- |
| Mùa 0–4 | Chơi được, có hậu quả Giết / Tha / Kết giao | Chơi thử cân bằng; gà và ếch còn dùng mô hình người thu nhỏ |
| Mùa 5 (Sahrem) | 3 chương, thiếu 5.4 (Isolde, Thánh Thành) | Làm 5.4, bão cát, lạc đà |
| Mùa 6–12 | Có kịch bản, chưa có dữ liệu chơi được | Sau Mùa 4–5 người chơi hết chương để chơi: đây là việc nội dung lớn nhất |
| Phe phái | Đủ dữ liệu | Chưa chơi thử số liệu |

## 2. Sườn game theo `game-design.md`

**Pillar (đề xuất, chờ chủ dự án chốt):** (1) làng sống: ngày đêm, mùa, thời tiết, cư dân có việc và góc riêng; (2) lựa chọn có hậu quả: mỗi Thủ Hộ có ba cách đi, kết quả thấy được trong làng; (3) chơi cùng nhau dễ, không phạt người yếu hơn (co-op LAN và server); (4) đẹp và mượt trên laptop thường, không đòi máy mạnh.

**Ba vòng lặp:**

| Vòng | Hiện có | Thiếu |
| --- | --- | --- |
| Core (giây–phút) | Làm ruộng, câu cá, chặt gỗ, đánh quái, nhặt đồ, hotbar kỹ năng | Phản hồi đánh (âm thanh, số sát thương) cần tinh chỉnh |
| Mid (giờ–ngày) | Nhiệm vụ chương, nấu ăn, chế tạo, danh tiếng phe, Lira mờ dần theo ngày | Nhiệm vụ ngày lặp lại, mục tiêu "kế tiếp" luôn nhìn thấy (có một dòng ở góc trái, cần mở rộng) |
| Long (tuần–mùa) | 12 mùa truyện, 3 kết cục | Chỉ tới Mùa 4–5; không có nội dung sau đó. Cần mùa kế tiếp hoặc mục tiêu sưu tầm (Biên Niên Sử, nhật ký, Cổng thứ Mười Ba) |

**FTUE (mục 11 của `game-design.md`):** 5 phút đầu phải có việc làm được ngay. Hiện có lá thư, ngọn đèn, nhiệm vụ nấu ăn ở góc trái. Việc cần làm: kiểm tra bằng người chơi mới (không đọc tài liệu), đếm lần bí ở 10 phút đầu.

## 3. Ngân sách hiệu năng (đối chiếu `client-architecture.md` mục 7)

Đo ngày 10/12 trên trang dev, màn Retina, cảnh làng:

| Hạng mục | Mục tiêu mức Trung bình | Đo được | Nhận xét |
| --- | --- | --- | --- |
| CPU mỗi khung (`scene.render`) | ≤ 10 ms | 14,3 ms trước, 9,7 ms sau khi chỉ đưa mesh đang bật cho bước chọn vật (11/12) | Chọn vật từ 7,5 xuống 2,3 ms; còn bóng đổ + SSAO 3,2, vẽ chính 3,3, animation 0,7 |
| Draw call | 1.000–2.000 | 1.200–1.500 | Trong ngân sách, nhưng vượt mức Thấp (300–700) |
| Tam giác | 1–3 triệu | chưa đo | 23 vật tài nguyên "node" khoảng 15 nghìn tam giác mỗi vật (tổng khoảng 346 nghìn) |
| Bóng đổ | chỉ vật gần | 2096 vật trong danh sách đổ bóng, mỗi khung dựng lại | Nên cắt theo khoảng cách |

Mẹo và bẫy lấy từ `common-problems.md` mục E và `client-architecture.md` mục 8, đã áp hoặc sẽ áp:

| Mẹo | Trạng thái |
| --- | --- |
| Instancing cho cây, cỏ | Đã làm: cây là mô hình scan thật (10 file GLB nén meshopt + WebP 512 px, mỗi cây là một bó instance, `treeModels.ts`), cỏ là tufts |
| Bloom chỉ trên vật phát sáng | Đã làm (PR #200) |
| Bóng thật chỉ cho vật gần, xa thì thôi | Chưa: danh sách đổ bóng còn 2096 vật |
| LOD nhân vật và giới hạn số nhân vật đầy đủ | Chưa: nhân vật 20–30 nghìn tam giác, một LOD |
| Warm-up shader trước khi vào vùng mới (E3: giật khi vào vùng mới) | Có phần: `whenReadyAsync`; chưa kiểm cho từng vùng |
| Giải phóng tài nguyên vùng cũ (E4) | Chưa kiểm: có lần trình duyệt tải lại trang vì hết bộ nhớ, đã thêm chế độ lite |
| Tab ẩn không mất kết nối (E8) | Đã có reconnect và resume key |
| KTX2 cho texture | Chưa |
| Đo ở kịch bản đông nhất, trên máy yếu nhất | Chưa: mới đo trên Mac Retina |

Đo GPU ngày 10/12 (Mac M1 Pro, cảnh làng, canvas 2328×1375, timer query): mức 2 (có SSAO) 17,5–21,9 ms GPU, mức 1 (bloom, không SSAO) 8,7 ms, mức 0 8,3 ms; bóng đổ dưới 1 ms. SSAO là phần đắt nhất nên nút "Đồ hoạ: Nhẹ máy" tắt SSAO (mức 1); các chế độ khác giữ nguyên. Chưa đo trên máy yếu thật.

Bộ nhớ texture trong GPU ngày 10/12 (ước lượng theo kích thước, cảnh làng): khoảng 778 MB, trong đó texture KayKit 1024×1024 chiếm khoảng 80 MB dù chỉ là bảng màu 13–17 KB; đã thu về 256×256 (còn khoảng 704 MB). Phần lớn còn lại: texture nhân vật Tripo 1024 (khoảng 170 MB), model 512 (khoảng 230 MB), texture nền 3072×6912 (108 MB), và các render target của SSAO (khoảng 49 MB, chỉ khi bật SSAO).

Quyết định ngày 10/12: không tự hạ đồ họa theo FPS (đã bỏ bộ điều tiết); chất lượng là lựa chọn của người chơi. Chế độ lite chỉ bật sau khi trình duyệt bị chết vì bộ nhớ.

## 4. Việc tiếp theo, theo thứ tự

1. Cắt danh sách đổ bóng theo khoảng cách và gom vật tài nguyên nhẹ hơn (giảm tam giác bằng quy trình `blender-game-optimization`).
2. Gộp vật tĩnh (nhà, hàng rào, đồ trang trí) để giảm draw call dưới 1.000.
3. LOD cho nhân vật (một mức thấp cho NPC xa) và giới hạn số figure đầy đủ.
4. Đo lại trên laptop GPU tích hợp, ghi số vào `BABYLON_MIGRATION.md`.
5. Nội dung: hoàn tất Mùa 5, rồi Mùa 6; chốt mục tiêu long loop sau Mùa 4.
6. Chơi thử FTUE với người mới và ghi lại điểm bí.

## 5. Chuyển sang mô hình 3D thật (cập nhật 10/12)

**Đã chuyển (PR #197–#207):**

| Nhóm | Mô hình | Nguồn |
| --- | --- | --- |
| Cây (thông, linh sam, cây lá rộng, cây ăn quả, cây chết) | 10 file, mỗi cây là một bó instance (`treeModels.ts`) | Kho scan |
| Bảng tin | 1 file 196 KB, đèn lồng có ánh sáng, chữ viết tay trên giấy | Tripo, dọn bằng Blender |
| Lò rèn, đe, bếp, bàn thợ, chuồng gà, lều trại, hang quái, xưởng cưa, lò nung, cối xay | 10 file, 127–259 KB mỗi file (khoảng 1,8 MB) | Tripo |
| Quái thường: slime, sói, dơi, golem, bóng ma | 5 file tĩnh, 94–229 KB mỗi file | Tripo |
| Lúa dại (170 bụi) và lúa chín trên ruộng | 1 file 140 KB | Tripo |
| Hoa xây được | 5 loài hoa (khoảng 170 KB) | Kho `fantasy-today` |
| Thùng, bàn, ghế, giếng, đèn lồng, bụi, đá, quặng, hàng rào, cột mốc | Đã dùng model từ trước | Kho `fantasy-today`, KayKit |

Khối cơ bản vẫn giữ làm dự phòng khi model chưa tải. Chế độ lite vẫn dùng bộ cây khối.

**Cố ý để nguyên:** cầu, đường lát (gỗ, đá, gạch) và ao hồ. Đây là mảnh ghép theo ô phải nối liền nhau (ao còn tự gộp viền khi đào cạnh nhau), và model tạo từ chữ không đảm bảo nối khít. `bridge_wood.glb` của kho là cả cây cầu dài khoảng 6 m, không phải một ô. Nếu cần đẹp hơn, hướng hợp lý là làm lại bằng texture trên ô (không thêm model).

**Còn dựng bằng khối:**
- Cây trồng trên ruộng ngoài lúa: 31 loại cây, khoảng 10 dáng (củ, cà chua/cà tím/ớt, bí, cà rốt, khoai, dâu/việt quất, cải, ngô, cây gỗ, bụi hàng rào, cỏ). Kho có sẵn hành, khoai lang, táo, lê, chanh, chuối. Phần còn lại cần Tripo, khoảng 8 lần tạo, cần duyệt chi phí.
- Quái dựng bằng code (`codeMonsters.ts`): boss và bộ xương, hiệp sĩ đã có model thật từ trước. Slime, sói, dơi, golem và bóng ma đã chuyển sang model Tripo tĩnh (không rig, chiến đấu bằng code qua `buildBeast`, mục 5 ngày 10/12). Còn lại bản code cho các biến thể slime (bog, rock), titan và kẻ ăn tro nhỏ; thay bằng model có rig cần Tripo (tạo + rig mỗi con) và clip hoạt ảnh, tốn kém hơn nhiều.
- Giai đoạn lúa non (mầm, lớn dần) vẫn là thân xanh dựng bằng khối.

**Chưa đo sau các thay đổi này:** draw call, số tam giác, thời gian khởi động và dung lượng bản build (thêm khoảng 2,2 MB model). Cần đo lại trên máy yếu (xem mục 3).

**Kiểu nhân vật Chibi đã bỏ (10/12):** menu không còn nút "Nhân vật: Thực tế/Chibi"; mọi cư dân dùng model thật. KayKit còn lại chỉ làm dự phòng cho cư dân chưa có model thật (ếch, gà mái, tượng, Sahrem), quái bộ xương và hiệp sĩ, vũ khí cầm tay, đồ trang trí và thùng/hòm/rương.

**Đồ trang trí KayKit thay bằng Blender (10/12):** bộ 1 (ghế đẩu, bí ngô, đèn đứng, đuốc, hòm, thùng, ván, gỗ, bàn: `assets/pipeline/props/decor.py`) và bộ 2 (cờ, biển chỉ đường, nghĩa địa và đồ halloween, các chồng thanh sắt/đồng/gạch/đá/vải, băng rôn, chai, nến, tiền, kệ, kiếm và khiên, cung, ống tên: `decor_own.py`, 31 món trong một file `own_decor.glb`). Còn dùng KayKit cho vũ khí cầm tay của nhân vật, các nhân vật dự phòng và bộ xương.
