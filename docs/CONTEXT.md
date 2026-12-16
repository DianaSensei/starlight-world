# Village RPG: toàn bộ context (cập nhật 2026-12-03)

> **LỊCH SỬ — tổng quan 2026-12-03 của repo cũ (Pixi, KayKit, chibi, plugin). Không còn đúng. Đọc `docs/HANDOFF.md`, `docs/game/ART_RULES.md`, `docs/game/GRAPHICS_ARCHITECTURE.md`; phần cốt truyện vẫn tra được ở `docs/game/STORY_*.md`.**

Nguồn đã đọc: phiên "Plugin game 2.5D" (các lượt cuối, 2026-12-02), repo `DianaSensei/developer-desktop-miniapp` nhánh `claude/keen-cori-x9mkgf` (commit 5cd949d, 2026-12-02 17:40 UTC), thư mục `~/Documents/game_assets` trên Mac Thongs-Macbook-Pro. Chỉ đọc, chưa sửa gì.

## 1. Game là gì

- **Village RPG**: game sống ở làng kiểu RPG, góc nhìn 2.5D isometric, chạy dưới dạng plugin `village-rpg` (v1.7.0) của app DevTool. Người chơi bị triệu tới làng Làng Ngọn Đèn (Làng Ngọn Đèn): làm ruộng, câu cá, nuôi thú, nấu ăn, chế tạo, xây dựng, kết bạn với cư dân, đánh quái, thắp lại ngọn đèn của làng.
- Hai chế độ lưu: Offline (`sdk.storage`) và Online (server tham chiếu `server/server.mjs`).
- Kết xuất: Babylon.js (`packages/runtime/src/world3d/`) cho thế giới 3D (người, quái, đạo cụ, trời); nếu không có 3D thì dùng sprite pixel 2D trên Canvas.
- Repo `developer-desktop-utils` không có nhánh `claude/keen-cori-x9mkgf`. Code game chỉ nằm trong `developer-desktop-miniapp`.

> **Quy tắc bố cục thế giới** (đường thông, bố cảnh không lấn đường, giãn cách NPC): xem [`docs/WORLD_LAYOUT_RULES.md`](WORLD_LAYOUT_RULES.md). Mọi luồng làm việc phải theo; test `layoutRules.test.ts` sẽ báo lỗi.

## 2. Cấu trúc code (`plugins/village-rpg/`)

| Thư mục | Việc |
| --- | --- |
| `ui/sim/` | Rules engine thuần TS (không DOM), server cũng chạy được: `village.ts` (1 422 dòng), `content.ts` (nạp và kiểm tra JSON), `combat.ts`, `social.ts`, `faction.ts`, `story.ts`, câu cá, thú nuôi, cửa hàng… Test: `sim.test.ts`, `modules.test.ts` (chơi lại toàn bộ cốt truyện), `combat.test.ts` |
| `ui/content/*.json` | Toàn bộ nội dung là dữ liệu: `combat.json` (24 quái), `npcs.json` (27 cư dân), `quests.json` (18 chương), `dialogues.json`, `story.json` (`refs` và `lore`), `world.json` (vùng, 24 địa danh), `factions.json`, `lira.json`, `puzzles.json`, `investigation.json`, `goods.json` (159 món), `recipes.json`, `buildings.json`, `story-plan.json`… |
| `ui/game/` | Kết xuất: `renderer.ts` (2 287 dòng), `GameCanvas.tsx`, `scene3d.ts`, `kay.ts` và `kayChars.ts` (nhân vật KayKit), `monsters3d.ts` (quái dựng bằng code, bảng `PLANS`), `props3d.ts`, `farm3d.ts`, `world.ts` và `worldgen.ts` (bản đồ 96×72), sprite pixel |
| `ui/game/kay/` | 18 GLB KayKit: 6 thân người, 4 bộ xương, `anim.glb`, các pack đạo cụ |
| `ui/farm/` | HUD và các bảng (nông trại, xã hội, phe, Sổ điều tra) |
| `docs/` | `STORY_BIBLE.md`, `STORY_SEASONS.md` (dàn ý 12 mùa), `STORY_STATUS.md` (đã cài tới đâu), `STORY_MAP.md` và `STORY_GAME_LINK.md` (sinh tự động), `MONSTER_BRIEF.md`, `ART_RULES.md`, `UI_RULES.md`, `OPEN_WORLD.md`, `NPC_INTERACTION.md`, `STORY.md` (cách viết truyện bằng dữ liệu) |

Quái trỏ tới mô hình qua trường `sprite` trong `combat.json`. Chỗ nối mô hình: `monsters3d.ts` (`PLANS`), `kayChars.ts` (`SKELETONS`, `KAY_LOOKS`), `renderer.ts`. Code gọi các clip `idle`, `walk`/`chase`, `swing`, `slam`, `bolt`, `volley`, `summon`, `charge`, `pounce`, `stagger`, `dead`.

## 3. Cốt truyện: "Khế ước mười hai cổng"

- Lục địa Vân Khế, một liên minh thành bang mà Giáo hội thực sự cầm quyền. Một khế ước giữa người với thần và quỷ định ra ranh giới, luật cấm, 12 cánh cổng, giả kim cấm và ranh giới sống chết.
- Nhân vật chính là một tội nhân mất ký ức, từng là Lục Sự. Theo lệnh Giáo hội, bạn dùng em gái Lira làm cống phẩm trong một nghi lễ. Ngay sau đó bạn hối hận và mở Cổng Gốc để cứu em. Đó là tội kép. Lira giờ là cư dân trong làng và không biết mình đã chết. "Mạch" của Lira tụt dần, Lira mờ dần.
- Vòng lặp: người viết lời tiên tri chính là bạn ở một vòng khác ("Một người đã mở, một người sẽ khép, và hai người là một").
- Twist: Giáo hội làm hỏng khế ước rồi giấu. Thần Trọng Tài Seramis sống nhờ cống phẩm. Hội Gãy Xích (Ngón Tay Thứ Mười Ba) định hiến tế cả lục địa bằng các công trình ngầm. Hội nói đúng một phần: khế ước là cái lồng.
- Mỗi mùa có một Thủ Hộ, gặp bằng ba lựa chọn Giết / Tha / Kết giao, mỗi lựa chọn có hậu quả riêng.
- 12 mùa: 0 Làng và ngọn đèn · 1 Rừng sâu, Veyra (xà thần) · 2 Đầm lầy, Naiya (mẫu thủy) · 3 Núi đá xám, Ordun (cự thạch) · 4 Đồng tro, Kalrath (rồng tro) · 5 Sa mạc, Sahrem (thời gian) · 6 Thung lũng, Lilune (hoa thần, tận thế, Kael lộ là Kẻ Đồ Tể) · 7 Vùng hồ, Mairo (hải long) · 8 Vườn quả, Vorth (quỷ tham, Lira biết sự thật) · 9 Cánh đồng xa, Terrahn (thần mùa) · 10 Rừng sồi, Ossuar (vua xương, tiễn biệt) · 11 Đồng cỏ gió, Aelith (sứ giả) và Giáo Chủ Haldren · 12 Đầm lầy sâu, Mordhain (quỷ vương), Seramis lộ mặt ở Cổng Gốc, ba kết cục Giữ / Phá / Viết lại.
- Nhân vật chính của truyện: Lira, Zeph (hạt giống biết nói), Valdor (Đại Lục Sự già có bí mật), Rook (kẻ trộm), Isolde (pháp quan), Kael (lính gác mất ngủ, Kẻ Đồ Tể), Ilva (trưởng Hội Làng), Neris (người lai rắn), Skadira (nhà tiên tri băng), Orrin, Tor, Mira.
- Bốn phe: Hội Làng (Ilva), Giáo hội (Isolde), Hội kín (Rook), Hội Thợ (Mira). Mỗi phe có vũ khí, giáp, bùa và kỹ năng riêng.

## 4. Tiến độ trong game

| Mùa | Tình trạng |
| --- | --- |
| 0 | Xong: 4 chương, câu đố ký hiệu, Găng Ấn, Sổ điều tra |
| 1 Veyra | Xong, có đủ hậu quả G/T/K |
| 2 Naiya | Xong (Sổ công trình ngầm mới 1/6) |
| 3 Ordun | Xong: 3 chương cộng phần hoàn chỉnh. Skadira và Ordun chỉ nói chuyện, không đánh |
| 4 Kalrath | Xong: 4 chương, thanh Mạch của Lira, tượng đá, ký ức. Còn thiếu thị trấn bỏ hoang |
| 5–12 | Mới có dàn ý trong `STORY_SEASONS.md`, chưa có dữ liệu chơi được |

Vẫn còn mở: gà và ếch đang dùng mô hình người thu nhỏ, chưa cân bằng số liệu phe. Mục "Còn thiếu" trong STORY_STATUS vẫn ghi "Mùa 3 trở đi chưa viết". Dòng này đã cũ, vì bảng phía trên ghi mùa 3 và 4 đã xong.

Cả 4 Thủ Hộ đã viết hiện chỉ nói chuyện, chưa đánh được.

## 5. Mô hình 3D

### Game đang dùng (trong repo)
Chỉ có KayKit (6 thân người, 4 bộ xương) cộng quái dựng bằng code. **Chưa nhập model nào từ project này vào game.**

### Đã làm trong project (trên Mac, `~/Documents/game_assets/`)

**A. 39 quái và boss**: `fantasy-character-pipeline-refine/assets/output-game/` (manifest v2, phong cách chibi, rig Mixamo. Humanoid có 15–18 clip, thú có 13–18 clip theo đúng tên game gọi).
- Khớp id trong `combat.json` (21): slime, wolf, bog_slime, rock_slime, frost_wolf, ember_wolf, bat, golem, alpha_wolf, crag_titan, cinder_lord, ember_eater, bog_matron, bone_king, frost_queen, slime_king, ember_drake, enforcer, hybrid, void_shade, grey_guard.
- Thủ Hộ (11): veyra, ordun, kalrath, sahrem, lilune, mairo, vorth, terrahn, ossuar, aelith, mordhain. (Naiya không nằm trong bộ này, chỉ có bản creature trong character-kit.)
- Phản diện và quái thêm (7): seramis, haldren, yrenne, dark_knight, necromancer, bandit_chief, skeleton_soldier.
- Quái trong game chưa có model mới: `wraith`, `bone_archer`, `bone_knight` (vẫn dùng bộ xương KayKit; `skeleton_soldier` có thể thay được).

**B. Nhân vật truyện (mocap)**: `character-kit/out/` có 16 GLB: Lira, Lira_ghost, Zeph, Valdor, Isolde, Rook, Kael, Ilva, Neris, Skadira, Kalrath, Veyra, Naiya, Ordun, Statue_beg, Statue_flame. Thân lấy từ 12 NPC, mocap Mixamo 84 clip. Project files có cùng bộ này ở `output-chars/` và `output-creatures/`.

**C. 12 NPC chibi**: `fantasy-npc-merged/`, `test-output/mocap-retarget/` (84 clip), bản refine v1–v4 ở `assets/output-refined/raw*` (thử dáng người, chưa chốt).

**D. Knight Tripo**: `test-output/tripo-knight/` (v1–v8, bản rig v1–v4), `concepts/knight character_*.glb`.

### Lệch giữa model và game cần xử lý khi nhập
- `MONSTER_BRIEF.md` vẫn yêu cầu phong cách KayKit. Ngày 2026-12-03 người dùng đã chốt bỏ KayKit, theo phong cách chibi. Brief cần sửa lại.
- Tỉ lệ: brief ghi người cao khoảng 2,3 đơn vị, game thu nhỏ 0,7. Model mới: người khoảng 1,6 m, boss 2–4,7 m. Cần chỉnh hệ số trong `monsters3d`/`kay`.
- Clip có tên đúng như game gọi, nhưng loader hiện chỉ đọc KayKit `anim.glb` và các plan dựng bằng code. Cần viết loader cho GLB riêng của từng quái.
- Cư dân thường (healer, farmer, smith…) vẫn dùng 6 thân KayKit. Gà và ếch chưa có mô hình.

## 6. Câu hỏi đang treo ở phiên cũ
"Có chuyển phần đối chiếu nhân vật, công trình, vật phẩm (cư dân, 24 địa danh, 5 cây hạt hiếm, đồ cầm, 96 icon) sang một file giao việc thứ hai không?" Người dùng chưa trả lời.

## 7. Việc tiếp theo đề xuất
1. Nhập 21 quái đã khớp id vào game: loader GLB riêng, hệ số tỉ lệ, đổi `sprite`, kiểm tra flash trúng đòn. Đây là việc thấy kết quả nhanh nhất.
2. Thay nhân vật truyện đang dùng thân tạm bằng bộ character-kit: Zeph, Lira (cả bản ghost theo Mạch), Veyra, Naiya, Ordun, Kalrath, tượng, Skadira, Neris.
3. Sửa `MONSTER_BRIEF.md` theo phong cách chibi và viết file giao việc thứ hai (địa danh, cây hạt, đồ cầm, icon).
4. Làm 3 quái còn thiếu (wraith, bone_archer, bone_knight), gà và ếch.
5. Viết Mùa 5 (Sahrem) thành dữ liệu. Model Sahrem đã có.
