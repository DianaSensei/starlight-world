# Dream loop: vòng lặp "ảnh đích → sửa game → chấm mù"

**Trạng thái:** công cụ chụp và chấm mù đã có (`tools/dreamloop/`); các bước dùng AI tạo ảnh là thủ công, chưa tự động.
**Nguồn ý tưởng:** quy trình chia sẻ công khai của một tác giả làm game Three.js bằng agent (ảnh đích do AI vẽ lại ảnh chụp màn hình, agent sửa game để đuổi theo, chấm điểm mù trước/sau). Tài liệu này chỉ lấy những phần hợp với các quyết định đã chốt trong `GRAPHICS_ARCHITECTURE.md` mục 1.

## Cái gì giữ nguyên, cái gì thêm

| Quy trình gốc | Ở Starlight World |
| --- | --- |
| Three.js | Giữ **Babylon.js** (đã có `render-babylon`, `QualityProfile`, tier). Không đổi engine. |
| Tripo 3D cho mọi mô hình | Giữ quyết định: **Blender trước**, Tripo chỉ là fallback, mỗi lần dùng phải duyệt tay và ghi chi phí (`assets/pipeline/README.md`, `assets/LICENSES.md`). |
| Ảnh đích do Seedream vẽ | Dùng làm **tham chiếu nội bộ**, không đưa vào build. Nếu từ ảnh đó dựng mô hình thì ghi nguồn vào `SOURCES.md`. |
| Nhiều agent song song | Dùng được, theo ranh giới gói (xem "Chia việc"). |
| Chấm mù trước/sau bằng ảnh 4K | Làm bằng `tools/dreamloop`. Khớp nguyên tắc "đo trước, sửa sau" (mục 2.6 của `GRAPHICS_ARCHITECTURE.md`). |

## Vòng lặp

1. **Chụp bản gốc.** Cùng cảnh, cùng tier, cùng camera:
   `node tools/dreamloop/capture.mjs --out=/tmp/dl/before --scenes=day,night,rain,wide --tier=high`
2. **(Tuỳ chọn) Ảnh đích.** Đưa ảnh chụp vào công cụ tạo ảnh với lệnh "làm đẹp hơn nhưng giữ NGUYÊN góc máy, khung hình, bố cục, tư thế". Ảnh này là đích để so, không phải asset.
3. **Sửa game để đuổi theo ảnh đích.** Mỗi lượt sửa là một PR nhỏ, có cờ/đường lùi (mục 2.7), không phá luật chơi hay protocol.
4. **Chụp lại** với đúng tham số bước 1 vào `/tmp/dl/after`.
5. **Đóng gói chấm mù:**
   `node tools/dreamloop/blind.mjs pack --before=/tmp/dl/before --after=/tmp/dl/after --out=/tmp/dl/blind`
   Cặp ảnh được gán nhãn X/Y ngẫu nhiên; bản đồ nằm trong `key.json`.
6. **Hai giám khảo độc lập** (hai agent mới, không có ngữ cảnh) chỉ nhận `<cảnh>/X.png`, `<cảnh>/Y.png` và `JUDGE_PROMPT.md`, trả JSON. **Không đưa `key.json`.**
7. **Tính điểm:**
   `node tools/dreamloop/blind.mjs score --key=/tmp/dl/blind/key.json --judge=j1.json --judge=j2.json --target=9`
   Quy tắc: điểm mỗi cảnh là **thấp hơn** của hai giám khảo; chỉ **giữ** thay đổi nếu không giám khảo nào thích bản cũ (thắng hoặc hòa). Mã thoát 0 = giữ, 1 = bỏ. Mục tiêu trung bình 9/10.
8. Lặp lại từ bước 3 cho đến khi đạt mục tiêu hoặc không còn thay đổi thắng.

Cảnh chụp lấy từ `apps/web/bench.html` (các cảnh `day,night,rain,snow,wide,crowd`), nên ảnh lặp lại được. Thêm cảnh mới thì thêm vào trang bench, không viết trang riêng.

## Chia việc cho nhiều agent

Mỗi agent giữ một vùng file, không sửa file của agent khác:

| Mảng | Vùng file |
| --- | --- |
| Ánh sáng, hậu kỳ, thời tiết | `packages/render-babylon` |
| Cảnh, vật liệu, thiên nhiên | `packages/runtime/src/world3d` |
| Nhân vật, quái, hoạt ảnh | `packages/runtime` (nhân vật), `assets/pipeline` |
| Giao diện | `packages/ui`, `docs/game/UI_RULES.md` |
| Âm thanh | phần âm thanh của `packages/runtime` |

`packages/sim`, `packages/content`, `packages/net-protocol` **không** thuộc vòng này: đổi chúng làm đổi luật hoặc giao thức mà `starlight-game-server` đang ghim. Nếu một lượt sửa buộc phải đổi chúng, dừng lại và hỏi.

## Giới hạn cần biết

- Chụp trên máy không có GPU (SwiftShader) cho ảnh đúng hình nhưng rất chậm (khoảng 0,4 fps) và không dùng để đo hiệu năng. Số hiệu năng vẫn lấy từ `npm run bench:render` trên máy có GPU.
- Giám khảo AI có thể thiên vị; vì vậy dùng hai giám khảo, lấy điểm thấp, và vẫn cần người xem lại ảnh trước khi nhận.
- Ảnh đẹp chưa phải game đẹp khi chơi: sau mỗi đợt vẫn chạy `npm run bench:render` và thử chơi thật.
