# Thiết kế đồ họa thế giới (đề xuất, chờ duyệt)

**Trạng thái:** đề xuất ngày 2026-12-17. Chủ dự án đã chọn hướng A (semi-realistic thống nhất) và camera 3D góc nhìn thứ 3 mặc định; xem mục 9 cho phần đã làm. Mục 4 có thể mâu thuẫn với quyết định 1 và 8 trong `GRAPHICS_ARCHITECTURE.md` (semi-realistic, không phong cách vẽ); chỉ đổi hai quyết định đó nếu chủ dự án chọn hướng B ở mục 3.
**Vì sao có tài liệu này:** các vòng chỉnh thông số gần đây (nắng xiên, bóng, AO, vành đai rừng, màu hoàng hôn) chỉ nâng điểm chấm mù từ khoảng 6 lên khoảng 7 trên thang 10, và chủ dự án thấy chưa đạt kỳ vọng. Cần một thiết kế có cấu trúc thay vì tiếp tục chỉnh từng núm.

## 1. Chẩn đoán: vì sao các thay đổi chưa đủ

Đây là đánh giá của người làm, dựa trên ảnh chụp và các vòng chấm mù, không phải kết luận đã kiểm chứng trên GPU thật.

1. **Chỉnh núm, không đổi cấu trúc.** Mỗi vòng đổi một đại lượng (hướng nắng, độ đậm bóng, độ mạnh AO, màu nền ngoài rìa). Các đại lượng này đúng hướng nhưng nhỏ; điểm nhích 0.5–1.
2. **Nhiều phong cách trong một khung hình.** Cây texture thực tế (sồi, liễu), nhân vật chibi, nhà kho hoạt hình, cây low-poly ngoài rìa, nền cỏ ảnh chụp. Không bộ chỉnh ánh sáng nào làm chúng thành một thế giới. Đây là nguyên nhân lớn nhất, và các vòng trước không chạm tới.
3. **Không có thứ bậc thị giác.** Quảng trường làng, nhà quan trọng và nhân vật chính không nổi hơn thảm cỏ và cây xung quanh. Cảnh đọc ra "nhiều thứ đặt trên một tấm nền", không có tâm.
4. **Chân trời bị vá, không được thiết kế.** Vùng ngoài rìa là mặt đất phẳng được thêm đồi và rừng sau, thay vì có các lớp xa-gần rõ ràng.
5. **Thước đo hẹp.** Giám khảo chấm 4–7 cho mọi thứ, cùng một góc nhìn; chênh 1 điểm là ồn. Không có ngân sách hiệu năng đo trên GPU thật.

## 2. Bài học từ các tham chiếu (phần đã đọc được)

Nguồn: `earthtojake/swingverse` (MIT; đọc README, `wash.frag`, `finish.frag`, `light.js`, `paper.js`, `swatches.js`, `sky.js`, `shadows.js`, `batch.js`, `trees.js`, `blocks.js`, `details.js`), bài mht-tech về môi trường 3D, và "Một Ngày Rong Chơi". **Chưa đọc:** `index.js`, `look.js`, `aerial.js`, `palette.js`, `street/map.js`, `trees/avenues.js`. Không tuyên bố điều chưa đọc.

| Quan sát | Ý nghĩa cho Starlight |
| --- | --- |
| Swingverse đưa **mọi bề mặt qua một shader chung** (`wash.frag`) rồi một lượt hoàn thiện chung (`finish.frag`: viền mực theo độ sâu, lệch màu, tia sáng, vignette, hạt, đường cong tông màu). | Phong cách đến từ **một mô hình tô bóng thống nhất**, không từ độ chi tiết của từng model. Đây là cách trị vấn đề 2 ở mục 1. |
| Bảng màu hữu hạn: vùng bóng nghiêng tím, vùng nắng nghiêng hồng đào; trời có dải màu cố định cho từng giờ. | Cần một **kịch bản màu** (colour script) cho từng giờ, ghi thành hằng số, không để mỗi hệ thống tự chọn màu. |
| Bóng của vật tĩnh được **bake** độ phân giải rất cao; chỉ vật động mới cập nhật mỗi khung. Mỗi đỉnh có AO nướng sẵn. | Hợp với tier thấp: bóng tĩnh bake, AO đỉnh bake, SSAO chỉ để bổ sung. |
| Cây, nhà là **mesh gộp theo lô** (một draw call cho cả họ cây); màu từng cây lấy từ một bảng màu theo khu vực ("district"), biến thiên được gieo hạt theo vị trí. | Rừng thành khối, màu theo vùng sinh thái; ngẫu nhiên tái lập được. |
| Chi tiết xa được vẽ bằng cách **cắt cuối index buffer** (phần chi tiết nhất xếp sau cùng). | LOD rẻ, không cần mesh LOD riêng. |
| Bầu trời là một vòm có bảng màu riêng, mặt trời, trăng, sao phụ thuộc biến `night`. | Thay vì màu clear + mặt phẳng cỏ, cần **vòm trời** và các **lớp chân trời**. |
| Bài mht-tech: giữ nguyên model, chỉ đổi môi trường (cây, trời, khí quyển, ánh sáng, bóng, AO) đã đổi hẳn cảnh; bài cũng nhắc các lớp này tốn hiệu năng (không ghi số cụ thể ở đây vì chưa kiểm lại). | Mỗi lớp môi trường phải có **ngân sách** và phải đo. |

**Không rút ra được từ các nguồn:** cách Swingverse làm địa hình, cây ngoài rìa, hay chân trời (không có thư mục địa hình; thành phố tự dựng). Phần chân trời của Starlight phải tự thiết kế.

## 3. Quyết định hướng nghệ thuật (cần chủ dự án chọn)

| | A. Semi-realistic thống nhất (hiện tại) | B. Stylized/painterly thống nhất |
| --- | --- | --- |
| Ý | Giữ tài liệu kiến trúc. Ép mọi asset về một bảng vật liệu, bóng, AO, chân trời thật. | Đổi sang kiểu "vẽ": mô hình tô bóng chung, màu theo bảng, viền mực nhẹ, hạt giấy. |
| Ưu | Không phải sửa tài liệu; các model hiện có dùng lại nhiều hơn. | Che được sự không đồng đều giữa các asset; dễ ra "một thế giới"; rẻ trên GPU yếu. |
| Nhược | Cây và vật liệu texture hiện nay lem; khó đạt một phong cách duy nhất với asset trộn. Điểm khó nâng. | Phải đổi quyết định 1 và 8; phải thay hoặc xử lý lại cây, texture đất; nguy cơ mất "cảm giác thật" mà chủ dự án từng chọn. |
| Rủi ro | Tốn công asset Blender. | Có thể không hợp gu; cần thử nhỏ trước. |

**Đề xuất:** thử B bằng một cờ (`?look=paint`) trong 2–3 ngày công, so bằng mắt và chấm mù với A trước khi chọn. Các mục 4–6 dưới đây dùng được cho cả hai hướng, trừ mục 4.2.

## 4. Thiết kế

### 4.1 Kịch bản màu (cả hai hướng)

Một bảng hằng số duy nhất (`packages/runtime/src/world3d/palette/colourScript.ts`, chưa có) cho từng giờ: màu nắng, màu bóng, ánh sáng nền, chân trời, thiên đỉnh, mật độ khói, màu bóng đổ. Quy tắc: nắng ấm, bóng lạnh và hơi tím; vật ở xa nhạt dần về màu chân trời. Giá trị khởi điểm (chưa chỉnh, cần thử):

| Giờ | Nắng | Bóng | Chân trời | Thiên đỉnh |
| --- | --- | --- | --- | --- |
| Ngày | `0xfff0d8` | `0x6f86c8` | `0xbcd0e6` | `0x4f7fc4` |
| Hoàng hôn | `0xffa055` | `0x7a5aa8` | `0xf0a080` | `0x3a3f8f` |
| Đêm | `0x8fa6e8` (trăng) | `0x2a3566` | `0x1a2142` | `0x0b1030` |

### 4.2 Hướng B: lượt "paint" dùng chung (thử trước bằng cờ)

Thứ tự lượt (đã có SSAO, grade, FXAA trong `post.ts`; thêm hai lượt):

1. Cảnh PBR như hiện nay.
2. SSAO (hiện có; tier standard trở lên).
3. **Viền mực:** phát hiện biên theo độ sâu và pháp tuyến; nét mảnh, màu xanh-nâu tối, không đen; mờ dần theo khoảng cách. Cần depth/normal có sẵn từ geometry buffer của SSAO.
4. **Khói theo độ sâu (aerial perspective):** vật xa nhạt về màu chân trời. Thay cho sương mù chỉ có ở chế độ 3D.
5. Grade hiện có, thêm hạt giấy rất nhẹ.
6. FXAA.

Chấp nhận: bản `?look=paint` thắng bản mặc định trong chấm mù ở ngày, hoàng hôn và đêm, **và** chi phí thêm không quá một lượt toàn màn hình ở tier standard.

### 4.3 Bố cục và thứ bậc thị giác (cả hai hướng)

- **Quảng trường làng là tâm:** ánh sáng và độ tương phản cao nhất ở quanh giếng, bảng thông báo, nhà chính; giảm tương phản và độ bão hòa về phía rìa (vignette theo thế giới, không chỉ theo màn hình).
- **Ba lớp sâu:** tiền cảnh (vật gần camera, hơi tối, che một phần), trung cảnh (làng, rõ nhất), hậu cảnh (đồi, rừng, nhạt và xanh dần). Mỗi lớp có giá trị sáng khác nhau.
- **Quy tắc giá trị:** ba mức sáng (sáng, vừa, tối) đọc được khi chuyển ảnh sang đen trắng.

### 4.4 Chân trời và ngoài rìa

- Thay mặt phẳng cỏ bằng **vòm trời** có bảng màu (mục 4.1), mặt trời, đêm có sao.
- **Hai đến ba lớp đồi** ở phía xa camera, mỗi lớp nhạt và xanh hơn lớp trước (hiện chỉ có một lớp đồi).
- **Rừng thành khối** ở lớp xa, cây lẻ chỉ ở dải sát mép. Quy tắc từ vòng thử thất bại: cụm tán đặt trong dải 3–15 ô sát mép phải **dày**, không để cụm lẻ loi.
- Chỉ đặt vật cao ở phía xa camera (x < 0 hoặc z < 0), như `edge.ts` hiện làm.

### 4.5 Thảm thực vật và đất

- **Cây theo khối và theo vùng:** mỗi vùng (làng, rừng, bờ sông) có họ màu riêng, gieo hạt theo vị trí để tái lập. Một số cây "chủ" to hơn tạo nhịp.
- **Đất theo mảng màu lớn,** không vân ảnh chụp (bản `?look=clean` đã thử: `FINE`, `BUMP`).
- Ưu tiên bake AO vào đỉnh cho cây và công trình tĩnh, SSAO chỉ bổ sung.

### 4.6 Asset

- Bảng vật liệu hữu hạn (gỗ, đá, ngói, vải, cỏ, nước) dùng chung cho mọi asset mới; mỗi asset mới phải qua kiểm tra "đứng cạnh nhà mẫu mà không lạc phong cách".
- Quy tắc Blender-first giữ nguyên; Tripo chỉ fallback, duyệt tay.
- Danh sách asset **phải thay hoặc xử lý lại** (đề xuất, cần xem lại): cây sồi/liễu texture lem, texture đất ảnh chụp.

## 5. Ngân sách hiệu năng (đề xuất, chưa đo trên GPU thật)

Số hiện đo ở làng bằng SwiftShader (không có ý nghĩa cho FPS): khoảng 867 draw call, khoảng 3,7 triệu tam giác (trước các vòng gần đây là 560 và 3,0 triệu). **Việc đầu tiên:** chạy `npm run bench:render` trên máy thật ở ba tier và ghi FPS. Ngân sách tạm đề xuất, sửa sau khi có số đo:

| Tier | Mục tiêu | Draw call (làng) | Tam giác hiện (làng) |
| --- | --- | --- | --- |
| lite | 60 fps | ≤ 500 | ≤ 1,5 triệu |
| standard | 60 fps | ≤ 900 | ≤ 3 triệu |
| high | 60 fps | ≤ 1.200 | ≤ 5 triệu |

Mỗi thay đổi lớn ghi lại draw call, tam giác và thời gian khung hình vào mô tả commit.

## 6. Cách đo (đổi so với trước)

1. **Chỉnh theo bước lớn, không theo núm.** Một vòng = một gói thiết kế (vd. "vòm trời và ba lớp đồi"), không phải một hằng số.
2. **Bộ ảnh cố định:** làng, quảng trường, bờ sông, rừng, mép bắc, cùng ngày/hoàng hôn/đêm, camera iso và 3D. Không chấm một góc.
3. **Thang chấm theo rubric** (bố cục, ánh sáng, vật liệu, chiều sâu, nhất quán phong cách), mỗi mục có ví dụ điểm 3 và điểm 9; lưu ảnh mốc.
4. **Ảnh đích** (nội bộ) cho từng hướng để chấm "gần đích bao nhiêu".
5. **Quy tắc dừng:** hai vòng liền không tăng điểm thì đổi cách tiếp cận, không chỉnh tiếp.
6. **Đo trên GPU thật** trước khi gộp.

## 7. Lộ trình

| Giai đoạn | Nội dung | Chấp nhận |
| --- | --- | --- |
| G0 | Đo GPU thật ở ba tier; chốt ngân sách; chốt hướng A hay B (mục 3) | Có bảng số đo; chủ dự án chọn hướng |
| G1 | `?look=paint` thử nghiệm (mục 4.2) và kịch bản màu (4.1) | Chấm mù thắng ở ngày, hoàng hôn, đêm |
| G2 | Vòm trời, 2–3 lớp đồi, khói theo độ sâu, rừng khối (4.4) | Chấm mù + không vượt ngân sách |
| G3 | Cây và đất theo khối/vùng (4.5); xử lý asset lệch phong cách (4.6) | Bộ ảnh cố định đồng đều ≥ 8 ở rubric mục "nhất quán" |
| G4 | Bố cục và thứ bậc (4.3); UI và bản đồ đồng bộ phong cách | Bộ ảnh cố định ≥ 8 |

## 8. Câu hỏi cần chủ dự án quyết

1. Hướng A (semi-realistic thống nhất) hay B (painterly thống nhất)? Nên thử B bằng cờ trước.
2. Có chấp nhận thay hoặc làm lại cây sồi/liễu và texture đất không?
3. Máy thật nào dùng để đo hiệu năng (GPU, trình duyệt)?
4. Có dùng ý tưởng từ Swingverse (cấu trúc, không chép mã) không? Nếu lấy mã thì phải giữ thông báo MIT.

## 9. Đã làm (cập nhật 2026-12-17, điểm là điểm thấp nhất của hai giám khảo mù, bản mới so với bản trước)

Mỗi dòng là một commit trên nhánh `claude/beautiful-allen-xzm2pd`. Điểm không so trực tiếp được giữa các dòng, vì mỗi lần chấm là một bộ ảnh riêng. Chưa có số đo trên GPU thật.

| Việc | Kết quả chấm mù |
| --- | --- |
| Camera 3D góc nhìn thứ 3 làm mặc định (iso vẫn bật được bằng `?camera=2.5d`) | không chấm |
| Vòm trời, sương theo giờ, SSAO bỏ qua vật xa hơn 45 đơn vị | ngày 6.5 vs 4, hoàng hôn 7 vs 4.5 |
| Ba dãy đồi sau mép bản đồ | ngày 6.5 vs 5.5, hoàng hôn 6.5 vs 5.5 |
| Làm mờ vật giữa camera và nhân vật (cây sát ống kính) | không chấm |
| Rừng sát mép dùng cây model của làng | ngày 7 vs 6, hoàng hôn 6.5 vs 6 |
| Làm mềm ranh giới bản đồ (hạt cỏ, tông màu, tấm nền) | ngày 3D 6 vs 4, ngày iso 6 vs 4 |
| Albedo đất ngoài rìa lúc hoàng hôn không còn hồng | cạnh tây 6.5 vs 5.5, giữa làng hòa |
| Nắng ấm hơn, rừng xa xanh hơn, phản chiếu đất hoàng hôn ấm hơn | ngày 6.5 vs 6, hoàng hôn 6.5 vs 6 |
| Trăng sáng hơn (đêm) | thua 6 vs 6.5, đã hoàn lại |

**Còn lại:** mọi cảnh vẫn dưới 9. Mức tăng của các vòng gần đây chỉ khoảng 0.5 điểm, nên theo quy tắc dừng cần đổi cách tiếp cận. Việc chưa làm: đo FPS trên GPU thật (container này không có GPU), asset lệch phong cách (nhân vật và quái trong ảnh chụp bench; cần Blender hoặc duyệt tay, container này không có Blender), hạt cỏ ngoài rìa còn lấp lánh ở xa, đường WebGPU chưa chạy (plugin hạt mặt đất chỉ có shader WebGL).
