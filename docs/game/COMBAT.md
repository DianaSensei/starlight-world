# Chiến đấu và luật liên quan (2026-12-16)

Mô tả hiện trạng sau đợt làm lại (#319, #321, #352). Số trong ngoặc là hằng trong mã.

## Khoá mục tiêu
- Nhấn quái để khoá; khoá bền vững cho tới khi quái chết, ra xa hơn `LOCK_RANGE = 10` ô, người chơi đang lái tay hoặc đang đặt đồ. Không tự đổi sang quái khác khi đang đánh.
- Không khoá thì đánh quái gần nhất trong `SEEK_RANGE = 4.6`; tầm đánh cơ bản `BASE_RANGE = 2.1`; `ENGAGED_RANGE = 6` quyết định "đang giao chiến".
- Mã nằm trong `packages/runtime/src/GameCanvas.tsx`. `CONVENTIONS` §4 yêu cầu luật chiến đấu mới nằm ở `sim`; phần này là điều khiển/hiển thị nên ở lại runtime, nhưng nếu thêm luật tính sát thương thì đặt ở `packages/sim/src/combat.ts`.

## Cảm giác đòn đánh
- Người chơi không bị đẩy lùi; rung màn hình và hit-stop nhẹ hơn.
- Hoạt ảnh đánh cơ bản theo vũ khí (`BASIC_ATTACK` trong `packages/runtime/src/skillLook.ts`), đứng tại chỗ, có cửa sổ ra đòn.
- 7 kỹ năng vũ khí ngồi ở phím 1 qua cờ `grip` (`packages/content/src/combat.json`: `power_strike` kiếm, `dash` dao găm, `stun` búa, `pierce` giáo, `rend` đao, `quick_shot` cung, `fire_bolt` gậy; `withGrip` trong `packages/sim/src/combat.ts`). Cách cầm từng vũ khí là `HELD_FIT` trong `packages/runtime/src/world3d/rigged.ts`.

## Choáng và thể lực kỹ năng
- Quái choáng khi dồn đủ poise `POISE_BASE * weight` (18, trước là 9); poise tự giảm 8/s; choáng kéo dài 0,4 s (boss 0,35 s). Đòn thường cần khoảng 4 lần liên tiếp, đòn nặng 2 lần.
- Kỹ năng vũ khí tốn thể lực (tối đa 100, hồi 10 mỗi giờ game): kiếm 14, dao găm 10, búa 14, giáo 16, đao 15, cung 8, gậy 10.

## Luật tầm với của server
- `packages/sim/src/anchors.ts`: `anchorFor`/`isInReach` kiểm talk, gift, turnin, buy, sell, shopBuy, barter, upgradeTool, defeat, hurt, openChest.
- Cư dân tính theo cả tuyến đường họ đi (ba chỗ ở cộng đường đi giữa chúng, lấy mẫu mỗi ô); `packages/runtime/src/npcReach.test.ts` chạy 48 giờ game để kiểm.
- Việc nông, câu cá và xưởng cũng cần đứng gần (`WORK_RANGE = 4`): cuốc/gieo/tưới/bón/thu hoạch quanh ô đất, `fish`/`autoFishStart` quanh ao, `queue`/`collect`/`upgradeStation` quanh xưởng. Ao do người chơi tự đào và xưởng tự xây không nằm trên bản đồ chung nên không bị kiểm. Khai thác node vẫn kiểm riêng ở `Room` (`GATHER_RANGE`).
- Giao bảng nhiệm vụ (`deliver`) và bán đồ trang bị (`sell` với `gear`) không cần đứng gần ai.
- `move()` kiểm tốc độ (5,4 ô/s, dư 1,5, cửa sổ ≤3 s) và địa hình. Client gửi vị trí mỗi 0,1 s (`GameCanvas` → `network.move`) và khi server trả `correct` thì đặt hero lại đúng chỗ (`GameScreen` đếm `network.corrections` rồi gọi `fxRef.correct`; test ở `client-net/client.test.ts`). `correct` cũ hơn lần sửa trước bị bỏ qua, riêng `seq: 0` (reset, thoát kẹt) luôn có hiệu lực.

## Ô đặc do trang trí
- `sealPockets` (`world.ts`): ô trống không đi tới được từ spawn (kể cả khi mọi cổng mở) bị đặt thành đặc lúc dựng bản đồ; `worldSanity.test.ts` giữ cho không còn ô nào như vậy.
- `SOLID_DEPTH = 0.3` (`packages/sim/src/world/decorData.ts`): một vật trang trí chỉ chặn ô bên cạnh khi lấn vào ≥0,3 ô. Trước đó ~98 ô trống nhìn thấy mà không đi được.

## Luống đất
- Công trình `soil` ("Luống đất", 30 vàng, 1×1, đi qua được) tạo một ô đất đã cuốc `bed-<x>-<y>`; tối đa `maxBeds = 24`, không tính vào `maxStructures`. Phá luống hoàn 50%, không phá được khi có cây. Mã: `packages/sim/src/building.ts` (`isBed`), menu xây ở `packages/ui/src/farm/SocialHud.tsx`, test `beds.test.ts`.
