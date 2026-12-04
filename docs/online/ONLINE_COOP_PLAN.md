# Kế hoạch online, coop LAN và server chung

Trạng thái: **đánh giá và kế hoạch, chưa có code tính năng.** Cần người chơi duyệt trước khi làm (xem mục 9).
Ngày đánh giá: 2026-12-04, trên `main` sau PR #4.

## 1. Kết luận ngắn

- Làm được, và nền móng khá tốt: phần luật chơi nằm riêng trong `packages/sim`, không import React hay Pixi, thời gian là một con số duy nhất (`gameMs`), và hầu hết ngẫu nhiên là hàm băm theo seed (`hash01`), không phải `Math.random`.
- Khoảng cách lớn nhất không nằm ở mạng mà ở **trạng thái**: toàn bộ game là một `VillageState` của một người chơi (vàng, túi đồ, nông trại, nhiệm vụ, cốt truyện). Coop cần tách thành trạng thái **chung của thế giới** và trạng thái **riêng từng người**. Đây là phần refactor tốn công nhất.
- Phần chiến đấu thời gian thực (`MonsterField`, di chuyển, trúng đòn) đang chạy trong `GameCanvas.tsx` ở client, giả định đúng một người chơi. Cần kéo ra chạy headless được trên server.
- Đề xuất: **server có thẩm quyền (authoritative) chạy sim bằng Node, giao tiếp WebSocket**; coop LAN là cùng đoạn server đó chạy trên máy của một người trong nhóm. Không dùng lockstep. Không dùng WebRTC cho bản đầu.
- Quy mô hợp lý: **2 đến 4 người mỗi thế giới**. Cỡ này một VPS 5 đến 10 USD/tháng chạy được nhiều thế giới cùng lúc.
- Tải thực tế (đo bằng sim thật, xem Phụ lục A): một thế giới 4 người tốn khoảng 1 đến 6% một lõi CPU, 2 đến 3 MB RAM, ~40 KB/s băng thông. Một VPS 5 USD chịu khoảng 10 đến 20 thế giới. Phần nhiều người chơi là suy luận, sẽ đo lại bằng bot ở M3, M4.
- Ước tính tổng: khoảng **5 đến 8 tuần công** cho bản coop dùng được (M0 đến M5), thêm 1 đến 2 tuần cho server chung bản công khai (M6). Chi tiết ở mục 7.

## 2. Hiện trạng đã đọc trong repo

| Hạng mục | Hiện trạng | Ảnh hưởng tới online |
| --- | --- | --- |
| Tách sim khỏi renderer | `packages/sim` không import React, Pixi, DOM (trừ `data/useSaveSync.ts` là hook React và `data/localRepository.ts` dùng `localStorage`/`Date`). Content nằm ở `packages/content` | Tốt: sim chạy được trong Node. Cần tách hai file lưu trữ ra khỏi lõi |
| Kiểu cập nhật | `act(state, action, content)` và `advance(state, realMs, content)` là hàm thuần trả về state mới | Rất hợp với mô hình lệnh gửi lên, server áp dụng |
| Thời gian | `gameMs` cộng dồn, mọi thứ khác suy ra từ nó (ngày, mùa, đêm). Comment trong `clock.ts` đã ghi "online, the server owns it" | Server giữ đồng hồ, client chỉ nội suy |
| Ngẫu nhiên | Phần lớn là `hash01(seed, ngày, chỉ số...)`, không có trạng thái, deterministic. Ngoại lệ: `MonsterField` mặc định `Math.random`, `nodeSpots.pickNodeSpot` mặc định `Math.random`, `items.ts` tạo `uid` bằng `Date.now` và `Math.random` | Cần nhét RNG có seed vào ba chỗ này. Đây là việc nhỏ |
| Chiến đấu thời gian thực | `MonsterField.update(dt, player, env)` nhận **một** `player`; AI quái, đường đi A*, boss, enrage đều theo một mục tiêu. Vòng lặp `requestAnimationFrame` và `step(dt)` ở `GameCanvas.tsx`, dt giới hạn 0.05s và bị làm chậm khi hit-stop | Phải chuyển sang tick cố định ở server, nhiều mục tiêu, hit-stop chỉ còn là hiệu ứng client |
| Di chuyển người chơi | Tính ở client trong `GameCanvas`, va chạm dùng `world` | Cần client dự đoán và server kiểm tra lại |
| Lưu game | Một `SaveData` JSON tối đa 256 KiB, schema 2, có `revision` cho khoá lạc quan | Dùng lại được cho dữ liệu riêng từng người. Thế giới chung cần tài liệu lưu riêng |
| Server tham chiếu | `apps/server/server.mjs`: HTTP thuần, tài khoản (scrypt), token, lưu save, bảng trao đổi và hòm thư. **Client có thẩm quyền**: server tin save client gửi lên | Dùng làm điểm khởi đầu cho đăng nhập. Mô hình tin client không dùng được cho thế giới chung |
| Platform seam | Game chỉ nói chuyện với host qua `@starlight/platform` | Thêm một cổng mạng cùng kiểu, không động tới UI |
| Test | Có `sim.test.ts`, `modules.test.ts`, `balance.test.ts`... chạy trong vitest | Là lưới an toàn chính cho refactor. Cần thêm test "chạy N tick, hai lần cho cùng kết quả" |

Những điều **chưa kiểm chứng** (cần làm ở M0): `world` và `worldgen` có sinh deterministic theo seed không, toàn bộ `village.ts` có chỗ nào đọc đồng hồ thật không (comment nói không), kích thước một bản snapshot thế giới thực tế.

## 3. Kiến trúc đề xuất

### 3.1 Server có thẩm quyền, không lockstep

Lý do chọn authoritative:

- Game có hành động thời gian thực (né, đánh, boss) cùng nông trại và kinh tế chạy theo giờ. Lockstep cần mọi máy giống hệt từng bit và chờ máy chậm nhất. A*, dấu phẩy động và tab bị ẩn (client đang bỏ qua khung hình khi `visibilityState === 'hidden'`) làm lockstep dễ lệch.
- Người vào giữa chừng, rớt mạng rồi vào lại đều dễ với authoritative: gửi snapshot, rồi gửi delta.
- Chống gian lận: vàng, rơi đồ, sát thương nằm ở server.

Mô hình:

```
Client (trình duyệt/desktop)          Server (Node, headless)
  UI + renderer (Pixi)                  packages/sim (tái dùng nguyên)
  dự đoán di chuyển của chính mình      vòng tick cố định 20 Hz
  nội suy người khác, quái              nhận lệnh -> kiểm tra -> áp dụng
  gửi: lệnh + ý định di chuyển          gửi: snapshot đầu, rồi delta ~10 Hz
```

- Tick cố định 20 Hz cho quái và va chạm, gửi trạng thái ~10 Hz, client nội suy. Nông trại và đồng hồ không cần tick nhanh: tính theo `gameMs` khi có sự kiện, như `advance` hiện nay.
- Lệnh rời rạc (trồng, thu hoạch, mua, chế tạo) tái dùng `act()` với `Action` hiện có, server là nơi gọi.
- Di chuyển: client gửi hướng và số thứ tự, server mô phỏng lại bằng cùng hàm va chạm, trả vị trí xác nhận. Client dự đoán và sửa khi lệch.

### 3.2 Giao thức

- **WebSocket** (`ws` hoặc thư viện nhỏ tương đương), khung tin JSON ở bản đầu, đổi sang nhị phân khi đo thấy băng thông là vấn đề (có thể không cần với 4 người).
- Có số phiên bản giao thức trong lời chào đầu tiên. Từ chối khi lệch phiên bản.
- Kiểu tin được mô tả bằng TypeScript trong một gói riêng `packages/net-protocol`, dùng chung cho client và server, kèm kiểm tra schema ở server (không tin dữ liệu từ client).
- WebRTC: **không dùng ở bản đầu.** Cần máy chủ báo hiệu và STUN/TURN, thêm độ phức tạp mà 2 đến 4 người không cần.

### 3.3 Coop LAN trên trình duyệt và desktop

Trình duyệt không gửi được UDP broadcast hay mDNS, nên "tự động tìm" thuần trình duyệt là không có. Ngoài ra trang `https` không được mở `ws://` tới IP LAN (mixed content), còn trang LAN `http` thì được. Vì vậy:

1. **Người chủ phòng chạy server local** (`npm run host`, hoặc bật nút "Chủ phòng" trong bản desktop/DevTool plugin). Server này vừa phục vụ file web client vừa nhận WebSocket, cùng một cổng.
2. Người khác trong LAN mở `http://<IP-của-chủ>:<cổng>` bằng trình duyệt: cùng nguồn (origin), không dính mixed content, không cần cài gì.
3. **Khám phá:** màn hình chủ hiển thị địa chỉ, mã phòng 4 đến 6 ký tự và mã QR. Người vào nhập mã hoặc quét QR. Bản desktop thêm được mDNS (`_starlight._tcp`) để tự tìm.
4. Bảo vệ: mã phòng làm mật khẩu vào phòng, mặc định chỉ nghe trên mạng LAN, không mở ra Internet.

Chủ phòng chạy cả client lẫn server trên một máy: server trong tiến trình Node riêng (desktop) hoặc worker (chưa chắc thực hiện được trong trình duyệt thuần, vì vậy host trong trình duyệt **không** nằm trong kế hoạch bản đầu).

### 3.4 Server chung (online công khai)

Cùng mã server như LAN, chạy trên VPS, đặt sau TLS (`wss://`). Thêm so với LAN: tài khoản (tái dùng đăng nhập từ `server.mjs`), danh sách phòng/mã mời, lưu thế giới bền vững, giới hạn tốc độ, giám sát.

Một tiến trình Node chứa nhiều phòng. Mỗi phòng 2 đến 4 người. Lưu bằng SQLite hoặc file JSON có ghi nguyên tử ở bản đầu, chuyển Postgres chỉ khi cần.

## 4. Các phần cần refactor (module và biên giới)

| Module | Việc | Biên giới |
| --- | --- | --- |
| `packages/sim` (giữ) | Bỏ `useSaveSync.ts` và `localRepository.ts` ra gói riêng. RNG có seed thay `Math.random`/`Date.now` ở ba chỗ. Tách `VillageState` thành `WorldState` (chung) và `PlayerState` (riêng) | Không import gì ngoài `content`. Chạy được trong Node |
| `packages/net-protocol` (mới) | Kiểu tin, mã hoá, kiểm tra schema, số phiên bản | Chỉ kiểu và hàm thuần |
| `packages/server-core` (mới) | Phòng, vòng tick, nhận lệnh, kiểm tra, snapshot/delta, lưu. Chiến đấu headless | Chỉ phụ thuộc `sim`, `net-protocol`. Không biết gì về HTTP |
| `apps/server` (mở rộng) | HTTP, WebSocket, tài khoản, TLS ở lớp ngoài, phục vụ web client cho chế độ LAN | Chỉ gọi `server-core` |
| `packages/client-net` (mới) | Kết nối, dự đoán, nội suy, hàng đợi lệnh, nối lại | Giao diện giống `repository.ts`, UI không biết là mạng hay local |
| `packages/runtime` | Vẽ nhiều người chơi, quái nhận trạng thái ngoài thay vì tự chạy AI khi ở chế độ mạng | Chế độ offline vẫn chạy `MonsterField` cục bộ |
| `packages/ui` | Danh sách người trong phòng, trò chuyện, màn hình tạo/vào phòng, trạng thái kết nối | Thêm vào `VillageRpg.tsx` (hiện đã có Offline/Online) |
| `packages/platform` | Thêm lấy IP LAN, mDNS (chỉ desktop) | Đi qua `PlatformSdk` như cũ |

Ba quyết định thiết kế cần chốt sớm (mục 9): cái gì **chung** và cái gì **riêng**.

Đề xuất mặc định:

- **Chung:** bản đồ, thời tiết, đồng hồ, quái và boss, tài nguyên trên bản đồ (cây, đá), công trình và đất đai, trạng thái cốt truyện và phe phái, NPC.
- **Riêng:** vàng, túi đồ, kỹ năng, trang bị, máu, thể lực, nhật ký/nhiệm vụ cá nhân.
- **Cốt truyện:** tiến độ chương là của phòng (cả nhóm cùng xem), ngoại truyện có thể riêng.
- Dùng chung vàng là lựa chọn dễ làm hơn nhưng làm kinh tế mất cân bằng và mất ý nghĩa thương lượng. Không đề xuất.

## 5. Rủi ro

| Rủi ro | Mức | Cách giảm |
| --- | --- | --- |
| Tách `VillageState` đụng gần như mọi file `village.ts` (1422 dòng) và test | Cao | Làm theo bước nhỏ, giữ test xanh, thêm bộ test bất biến ở M0 trước khi sửa |
| Chiến đấu thời gian thực lệch giữa client và server (cảm giác trễ) | Cao | Dự đoán di chuyển, đòn đánh của mình hiện ngay, sát thương do server quyết. Chấp nhận ping tốt dưới ~100 ms. Thử với độ trễ giả |
| Gian lận (sửa vàng, tốc độ, sát thương) | Trung bình | Server tính mọi thứ ảnh hưởng kinh tế, kiểm tra tốc độ di chuyển và thời gian hồi chiêu, không tin save từ client ở phòng chung |
| Trao đổi giữa người chơi dùng `TRADE_KEY` và hòm thư, vẫn tin client | Trung bình | Đưa vào server-core, server giữ túi đồ nên ký quỹ thật |
| Repo công khai | Trung bình | Không có bí mật trong repo. Toàn bộ khoá, chuỗi kết nối, cấu hình VPS đặt ở biến môi trường. Mã server công khai không phải lỗ hổng nếu không tin client. Giữ báo cáo lỗ hổng riêng (đã có `SECURITY.md`) |
| Mở server Internet: DoS, spam, dò mật khẩu | Trung bình | Giới hạn tốc độ theo IP và tài khoản, kích thước tin tối đa, giới hạn số kết nối, kiểm tra `Origin`, `wss` bắt buộc ở bản công khai |
| Chủ phòng LAN vô tình mở cổng ra Internet | Thấp | Mặc định nghe trên LAN, cảnh báo khi chuyển, mã phòng bắt buộc |
| Chi phí hosting | Thấp đến trung bình | Tải nhẹ (2 đến 4 người mỗi phòng, 20 Hz). Một VPS nhỏ 5 đến 10 USD/tháng, nhiều phòng. Có thể giới hạn số phòng. Chi phí lớn hơn nếu mở công khai cho nhiều người |
| Tab bị ẩn khiến client ngừng chạy (hiện bỏ khung hình) | Thấp | Khi nối mạng, server vẫn chạy. Client chỉ nhận lại snapshot khi hiện lại |
| Dữ liệu cũ: save offline hiện có | Thấp | Cho phép "mang nhân vật" (`PlayerState`) vào phòng ở lần đầu, server kiểm tra giới hạn hợp lý |

## 6. Việc không nằm trong phạm vi bản đầu

Trình duyệt làm chủ phòng, WebRTC, ghép trận tự động, bảng xếp hạng, trò chuyện bằng giọng nói, quá 4 người mỗi phòng, cross-play giữa các phiên bản khác nhau.

## 7. Các mốc và ước tính

Ước tính là số tuần công của một người, có Claude hỗ trợ viết code, chưa gồm thời gian chờ duyệt. Khoảng ước tính rộng vì chưa kiểm chứng hết ở M0.

| Mốc | Nội dung | Kết quả kiểm tra được | Ước tính |
| --- | --- | --- | --- |
| M0 | Khảo sát sâu và dựng lưới an toàn: bộ test deterministic (chạy cùng seed hai lần ra cùng kết quả), đo kích thước snapshot, xác nhận `world`/`worldgen` deterministic | `npm test` có thêm test tất định, báo cáo đo | 2 đến 4 ngày |
| M1 | Dọn `sim`: RNG có seed, tách file lưu trữ, tách `WorldState`/`PlayerState`, chạy được trong Node | Toàn bộ test cũ xanh, script Node chạy một ngày game không cần trình duyệt | 1 đến 2 tuần |
| M2 | Server-core + giao thức: một phòng, vòng tick, một người chơi, lệnh nông trại qua mạng, snapshot/delta | Một client chơi nông trại qua WebSocket như offline | 1 đến 1,5 tuần |
| M3 | Nhiều người chơi: di chuyển có dự đoán, vẽ người khác, tài nguyên chung, tương tác tránh xung đột (hai người cùng chặt một cây) | 2 trình duyệt cùng thấy và tác động lên một làng | 1 đến 1,5 tuần |
| M4 | Chiến đấu headless: quái nhiều mục tiêu, tick cố định, boss, rơi đồ, chia kinh nghiệm | 2 người đánh chung một boss, kết quả như nhau ở cả hai máy | 1 đến 2 tuần |
| M5 | Coop LAN: chế độ chủ phòng, phục vụ web client, mã phòng, QR, mDNS desktop, cốt truyện và hội thoại theo phòng | 2 máy trong LAN chơi qua chương mở đầu | 3 đến 5 ngày |
| M6 | Server chung: tài khoản, phòng và mã mời, lưu bền, giới hạn tốc độ, TLS, triển khai, giám sát | Chơi qua Internet với bạn bè, không mất dữ liệu khi khởi động lại | 1 đến 2 tuần, cộng chi phí hosting hằng tháng |

Tổng M0 đến M5: khoảng 5 đến 8 tuần. M6 thêm 1 đến 2 tuần.

Cổng duyệt giữa các mốc: kết thúc M0 (cập nhật ước tính theo số đo thật), kết thúc M3 (đã đủ để quyết định có đáng đầu tư chiến đấu M4 không), và **trước M6** (có chi phí hosting thật và bề mặt tấn công công khai).

## 8. Việc tốn chi phí hoặc kéo dài, cần duyệt trước

- M1 và M4: refactor lớn, ảnh hưởng nhiều file và test. Làm theo PR nhỏ, mỗi PR giữ test xanh, không gộp.
- M6: thuê VPS, tên miền, chứng chỉ TLS. Chỉ làm sau khi người chơi chọn nhà cung cấp và ngân sách.
- Mọi lần chạy bộ test đầy đủ lâu hoặc thử tải: báo trước nơi chạy.

## 9. Câu hỏi cần người chơi quyết

1. **Quy mô:** 2 người hay tối đa 4 người mỗi thế giới? (Đề xuất: 4, thiết kế cho 2 đến 4.)
2. **Của chung hay của riêng:** đồng ý mặc định ở mục 4 (đất, cốt truyện, quái là chung; vàng, túi đồ, kỹ năng là riêng)? Hai người có được có nông trại riêng trong cùng làng không?
3. **Cốt truyện:** tiến độ chương chung cho cả phòng, hay mỗi người một tiến độ? (Đề xuất: chung, ngoại truyện riêng.)
4. **Chủ phòng LAN:** chạy bằng bản desktop/DevTool plugin, hay chấp nhận lệnh `npm run host` cho bản đầu? Trình duyệt thuần làm chủ phòng không có trong kế hoạch.
5. **Server chung:** có làm công khai (cho người lạ vào) hay chỉ bạn bè với mã mời? Ngân sách hosting hằng tháng nào chấp nhận được? Bản chỉ bạn bè rẻ và ít rủi ro hơn nhiều.
6. **Mang nhân vật offline vào phòng chung:** có cho không? Nếu có, chấp nhận giới hạn để tránh gian lận (đưa nhân vật lên ở mức đầu).
7. **Chống gian lận:** chỉ bạn bè chơi với nhau (nới lỏng, làm nhanh hơn), hay công khai (kiểm tra chặt)?
8. **Thứ tự ưu tiên:** làm LAN trước (M5 sớm) hay online trước? (Đề xuất: LAN trước vì không tốn hosting và kiểm tra được kiến trúc.)

## 10. Việc tiếp theo nếu được duyệt

Bắt đầu từ M0 (vài ngày, chi phí thấp), rồi gửi báo cáo số đo và ước tính cập nhật để duyệt M1.

## Phụ lục A. Ước tính tải thực tế

Nhãn: **[ĐO]** là số đo bằng cách chạy sim thật (`MonsterField`, `advance`, `findPath`) trong Node, **[SUY]** là suy luận từ số đo, **[GIẢ ĐỊNH]** là chưa đo được vì phần đó chưa tồn tại (server, nhiều người chơi).

Máy đo: container 4 vCPU Xeon 2,1 GHz, Node 22. Gần với một VPS nhỏ đến vừa. Script: `docs/online/bench/load-bench.ts` và `load-bench-wire.ts`, build bằng esbuild như `npm run story-map` (alias `@starlight/content` và `@starlight/sim` trỏ vào `packages/*/src`).

### A.1 Số đo

| Hạng mục | Kết quả [ĐO] |
| --- | --- |
| Dựng một thế giới (`buildVillage`) | ~80 ms lần đầu, bộ nhớ ~0,9 MB heap mỗi thế giới. Bản đồ 96 x 216 ô |
| Tick quái, 1 người chơi trong vùng quái, 20 Hz, 44 vùng spawn, 60 đến 78 quái còn sống | trung bình **0,04 đến 0,07 ms** mỗi tick, p99 0,09 đến 0,20 ms, đỉnh lẻ 0,4 đến 2,5 ms |
| Tick quái, cảnh hỗn chiến ép (141 quái, gồm triệu hồi, 1 người chạy vòng) | trung bình **0,56 ms**, p99 1,07 ms, đỉnh 1,5 ms |
| Tìm đường A* (`findPath`) | 4,5 ms (giới hạn 2500 nút) đến 7,7 ms (giới hạn 60000). Đây là nguồn của các đỉnh lẻ |
| `advance()` của nông trại và đồng hồ | 0,01 đến 0,02 ms mỗi lần gọi, không đáng kể |
| Kích thước `VillageState` (riêng một người, JSON) | 6,4 KB lúc mới, 7,1 KB sau 3 ngày game (gzip 1,1 đến 1,4 KB). Trần cứng 256 KiB của save |
| Danh sách **toàn bộ** quái, JSON đầy đủ trường | 30 đến 37 KB (gzip 5,6 đến 6,8 KB). Cảnh ép 141 quái: 84 KB. Quá lớn để gửi mỗi lần |
| Bản tin gửi cho một người: quái trong bán kính 20 ô (16 đến 28 con) + 3 người chơi khác, dạng mảng gọn | **430 đến 690 byte** JSON, ước ~270 đến 440 byte nhị phân. Bán kính 12 ô: 220 đến 340 byte |
| Chi phí tạo bản tin đó (`JSON.stringify`) | 0,001 đến 0,003 ms |

Kết luận từ số đo: **chi phí CPU của sim nhỏ hơn nhiều so với dự đoán.** Quái chỉ tính khi ở gần người chơi (ACTIVE_RANGE 45 ô), nên cả một vùng chỉ tốn vài phần mười mili giây mỗi tick.

### A.2 Suy ra mỗi thế giới (4 người chơi)

**CPU [SUY, GIẢ ĐỊNH]:**
- Tick quái: chưa có AI nhiều mục tiêu. Lấy cận trên là gấp 4 lần số đo 1 người nếu cả 4 người ở các vùng riêng: 4 x 0,06 = ~0,25 ms (bình thường) đến 4 x 0,56 = ~2,2 ms (cả nhóm đánh hỗn chiến) mỗi tick. Ở 20 Hz là **0,5% đến 4,5% một lõi.**
- Mô phỏng di chuyển 4 người, kiểm tra va chạm, xử lý lệnh, gửi tin: chưa đo vì chưa có. Giả định thêm cùng cỡ phần quái, cộng ~0,2% cho cuộc gọi hệ thống mạng (40 lần gửi mỗi giây) và TLS.
- Đỉnh A*: 4 đến 8 ms mỗi lần tìm đường. Nếu nhiều quái cùng tìm đường trong một tick thì tick đó có thể lên tới 20 đến 40 ms, sát ngưỡng 50 ms của tick 20 Hz. Cần giới hạn số lần tìm đường mỗi tick và ngân sách thời gian (việc nhỏ, đưa vào M4).
- Tổng ước tính: **1% đến 6% một lõi cho một thế giới đang chơi.** Thế giới không có người nào: gần 0 nếu tạm dừng tick và dùng `catchUp()` khi có người vào lại.

**Bộ nhớ [ĐO + SUY]:** thế giới 0,9 MB, quái và state người chơi thêm dưới 1 MB. Tính 2 đến 3 MB mỗi thế giới có đệm. Tiến trình Node nền khoảng 60 đến 110 MB (RSS đo được 108 MB trong script bench, đã gồm dữ liệu bench).

**Băng thông [ĐO + SUY]:** bản tin xuống mỗi người ~0,6 KB (JSON, đã gồm quái trong 20 ô và 3 người khác) cộng ~70 byte phụ phí gói tin, 10 lần mỗi giây, khoảng **6 KB/s**. Sự kiện (đánh trúng, rơi đồ, trò chuyện, thay đổi nông trại) tính thêm 50%: **~9 KB/s, khoảng 30 MB mỗi giờ mỗi người** xuống. Lên: lệnh di chuyển 20 Hz, ~2 KB/s, ~7 MB mỗi giờ. Nhị phân giảm xuống khoảng 60 đến 65% lúc cần. Một thế giới 4 người: **~40 KB/s hai chiều, khoảng 0,13 GB mỗi giờ.**

### A.3 Một VPS chịu được bao nhiêu [SUY, chưa kiểm chứng]

Node chạy tick trong một luồng, nên một tiến trình dùng một lõi. Giữ dưới 50% lõi để còn chỗ cho đỉnh tick và lưu file.

| Cấu hình | Giới hạn theo CPU | Giới hạn theo RAM | Giới hạn theo băng thông | Con số nên dùng |
| --- | --- | --- | --- | --- |
| 1 vCPU, 1 GB RAM (~5 USD/tháng) | 8 đến 50 thế giới đang chơi | hàng trăm | rộng rãi (gói thường 1 đến 20 TB/tháng) | **10 đến 20 thế giới, 40 đến 80 người cùng lúc** |
| 2 vCPU, 2 GB (~10 USD/tháng) | chạy 2 tiến trình Node, gấp đôi | hàng trăm | rộng rãi | 20 đến 40 thế giới, 80 đến 160 người |

Băng thông theo tháng: một người chơi 2 giờ mỗi ngày ~ 2,2 GB xuống mỗi tháng, tức một VPS 1 TB tải nổi hàng trăm người chơi thường xuyên. Với nhóm bạn bè (chục người) không đáng kể.

Hạn chế thật sự có thể là độ trễ (vị trí máy chủ gần người chơi) chứ không phải tài nguyên. Chọn vùng gần Việt Nam (Singapore) cho ping dưới 50 ms.

### A.4 Điều chưa đo, sẽ đo khi làm

- Chi phí thật của server nhiều người chơi (di chuyển, kiểm tra, lệnh, tick nhiều mục tiêu). Đo ở **M3 và M4** bằng bot giả lập 4 người mỗi phòng, nhiều phòng, ghi lại CPU, độ trễ tick p99, băng thông. Cổng duyệt trước M6 nên dựa trên số đo này, không dựa vào phụ lục này.
- Kích thước `VillageState` khi chơi lâu (khám phá bản đồ, nhiệm vụ, nhà cửa). Đo trên save thật của bạn (nếu bạn cho phép) thay vì state mới.
- Chi phí lưu bền (ghi file hoặc cơ sở dữ liệu mỗi 30 giây mỗi thế giới): với state ~7 KB là rất nhỏ, nhưng cần xác nhận khi thế giới chung có nhiều dữ liệu hơn.
- Thế giới sau cập nhật tách trạng thái chung và riêng sẽ có kích thước khác.
