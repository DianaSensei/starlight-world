# Canon Thủ Hộ, phản diện, boss và quái cho thread thiết kế (2026-12-04)

Cùng quy ước với `CHARACTER_CANON_FOR_DESIGN.md`. **[canon]** là đã có trong game hoặc tài liệu (kèm đường dẫn), **[đề xuất]** là thread cốt truyện chọn thêm, **[model]** là điều thấy trong builder `blender/build_game.py` và `build_bosses.py`. Đường dẫn tính từ `plugins/village-rpg/` của repo developer-desktop-miniapp.

Hai chỗ lệch cần quyết trước khi vẽ (mục 5 giải thích):
1. **Kalrath** trong game là một người đàn bà, nhưng builder và docstring ghi "dragon-man ... his".
2. Các boss trong `combat.json` (Mẹ Đầm, Cự thạch, Rồng Tro, Vua Xương, Nữ Hoàng Băng) là boss của truyện Han cũ, chưa gắn rõ với Thủ Hộ.

---

## 1. Mười ba Thủ Hộ và phản diện

Quy tắc chung [canon, `STORY_BIBLE.md` B2, B14]: mỗi Thủ Hộ là thần, rồng, rắn hoặc quỷ đã thề giữ cổng, không hoàn toàn tốt xấu. Mức kinh dị vừa: gợi hơn tả, không tả máu chi tiết. Mắt Thủ Hộ cổ (Veyra, Ordun) màu vàng; Thủ Hộ trẻ hơn thì mắt phát sáng màu riêng.

### Veyra (Mùa 1, xà thần) · model `veyra`
- **Hình dạng** [canon `MONSTER_BRIEF.md`, `dialogues.json: veyra_talk`]: con rắn khổng lồ quấn quanh cả khu rừng, thân là các cột đá ranh giới cổ, vảy là rễ cây, đầu đặt xuống đất. [model] nằm hình chữ S, dài khoảng 9 m, thân dày khoảng 1 m.
- **Màu** [model]: đá xám ấm, rêu xanh, rễ nâu; mắt vàng phát sáng.
- **Bắt buộc**: thân nhìn như một dãy cột đá nối nhau (người chơi tìm "cột thứ mười hai" trong truyện); mắt vàng.
- **Biểu cảm**: không muốn nhớ, mệt, nửa tỉnh. Mắt nhắm hờ.
- **Không được lộ sớm**: Veyra là Thủ Hộ Cổng Rừng và bị Giáo hội rút cống phẩm. Ở Mùa 1 chỉ lộ "rắn", chưa lộ rằng cột đá là cổng.
- **Không đánh** (chỉ nói chuyện), nhưng clip đòn đã có để dùng cho Bóng Hư nếu giết.

### Naiya (Mùa 2, Mẫu Thủy) · chưa có trong `output-game`
- **Hình dạng** [canon `MONSTER_BRIEF.md`]: người đàn bà khổng lồ nằm nửa chìm trong vũng nước, da xanh xám, tóc là rong rêu, mắt đục. [canon `STORY_SEASONS.md` 2.3] bị nhiễm độc, đau, "còn một nửa tỉnh táo".
- **Màu**: da chỗ xanh chỗ xám, rong rêu xanh sẫm.
- **Bắt buộc**: nửa thân chìm trong nước (cần mặt nước trong cùng cảnh); mắt đục; tóc rong rêu.
- **Biểu cảm**: đau nhưng hiền. Kết giao thì nước trong và mắt dần sáng.
- **Không lộ sớm**: nguồn nhiễm là Giáo hội hút Mạch của đầm; ký hiệu quỷ ở xưởng (T13).
- **Model**: hiện chỉ có bản creature trong character-kit; cần bản chibi đúng cỡ "rất lớn", cùng phong cách bộ `output-game`. [đề xuất] hai biến thể vật liệu: nhiễm độc (xám đục, vệt đen ở tay) và trong sạch (xanh nhạt).

### Ordun (Mùa 3, cự thạch) · model `ordun`
- **Hình dạng** [canon]: tảng đá cao bằng nhà, khắc hình người ngồi, bị xích đá nối xuống cỗ máy; mắt vàng. [model] cao khoảng 4 m khi ngồi, cổ tay xích xuống đất, không đứng dậy.
- **Màu** [model]: đá xám, rêu xanh, xích sắt tối, nét khắc sẫm.
- **Bắt buộc**: tên **Marik** khắc dưới đáy tảng (đáp án kết giao, mảnh khắc f07 "Marik tạc ta khi tuyết chưa tan"). Chỗ khắc phải nhìn thấy được từ phía dưới. Xích nối vào cỗ máy đá.
- **Biểu cảm**: tức vì đau; kết giao thì mắt dịu.
- **Không lộ sớm**: ông bị buộc làm nguồn năng lượng cho cỗ máy của Hội kín và Giáo hội (công trình 2/6).
- **Không đánh**: chỉ nói chuyện [canon `STORY_STATUS.md`].

### Kalrath (Mùa 4, Rồng Tro) · model `kalrath` (xem mục 5)
- **Hình dạng** [canon `dialogues.json: kalrath_talk`]: "một người đàn bà khổng lồ, da đỏ sẫm như than, nằm quanh ngọn lửa như thể đang ôm nó. Quanh cổ bà là một chuỗi ấn, mỗi ấn sáng yếu ớt như mắt người sắp ngủ." [model] sọ rồng có sừng, cánh gập, đuôi nặng, các đường nứt phát sáng.
- **Màu** [model]: vảy đỏ than, bụng cam nhạt, sừng đen, nứt lửa cam; ấn vàng đồng.
- **Bắt buộc**: chuỗi ấn của Giáo hội quanh cổ (ấn sáng yếu); tư thế nằm ôm ngọn lửa; vảy là thứ cô cho bạn (vảy ký ức), nên có một chỗ vảy sáng hơn.
- **Biểu cảm**: buồn, mệt, hiền; cười đúng một lần khi xích bị phá.
- **Không lộ sớm**: cô bị giữ chứ không giữ. Chỉ lộ khi vào cảnh gặp.
- **Kết giao**: xích rời khỏi cổ, cô đứng dậy; cần clip hoặc pose đứng.

### Sahrem (Mùa 5, thần cát) · model `sahrem`
- **Hình dạng, màu, chi tiết** [model + đề xuất, `STORY_S5_S12.md`]: pho tượng sa thạch đỏ cao 3,2 m ngồi xổm, khăn trùm xanh thẫm, đai vàng ở cổ tay, cổ chân, thắt lưng; mắt và ngực là ký tự xanh phát sáng; mười viên đá cát bay quanh eo.
- **Bắt buộc**: **vòng đá có đủ 12 vị trí, bỏ trống 2** (mười viên là mười giờ còn lại). Ký tự ngực là mặt đồng hồ.
- **Biểu cảm**: nhìn mọi thời gian cùng lúc, mắt không nhìn vào bạn mà nhìn qua bạn. Kết giao thì viên thứ mười một quay lại vòng.
- **Không lộ sớm**: ông biết bạn đã tới nhiều lần (T11/T12). Chỉ hé qua lời thoại, model không cần dấu hiệu.
- Đã [canon] ở mức tên, vùng, đồng hồ cát vỡ (`STORY_BIBLE.md`); phần còn lại là đề xuất.

### Lilune (Mùa 6, hoa thần) · model `lilune`
- **Hình dạng** [model + đề xuất]: cao 2,3 m, da vỏ cây, vương miện mười hai cánh hoa hồng quanh một nụ phấn vàng, váy lá hai sắc xanh, dây leo quấn tay, gậy gỗ nở sáu cánh hoa quanh hạt phấn.
- **Bắt buộc**: nụ phấn vàng giữa vương miện (đóa hoa lớn nhất thung lũng); hạt phấn ở đầu gậy (đời của người hiến đầu tiên).
- **Biểu cảm**: dịu, như hát; không bao giờ cau mày. Khi nói về việc bị ép hiến, cánh hoa khép lại một nửa.
- **Không lộ sớm**: bông hoa là đời người bị thu. Ở Mùa 6 người chơi chỉ thấy "hoa lạ nở bất thường", chưa biết mỗi bông là một đời.

### Mairo (Mùa 7, hải long) · model `mairo`
- **Hình dạng** [model + đề xuất]: rồng nước nhô khoảng 2,9 m khỏi mặt hồ, đuôi nằm dài trên mặt nước; vảy xanh ngọc, bụng ngà, sừng ngà ngắn cong về sau; hai vây sườn phát sáng.
- **Bắt buộc**: vây phát sáng rung khi cô "nói" (mặt hồ gợn thành chữ, hiệu ứng nước của game); phản chiếu mặt hồ.
- **Biểu cảm**: bình thản, nghiêng đầu như hỏi.
- **Không lộ sớm**: cô đã đọc khế ước gốc, biết dòng thứ mười ba. Không có dấu hiệu ngoại hình nào được phép nói trước.

### Vorth (Mùa 8, quỷ tham) · model `vorth` + dạng giả
- **Dạng thật** [model + đề xuất]: quỷ béo da tím cao khoảng 2,6 m, hai sừng xoắn như vỏ ốc, mắt xanh ngọc phát sáng, miệng cười kín răng vàng, xích xu vàng to quanh cổ, huy chương vàng to bằng bàn tay, tay trái kéo bao tải đầy giấy khế ước, hoofs đen.
- **Dạng giả "Ông Chủ Vườn"** [đề xuất]: đàn ông trung niên áo gấm **tím**, cười hiền, **huy chương vàng cùng kiểu** trên ngực, cầm sổ. Hai dạng bắt buộc chung: màu tím áo = màu da quỷ, huy chương giống hệt, nụ cười giống hệt. Người chơi mới nhìn ra ở cảnh trả giá.
- **Biểu cảm**: lễ độ, không bao giờ nhăn mặt; dạng thật vẫn cười.
- **Không lộ sớm**: ông là quỷ, và vườn quả là nơi Lira chết. Ở 8.1 chỉ lộ "ông chủ vườn"; ở 8.2 mới đổi dạng.
- Mỗi đồng xu trên xích là một khế ước nhỏ (chi tiết nhìn gần).

### Terrahn (Mùa 9, thần mùa) · model `terrahn`
- **Hình dạng** [model + đề xuất]: cao 2,7 m; gạc hươu đầu nhánh mọc lá bốn mùa (phải: xuân, hạ; trái: thu, đông); mặt nạ trắng che từ trán tới môi; áo bốn phần xanh, vàng, cam, trắng; bốn quả cầu mùa bay quanh vai (cầu mùa đông sáng nhất); gậy gỗ vòng vàng.
- **Bắt buộc**: mặt nạ (là mặt nạ Lễ Mùa Giáo hội đeo cho ông); cầu mùa đông sáng nhất (thế giới đang tàn). **Biến thể không mặt nạ** cho cảnh kết giao: mặt một ông già nông dân, nếp nhăn, mắt mệt.
- **Biểu cảm**: mộc, mệt, chậm; khi tháo mặt nạ thì thở ra.
- **Không lộ sớm**: hạt là cống phẩm hóa. Ở 9.1 chỉ lộ "mảnh giống đốt ngón tay trong hạt".

### Ossuar (Mùa 10, vua xương) · model `ossuar`
- **Hình dạng** [model + đề xuất]: bộ xương vua cao khoảng 2,65 m, ngồi trên **ngai rễ sồi**; vương miện vàng mọc hai nhánh sồi còn vài lá xanh (màu xanh duy nhất trong rừng); hốc mắt lửa xanh nhạt; áo choàng xanh rêu rách, giáp nâu cũ; **đại kiếm cắm xuống đất trước ngai**, ông chưa từng rút.
- **Bắt buộc**: ngai, kiếm cắm đất (là ranh giới sống chết), lá xanh trên gạc.
- **Biểu cảm**: bộ xương nên biểu cảm đến từ tư thế và lửa mắt: nghiêng đầu chậm, lửa mắt dịu khi nói về Lira.
- **Không lộ sớm**: ông biết ranh giới rạn từ ngày bạn mở cổng; Seramis nhận một phần mỗi người chết (T9). Hook Mùa 9 cho thấy "sứ xương" đưa thư: một bộ xương nhỏ cầm thư (tiêu chuẩn riêng, xem mục 3).

### Aelith (Mùa 11, sứ giả gió) · model `aelith`
- **Hình dạng** [model + đề xuất]: cao 2,2 m, **bay** cách cỏ một sải tay; mũ trùm xanh đậm, mặt nạ trắng trơn khe mắt sáng vàng, hào quang vàng mảnh, áo trắng nhiều lớp, gậy vàng gắn tù và, tay ôm cuộn giấy.
- **Bắt buộc**: cuộn giấy (bản gốc Thập Nhị Ngôn); tù và (vật phẩm đổi tên Tù Và Aelith).
- **Biểu cảm**: không có mặt, nên biểu cảm đến từ cổ tay, vai và độ rủ của áo; khe mắt sáng mờ khi buồn.
- **Không lộ sớm**: cô không có mặt thật, và nói mọi thứ như thơ, nhưng không nói "ngươi đã viết" trước Mùa 11.

### Mordhain (Mùa 12, quỷ vương) · model `mordhain`, hai dạng
- **Tàn ảnh** (Đầm Sâu) [đề xuất]: cùng hình dáng model nhưng vật liệu bóng tối đặc, chỉ thấy viền: đôi sừng lớn, gai vương miện, vai giáp; lửa trên áo và kiếm tắt. Là phần người còn lại của ông.
- **Thân thật** (Cổng Gốc) [model]: cao 3,3 m, da đỏ, giáp gai đen, sừng lớn, tim lửa trên ngực, áo choàng cháy viền, đại kiếm lửa.
- **Bắt buộc**: tàn ảnh dùng cùng silhouette để người chơi nhận ra khi thân thật xuất hiện.
- **Biểu cảm**: tàn ảnh nhẹ, như đọc luật; thân thật vẫn có thể có "khoảnh khắc người" khi nói về Điều Khoản 13.
- **Không lộ sớm**: ông không muốn diệt nhân loại và không phải Thủ Hộ. Trước Mùa 12 không được xuất hiện thân thật nào.

### Seramis (Cổng Gốc, Thần Trọng Tài) · model `seramis`
- **Hình dạng** [model + đề xuất]: cao 2,5 m, bay; đôi cánh lông trắng viền vàng, tóc vàng dài, hào quang, vòng vàng trên trán, áo trắng đai vàng. Gương mặt **trung tính, không giới** (mỗi người thấy một gương mặt họ tin nhất, nên model không được có nét quá riêng). Tay cầm **cán cân**, đĩa trái luôn nặng hơn (thay cho ngọn giáo trong model tạm).
- **Bắt buộc**: cán cân lệch; hào quang; không có nét giới.
- **Biểu cảm**: bình thản, "như một người vừa phải". Không bao giờ giận.
- **Không lộ sớm** [canon `STORY_SEASONS.md` bảng gài]: chỉ được hiện qua **ba ký hiệu quanh ngọn đèn** ở Mùa 0 và lời Ossuar (Mùa 10). Không dùng model Seramis trước Mùa 12.

---

## 2. Boss trong `combat.json` so với Thủ Hộ

Hiện `combat.json` là bảng boss cũ (trước truyện "Khế ước mười hai cổng": truyện Han và bảy ngọn lửa). Truyện mới dùng Thủ Hộ gặp bằng hội thoại, nên các boss này cần được gán một vai rõ. Dữ liệu: `ui/content/combat.json`, `ui/content/story.json` (`boss.swamp`, `boss.crag`, `boss.south`, `boss.cold`, `boss.final`), `docs/MONSTER_BRIEF.md` mục 2 ("các boss `bog_matron`, `crag_titan`, `ember_drake` là quái thật để đánh tùy chọn, không phải Thủ Hộ").

| id | Tên | Sprite game dùng | Quan hệ với Thủ Hộ | Đề xuất vai |
|---|---|---|---|---|
| `ember_eater` | Kẻ Nuốt Lửa | `ember_eater` | Không trùng | Boss Mùa 0: quái bóng tối đêm đầu. Là thứ "ăn ánh lửa", yếu khi đèn sáng. Giữ riêng, không phải Thủ Hộ. Model `ember_eater` đã có |
| `bog_matron` | Mẹ Đầm | `ember_eater` + màu xanh | **Gần Naiya** (chương 2.3 tên "Mẹ Đầm", Naiya bị nhiễm) | Đề xuất: **không phải Naiya**. Là "Nỗi đau của đầm", một hiện thân độc mà Naiya bị nhiễm tạo ra. Boss tùy chọn ở đầm, cần model riêng (người đàn bà bùn và rong rêu, cùng tông Naiya nhưng dữ). Naiya chỉ nói chuyện |
| `crag_titan` | Cự thạch | `titan` | **Gần Ordun** (bible gọi "cự thạch Ordun") | Đề xuất: **không phải Ordun**. Là "golem lớn của cỗ máy đá", do người áo xám dựng. Ordun bị xích nên không thể là quái chạy lung tung. Cùng chất liệu đá nhưng thân đứng, không có tên Marik, không xích |
| `cinder_lord` | Chúa Tàn Tro | `cinder_lord` | Không trùng (Mùa 4 vùng Đồng Tro) | Boss tùy chọn cho Đồng Tro. Model `cinder_lord` đã có (bazan, da đỏ sẫm, dung nham) |
| `ember_drake` | Rồng Tro | `ember_eater` + màu | **Gần Kalrath** | Đề xuất: **không phải Kalrath**. Rồng thú (không biết nói) canh Đồng Tro; Kalrath là người. Model `ember_drake` đã có |
| `bone_king` | Vua Xương | `knight` | **Gần Ossuar** (bible gọi "Vua Xương Ossuar") | Quyết định cần bạn. Đề xuất: bone_king là **dạng chiến đấu của Ossuar** khi chọn Giết (cùng model `ossuar`), không phải boss ngẫu nhiên. Lúc đó boss `boss-bone-king` ở rừng sồi chỉ xuất hiện nếu `ossuar_end = kill` |
| `frost_queen` | Nữ Hoàng Băng | `wraith` + màu lạnh | **Trùng tên Skadira** | Skadira chỉ nói chuyện, không đánh [canon]. Đề xuất: `frost_queen` là **ảo ảnh băng** do Skadira gọi ra ("dạng chiến đấu" là bóng, không phải bà). Khi đánh ảo ảnh thì Skadira vẫn ngồi nhắm mắt. Model: bóng nữ cao, băng, cùng gương mặt Skadira |
| `slime_king` | Vua Nhầy | `slime` + màu | Không trùng | Boss riêng, đầm lầy. Là slime khổng lồ, đội một vương miện bằng xương cá nhỏ (đề xuất, hài). Có thể biến thể từ slime |
| `alpha_wolf` | Sói đầu đàn | `alpha_wolf` | Không trùng | Boss riêng (Sera săn). Model đã có |

Tóm lại: chỉ **bone_king** và **frost_queen** cần một quyết định gắn với Thủ Hộ. Các boss còn lại độc lập; Thủ Hộ không đánh trừ khi chọn Giết (khi đó dùng chính model Thủ Hộ).

---

## 3. Quái thường

Mỗi nhóm cho biết **thân dùng chung** (game đổi màu bằng `tint` trong `combat.json`) và ngoại hình canon nếu có.

| Nhóm thân | Biến thể màu | Canon ngoại hình | Hé lộ, không tả |
|---|---|---|---|
| **slime** | `slime` Chất nhờn bóng; `bog_slime` (xanh rêu); `rock_slime` (xám đá); `slime_king` (xanh lục, boss) | Chỉ có tên | Không có |
| **wolf** | `wolf` Sói bóng; `frost_wolf` (trắng xanh); `ember_wolf` (đỏ cam); `alpha_wolf` (boss, thân riêng, mắt đỏ) | Sói tuyết và sói than hồng tràn Đồng Tro tùy lựa chọn Kalrath (`kalrath_end`) | Không có |
| **bat** | `bat` Dơi đêm | Chỉ có tên | Không có |
| **wraith** | `wraith` Bóng ma đèn tắt; `frost_queen` mượn (xem mục 2) | "Bóng tối ngoài rìa làng đêm đầu" [`MONSTER_BRIEF.md` mục 3]; "bóng ma đầm". Không thân người, không mặt | Không tả mặt |
| **skeleton / knight** | `bone_archer` (xương cung thủ), `bone_knight` (hiệp sĩ xương), `bone_king` (mượn); `enforcer` (Thanh Vệ); `grey_guard` (lính áo xám) | `enforcer`: lính giáp người, áo choàng xám, đuốc [`dialogues.json: night_scene`]. `grey_guard`: người áo xám của Ngón Tay Thứ Mười Ba, **vạch dấu bàn tay mười ba ngón** [`MONSTER_BRIEF.md`]. Hai loại này là **người**, không phải xương | Dấu mười ba ngón của `grey_guard` phải nhỏ, chỉ nhìn rõ khi lại gần (là manh mối T4: hai kiểu ký hiệu khác nhau trên bom) |
| **golem** | `golem` Tượng đá (thân nhỏ hơn `crag_titan`) | Chỉ có tên | Không có |
| **hybrid** | `hybrid` Người lai mất kiểm soát | Đang rơi về slime [`MONSTER_BRIEF.md`]. Canon: nạn nhân thí nghiệm cấm, bị lai người với rắn/rồng/quỷ ở xưởng đầm; nửa người nửa thú | **Hé lộ, không tả chi tiết**: không có mặt người rõ, không máu. Thân người co quắp, da nâu xanh có vảy (cùng tông Neris, là lý do Neris sợ) |
| **void_shade** | `void_shade` Bóng Hư | Đang rơi về slime [`MONSTER_BRIEF.md`]. Canon: quái Vùng Hư, **phản chiếu dấu vết G/T/K của người chơi** (`STORY_BIBLE.md` B18) | **Không tả đúng hình**: bóng đen mờ, hình dạng gợi con vật hoặc Thủ Hộ đã bị giết (gợi, không giống hệt) |
| **ember_eater / ember_drake / cinder_lord** | Xem mục 2 | | |

Thêm theo `STORY_S5_S12.md` (chưa có trong `combat.json`):
- `sand_wraith`, `sand_beetle` (Mùa 5): [đề xuất] bóng cát và bọ cát, cùng tông cát đỏ.
- `void_guardian_shade` (Mùa 7): [đề xuất] bóng của một Thủ Hộ **đã giết** (ví dụ bóng Veyra, Lilune), nhỏ hơn bản gốc, không mắt.
- **Sứ xương** (Mùa 9→10): [canon hook `STORY_SEASONS.md` Mùa 9] bộ xương nhỏ cầm thư của Ossuar; thân nhỏ, không đánh.
- **Người rỗng** (Mùa 7+): xem `CHARACTER_CANON_FOR_DESIGN.md` mục 1, đợt 4. Không phải quái.

Quái `wraith`, `bone_archer`, `bone_knight` đang dùng bộ xương KayKit trong game. `skeleton_soldier` trong `output-game` thay được `bone_archer` và `bone_knight` nếu thread thiết kế muốn, chỉ khác vũ khí (cung hoặc kiếm khiên).

---

## 4. Haldren dạng quái (Mùa 11)

- **Có tồn tại không**: không có "dạng quái". [canon `STORY_SEASONS.md` 11.3] Haldren là người, "ấm áp, không nói dối thành lời", ba trăm năm không ai thấy ông già. Lựa chọn "tấn công" chỉ là một **boss ngắn**, dùng chính model người.
- **Trông thế nào** [model `haldren`]: cao khoảng 2,3 m trong game (scale 1,19), ông già hiền, áo lễ trắng, mũ lễ cao viền vàng, khăn choàng đỏ rượu, râu và tóc bạc, gậy vàng có vòng ấn và đèn nhỏ (cùng ấn Giáo hội đang xích Kalrath).
- **Không lộ sớm** (T6): không được có dấu hiệu già hay khác thường ở Mùa 5; ông trông khoảng 50.
- **[đề xuất] khi đánh**: không biến dạng. Ở máu thấp, đèn ấn tắt và để lộ những vết nứt ánh sáng nhạt trên da tay (các đời người ông giữ). Khi chết: ngã nhẹ, không máu; ánh sáng thoát ra.

---

## 5. Hai lệch cần bạn quyết

1. **Kalrath nam hay nữ.** Game [`dialogues.json: kalrath_talk`, `STORY_SEASONS.md` 4.3]: "người đàn bà khổng lồ", "cô", chuỗi xích "hạn ba trăm năm". Builder: "dragon-man ... his". Đề xuất: **nữ**, theo game (đã đóng gói trong hội thoại). Model cần đổi gương mặt và dáng; sọ rồng, cánh, đuôi giữ nguyên.
2. **bone_king và frost_queen** (mục 2): gắn với Ossuar và Skadira hay để làm boss độc lập.
