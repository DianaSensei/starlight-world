# Rà soát license: cốt truyện, asset, nguồn bên thứ ba (2026-12-03)

> **LỊCH SỬ — rà soát 2026-12-03, trước khi bỏ Pixi/KayKit/chibi và trước đợt Review 2026-12-10. Bản hiện hành là `assets/LICENSES.md`.**

Phạm vi: repo `developer-desktop-miniapp` (plugins/village-rpg, nhánh story), `/mnt/project-files` (game-assets, pipeline, world-texture, notes), kế hoạch chuyển repo mục 9. Không sửa repo, không commit.
Điều khoản tra trực tiếp từ trang gốc ngày 2026-12-03 (link ở cột nguồn). Đây là phân tích kỹ thuật, không phải tư vấn pháp lý.

## 1. Chọn license cho cốt truyện và asset tự làm

| Lựa chọn | Người khác được làm gì | Bán / thương mại hóa | Hợp với game này? |
|---|---|---|---|
| **CC0** | Làm gì cũng được, không cần ghi công | Ai cũng bán được, kể cả bán lại nguyên bản | Mất hẳn quyền được ghi tên và không ngăn được ai bán lại asset. Chỉ hợp nếu bạn thật sự muốn "tặng". |
| **CC BY 4.0** | Chia sẻ, sửa, dùng thương mại, bắt buộc ghi công + link license + ghi chú đã sửa | Ai cũng bán được, miễn ghi công | **Đề xuất.** Dễ dùng lại, game/mod/fan game thương mại đều được, bạn vẫn được ghi tên. |
| **CC BY-SA 4.0** | Như BY nhưng bản sửa phải dùng cùng license | Bán được, nhưng bản phái sinh phải mở cùng license | Giữ cho cộng đồng mở, nhưng gây vướng khi trộn với asset license khác (ví dụ asset đóng của studio khác) và vùng xám khi asset nằm trong game gộp code. Nên hỏi luật sư nếu chọn. |
| **CC BY-NC 4.0** | Chia sẻ, sửa, bắt buộc ghi công, **cấm mục đích thương mại** | Người khác không bán được; chính bạn cũng phải tự cấp phép riêng nếu muốn bán | Hợp nếu muốn chặn người khác kiếm tiền từ asset, nhưng "non-commercial" mơ hồ (kênh YouTube có quảng cáo? mod có donate?), không phải license "mở" theo chuẩn open-source/open-content, cản trở người khác đưa vào dự án của họ. Đồng thời bạn **không** thể phủ NC lên asset CC0/CC BY của bên thứ ba (KayKit, Poly Haven) vì không phải của bạn. |
| **Apache-2.0** (cho code) | Dùng, sửa, phân phối, có cấp quyền sáng chế, phải giữ NOTICE | Bán được | Hơn MIT ở điều khoản sáng chế; nặng hơn một chút (NOTICE, ghi chú sửa file). Tuỳ bạn; MIT là đủ cho plugin game. |
| **MIT** (cho code) | Dùng, sửa, phân phối, giữ dòng copyright | Bán được | **Đề xuất cho code.** Đơn giản, khớp với pixi/@pixi/3d (MIT). |
| **License tùy chỉnh** (ví dụ "chơi và fork thoải mái, không bán lại asset riêng lẻ") | Tùy bạn viết | Tùy bạn viết | Không khuyến nghị: không được công nhận như license chuẩn, khó dùng với công cụ quét license, dễ sơ hở và cần luật sư soạn. Nếu muốn chặn bán lại asset lẻ, CC BY-NC cho riêng thư mục asset là lựa chọn "chuẩn" gần nhất. |

Điểm quan trọng:
- CC khuyến nghị **không** dùng license CC cho phần mềm ([CC FAQ](https://creativecommons.org/faq/)), nên tách: **code = MIT**, **cốt truyện, văn bản, asset tự làm = CC BY 4.0**.
- CC BY 4.0 chỉ yêu cầu ghi công theo kiểu: tên tác giả, thông báo bản quyền, thông báo license + link, ghi chú đã sửa ([deed](https://creativecommons.org/licenses/by/4.0/)). Nó cũng không cấp quyền thương hiệu: nên thêm một dòng TRADEMARKS riêng cho tên game, tên nhân vật, logo ("Làng Ngọn Đèn", Lira, Kael...) nếu bạn muốn người khác không dùng tên đó để gây nhầm lẫn.
- **Phần AI sinh thuần túy có thể không được bản quyền.** US Copyright Office (báo cáo Part 2, 01/2025): prompt một mình chưa đủ kiểm soát, nhưng phần do người sáng tạo, việc chọn lọc/sắp xếp và chỉnh sửa sáng tạo vẫn được bảo hộ ([nguồn](https://www.copyright.gov/ai/)). Hệ quả: license của bạn chỉ có hiệu lực trên phần có bản quyền; hãy ghi "tác giả: bạn, với sự hỗ trợ của công cụ AI" và đừng hứa quá. Luật mỗi nước khác nhau, Việt Nam chưa tra, **cần luật sư** nếu muốn chắc.
- Công khai cốt truyện + CC BY nghĩa là ai cũng có thể làm fan game, truyện, bán sách dựa trên nó (kể cả thương mại), miễn ghi công. Nếu không muốn cho người khác bán phái sinh thương mại thì chọn CC BY-NC cho riêng thư mục `docs/story`.

**Khuyến nghị chốt:** code MIT; cốt truyện + asset tự làm CC BY 4.0 ("tới mức có bản quyền"); bên thứ ba giữ license riêng trong `assets/LICENSES.md`; tên/logo bảo lưu (trademark). Chọn BY-NC chỉ khi bạn chắc chắn muốn cấm người khác thương mại hóa.

## 2. KayKit: mọi chỗ còn dùng

KayKit là **CC0** ([itch.io](https://kaylousberg.itch.io/kaykit-adventurers), file `ui/game/kay/LICENSE-KayKit.txt` cũng ghi CC0, tác giả xin đừng bán lại nguyên bản và đừng nhận là của mình, không bắt buộc ghi công). Nghĩa là **không bắt buộc** phải thay vì lý do license; thay là vì phong cách. Đưa lên repo public vẫn được.

Chỗ dùng trong `plugins/village-rpg` (nhánh story):
- 17 GLB trong `ui/game/kay/`, 6,7 MB: Barbarian, Knight, Mage, Ranger, Rogue, Rogue_Hooded, Skeleton_Mage/Minion/Rogue/Warrior, `anim.glb` (bộ clip dùng chung), dungeon, halloween, nature, platformer, resources, weapons; kèm `LICENSE-KayKit.txt`.
- Code nạp: `ui/game/kay.ts` (loadKay, kayProp, kayCharacter), `ui/game/kayChars.ts` (người chơi + 9 cư dân + quái xương: bone_archer, bone_knight, bone minion, wraith), `ui/game/props3d.ts` (cây, đá, quặng, thùng, hộp), `ui/game/decor3d.ts` (bày trí theo từng nơi), `ui/game/chars3d.ts` (chọn mô hình theo id).
- Công cụ: `tools/build_kay_assets.py`.
- Tài liệu: `README.md` mục "KayKit models (CC0)" (dòng ~375-386), `docs/MONSTER_BRIEF.md` (wraith, bone_archer, bone_knight, bone_king và frost_queen "mượn" khung KayKit, enforcer và grey_guard mượn khung `knight`, dòng 80-81 yêu cầu khớp bộ xương KayKit).
- Pipeline (`/mnt/project-files/game-assets/fantasy-character-pipeline`): `README.md`, `blender/build_game.py`, `src/cli/optimizeGame.ts`, `src/demo/kay.ts`, `kay.html` (bản demo).
- Kế hoạch chuyển repo nói rõ 6,7 MB GLB KayKit là phần đang nằm trong game; "game chưa nhập model nào từ pipeline".

Việc cần làm khi thay: nhập 39 quái + 16 nhân vật mới; thay nạp trong `kay.ts/kayChars.ts/props3d.ts/decor3d.ts`; **cây, đá, quặng, thùng, đạo cụ, cảnh chết** hiện đang là KayKit và chưa có bản thay trong pipeline (README pipeline cũng ghi chưa có cây/nhà fantasy); clip `anim.glb` sẽ cần thay bằng clip Mixamo đã retarget (84 clip); xoá 17 GLB + license KayKit + script rồi cập nhật README; quái "mượn" khung KayKit cần mô hình riêng. Nếu thay dần, giữ file license và ghi công cho tới khi sạch hết bản KayKit cuối cùng (git history vẫn chứa; CC0 nên không sao).

## 3. Toàn bộ nguồn bên thứ ba

| Nguồn | Dùng ở đâu | License / điều khoản (đã tra) | Đưa lên repo public? | Việc cần làm |
|---|---|---|---|---|
| **KayKit (Kay Lousberg)** | 17 GLB trong game (mục 2) | CC0; không cần ghi công; xin đừng bán lại nguyên bản | Được | Giữ `LICENSE-KayKit.txt`, ghi công tự nguyện; xoá khi thay xong. |
| **Mixamo (Adobe)** | Clip mocap 84 clip đã retarget vào GLB nhân vật/quái; auto-rig của template (60 xương kiểu Mixamo là tên xương, không phải file Mixamo) | [Mixamo FAQ](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html) (cập nhật 14/09/2021): miễn phí bản quyền cho dự án cá nhân, thương mại, phi lợi nhuận, kể cả làm game; cần Adobe ID. **FAQ không nói** về việc đăng lại file thô hoặc đưa vào repo public, bán gói asset riêng, hay huấn luyện AI. | **Chỉ phần đã nướng vào GLB game.** Không đưa FBX thô hay gói clip riêng lẻ lên repo public. | Điều khoản đầy đủ nằm ở Adobe Legal Notices (chưa đọc). Hỏi luật sư hoặc Adobe về việc phân phối clip trong GLB công khai. Giữ FBX Mixamo ngoài repo. Ghi vào LICENSES.md. |
| **Tripo3D (Knight và thử nghiệm)** | Knight Tripo (`test-output/tripo-knight`, `concepts/knight character_*.glb`); chưa nhập vào game | [Terms](https://www.tripo3d.ai/terms) (cập nhật 13/11/2026), mục 5.2: **gói trả phí** (hoặc dùng "paid entitlements"): bạn giữ quyền, được dùng thương mại, giữ riêng tư, Tripo không dùng làm dữ liệu huấn luyện. **Không trả phí** ("Free Outputs"): mặc định công khai và bạn tuyên bố từ bỏ/cấp phép công chúng dùng thương mại, không cần ghi công. Credits Web App và API **tách biệt**, không đổi cho nhau (6.4). Quyền với ảnh đầu vào không được Tripo cấp ([hướng dẫn](https://www.tripo3d.ai/help/privacy-policy/how-to-use-tripo-models-commercially)). | Nếu tạo lúc đang trả phí: được, như asset của bạn. Nếu tạo ở Studio miễn phí: về pháp lý cũng dùng được (đã công khai) nhưng bạn **không độc quyền** và không thể đặt CC BY lên đó. | **Xác nhận** Knight tạo lúc gói/credit nào (credits Studio đã mua có tính "paid entitlements" không: điều khoản không ghi rõ, hỏi support). Lưu ảnh chụp trang tài khoản và hóa đơn làm bằng chứng. Lưu ý: trang help ghi free = Tripo giữ toàn bộ quyền, **mâu thuẫn** với Terms 5.2.1; bản Terms là văn bản chính. |
| **Poly Haven** | HDRI `kloofendal_48d_partly_cloudy_puresky`; 11 model (boulder_01, dead_tree_trunk, fern_02, namaqualand_boulder_05, quiver_tree_02, rock_07, rock_09, shrub_03, stone_01, stone_fire_pit, tree_stump_01); 4 texture (aerial_grass_rock, coast_sand_01, forest_ground_04, rocks_ground_02); các lớp đất `world-texture` | [License](https://polyhaven.com/license): CC0, dùng bất kỳ mục đích, không cần ghi công, được phân phối lại | Được | Giữ `sources.lock.json` làm bằng chứng; ghi công tự nguyện (tác giả: Greg Zaal, Jarod Guest, Rico Cilliers...). Pipeline có thể chép từ manifest. |
| **Texture ảnh chụp (đất)** | 26 lớp đất trong `world-texture` (đã stylize bằng `stylize_layers.py`) | Nguồn là Poly Haven CC0 (theo `REPORT.md`). Chưa kiểm tra 22 lớp còn lại ngoài 4 texture trong `sources.lock.json`. | Được nếu nguồn là CC0 | **Cần xác minh** từng lớp đến từ đâu (nếu từ ambientCG thì cũng CC0, nhưng phải kiểm tra). |
| **Blender** | Dựng nhân vật và xuất GLB | [License](https://www.blender.org/about/license/): phần mềm GPL; "What you create with Blender is your sole property"; dùng thương mại được | Được | Không cần ghi. Lưu ý: script Blender của bạn nếu xuất bản thì theo GPL theo lời Blender; script của bạn là code MIT, không đụng tới. |
| **PixiJS (pixi.js 8.23)** | Engine render | MIT (đọc từ GitHub repo, chưa đọc file LICENSE vì lỗi tải) | Đây là dependency, không chép vào repo | Ghi trong `THIRD_PARTY_NOTICES`. |
| **@pixi/3d 0.1.0** | 3D cho PixiJS, kèm `meshoptimizer` | MIT ([GitHub](https://github.com/pixijs/3d), chưa đọc trang npm) | Như trên | Như trên. |
| **Pipeline-only (không vào bản phát hành)** | three, @gltf-transform/*, meshoptimizer, sharp, mikktspace, vite, playwright, typescript | three, gltf-transform, meshoptimizer, vite: MIT. sharp: Apache-2.0 (kèm libvips, LGPL theo hiểu biết của tôi, **chưa xác minh**). mikktspace: **chưa xác nhận**. | Dependency, không chép | Chạy một công cụ quét license (ví dụ `npx license-checker`) trước khi mở repo. |
| **Font** | Không tìm thấy font nào trong plugin (`font-family`, `@font-face`, file ttf/woff đều không có) | — | — | Nếu UI dùng font hệ thống thì không cần ghi; nếu sau này thêm font, chọn OFL và ghi vào LICENSES.md. |
| **Ảnh concept AI** (`Fantasy Adventure Character Pack.png`, `lira_concept.png`, ảnh từ ChatGPT Library trong AGENTS.MD; prompt trong `PROMPT_image.md`) | Làm tham chiếu thiết kế; ảnh chưa nằm trong game | OpenAI Terms (hiệu lực 01/01/2026): bạn sở hữu Output ở mức luật cho phép, nhưng không đảm bảo độc quyền (người khác có thể nhận output tương tự). Gemini API: Google không nhận quyền sở hữu, nhưng nói người dùng có thể nhận nội dung giống nhau và tự chịu trách nhiệm; điều khoản app Gemini cho người dùng thường **chưa tìm thấy**. Midjourney: **không đọc được** trang điều khoản. US Copyright Office: phần thuần AI không được bảo hộ bản quyền. | **Không đưa ảnh lên repo public** trừ khi bạn chấp nhận không độc quyền | Ghi rõ công cụ + ngày + gói tài khoản cho từng ảnh. Model 3D dựng từ ảnh concept là tác phẩm phái sinh do bạn làm nên bản quyền phần bạn tự dựng là của bạn. |
| **Gói đã mua/tải** (zip trong Project files: fantasy_adventure_*, pixijs3d_fantasy_character_starter_v2, character-kit...) | Một phần là do pipeline chính mình sinh; không rõ có gói bên thứ ba | Chưa xác định | **Không** | Kiểm kê trước khi chuyển; mặc định giữ ngoài repo. |

Chưa xác minh (nói thẳng): điều khoản đầy đủ của Mixamo, điều khoản Midjourney, điều khoản app Gemini, SynthID, file LICENSE của pixi.js, license mikktspace và libvips, luật bản quyền AI ở Việt Nam, cách CC BY-SA xử lý asset nằm trong game gộp code. Những mục này **cần luật sư** hoặc đọc trực tiếp trước khi mở repo.

**Cập nhật 2026-12-04:** Knight Tripo tạo ở gói miễn phí và người dùng quyết định bỏ, không đưa vào game hay repo. Tripo hết khỏi danh sách nguồn phải ghi.

## 4. Việc cần làm trước khi public
1. Chốt license (khuyến nghị: MIT + CC BY 4.0 + trademark).
2. (Đã xong) Knight Tripo bỏ, không cần ghi.
3. Hỏi Adobe/luật sư về đăng clip Mixamo trong GLB công khai; giữ FBX thô ngoài repo.
4. Xác minh nguồn 22 lớp texture đất còn lại.
5. Ghi nguồn + ngày + công cụ cho mọi ảnh AI; không đưa ảnh concept lên repo public nếu chưa chắc.
6. Quét license dependency, tạo `THIRD_PARTY_NOTICES`.
7. Khi thay KayKit xong: xoá GLB + license + script, sửa README/MONSTER_BRIEF.
8. Đặt `assets/LICENSES.md` (bản nháp kèm theo) vào repo `starlight-world` trước commit đầu tiên có asset.

## Cập nhật 2026-12-04 (tra tiếp)
- Texture đất: 21 lớp có trường `credit` trong manifest terrain, tất cả CC0 từ Poly Haven (tác giả Rob Tuytel, Amal Kumar, eye-candy.xyz, Rico Cilliers, Dimitrios Savva). `lava_01` do pipeline tự sinh. **Còn 4 lớp chưa tìm thấy ghi nguồn**: dry_ground_01, leafy_grass, rock_wall_08, withered_grass.
- Mixamo: trang Adobe Legal Notices không chứa điều khoản Mixamo; điều khoản đầy đủ chưa tìm được. Chỉ có FAQ (miễn phí bản quyền cho game, không nói về phân phối lại). Giữ khuyến nghị: chỉ phát hành clip đã nướng trong GLB, không đưa FBX thô.
