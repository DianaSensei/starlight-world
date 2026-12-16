# Kế hoạch online, coop LAN và server chung

Trạng thái (cập nhật 2026-12-16): kế hoạch gốc 2026-12-04. **Đã có code:** giao thức và `server-core` (`starlight-game-server`), lobby LAN, `npm run host`, lưu bền/backup/reset, kiểm tốc độ và địa hình khi di chuyển. **Chưa:** tài khoản/xác thực, kiểm kết quả chiến đấu phía server (M4), Global. Số mốc và phụ lục bên dưới là kế hoạch, đối chiếu mã trước khi tin.

## 0. Quyết định đã chốt (2026-12-04)

1. Ba chế độ: Offline local, LAN (một máy làm host), Global server ở Việt Nam.
2. **Offline KHÔNG chạy qua `server-core`.** Giữ nguyên đường chạy hiện nay (`MonsterField` trong client). Lõi `packages/sim` vẫn dùng chung, nhưng vòng chiến đấu thời gian thực sẽ có hai bản triển khai (client cho Offline, headless cho LAN và Global). Xem rủi ro lệch hành vi ở mục 5.
3. **Host LAN là bản desktop** (ban đầu là `npm run host`). Host bằng tab trình duyệt (WebRTC) không làm. **Cần xác nhận lại:** làm host bằng DevTool plugin **không khả thi** (Phụ lục E.1, vì plugin không chạy được Node, kể cả khi sửa DevTool), nên bản đầu chỉ có `npm run host` (Node).
4. **Không cho mang nhân vật từ Offline/LAN lên Global.** Global bắt đầu nhân vật từ đầu.
5. **Global công khai: bất kỳ ai có tài khoản đăng nhập vào được.** Chi phí tính sau (trả theo mức dùng), nên cần giới hạn và theo dõi chi phí từ đầu.
6. **Global là MỘT world chung duy nhất, không chia kênh.** Mọi người chơi gặp được nhau. Mục tiêu từ 100 người trở lên, có thể nhiều hơn. Kiến trúc là một tiến trình có thẩm quyền cho cả thế giới (Phụ lục A.5).
7. **Có đặt hạn mức chi phí cứng hằng tháng** (con số cụ thể quyết sau). Chi phí tính sau, cần ước tính và đánh giá phần game trước (Phụ lục B).
8. **Tài nguyên dùng chung hoàn toàn** (cây, đá, quặng, thảo dược, quái, ao cá và các thứ khác trên bản đồ). Các tính năng riêng khác tính sau. Đăng ký tài khoản và quy định/pháp lý để sau.
9. **Trọng tâm của kế hoạch là người chơi cùng chơi và chơi vào các khoảng thời gian khác nhau.** Mỗi người có tiến độ cốt truyện riêng, ngoài ra có cốt truyện chung toàn server. **Cân bằng kinh tế và tài nguyên để sau** (Phụ lục B giữ làm tham khảo, không làm ở giai đoạn này). Thiết kế chi tiết ở Phụ lục C.
10. **Cốt truyện chung chạy bằng đóng góp tích luỹ qua nhiều ngày cộng mốc thời gian**, không đòi hỏi nhiều người online cùng lúc (Phụ lục C.3).
11. **Người vào sau xem lại cốt truyện chung qua biên niên sử và hội thoại kể lại.**
12. **Cổng chặn vùng theo tiến độ riêng từng người, không có đường tắt**: người ở chương thấp không được người khác dẫn vào vùng bị chặn.
13. **Chưa làm tính năng tổ đội (party).** Ghi công đánh quái tính theo từng người, không có tiến độ nhiệm vụ chia sẻ (Phụ lục C.4).
14. **Mục tiêu kỳ vọng thực tế: 500 người online cùng lúc (CCU) trong một world, scale dần theo các bậc tải** (Phụ lục D.0, mỗi bậc có điều kiện đo được để lên bậc). Chi phí ưu tiên hạ tầng tự setup (mini PC bắt đầu, sau đó máy chủ riêng) cho hợp lý. Phụ lục D.
15. **Đã chốt: cách 1, bản riêng từng người, và người khác nhìn thấy nhưng không thao tác được** (C.2a). Quái của vùng phụ thuộc lựa chọn chỉ tấn công và chỉ nhận đòn từ chủ của nó. Người ở gần vẫn thấy chúng (làm mờ hoặc có dấu hiệu khác) nhưng không đánh được, không bị đánh, không va chạm, không nhận ghi công.
16. **Nền tảng chính là bản web** (nhiều nền tảng). DevTool chỉ là client phụ, thêm WebSocket sau nếu cần (E.1). Ràng buộc hiệu năng web: giới hạn số người vẽ đầy đủ, người xa vẽ đơn giản, người từ xa không đổ bóng, có chế độ Pixel 2D cho máy yếu (E.3). Cần đo trên máy thật trước khi chốt số liệu.

## 1. Kết luận ngắn

- **Ba chế độ chốt: Offline local, LAN (một máy làm host), Global server đặt ở Việt Nam.** Cả ba dùng **cùng một lõi sim** (`server-core` bọc `packages/sim`), chỉ khác lớp truyền (transport) và nơi lưu. Chi tiết ở mục 3A.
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

## 3A. Ba chế độ triển khai (một lõi, ba transport)

Nguyên tắc: **một lõi sim duy nhất.** Mỗi chế độ chỉ khác ba thứ: (1) transport, (2) ai chạy lõi, (3) nơi lưu. Không có nhánh luật chơi riêng cho từng chế độ.

| | Offline local | LAN (host một máy) | Global server (Việt Nam) |
| --- | --- | --- | --- |
| Ai chạy lõi | Chính client như hiện nay (không dùng `server-core`) | Máy chủ phòng (desktop/DevTool plugin hoặc `npm run host`), Node | Server ở Việt Nam, Node, nhiều phòng |
| Transport | Không có. Đường chạy hiện tại, không đi qua `server-core` | `WebSocket` tới host trong LAN (`ws://IP:cổng`, cùng origin với web client host phục vụ). Máy host tự nối bằng loopback hoặc in-process | `WebSocket` bảo mật (`wss://`) tới server |
| Xác thực | Không | Mã phòng + tên hiển thị, `playerKey` ngẫu nhiên sinh trên máy | Tài khoản (đăng nhập), token |
| Thẩm quyền | Máy người chơi (không ai để gian lận) | Máy host. Bạn bè tin nhau, kiểm tra nhẹ | Server. Kiểm tra chặt |
| Lưu thế giới | Local: `localStorage`/IndexedDB hoặc DevTool storage (như hiện nay) | **Trên host** (file hoặc IndexedDB của host) | Cơ sở dữ liệu trên server |
| Lưu nhân vật (`PlayerState`) | Cùng save local | Trên host, khoá bằng `playerKey` của từng người | Trên server, gắn tài khoản |
| Số người | 1 | 2 đến 4 (xem A.3, thử lên cao hơn sau) | 2 đến 4 mỗi phòng. Một thế giới chung nhiều người: xem A.5 |
| Chi phí | 0 | 0 | VPS ở Việt Nam |

**Quyết định: Offline giữ đường chạy riêng** (đã chốt, mục 0). Lõi luật chơi trong `packages/sim` (nông trại, kinh tế, nhiệm vụ, `act`/`advance`) vẫn dùng chung cho cả ba chế độ. Chỉ riêng **vòng thời gian thực** (di chuyển, quái, trúng đòn) có hai bản: bản client cho Offline và bản headless cho LAN/Global. Ưu: Offline không bị đụng, không rủi ro hồi quy. Nhược: hai bản có thể lệch hành vi. Cách giảm: tách phần quyết định của `MonsterField` (AI, sát thương) thành hàm thuần dùng chung, hai bản chỉ khác cách gọi và cách lấy mục tiêu, và có test so sánh cùng seed giữa hai bản.

Giao diện transport (ý tưởng, chưa viết code):

```
interface GameTransport {
  connect(auth): Promise<Session>        // Local: tạo phòng nhúng. LAN/Global: mở WebSocket
  send(cmd)                              // lệnh người chơi
  onSnapshot(cb), onDelta(cb), onEvent(cb)
  close()
}
```

UI và `client-net` chỉ biết `GameTransport`. Thêm chế độ thứ tư sau này (ví dụ host trong trình duyệt bằng WebRTC) chỉ là thêm một lớp transport.

### 3A.1 "LAN peer to peer" nghĩa là gì

Ở đây hiểu là **một máy làm host, các máy khác nối vào host** (host có thẩm quyền), không phải lưới ngang hàng mà mỗi máy tự mô phỏng. Lưới ngang hàng thuần cần lockstep, mà mục 3.1 đã giải thích vì sao không chọn.

Host có hai lựa chọn kỹ thuật, cần bạn quyết (câu hỏi 4):

- **A. Host là desktop/Node (đề xuất).** Dễ, ổn định, bất kỳ trình duyệt nào trong LAN cũng vào được qua `http://IP-host:cổng`.
- **B. Host là một tab trình duyệt** (WebRTC DataChannel, báo hiệu bằng QR hoặc dán mã tay). Không cần cài gì, nhưng: tab nền bị trình duyệt làm chậm timer khiến cả thế giới giật khi host chuyển tab; Chrome che địa chỉ LAN bằng mDNS nên đôi khi hai thiết bị không thấy nhau; cần thao tác đổi mã thủ công. Chỉ nên thử sau khi A chạy.

### 3A.2 Lưu và chuyển save giữa các chế độ

Đổi schema save lên bản 3, tách hai loại tài liệu: `world` (thế giới chung) và `character` (`PlayerState`). Mỗi tài liệu có số phiên bản schema và hàm nâng cấp (migration) từ schema 2. Save offline hiện nay đọc được và được nâng cấp thành `world` + một `character`.

| Từ → Tới | Cách | Kiểm soát |
| --- | --- | --- |
| Offline → LAN | "Mang nhân vật vào phòng": gửi `character` lên host. Thế giới offline không đi cùng | Host quyết bật hay tắt nhận nhân vật ngoài. Bạn bè tin nhau nên mặc định bật |
| LAN → Offline | "Xuất nhân vật": bản sao `character` của người đó. Thế giới chung ở lại host | Bản sao, không đồng bộ ngược |
| Offline/LAN → Global | **Không có.** Global bắt đầu nhân vật từ đầu (đã chốt) | Loại bỏ cửa gian lận lớn nhất, và server không cần kiểm tra save nhập vào |
| Global → Offline/LAN | "Tải nhân vật" thành bản sao chỉ đọc hoặc bản sao chơi riêng, không đồng bộ ngược | Tuỳ chọn. Có thể để sau |
| Giữa hai thiết bị cùng chế độ offline | Xuất/nhập file như hiện nay, hoặc dùng tài khoản Global | Không đổi |

Không có đồng bộ liên tục giữa các chế độ ở bản đầu. Mỗi nhân vật "thuộc" một chế độ tại một thời điểm, chuyển bằng xuất/nhập, để khỏi phải giải quyết xung đột hai bản cùng thay đổi. Đồng bộ nền hai chiều là bước sau và cần quy tắc xung đột riêng.

### 3A.3 Ping và đặt server ở Việt Nam

Server đặt ở Việt Nam thay cho Singapore cho người chơi trong nước: ping thường chỉ vài chục ms so với mức cao hơn khi đi quốc tế, và game có chiến đấu thời gian thực nên điều này đáng giá. Hệ quả:

- Chọn nhà cung cấp trong nước có đường truyền nội địa tốt (Viettel IDC, VNPT, FPT, VinaHost...). Người chơi khác nhà mạng nên thử ping giữa các nhà mạng trước khi chốt.
- Người chơi ở nước ngoài sẽ ping cao hơn. Nếu quan trọng thì cần thêm vùng, nhưng không nằm trong bản đầu.
- Nhà cung cấp trong nước thường cho băng thông trong nước rộng, nhưng có thể giới hạn tốc độ quốc tế. Cần kiểm tra điều khoản băng thông và hạn mức trước khi thuê.
- Chứng chỉ TLS, tên miền `.vn` hoặc quốc tế, và quy định lưu dữ liệu người dùng tại Việt Nam là việc cần xem trước khi mở công khai (xem rủi ro mục 5).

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

### 3.3 Coop LAN trên trình duyệt và desktop (chế độ LAN)

Trình duyệt không gửi được UDP broadcast hay mDNS, nên "tự động tìm" thuần trình duyệt là không có. Ngoài ra trang `https` không được mở `ws://` tới IP LAN (mixed content), còn trang LAN `http` thì được. Vì vậy:

1. **Người chủ phòng chạy server local** (`npm run host`, hoặc bật nút "Chủ phòng" trong bản desktop/DevTool plugin). Server này vừa phục vụ file web client vừa nhận WebSocket, cùng một cổng.
2. Người khác trong LAN mở `http://<IP-của-chủ>:<cổng>` bằng trình duyệt: cùng nguồn (origin), không dính mixed content, không cần cài gì.
3. **Khám phá:** màn hình chủ hiển thị địa chỉ, mã phòng 4 đến 6 ký tự và mã QR. Người vào nhập mã hoặc quét QR. Bản desktop thêm được mDNS (`_starlight._tcp`) để tự tìm.
4. Bảo vệ: mã phòng làm mật khẩu vào phòng, mặc định chỉ nghe trên mạng LAN, không mở ra Internet.

Chủ phòng chạy cả client lẫn server trên một máy: server trong tiến trình Node riêng (desktop) hoặc worker (chưa chắc thực hiện được trong trình duyệt thuần, vì vậy host trong trình duyệt **không** nằm trong kế hoạch bản đầu).

### 3.4 Server chung (chế độ Global, đặt ở Việt Nam)

Cùng mã server như LAN, chạy trên VPS, đặt sau TLS (`wss://`). Thêm so với LAN: tài khoản (tái dùng đăng nhập từ `server.mjs`), danh sách phòng/mã mời, lưu thế giới bền vững, giới hạn tốc độ, giám sát.

Một tiến trình Node chứa nhiều phòng. Mỗi phòng 2 đến 4 người. Lưu bằng SQLite hoặc file JSON có ghi nguyên tử ở bản đầu, chuyển Postgres chỉ khi cần.

## 4. Các phần cần refactor (module và biên giới)

| Module | Việc | Biên giới |
| --- | --- | --- |
| `packages/sim` (giữ) | Bỏ `useSaveSync.ts` và `localRepository.ts` ra gói riêng. RNG có seed thay `Math.random`/`Date.now` ở ba chỗ. Tách `VillageState` thành `WorldState` (chung) và `PlayerState` (riêng) | Không import gì ngoài `content`. Chạy được trong Node |
| `packages/net-protocol` (mới) | Kiểu tin, mã hoá, kiểm tra schema, số phiên bản | Chỉ kiểu và hàm thuần |
| `packages/server-core` (mới) | Phòng, vòng tick, nhận lệnh, kiểm tra, snapshot/delta, lưu. Chiến đấu headless. Chạy nhúng trong client (Offline), trong host (LAN) hoặc trên server (Global) | Chỉ phụ thuộc `sim`, `net-protocol`. Không biết gì về HTTP |
| `apps/server` (mở rộng) | HTTP, WebSocket, tài khoản, TLS ở lớp ngoài, phục vụ web client cho chế độ LAN | Chỉ gọi `server-core` |
| `packages/client-net` (mới) | `GameTransport` với WebSocket (LAN, Global). Offline không dùng. Dự đoán, nội suy, hàng đợi lệnh, nối lại | Giao diện giống `repository.ts`, UI không biết là mạng hay local |
| `packages/runtime` | Vẽ nhiều người chơi, quái nhận trạng thái ngoài thay vì tự chạy AI khi ở chế độ mạng | Chế độ offline vẫn chạy `MonsterField` cục bộ |
| `packages/ui` | Danh sách người trong phòng, trò chuyện, màn hình tạo/vào phòng, trạng thái kết nối | Thêm vào `VillageRpg.tsx` (hiện đã có Offline/Online) |
| `packages/platform` | Thêm lấy IP LAN, mDNS (chỉ desktop) | Đi qua `PlatformSdk` như cũ |

Cái gì **chung** và cái gì **riêng** cần chốt sớm (liên quan mục 9, câu 5).

Đề xuất mặc định:

- **Chung:** bản đồ, thời tiết, đồng hồ, quái và boss, tài nguyên trên bản đồ (cây, đá), công trình và đất đai, trạng thái cốt truyện và phe phái, NPC.
- **Riêng:** vàng, túi đồ, kỹ năng, trang bị, máu, thể lực, nhật ký/nhiệm vụ cá nhân.
- **Cốt truyện:** **đã quyết khác bản đề xuất ban đầu**: tiến độ cốt truyện là của **từng người**, ngoài ra có một cốt truyện chung toàn server (Phụ lục C).
- Dùng chung vàng là lựa chọn dễ làm hơn nhưng làm kinh tế mất cân bằng và mất ý nghĩa thương lượng. Không đề xuất.

## 5. Rủi ro

| Rủi ro | Mức | Cách giảm |
| --- | --- | --- |
| Tách `VillageState` đụng gần như mọi file `village.ts` (1422 dòng) và test | Cao | Làm theo bước nhỏ, giữ test xanh, thêm bộ test bất biến ở M0 trước khi sửa |
| Chiến đấu thời gian thực lệch giữa client và server (cảm giác trễ) | Cao | Dự đoán di chuyển, đòn đánh của mình hiện ngay, sát thương do server quyết. Chấp nhận ping tốt dưới ~100 ms. Thử với độ trễ giả |
| Gian lận (sửa vàng, tốc độ, sát thương) | Trung bình | Server tính mọi thứ ảnh hưởng kinh tế, kiểm tra tốc độ di chuyển và thời gian hồi chiêu, không tin save từ client ở phòng chung |
| Hai bản vòng thời gian thực (client cho Offline, headless cho LAN/Global) lệch hành vi | Trung bình | Tách phần quyết định (AI, sát thương) thành hàm thuần dùng chung, thêm test so sánh cùng seed giữa hai bản (mục 3A) |
| **Global công khai cho bất kỳ ai có tài khoản:** tạo tài khoản hàng loạt, bot, dò mật khẩu, spam trò chuyện, DoS | Cao | Giới hạn tốc độ theo IP và tài khoản, xác minh email hoặc đăng nhập ngoài, CAPTCHA khi đăng ký, khoá và báo cáo, lọc trò chuyện, chặn kết nối vượt hạn mức, WAF/che chắn DDoS của nhà cung cấp |
| **Chi phí tính sau:** hoá đơn tăng theo số người và băng thông, có thể vọt khi bị tấn công hoặc đông người đột biến | Cao | Hạn mức cứng hằng tháng, cảnh báo ngân sách, tự chặn tạo kênh mới khi vượt, giới hạn người mỗi kênh và số kênh, theo dõi băng thông |
| Dữ liệu cá nhân của người chơi công khai (email, mật khẩu băm, IP) | Trung bình | Chỉ lưu tối thiểu, băm mật khẩu bằng scrypt/argon2, không ghi nhật ký thông tin nhạy cảm, có điều khoản và chính sách dữ liệu, xem quy định tại Việt Nam trước khi mở |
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

Ước tính (đã tính cả chế độ Offline chạy qua `server-core` và lưu giữa ba chế độ) là số tuần công của một người, có Claude hỗ trợ viết code, chưa gồm thời gian chờ duyệt. Khoảng ước tính rộng vì chưa kiểm chứng hết ở M0.

| Mốc | Nội dung | Kết quả kiểm tra được | Ước tính |
| --- | --- | --- | --- |
| M0 | Khảo sát sâu và dựng lưới an toàn: bộ test deterministic (chạy cùng seed hai lần ra cùng kết quả), đo kích thước snapshot, xác nhận `world`/`worldgen` deterministic | `npm test` có thêm test tất định, báo cáo đo | 2 đến 4 ngày |
| M1 | Dọn `sim`: RNG có seed, tách file lưu trữ, tách `WorldState`/`PlayerState`, chạy được trong Node | Toàn bộ test cũ xanh, script Node chạy một ngày game không cần trình duyệt | 1 đến 2 tuần |
| M2 | `server-core` + giao thức. Một phòng, vòng tick, một người chơi, lệnh nông trại qua WebSocket, snapshot/delta | Một client chơi nông trại qua WebSocket giống Offline | 1 đến 1,5 tuần |
| M3 | Phía server cho nhiều người chơi: di chuyển có kiểm tra, tài nguyên chung, tương tác tránh xung đột (hai người cùng chặt một cây), kiểm tra bằng bot | 100 bot cùng thấy và tác động lên một làng | 1 đến 1,5 tuần |
| M3c | **Phía client nhiều người chơi** (Phụ lục E): tách `GameCanvas.tsx`, đầu vào thành lệnh, dự đoán và đối chiếu, nội suy, vẽ người chơi khác (tên, bong bóng chat), cắt tầm nhìn, giao diện kết nối, trò chuyện, thử tải vẽ | 2 trình duyệt thấy nhau mượt, 40 nhân vật cùng khung hình đạt khung hình mục tiêu trên máy mục tiêu | 3 đến 5 tuần |
| M4 | Chiến đấu headless: quái nhiều mục tiêu, tick cố định, boss, rơi đồ, chia kinh nghiệm | 2 người đánh chung một boss, kết quả như nhau ở cả hai máy | 1 đến 2 tuần |
| M5 | Chế độ LAN: chủ phòng, phục vụ web client, mã phòng, QR, mDNS desktop, lưu thế giới trên host, cốt truyện và hội thoại theo phòng | 2 máy trong LAN chơi qua chương mở đầu | 3 đến 5 ngày |
| M5b | Lưu và chuyển save: schema 3 (`world` + `character`), migration từ schema 2, xuất/nhập nhân vật giữa Offline và LAN (mục 3A.2). Không có nhập lên Global | Save offline cũ mở được, nhân vật đi LAN rồi xuất về offline không mất dữ liệu | 3 đến 5 ngày |
| M6a | Global cơ bản: tài khoản (đăng ký/đăng nhập, quên mật khẩu, khoá tài khoản), lưu bền, giới hạn tốc độ, TLS, triển khai, giám sát | Vài chục người chơi qua Internet, không mất dữ liệu khi khởi động lại | 1,5 đến 2,5 tuần, cộng chi phí hosting |
| M6b | Một world chung **500 CCU**: lưới băm không gian (spatial hash) cho vùng quan tâm, delta + nhị phân, luồng worker cho mã hoá và gửi, chống gian lận chặt, hạn mức chi phí cứng và theo dõi, kiểm tra tải bằng bot 500 (tụ tập và rải) trong nhiều giờ **trên đúng loại máy sẽ dùng** (Phụ lục D), quy trình cập nhật và khởi động lại không mất dữ liệu | 500 bot tụ tập cùng world, tick và vòng gửi ổn định dưới ngân sách 50 ms (p99), CPU dưới 60% | 4 đến 6 tuần |
| M3b | Nhiều tiến độ trong một world (Phụ lục C.2 đến C.4): cổng và vùng theo tiến độ từng người, NPC hiện theo từng người, quái của vùng phụ thuộc lựa chọn cốt truyện thành bản riêng, hội thoại có vỏ bảo vệ, ghi công đóng góp cho nhiệm vụ cá nhân | Hai người ở hai chương khác nhau cùng đứng trong làng, mỗi người thấy và làm đúng phần của mình | 2 đến 3 tuần |
| M7 | Cốt truyện chung toàn server và chơi không cùng thời gian (Phụ lục C.3, C.5): bộ máy cốt truyện chung, đóng góp tích luỹ theo ngày, biên niên sử và bản tóm tắt cho người vào sau, sự kiện theo khung giờ cao điểm, thư và bảng trao đổi, vào lại sau khi rớt mạng | Một mục tiêu chung hoàn thành bởi nhiều người ở nhiều giờ khác nhau, người vào sau xem được lịch sử | 3 đến 4 tuần |
| M8 (để sau) | Cân bằng kinh tế và tài nguyên cho đông người (Phụ lục B) | Chơi thử 30 đến 100 người | 3 đến 5 tuần |

Tổng M0 đến M5b (Offline giữ nguyên, LAN dùng được, gồm cả phần client M3c): khoảng 9 đến 13 tuần. Global công khai nhiều người với tiến độ riêng và cốt truyện chung (M3b, M6a, M6b, M7): thêm khoảng 11 đến 16 tuần. Cân bằng kinh tế (M8) để sau, thêm 3 đến 5 tuần. Cả dự án trước M8 khoảng 20 đến 29 tuần công, với độ bất định lớn vì chưa đo được AI nhiều mục tiêu, tải thật và chi phí vẽ nhiều nhân vật.

Cổng duyệt giữa các mốc: kết thúc M0 (cập nhật ước tính theo số đo thật), kết thúc M3 (đã đủ để quyết định có đáng đầu tư chiến đấu M4 không), và **trước M6** (có chi phí hosting thật và bề mặt tấn công công khai).

## 8. Việc tốn chi phí hoặc kéo dài, cần duyệt trước

- M1 và M4: refactor lớn, ảnh hưởng nhiều file và test. Làm theo PR nhỏ, mỗi PR giữ test xanh, không gộp.
- M6: thuê VPS, tên miền, chứng chỉ TLS. Chỉ làm sau khi người chơi chọn nhà cung cấp và ngân sách.
- Mọi lần chạy bộ test đầy đủ lâu hoặc thử tải: báo trước nơi chạy.

## 9. Câu hỏi còn lại cần người chơi quyết

Các quyết định chính ở mục 0 (đến quyết định 15). Còn lại:

1. **Quái của 8 vùng phụ thuộc lựa chọn cốt truyện:** chốt một trong ba cách ở C.2a (đề xuất cách 1, bản riêng từng người).
2. **Hạ tầng (Phụ lục D.7):** bạn dự định mua một mini PC 16 đến 32 GB RAM, SSD 1 TB, cắm vào mạng nhà. Cần bạn cho biết **CPU cụ thể** (số nhân) khi chọn mua, và **kết quả đo upload tại nhà** (D.7). Tôi cần hai thông tin này để chốt giai đoạn dùng mini PC và thời điểm chuyển sang colocation hoặc máy chủ thuê.
3. **Hạn mức chi phí cứng hằng tháng (VND)** và hành động khi chạm hạn mức (ngừng nhận người mới hay giảm số người tối đa). Chưa chốt.
5. **Để sau (đã ghi nhận):** cân bằng kinh tế và tài nguyên, đất trồng trọt, tổ đội, đăng ký tài khoản, quy định pháp lý.

## 10. Việc tiếp theo nếu được duyệt

Bắt đầu từ M0 (vài ngày, chi phí thấp), rồi gửi báo cáo số đo và ước tính cập nhật để duyệt M1.

## Phụ lục A. Ước tính tải thực tế

Nhãn: **[ĐO]** là số đo bằng cách chạy sim thật (`MonsterField`, `advance`, `findPath`) trong Node, **[SUY]** là suy luận từ số đo, **[GIẢ ĐỊNH]** là chưa đo được vì phần đó chưa tồn tại (server, nhiều người chơi).

Máy đo: container 4 vCPU Xeon 2,1 GHz, Node 22. Gần với một VPS nhỏ đến vừa. Script: `docs/online/bench/load-bench.ts`, `load-bench-wire.ts` (A.1) và `load-test-server.ts`, `load-test-bots.ts` (A.5; cần gói `ws`), build bằng esbuild như `npm run story-map` (alias `@starlight/content` và `@starlight/sim` trỏ vào `packages/*/src`).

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

Hạn chế thật sự có thể là độ trễ chứ không phải tài nguyên. Server đặt trong nước (xem mục 3A.3) để ping thấp cho người chơi Việt Nam.

**Giá tham khảo tại Việt Nam (chưa kiểm chứng cấu hình, chỉ là tín hiệu cỡ giá):** trang so sánh `whtop.com` liệt kê gói nền tảng của các nhà cung cấp trong nước từ khoảng 216.000 đến 299.000 VND/tháng (ví dụ Viettel IDC "T1.Base 02", HostingViet "Cloud VPS Basic 2") và gói cloud 2 GB của VinaHost khoảng 24 USD/tháng. Chưa xác nhận số vCPU, RAM, băng thông của từng gói, nên cần xem trang chính của nhà cung cấp trước khi quyết. Nguồn: [Viettel IDC T1.Base 02](https://www.whtop.com/plans/viettelidc.com.vn/147274), [HostingViet Cloud VPS Basic 2](https://www.whtop.com/plans/hostingviet.vn/124498), [VinaHost Cloud 2G](https://www.whtop.com/plans/vinahost.vn/88876).

### A.4 Điều chưa đo, sẽ đo khi làm

- Chi phí thật của server nhiều người chơi (di chuyển, kiểm tra, lệnh, tick nhiều mục tiêu). Đo ở **M3 và M4** bằng bot giả lập 4 người mỗi phòng, nhiều phòng, ghi lại CPU, độ trễ tick p99, băng thông. Cổng duyệt trước M6 nên dựa trên số đo này, không dựa vào phụ lục này.
- Kích thước `VillageState` khi chơi lâu (khám phá bản đồ, nhiệm vụ, nhà cửa). Đo trên save thật của bạn (nếu bạn cho phép) thay vì state mới.
- Chi phí lưu bền (ghi file hoặc cơ sở dữ liệu mỗi 30 giây mỗi thế giới): với state ~7 KB là rất nhỏ, nhưng cần xác nhận khi thế giới chung có nhiều dữ liệu hơn.
- Thế giới sau cập nhật tách trạng thái chung và riêng sẽ có kích thước khác.

### A.5 Một thế giới chung 100 người cùng lúc

Câu hỏi: nếu 100 người chơi cùng lúc trong **một** world chung thì sao. Có đo bằng bot thật qua WebSocket.

**Cách đo [ĐO]:** một server Node (`docs/online/bench/load-test-server.ts`) giữ một world, 100 bot (`load-test-bots.ts`, tiến trình riêng) nối WebSocket qua loopback, mỗi bot gửi lệnh di chuyển 20 lần/giây (server kiểm tra tốc độ và `walkable`). Server chạy tick 20 Hz, gửi bản tin 10 Hz cho từng người theo **vùng quan tâm** (chỉ gửi người và quái trong 20 ô), có đo CPU tiến trình, trễ vòng lặp sự kiện, byte gửi. 148 quái (tổng `max` của các vùng spawn mở ở giai đoạn 3) được tính chi phí AI như đang đuổi một người, cộng tìm mục tiêu gần nhất cho mỗi quái. Chạy 20 giây mỗi kịch bản trong container 4 vCPU, bot và server dùng chung máy.

| Kịch bản (100 bot, AOI 20 ô, snapshot 10 Hz) | CPU server | Tick sim (trung bình / p99) | Vòng gửi cho 100 người (trung bình / p99) | Trễ vòng lặp p99 | Băng thông ra | Người trong AOI |
| --- | --- | --- | --- | --- | --- | --- |
| Rải khắp bản đồ | 17% một lõi | 3,2 / 8,1 ms | 1,6 / 6,4 ms | 5 ms | 305 KB/s (3 KB/s mỗi người) | ~7 |
| Tụ tập một chỗ (cả 100 trong vùng 20 x 20 ô, ví dụ giữa làng) | 17% | 3,0 / 7,1 ms | 2,2 / 6,8 ms | 5 ms | **1.416 KB/s (14 KB/s mỗi người, bản tin ~1,45 KB)** | ~70 |
| Tụ tập, chỉ gửi 30 người gần nhất | 19% | 3,0 / 7,1 ms | 3,7 / 10,9 ms | 6 ms | 862 KB/s (8,6 KB/s mỗi người) | 30 |
| Đối chiếu: 20 bot, tụ tập | 14% | 2,7 / 8,1 ms | 0,5 / 2,1 ms | 4 ms | 119 KB/s (6 KB/s mỗi người) | 15 |

Lên server: ~100 KB/s cho cả 100 người (~1 KB/s mỗi người). RSS tiến trình 85 đến 103 MB.

**Đọc kết quả:**
- **CPU không phải điểm nghẽn của 100 người.** Khoảng 17 đến 19% một lõi, tick và vòng gửi đều dưới 50 ms (ngân sách tick 20 Hz) với dư rất lớn. Gấp đôi hoặc gấp ba cho phần chưa đo (xem bên dưới) vẫn ở khoảng 40 đến 60% một lõi.
- **Điểm nghẽn là băng thông khi đông người tụ lại**, tăng theo bình phương: mỗi người thấy N-1 người khác. 100 người tụ tập ~1,4 MB/s (~11 Mbps) chỉ cho vị trí và quái, chưa có sự kiện. Giới hạn số người hiển thị mỗi bản tin cho giảm một phần ba, nhưng tốn thêm CPU sắp xếp.
- Băng thông theo tháng nếu 100 người luôn có mặt: kịch bản rải ~1,1 GB/giờ, kịch bản tụ tập ~5 GB/giờ. Giả sử tụ tập 4 giờ mỗi ngày: ~20 GB/ngày, ~600 GB/tháng. Cần xem hạn mức băng thông của nhà cung cấp trong nước.

**Mở rộng: 300 và 500 người trong một world, không chia kênh [ĐO]:** cùng bench, cùng AOI 20 ô, chỉ gửi tối đa 40 người gần nhất ở kịch bản tụ tập. Bot và server dùng chung một máy 4 vCPU nên số đo hơi xấu hơn thực tế.

| Kịch bản | CPU server | Vòng gửi cho cả N người (trung bình / p99) | Trễ vòng lặp p99 | Băng thông ra | Ghi chú |
| --- | --- | --- | --- | --- | --- |
| 300, rải khắp bản đồ | 25% | 5,8 / 13,4 ms | 8 ms | 1,7 MB/s (5,6 KB/s mỗi người) | Ổn |
| 300, tụ tập (cắt 40 người gần nhất) | 42% | **26 / 47 ms** | 27 ms | 3,1 MB/s (10 KB/s mỗi người) | Sát ngưỡng, vòng gửi gần bằng cả tick 50 ms |
| 500, rải khắp bản đồ | 34% | 12 / 22 ms | 13 ms | 4,0 MB/s (8 KB/s mỗi người) | Ổn |
| 500, tụ tập (cắt 40 người gần nhất) | **70%** | **65 / 96 ms** | **69 ms** | 4,3 MB/s (8,6 KB/s mỗi người) | **Vượt ngân sách: vòng gửi dài hơn khoảng giữa hai lần gửi, trễ vòng lặp tăng** |

Đọc: bản bench dùng cách duyệt thẳng O(N x người) và sắp xếp để cắt 40 người gần nhất, nên thời gian vòng gửi tăng theo bình phương khi đông người tụ lại. Đây là cận trên của cách làm đơn giản chứ chưa phải giới hạn của kiến trúc: dùng lưới băm không gian và chọn 40 người gần nhất không cần sắp xếp toàn bộ, cộng luồng worker cho mã hoá và gửi, sẽ kéo giảm đáng kể. Kết luận thực tế: **một tiến trình, một world, không chia kênh chịu được khoảng 100 đến 300 người (kể cả tụ tập) sau khi làm lưới băm; khoảng 500 người cần thêm tối ưu (worker, delta, nhị phân) và chưa chắc đủ; trên mức đó phải chia thế giới theo vùng nhiều tiến trình.** Hai điều này đều là suy luận, cần đo lại khi có cài đặt thật.

**Điều chưa mô phỏng (là suy luận / cận dưới, số thật sẽ cao hơn) [GIẢ ĐỊNH]:**
- AI quái nhiều mục tiêu thật (hiện `MonsterField` chỉ một mục tiêu; tôi chỉ tính chi phí xấp xỉ).
- Sự kiện chiến đấu (đánh trúng, rơi đồ, hiệu ứng) từ 100 người, lệnh nông trại, chế tạo, trò chuyện. Tính thêm +50% băng thông và vài chục % CPU.
- Va chạm giữa người chơi, kiểm tra chống gian lận, ghi lưu từng người, TLS, và gửi qua mạng thật (đo qua loopback nên chưa gồm độ trễ, mất gói, phụ phí card mạng).
- Bản tin hiện là toàn bộ AOI, không phải delta, và JSON, chưa nén hay nhị phân. Nhị phân và delta có thể giảm băng thông ~3 đến 5 lần.

**Kiến trúc cần đổi để chịu 100 người (nếu là mục tiêu thật):**

| Việc | Lý do | Mức |
| --- | --- | --- |
| Vùng quan tâm (interest management) theo lưới ô | Bắt buộc. Đã dùng AOI 20 ô trong bench, nhưng bench dùng duyệt thẳng O(N x M); ở quy mô lớn dùng lưới băm (spatial hash) | Đã cần ở M3 |
| Delta thay vì toàn bộ snapshot, nhị phân | Giảm băng thông 3 đến 5 lần | M3 đến M4 |
| Giới hạn số thực thể hiển thị mỗi người (ví dụ 30 đến 40 người gần nhất, người xa vẽ thưa hoặc ẩn) và hạ tần suất cho thực thể xa | Chặn tăng bình phương khi đông người tụ lại | M4 |
| Tick nhiều mục tiêu cho quái, giới hạn A* mỗi tick và ngân sách thời gian | Tránh tick vọt vì đường đi (4 đến 8 ms mỗi lần) | M4 |
| Tách luồng gửi tin (worker) và nén ở mức WebSocket | Nếu CPU gửi thành nghẽn khi thật | Chỉ khi đo thấy cần |
| ~~Chia kênh (nhiều bản sao world)~~ | **Đã loại theo quyết định:** một world chung, mọi người gặp nhau | Không làm |
| Chia theo vùng bản đồ (spatial shard) nhiều tiến trình, chuyển người qua biên | Chỉ khi cần vượt khoảng 300 đến 500 người **trong cùng một world**. Rất phức tạp (biên, chuyển giao, đồng bộ trạng thái chung). Vì không chia kênh, đây là cách duy nhất để vượt giới hạn một tiến trình | Chỉ khi mục tiêu vượt 300 đến 500 |

**Vấn đề thiết kế game, không phải kỹ thuật (quan trọng hơn): xem Phụ lục B, đo cung cầu thật.** Tóm tắt:
- Chỉ có **3 mảnh đất** (`PARCELS`: `home`, `south`, `east`) trong 96 x 216 ô. 100 người cần 100 chỗ trồng. Phải tạo đất riêng cho từng người (đảo hay khu riêng) hoặc chia theo vùng.
- Tài nguyên (1.917 điểm tài nguyên trong bản đồ) và quái (148 con) bị tranh chấp. Người đông thì quái và boss bị giết sạch ngay, nên cần tuỳ biến tốc độ hồi và cơ chế chia phần (mỗi người có bản boss riêng hoặc "phần thưởng theo đóng góp").
- Cốt truyện và hội thoại theo từng người, một thế giới chung với cốt truyện chung không hợp với 100 người (ai quyết định lựa chọn? xem câu hỏi 8).
- Kinh tế chung (giá chợ, `demandFactor`) đang là của một người. Với 100 người cần mô hình thị trường chung.

**Cỡ VPS cho 100 người trong một world [SUY, từ bench trên]:**
- CPU: bench 17 đến 19% một lõi. Có đệm cho phần chưa đo: giữ trong 50 đến 60% của một lõi. Hai vCPU là đủ, một lõi chạy sim, lõi còn lại cho hệ điều hành, TLS và lưu.
- RAM: 2 GB dư (tiến trình dưới 150 MB, thêm lưu bền và đệm gửi).
- Băng thông: kênh 20 đến 50 Mbps ổn định để chịu đỉnh tụ tập (~11 Mbps nếu chưa nén và chưa delta, ~3 Mbps nếu có delta và nhị phân), cộng hạn mức tháng như trên.
- Ping: ở Việt Nam, vài chục ms trong nước (xem 3A.3).
- Kết luận: **một VPS 2 vCPU, 2 GB ở trong nước chịu được 100 người ở mức kỹ thuật**, chi phí cỡ 10 đến 25 USD/tháng theo giá tham khảo ở A.3. Việc khó là thiết kế game và nhiều người tụ tập, không phải tài nguyên máy.

## Phụ lục B. Đánh giá phần game cho một world chung (tham khảo, hoãn theo quyết định)

Phụ lục này đã hoãn (kinh tế và tài nguyên tính sau). Giữ lại số đo để dùng ở M8.

Điểm xuất phát đã chốt: một world chung, mọi tài nguyên dùng chung, tính năng riêng làm sau. Phụ lục này so sánh **cung** (tài nguyên và quái trên bản đồ, đo từ nội dung và `buildVillage()`) với **cầu** (100 người chơi). Nhãn như Phụ lục A: **[ĐO]** từ dữ liệu game, **[SUY]** tính từ số liệu, **[GIẢ ĐỊNH]** cần thử chơi thật.

### B.1 Tài nguyên thu hoạch

Nguồn dữ liệu: `packages/content/src/gathering.json`, `rules.json`, bản đồ dựng từ `buildVillage()`. Một giây thật là một phút trong game; mọi thời gian dưới đây là phút thật.

- Thể lực: tối đa 100, hồi 10 mỗi phút thật. Chặt cây tốn 2 thể lực, đào đá 2, quặng 3, hái thảo dược 1. Bền vững một người làm được khoảng 5 lần chặt cây mỗi phút (sau khi dùng hết 100 thể lực ban đầu). **[ĐO]**
- Mỗi lần thu hoạch cho trung bình khoảng 1,3 đến 1,5 đơn vị (xác suất thêm 30 đến 50%). **[ĐO]**
- Mỗi điểm tài nguyên có kho 3 đến 14 đơn vị và hồi một đơn vị mỗi 4 đến 12 phút. Cây, đá, quặng, thảo dược biến mất khi hết kho và mọc lại sau 8 đến 16 phút ở chỗ khác. **[ĐO]**

| Loại | Số điểm trên bản đồ [ĐO] | Cung bền vững (đơn vị/phút) [SUY] | Một người làm riêng loại này lấy (đơn vị/phút) [SUY] | Bao nhiêu người làm liên tục thì cạn |
| --- | --- | --- | --- | --- |
| Cây | 1.017 | ~170 | ~7,5 | ~23 người |
| Thảo dược | 303 | ~61 | ~14 | ~4 người |
| Đá | 166 | ~28 | ~7,5 | ~4 người |
| Quặng sắt | 63 | ~8 | ~4,3 | **~2 người** |
| Lúa dại | 170 | ~14 | ~14 | ~1 người |
| Cá (22 ao) | 22 | ~5,5 | ~5 | ~1 người |

Đọc: tài nguyên dựng cho một người chơi, với 100 người thì đá, quặng, cá và lúa dại cạn rất nhanh. Ví dụ nếu 20 người cùng đào đá: cầu ~150 đơn vị/phút so với cung bền vững ~28; kho ban đầu (166 điểm x 12 = ~2.000 đơn vị) cạn sau ~16 phút, sau đó chỉ còn ~28 đơn vị/phút chia cho 20 người. Quặng sắt còn tệ hơn: kho ban đầu chỉ ~380 đơn vị. Cây thì có dư. **[SUY: giả định mọi người dùng hết thể lực để thu hoạch một loại. Thực tế chia thời gian cho nhiều việc nên áp lực thấp hơn, nhưng thứ tự vẫn là quặng, cá, đá, thảo dược cạn trước.]**

Đề xuất (cần bạn chọn, câu hỏi 2): tăng tốc độ hồi và số điểm tài nguyên theo số người online (ví dụ tỷ lệ với căn bậc hai của số người), thêm một ít khu vực mới.

### B.2 Quái và boss

- 139 chỗ quái thường (44 vùng spawn, gồm 9 vùng boss) và 9 chỗ boss. Tốc độ sinh tối đa lý thuyết ~242 con/phút trên toàn bản đồ. **[ĐO]**
- Boss chỉ xuất hiện một lần mỗi ngày game (24 phút thật), máu từ 320 (Ember Eater) đến 1.700 (Ember Drake). **[ĐO]** Với 100 người cùng ở gần một boss, boss chết trong vài giây và chỉ vài người đánh trúng, phần thưởng hiện tại là của một người chơi. **[SUY]**
- Quái thường: một người đánh khoảng 3 đến 6 con mỗi phút **[GIẢ ĐỊNH]**. Khoảng 60 người đánh liên tục là mức cung sinh tối đa chịu được, nhưng cung phân bố theo vùng và theo giai đoạn truyện, nên các vùng cấp cao (ít chỗ, sinh chậm, ví dụ golem 2 chỗ sinh mỗi 18 giây) cạn nhanh hơn nhiều.

Đề xuất (câu hỏi 4): boss nhiều người, máu và phần thưởng theo số người tham gia gần boss, đóng góp tính theo sát thương; số chỗ quái và tốc độ sinh tăng theo số người trong vùng (đã có kiểm soát vùng hoạt động theo khoảng cách, mở rộng sang nhiều người).

### B.3 Đất trồng trọt

Chỉ có 3 mảnh đất (`home` 16 ô, `south` 12 ô, `east` 9 ô), tổng 37 ô, cho cả thế giới. **[ĐO]** Với 100 người là 0,37 ô mỗi người. Đất mua với giá 2.000 vàng, mỗi lần mua đắt hơn 1,5 lần (`land` trong `rules.json`), tiền thuê tính mỗi mùa. Đất là một trong những vòng chơi chính (trồng, chế biến, bán). Nếu "tài nguyên tất cả dùng chung" gồm cả đất thì 37 ô chia cho 100 người không đủ để chơi vòng này. Đây là việc phải quyết trước khi làm M7 (câu hỏi 3).

### B.4 Kinh tế và thị trường

Giá một mặt hàng: mỗi đơn vị bán làm giảm 1,5%, hồi 60% khoảng chênh mỗi ngày game, sàn 30% (`market` trong `rules.json`). Giá hiện là của cả làng. **[ĐO]**

Từ công thức đó: bán khoảng 80 đơn vị một mặt hàng trong một ngày game (24 phút thật) là đủ kéo giá về sàn. Với 100 người cùng bán, mỗi người một ngày bán vài chục đến vài trăm đơn vị, giá cả mọi mặt hàng chung nằm gần sàn 30% liên tục, thu nhập mỗi người còn khoảng 30% thiết kế. **[SUY, dựa trên công thức, chưa thử chơi]** Cần hiệu chỉnh: giảm mức giảm mỗi đơn vị theo số người online (ví dụ chia cho số người), hoặc chợ theo khu vực (câu hỏi 1).

### B.5 Đồng hồ, thời tiết, cốt truyện chung

- Đồng hồ: một ngày game 24 phút thật, một mùa 5 ngày (2 giờ thật), một năm 8 giờ thật. Với world chung chạy liên tục, đồng hồ và thời tiết chung cho mọi người là hợp lý. Cây trồng và tiền thuê đất chạy theo giờ server, kể cả lúc người chơi offline. **[ĐO]** Giới hạn bù giờ khi vắng mặt (`offlineCapHours` 8) hiện áp dụng cho một người.
- Cốt truyện chung: `openStage` mở các vùng quái (`z.stage <= openStage`) và các cờ truyện (`flags`) của cả thế giới. Một nhóm nhỏ có thể làm thay mọi người tiến độ hoặc đóng một lựa chọn quan trọng (như Brin/Ovan). Bạn nói tính năng riêng tính sau, nhưng cần một quy tắc cho tiến độ chung trước M7 (câu hỏi 5). **[ĐO] cơ chế, [GIẢ ĐỊNH] hệ quả.**

### B.6 Kết luận phần game

Về kỹ thuật, một world chung 100 đến 300 người chạy được trên một VPS (Phụ lục A.5). Phần game hiện được cân bằng cho **một người chơi**, nên để một world chung đông người chơi được cần làm lại bốn thứ: tốc độ hồi tài nguyên, thị trường, boss, và đất đai. Cả bốn đều là việc chỉnh số liệu và thêm cơ chế, không phải viết lại, nhưng cần thử chơi thật (M7, ước tính 3 đến 5 tuần) và cần bạn chọn hướng ở mục 9 trước khi bắt đầu.

## Phụ lục C. Chơi cùng nhau, tiến độ riêng và cốt truyện chung

Mục tiêu đã chốt: nhiều người cùng một world chung, vào chơi vào các khoảng thời gian khác nhau, mỗi người một tiến độ cốt truyện riêng, thêm một cốt truyện chung toàn server. Nhãn: **[ĐO]** từ dữ liệu và code, **[SUY]** suy luận, **[GIẢ ĐỊNH]** cần thử chơi.

### C.1 Hiện trạng: tiến độ cốt truyện đã nằm trong state của từng người

Điều tốt: `StoryState` (`chapter`, `step`, `flags`, `values`, `trace`, `rep`, danh sách chương đã xong) nằm trong `VillageState`, tức là dữ liệu của **một người**. `progressStory(state, events)` chỉ đọc sự kiện của người đó. **[ĐO]** Cốt truyện cá nhân gần như dùng được nguyên cho nhiều người.

Số liệu nội dung **[ĐO]** (`quests.json`, `npcs.json`, `dialogues.json`, `combat.json`, `world.json`):

| Thành phần | Số lượng | Ý nghĩa cho nhiều tiến độ |
| --- | --- | --- |
| Chương cốt truyện | 18 chương, 67 bước, 17 chương có điều kiện `requires` (đồ thị phụ thuộc) | Mỗi người đi theo đồ thị riêng |
| Bước chờ cờ (`flag`) | 51 trên 67 bước | Phần lớn là lựa chọn và hội thoại, tức dữ liệu cá nhân |
| Hội thoại | 72 | Cần chạy riêng cho từng người, không chặn người khác |
| Cư dân xuất hiện theo cốt truyện (`appears`) | 10 trên 27 | Cùng một NPC, người này thấy, người kia chưa thấy |
| Chương mở ra giai đoạn thế giới (`opens`) | 2 (lamp_lira mở giai đoạn 1, lamp_night mở giai đoạn 2) | Là điểm mà tiến độ cá nhân đang làm thay đổi "thế giới" |
| Cổng chặn vùng theo giai đoạn | 2 cổng (giai đoạn 1 và 2), 13 vùng trong `world.json`, 5 vùng có giai đoạn 1 hoặc 2 | Theo từng người nếu đổi cách kiểm tra |
| Vùng sinh quái phụ thuộc lựa chọn cốt truyện hoặc phe (`when`) | 8 trên 44 | **Chỗ xung đột chính**: quái là của chung nhưng điều kiện là cá nhân |
| Beacon (giai đoạn thế giới) | 2 giai đoạn | Đang là của từng người, mở bãi đất và trang nhật ký |

Điểm xung đột **[ĐO]**: `GameCanvas.tsx` đặt `world.openStage = beacon.stage` và `world.flags = story.flags` của **người chơi duy nhất** lên cả bản đồ. Quái (`MonsterField`), cổng và vùng đều đọc hai biến này. Trong world chung phải thay bằng kiểm tra theo từng người.

### C.2 Cốt truyện cá nhân trong world chung

Quy tắc: cốt truyện cá nhân giữ nguyên, nhưng mọi thứ "của thế giới" mà nó chạm vào được tách thành ba loại.

| Loại | Cách xử lý | Ví dụ |
| --- | --- | --- |
| **Hiển thị theo người** (phasing) | Cùng một đối tượng tồn tại, mỗi người thấy theo state của mình. Máy chủ gửi đầy đủ, client lọc theo tiến độ | 10 cư dân `appears`: vị trí theo lịch chung (tất cả giống nhau), nhưng chỉ hiện với người đủ điều kiện. Cổng giai đoạn 1 và 2: mở hay đóng theo `beacon.stage` của từng người. Va chạm tính theo người |
| **Bản riêng theo người** | Thực thể thuộc về một chủ: chỉ chủ tương tác được. Người khác nhìn thấy dạng bóng nhưng không thao tác được (quyết định 15). Tạo khi chủ vào vùng | 8 vùng quái phụ thuộc cờ cốt truyện (`void_shade`, `grey_guard`, `golem`, `ember_wolf`, `frost_wolf`...). Quái đồng hành (Lira, và Brin, Ovan khi có) cũng là thực thể riêng của chủ, người khác thấy qua cờ của chủ chứ không tốn một thực thể mô phỏng riêng |
| **Chung thật sự** | Một bản cho cả thế giới | Đồng hồ, thời tiết, quái thường (35 vùng không phụ thuộc cờ), điểm tài nguyên, người chơi khác, NPC (vị trí, lịch) |

Hệ quả kỹ thuật **[SUY]**:
- `walkable(world, x, y)` và kiểm tra cổng nhận thêm tham số giai đoạn của người chơi thay vì đọc `world.openStage` toàn cục. Chỉ 2 cổng, việc nhỏ.
- `MonsterField` nhận giai đoạn **cao nhất** trong số người đang ở gần vùng để quyết định vùng thường có hoạt động không (để người cấp thấp không làm quái cấp cao biến mất hay xuất hiện sai chỗ), và có một lớp "bản riêng" cho 8 vùng phụ thuộc cờ. Số thực thể thêm tối đa khoảng vài chục mỗi người đang trong vùng đó, nhỏ so với 148 chỗ quái chung.
- Máy chủ phải tạo sự kiện cốt truyện (`defeated`, `visited`, `talked`) và gọi `progressStory` **cho từng người**. Khi nhiều người cùng đánh một con quái, cần quy tắc ghi công (câu hỏi 5): đề xuất mọi người có sát thương từ một ngưỡng nhỏ đều nhận sự kiện.
- Hội thoại và giải đố: chạy riêng cho từng người trên máy chủ. Trong lúc hội thoại dài, người chơi cần **vỏ bảo vệ** (không bị quái nhắm tới và không nhận sát thương, vài giây sau khi kết thúc), nếu không một người đứng đọc thoại giữa làng có thể bị quái giết. **[SUY: cần thử chơi để chỉnh thời gian]**
- Spoiler: người chưa đến chương cao không được nhìn thấy kẻ thù hay NPC của chương đó. Do hiển thị theo người xử lý ở máy chủ, người chơi không nhận dữ liệu về thực thể họ chưa mở.

### C.2a Giải thích: quái của vùng phụ thuộc lựa chọn cốt truyện

Trong game, có 8 vùng quái chỉ xuất hiện (hoặc đổi loại) tuỳ theo lựa chọn bạn đã làm trong cốt truyện **[ĐO, `combat.json`]**:

| Vùng | Điều kiện | Ý nghĩa trong truyện |
| --- | --- | --- |
| `void-forest` | `veyra_end = kill` | Bạn giết Veyra ở khu rừng, bóng hư không (`void_shade`) xuất hiện trong rừng |
| `void-swamp` | `naiya_end = kill` | Bạn giết Naiya ở đầm lầy, bóng hư không xuất hiện ở đầm |
| `crag-quake` | `ordun_end = kill` | Bạn giết Ordun ở vách đá, golem địa chấn (`golem`) xuất hiện |
| `ash-frost` | `kalrath_end = kill` | Bạn giết Kalrath, sói băng (`frost_wolf`) xuất hiện ở vùng tro |
| `ash-burn` | `kalrath_end = spare` | Bạn tha Kalrath, sói lửa (`ember_wolf`) xuất hiện thay vào đó |
| `crag-grey` | `machine_choice = on` | Bạn bật cỗ máy, lính xám (`grey_guard`) xuất hiện |
| `chase-patrol` | `chase_active = yes` | Bạn đang bị truy đuổi, lính tuần (`enforcer`) tuần tra |
| `deep-patrol` | không thuộc phe Nhà thờ (`gh`) | Lính tuần chỉ tuần tra nếu bạn không thuộc phe Nhà thờ |

Trong game một người, điều này có nghĩa: **thế giới phản ứng với lựa chọn của bạn.** Trong world chung có hai người chơi A và B cùng đứng trong khu rừng. A đã giết Veyra, B đã tha Veyra. Có ba cách:

| Cách | Chuyện gì xảy ra | Ưu | Nhược |
| --- | --- | --- | --- |
| **1. Bản riêng từng người (đề xuất)** | Bóng hư không chỉ hiện với A và chỉ tấn công A. B đi cạnh không thấy và không bị đánh. Khu rừng của B vẫn yên ổn | Mỗi người giữ đúng câu chuyện của mình. Lựa chọn của A không phá cốt truyện của B | Nếu A và B đứng gần nhau, B thấy A "đánh vào không khí". Tốn thêm thực thể (chỉ 8 vùng, chỉ khi người đó ở trong vùng) |
| 2. Quyết định chung | Thế giới theo lựa chọn của một người, hoặc người đầu tiên, hoặc đa số. Ví dụ A giết Veyra thì cả khu rừng có bóng hư không với mọi người | Đơn giản, không cần bản riêng. Mọi người cùng thấy giống nhau | B đã tha Veyra mà rừng vẫn bị bóng hư không: lựa chọn của B mất ý nghĩa, truyện không khớp. Một người có thể "phá" truyện của cả server |
| 3. Bỏ hiệu ứng này trong world chung | Các vùng này không phụ thuộc lựa chọn nữa, mọi người gặp cùng một bộ quái | Dễ nhất | Mất đúng phần thú vị nhất mà bạn đã thiết kế (thế giới phản ứng với lựa chọn) |

**Đã chốt (quyết định 15): cách 1, với bổ sung của bạn: B vẫn nhìn thấy quái riêng của A nhưng không thao tác được.** Quy tắc thực hiện:
- Quái riêng thuộc về một chủ (`owner` là người chơi). Chỉ chủ mới bị chúng tấn công, mới gây sát thương lên chúng và nhận ghi công.
- Người khác trong tầm nhìn nhận được vị trí và hoạt ảnh của quái riêng, vẽ ở dạng "bóng" (mờ, hoặc có viền khác) để phân biệt với quái thật. Họ không đánh trúng, không bị đánh, không va chạm, không bị quái riêng nhắm làm mục tiêu.
- Hệ quả: máy chủ phải gửi thêm quái riêng của người khác trong cùng vùng quan tâm (cùng cơ chế vùng quan tâm đã có). Số lượng nhỏ vì chỉ 8 vùng, nên băng thông và CPU thêm không đáng kể **[SUY]**; đo lại ở M3b và M6b.
- Chi tiết cần chú ý: B nhìn thấy loại quái của một nhánh cốt truyện khác, nên tiết lộ nhẹ rằng nhánh đó tồn tại (ví dụ B thấy bóng hư không và đoán được có kết cục giết Veyra). Chấp nhận được vì không lộ nội dung, và chính là phần "thế giới sống" bạn muốn; nếu không muốn, có thể làm bóng mờ không rõ loại.
- Vì chưa có tổ đội (quyết định 13), không có luật chia sẻ quái riêng giữa nhóm. Khi thêm nhóm, quyết định lại.

### C.3 Cốt truyện chung toàn server

Là một lớp **thứ hai** nằm trên cốt truyện cá nhân, có state riêng trong `WorldState`: `WorldStory`. Ý tưởng thiết kế (chưa viết code):

```
WorldChapter {
  id, tên, mô tả
  requires?: [id chương chung]
  trigger:                      // điều kiện hoàn thành
    | { kind: 'contribution', goal: item | metric, target }   // mọi người góp dần, tích luỹ nhiều ngày
    | { kind: 'time', at: ngày/mùa/năm game hoặc ngày thật }  // đến hẹn thì xảy ra
    | { kind: 'milestone', chapter, players }                 // ví dụ 50 người đã qua chương 5
    | { kind: 'defeat', monster, times }                      // boss thế giới
    | { kind: 'manual' }                                      // vận hành bật
  effects: [openRegion, spawnBoss, changeNpc, announce, grantPersonalReward]
  progress, state: locked | active | done, doneAt
  contributions: { playerId -> số }                           // để chia phần thưởng, chống phá
}
```

Quy tắc để hai lớp cốt truyện không cản nhau:
1. **Cốt truyện chung không bao giờ chặn cốt truyện cá nhân.** Một chương cá nhân chỉ được `requires` điều kiện đơn điệu trên cốt truyện chung ("thế giới đã đến mốc X"), không "vừa xảy ra" hay "đang xảy ra".
2. **Người vào sau vẫn chơi được:** nếu mốc X đã xảy ra từ trước khi họ đến, chương cá nhân có nhánh hội thoại kể lại ("bạn đã bỏ lỡ"). Có một **biên niên sử** (nhật ký sự kiện chung theo thứ tự thời gian) và con trỏ "đã xem đến đâu" của từng người để hiện bản tóm tắt khi đăng nhập.
3. **Cốt truyện cá nhân chỉ tác động vào cốt truyện chung qua cửa rõ ràng:** góp tài nguyên, đánh boss thế giới, hoặc các mốc tổng hợp. Lựa chọn cá nhân (ví dụ chọn Brin hay Ovan) **không** thay đổi thế giới của người khác.
4. **Phần thưởng theo đóng góp, nhận sau được:** người đã góp nhận thưởng dù offline lúc chương hoàn thành, qua hòm thư hoặc khi đăng nhập.

Chi phí **[SUY]**: bộ máy `WorldStory` là module mới nhỏ (state vài KB, kiểm tra điều kiện khi có đóng góp hoặc mỗi vài giây), nội dung (viết các chương chung) mới là phần tốn công. Tải mạng không đáng kể.

### C.4 Người ở tiến độ khác nhau chơi cùng nhau

- **Nhóm (party): chưa làm** (quyết định 13). Không có mời nhóm, trò chuyện nhóm, tiến độ nhiệm vụ chia sẻ. Ghi công quái theo từng người: ai gây sát thương từ một ngưỡng nhỏ (ví dụ 5% máu quái) thì nhận sự kiện cho nhiệm vụ cá nhân. Cổng chặn vùng theo tiến độ riêng, không có đường tắt do người khác dẫn vào (quyết định 12). Sau này thêm nhóm là một module riêng, không đụng kiến trúc đã làm.
- **Phần thưởng và nhiệm vụ theo tiến độ riêng:** rơi đồ và kinh nghiệm tính theo người, nhiệm vụ cá nhân chỉ nhận sự kiện hợp lệ với bước hiện tại của người đó.
- **Độ nguy hiểm:** quái vùng cấp cao có thể giết người cấp thấp rất nhanh nếu họ lọt vào. Cổng chặn theo từng người và vỏ bảo vệ khi hội thoại giảm rủi ro này. Co giãn sức mạnh theo cấp (level sync) chưa làm ở giai đoạn này.
- **Đụng độ đồng thời trên cùng một vật thể:** máy chủ xử lý lệnh theo thứ tự trong tick, nên hai người chặt cùng một cây trong một tick thì người đến trước được. Client đoán trước, máy chủ sửa lại khi sai. Đã nằm trong M3.

### C.5 Chơi vào các khoảng thời gian khác nhau

**Đo: mô phỏng lại phần của người vắng mặt rẻ.** `catchUp()` của một người chơi mới đăng nhập (bù giờ vắng mặt tối đa 8 giờ, `offlineCapHours`) tốn **0,06 ms** cho 1 giờ và **0,26 ms** cho 8 giờ; đọc và kiểm tra `VillageState` mất ~0,05 ms. **[ĐO, trên state mới, nông trại phát triển sẽ nặng hơn nhưng vẫn cùng bậc]** Nghĩa là **không cần mô phỏng người offline**: state riêng chỉ cần được tính bù khi họ đăng nhập. Chi phí CPU của 10.000 tài khoản offline gần như bằng 0, và mỗi state ~7 KB (10.000 tài khoản ~70 MB trên đĩa).

Các việc cần làm cho chơi không đồng thời **[SUY]**:

| Vấn đề | Giải pháp đề xuất |
| --- | --- |
| Giờ vắng người, thế giới trống | NPC vẫn sống theo lịch. Đóng góp cho cốt truyện chung tích luỹ **qua nhiều ngày**, không đòi hỏi nhiều người cùng online. Sự kiện cần có mặt (boss thế giới) mở theo khung giờ cao điểm lặp lại |
| Giờ cao điểm đông bất thường | Đo tải đỉnh (Phụ lục A.5). Cần một thiết kế "hạn mức chi phí cứng": khi đầy người có thể xếp hàng thay vì tăng chi phí |
| Người chơi thoát | Thân xác ở lại thế giới 30 đến 60 giây (an toàn trong làng thì biến ngay). Trong chiến đấu, không cho thoát để né, giữ thân xác tới hết chiến đấu hoặc hết thời gian |
| Rớt mạng và vào lại | Giữ chỗ trong vòng khoảng 60 giây, khôi phục vị trí và trạng thái; sau đó quay về điểm an toàn gần nhất. Lệnh có số thứ tự để không lặp lại hành động khi gửi lại |
| Thế giới đổi trong lúc vắng | Biên niên sử cộng bản tóm tắt khi vào lại (C.3). Tài nguyên, quái và cổng đã đổi, state của người chơi giữ nguyên |
| Giao dịch và liên lạc không đồng thời | Hòm thư và bảng trao đổi đã có trong `server.mjs` (ký quỹ hàng, hòm thư từng tài khoản); đưa vào `server-core` có thẩm quyền. Nhắn tin riêng và danh sách bạn bè |
| Khởi động lại máy chủ khi cập nhật | Lưu state thế giới và từng người định kỳ (30 giây khi có thay đổi) và khi thoát; thông báo trước, đưa người chơi về điểm an toàn, vào lại tự động |
| Đồng hồ game 24 phút thật một ngày | Chung cho mọi người, độc lập với giờ thật. Người chơi ở giờ thật khác nhau vẫn thấy cùng một chu kỳ ngày đêm, nên cần đánh giá xem có chấp nhận (ví dụ nhiều người luôn gặp đêm) hay cần một mốc theo giờ thật cho một số sự kiện |

### C.6 Ước tính công sức (đã thêm vào mục 7)

| Việc | Ước tính |
| --- | --- |
| M3b: nhiều tiến độ trong một world (cổng, hiển thị NPC, bản riêng cho 8 vùng quái, vỏ bảo vệ hội thoại, ghi công) | 2 đến 3 tuần |
| M7: `WorldStory` + biên niên sử + bản tóm tắt + sự kiện khung giờ + thư/bảng trao đổi + vào lại | 3 đến 4 tuần |
| Nội dung cốt truyện chung (viết các chương chung) | Không tính ở đây, là công việc của bạn hoặc một nhánh nội dung riêng |
| Đo lại tải thật với nhiều tiến độ và bản riêng | Gộp vào M6b |

### C.7 Rủi ro riêng của phần này

| Rủi ro | Mức | Giảm bớt |
| --- | --- | --- |
| Hai tiến độ làm lệch thế giới (người này thấy quái, người kia không) gây nhầm trong nhóm | Trung bình | Nhóm chia sẻ "bản riêng" của người dẫn đầu (người chủ nhóm quyết định phase) |
| Nội dung cốt truyện chung phụ thuộc nhiều người online cùng lúc nên giờ vắng không hoàn thành được | Cao nếu không chú ý | Quy tắc C.3: mục tiêu tích luỹ qua ngày, khung giờ lặp lại |
| Spoiler cốt truyện chung với người vào sau, hoặc spoiler cốt truyện cá nhân qua thực thể của người khác | Trung bình | Máy chủ chỉ gửi thực thể người đó đủ điều kiện thấy |
| Người chơi lạm dụng nhóm để "kéo cày" tiến độ | Trung bình | Phần thưởng theo tiến độ riêng, giới hạn chia sẻ ghi công |
| Mỗi người có bản riêng nên số thực thể tăng, nhất là khi đông người ở vùng cờ cốt truyện | Thấp | Chỉ 8 vùng, giới hạn số bản riêng mỗi người, đo ở M6b |

## Phụ lục D. Hạ tầng tự setup cho 500 CCU

Mục tiêu đã chốt: 500 người online cùng lúc trong một world, ưu tiên hạ tầng tự setup cho chi phí hợp lý. Nhãn: **[ĐO]** từ bench, **[SUY]**, **[GIẢ ĐỊNH]**, **[GIÁ]** là con số giá từ trang so sánh, chưa xác nhận cấu hình.

### D.1 Yêu cầu tối thiểu cho 500 CCU

Từ bench Phụ lục A.5: ở 500 người tụ tập, cách làm đơn giản đã tốn 70% một lõi và vượt ngân sách tick **[ĐO]**. Sau khi dùng lưới băm không gian, chọn 40 người gần nhất không sắp xếp toàn bộ, và đẩy mã hoá, gửi sang luồng worker, mục tiêu là dưới 60% của một lõi cho luồng chính **[SUY, cần đo lại ở M6b]**.

| Tài nguyên | Yêu cầu [SUY] | Lý do |
| --- | --- | --- |
| CPU | 6 đến 8 nhân thực, ưu tiên xung nhịp đơn luồng cao (bất kỳ CPU máy chủ hoặc máy trạm đời gần đây) | Luồng chính chạy sim và tick, 2 đến 3 luồng worker cho mã hoá và gửi, còn lại cho hệ điều hành, TLS, lưu |
| RAM | 8 đến 16 GB | Tiến trình dưới 300 MB ở 500 CCU (đo 146 MB ở 500 bot bản đơn giản) **[ĐO]**, phần còn lại cho hệ điều hành, cơ sở dữ liệu, đệm |
| Ổ đĩa | SSD hoặc NVMe 100 GB trở lên | State mỗi người ~7 KB nên 10.000 tài khoản chỉ ~70 MB **[ĐO]**; phần lớn là nhật ký và bản sao lưu |
| Mạng, đỉnh | 40 Mbps cho cách gửi đơn giản (500 x ~8,6 KB/s ~ 4,3 MB/s **[ĐO]**), 10 đến 15 Mbps nếu có delta và nhị phân **[SUY]**; thêm ~0,5 MB/s chiều lên; nên có đường 100 Mbps để dư | Băng thông đỉnh khi 500 người tụ tập |
| Mạng, tháng | 500 CCU đỉnh 4 giờ mỗi ngày ~65 GB/ngày ~2 TB/tháng nếu gửi đơn giản, ~0,6 TB nếu tối ưu **[SUY, giả định]** | Cần biết nhà cung cấp có tính theo băng thông trong nước hay không |
| Độ trễ | Trong nước, ở Việt Nam, vài chục ms | Chiến đấu thời gian thực |
| Sao lưu | Bản sao lưu hằng ngày ra nơi khác (đĩa ngoài, đám mây rẻ) | Mất ổ đĩa là mất cả server |
| Bảo vệ DDoS | Cần có (game công khai) | Xem D.3 |

### D.2 Các lựa chọn hạ tầng

| Lựa chọn | Chi phí [GIÁ / SUY] | Ưu | Nhược |
| --- | --- | --- | --- |
| **A. Mua máy chủ hoặc máy trạm, đặt colocation (đề xuất khi tải thật)** | Phần cứng mua một lần (hiện chưa có báo giá, cần lấy báo giá). Thuê chỗ 1U ở trung tâm dữ liệu trong nước, các gói ghi trên trang so sánh khoảng **1,35 đến 2,65 triệu VND/tháng** (Viettel IDC COLO 1 đến 4, vnetwork, PA Vietnam, BKNS) và khoảng 84 USD/tháng (VinaHost). Chưa xác nhận băng thông và điều khoản từng gói | Chi phí hằng tháng thấp và ổn định, có điện dự phòng, mạng chuyên dụng, thường có bảo vệ DDoS cơ bản. Mua một lần, tái sử dụng sau này | Phải mua phần cứng trước, tự lo thay linh kiện, đi lại khi hỏng. Cần xem hạn mức băng thông của gói |
| B. Thuê máy chủ riêng (dedicated) | Các gói ghi trên trang so sánh: khoảng 108 USD/tháng (TGS, có quản lý) đến khoảng 208 USD/tháng (VinaHost Xeon 8 nhân). Chưa xác nhận cấu hình | Không phải mua phần cứng, nhà cung cấp thay linh kiện khi hỏng, bắt đầu nhanh | Chi phí hằng tháng cao hơn colocation, không phải của mình |
| C. VPS hoặc cloud trong nước | Trang so sánh liệt kê gói VPS khoảng 0,5 đến 1,07 triệu VND/tháng cho cấu hình 8 (BKNS) và nhiều gói khác. Chưa xác nhận số nhân và băng thông | Rẻ nhất để bắt đầu thử, tăng giảm nhanh, tính theo giờ ở nhiều nhà cung cấp | CPU thường dùng chung (hiệu năng thấp và dao động), không đủ ổn định cho tick thời gian thực ở 500 CCU |
| D. Đặt máy tại nhà hoặc văn phòng | Chi phí điện và mạng sẵn có | Rẻ nhất về tiền mặt | Rủi ro cao nhất: xem D.3 |
| E. Tái sử dụng máy sẵn có (máy trạm cũ, máy mini) | Gần 0 nếu đủ cấu hình | Dùng cho giai đoạn thử hoặc LAN host | Phải đủ nhân, RAM, và đặt ở nơi có mạng tốt. Một máy xách tay không hợp làm máy chủ chạy dài |

Con số giá trên đến từ [Viettel IDC COLO 1](https://www.whtop.com/plans/viettelidc.com.vn/147265), [COLO 3](https://www.whtop.com/plans/viettelidc.com.vn/147267), [COLO 4](https://www.whtop.com/plans/viettelidc.com.vn/147268), [vnetwork Rack Units](https://www.whtop.com/plans/vnetwork.vn/119974), [PA Vietnam Colo-Unlimited](https://www.whtop.com/plans/pavietnam.vn/89350), [BKNS BK-CMC01](https://www.whtop.com/plans/bkns.vn/154124), [VinaHost Colo VNPT 1](https://www.whtop.com/plans/vinahost.vn/147424), [TGS dedicated](https://www.whtop.com/plans/tgs.com.vn/81434), [VinaHost Xeon 8 Core](https://www.whtop.com/plans/vinahost.vn/147420) và [BKNS Cloud VPS](https://www.whtop.com/plans/bkns.vn/154090). Đây chỉ là tín hiệu cỡ giá, **không phải báo giá**: thiếu thông tin băng thông, đường truyền, điều khoản và thuế. Cần yêu cầu báo giá trực tiếp từ vài nhà cung cấp.

### D.3 Rủi ro khi tự đặt máy, đặc biệt tại nhà hoặc văn phòng

| Rủi ro | Mức | Ghi chú |
| --- | --- | --- |
| **DDoS** vào một game công khai | Cao | Máy tại nhà hầu như không chống được, đường truyền bị nghẽn là cả nhà mất mạng. Trung tâm dữ liệu thường có lọc cơ bản. Có thể đặt dịch vụ che chắn phía trước |
| Băng thông chiều **lên** (upload) | Cao nếu tại nhà | 40 Mbps liên tục chiều lên, nhiều gói dân dụng không đảm bảo hoặc có điều khoản cấm chạy máy chủ công khai. Cần đường doanh nghiệp |
| Địa chỉ IP tĩnh, mở cổng, CGNAT | Trung bình | Nhiều nhà mạng cấp IP chung (CGNAT), không mở cổng vào được. Cần IP tĩnh công cộng |
| Điện và mất mạng | Trung bình | Cần UPS và hạn chế rớt. Trung tâm dữ liệu có nguồn dự phòng và đường truyền dự phòng |
| An ninh vật lý và mạng nội bộ | Trung bình | Máy chủ game công khai nên tách khỏi mạng nhà, có tường lửa riêng, cập nhật vá lỗi thường xuyên |
| Mất dữ liệu | Cao nếu không sao lưu | Sao lưu hằng ngày ra nơi khác là bắt buộc |
| Điều khoản nhà mạng và quy định | Trung bình | Chạy dịch vụ công khai thu hút người chơi có thể vướng điều khoản và quy định, cần xem trước (đang hoãn) |

### D.4 Kế hoạch theo giai đoạn (đề xuất)

1. **Giai đoạn 1: LAN và thử nghiệm kín.** Dùng máy sẵn có (nếu đủ cấu hình) cho host LAN và thử Global kín với vài chục người. Không cần mua gì. Đo tải thật.
2. **Giai đoạn 2: bản thử công khai (đến ~100 đến 200 CCU).** Thuê máy chủ riêng hoặc VPS mạnh tính theo giờ trong nước, hoặc một máy nhỏ ở colocation. Mục đích là thu số đo thật, chưa mua phần cứng lớn.
3. **Kiểm tra tải 500 CCU trên đúng loại máy** trước khi mua: thuê tạm một máy cùng cấu hình theo giờ hoặc tháng, chạy 500 bot tụ tập nhiều giờ (M6b). Nếu đạt ngân sách tick và CPU dưới 60% thì mới mua.
4. **Giai đoạn 3: mua máy chủ và đặt colocation** khi tải thật vượt ~150 đến 200 CCU ổn định hoặc khi chi phí thuê tháng vượt giá phần cứng cộng chi phí đặt chỗ trong khoảng thời gian bạn muốn hoàn vốn.
5. Giữ **hạn mức chi phí cứng** ở mọi giai đoạn.

### D.5 So sánh thuê và mua (cách tính, chưa có giá thật)

Hoàn vốn (tháng) = giá phần cứng / (chi phí thuê máy tương đương hằng tháng - chi phí đặt chỗ hằng tháng). Ví dụ minh hoạ, **không phải báo giá**: nếu thuê máy chủ riêng tương đương khoảng 200 USD/tháng và đặt colocation khoảng 2 triệu VND (~80 USD)/tháng thì mỗi tháng tiết kiệm khoảng 120 USD, nên phần cứng 1.500 USD hoàn vốn sau ~12 đến 13 tháng. Sau hoàn vốn, phần cứng thuộc về bạn và có thể tái sử dụng cho LAN, bản thử hay làm máy dự phòng. Cần báo giá thật để có số chính xác.

### D.0 Các bậc tải để scale dần đến 500 CCU

Bạn chốt 500 là con số kỳ vọng thực tế, đi theo từng mốc và scale dần. Mỗi bậc dưới đây có hạ tầng, việc kỹ thuật cần có, và **điều kiện đo được để lên bậc tiếp**. Không lên bậc khi chưa đạt. Số CPU, băng thông lấy từ bench Phụ lục A.5 **[ĐO]**, phần còn lại **[SUY]**, sẽ đo lại ở mỗi bậc.

| Bậc | CCU đỉnh | Hạ tầng | Việc kỹ thuật cần có | Điều kiện lên bậc tiếp |
| --- | --- | --- | --- | --- |
| 0 | 2 đến 4 (LAN) | Máy của người chơi (host desktop) | M0 đến M5b | LAN dùng được ổn định |
| 1 | đến ~20 (thử kín) | Mini PC tại nhà | M6a. Tài khoản, lưu bền, TLS, sao lưu ra ngoài | Upload nhà ổn định, không mất dữ liệu khi khởi động lại, đo CPU và băng thông thật |
| 2 | đến ~100 | Mini PC tại nhà (nếu upload 30 đến 50 Mbps, có IP công cộng) hoặc máy chủ thuê nhỏ | Vùng quan tâm cơ bản, giới hạn tốc độ, hạn mức chi phí | 100 bot (rải và tụ tập) đạt: CPU dưới 40%, vòng gửi p99 dưới 30 ms, trên đúng máy sẽ dùng |
| 3 | đến ~200 | Máy chủ thuê riêng hoặc colocation (bảo vệ DDoS) | Lưới băm không gian, delta và nhị phân, luồng worker cho gửi | 200 bot tụ tập đạt CPU dưới 50%, vòng gửi p99 dưới 30 ms |
| 4 | đến ~350 | Cùng máy bậc 3 nếu đủ, nếu không nâng cấu hình | Chống gian lận chặt, theo dõi và cảnh báo, quy trình cập nhật không mất dữ liệu | 350 bot tụ tập đạt CPU dưới 55% |
| 5 | **500** | Máy chủ riêng 8 nhân trở lên tại colocation hoặc thuê | M6b hoàn chỉnh | 500 bot tụ tập nhiều giờ: CPU dưới 60%, vòng gửi p99 dưới 30 ms, trễ vòng lặp p99 dưới 20 ms, upload đủ |

Quy tắc kèm theo mọi bậc:
- **Không đoán bằng số liệu của tôi:** mỗi bậc phải chạy bot trên đúng máy và mạng sẽ dùng rồi mới mở người chơi thật. Hướng dẫn ở `docs/online/bench/README.md`.
- **Hạn mức chi phí cứng** (bạn nói chưa chốt số) áp dụng từ bậc 1.
- **Giới hạn số người tối đa** đặt cứng theo bậc đang chạy, tăng khi qua điều kiện, để không bị quá tải khi đông đột biến. Người ngoài hạn mức xếp hàng.
- Mini PC của bạn dùng ở bậc 1 và 2, sau đó giữ làm máy dev và dự phòng (D.7).

### D.7 Mini PC tại nhà (kế hoạch của bạn)

Bạn dự định mua một mini PC 16 đến 32 GB RAM, SSD 1 TB, cắm mạng nhà như máy thường. Đánh giá thẳng: **tốt cho LAN, phát triển, thử kín và bản thử công khai; chưa nên là nơi chạy 500 CCU công khai vì rủi ro DDoS, điều khoản nhà mạng và độ ổn định, không còn vì băng thông upload (xem D.7a sau khi biết gói FPT Sky).**

**Cấu hình nên chọn [SUY]:**
- CPU: từ 6 nhân thật trở lên, tốt nhất 8 nhân (ví dụ dòng Ryzen 7 hoặc Intel Core i5/i7 đời gần đây). Tránh dòng tiết kiệm điện 4 nhân (kiểu Intel N100/N95) nếu muốn hướng tới 500 CCU, vì luồng chính chạy sim và các luồng worker mã hoá cần xung nhịp cao.
- RAM 16 GB là đủ (cần dưới 1 GB cho tiến trình, **[ĐO]** 146 MB ở 500 bot bản đơn giản), 32 GB dư. SSD 1 TB là thừa (state mỗi người ~7 KB).
- Cắm dây mạng Gigabit, không dùng Wi-Fi. Nên có UPS nhỏ cho mini PC và modem/router.
- CPU của mini PC hiện đại thường có hiệu năng đơn luồng cao hơn mức Xeon 2,1 GHz ở bench của tôi **[SUY, chưa đo trên máy bạn]**, nên CPU ít khả năng là điểm nghẽn. Sau khi mua, chạy hướng dẫn `docs/online/bench/README.md` để có số thật.

**Mạng nhà quyết định giới hạn.** Từ số đo ở Phụ lục A.5 **[ĐO]** và quy đổi sang Mbps **[SUY]**:

| Tải | Băng thông ra (upload) cần có |
| --- | --- |
| 100 người rải khắp bản đồ | ~305 KB/s, khoảng 2,4 Mbps |
| 100 người tụ tập một chỗ | ~1,4 MB/s, khoảng 11 Mbps |
| 500 người rải | ~4,0 MB/s, khoảng 32 Mbps |
| 500 người tụ tập | ~4,3 MB/s, khoảng 35 Mbps (cách gửi đơn giản), khoảng 10 đến 15 Mbps nếu tối ưu delta và nhị phân |

| Giai đoạn | Mini PC tại nhà có phù hợp không |
| --- | --- |
| LAN host, phát triển, kiểm tra | Phù hợp, không cần Internet |
| Thử kín vài chục người | Phù hợp nếu upload ổn định vài chục Mbps |
| Thử công khai khoảng 100 đến 200 CCU | Có thể (gói FPT Sky có trần upload 150 Mbps theo bài báo 2023, cần kiểm tra lại), nếu có IP công cộng mở cổng, điều khoản gói cho phép, và bạn chấp nhận không có bảo vệ DDoS |
| **500 CCU công khai** | **Chưa khuyến nghị tại nhà** vì DDoS, điều khoản gói dân dụng và độ ổn định (D.3, D.7a), không phải vì upload. Cần bảo vệ DDoS phía trước hoặc chuyển sang colocation/máy chủ thuê |

### D.7a Cập nhật: gói FPT Sky và CPU AMD Ryzen 7

Bạn đang dùng gói **FPT Sky** và dự định chọn CPU **AMD Ryzen 7**.

**Gói FPT Sky [thông tin từ một bài báo năm 2023, cần kiểm tra lại trên trang chính thức của FPT Telecom]:** tải xuống 1 Gbps, tải lên **giới hạn ở mức 150 Mbps** (là mức trần, bài không nói là cam kết tối thiểu), giá 235.000 VND/tháng. Bài không nói gì về IP công cộng, IP tĩnh hay mở cổng. Nguồn: [Báo Hà Tĩnh, 06/04/2023](https://baohatinh.vn/fpt-telecom-cung-cap-goi-cuoc-sky-fpt-toc-do-1gbps-download-post246747.html). Gói và giá có thể đã đổi trong gần 3 năm.

**Hệ quả cho băng thông [SUY, nếu upload thật đạt gần 150 Mbps]:** nhu cầu upload ở mọi bậc nằm dưới mức trần:

| Tải | Upload cần (D.7) | So với trần 150 Mbps |
| --- | --- | --- |
| 100 người tụ tập | ~11 Mbps | ~7% |
| 500 người rải | ~32 Mbps | ~21% |
| 500 người tụ tập (cách gửi đơn giản) | ~35 Mbps | ~23% |
| 500 người tụ tập (sau tối ưu) | ~10 đến 15 Mbps | ~7 đến 10% |

Tức là băng thông upload **không còn là điểm nghẽn** về lý thuyết, kể cả ở 500 CCU, miễn là mức 150 Mbps đạt được thật trong giờ cao điểm. Mức trần là "giới hạn tối đa", nên vẫn cần đo upload thật vào giờ tối (mục kiểm tra bên dưới) và cần dư thêm cho các thiết bị khác trong nhà.

**Ryzen 7 [SUY]:** dòng Ryzen 7 có 8 nhân (16 luồng), đúng mức khuyến nghị 6 đến 8 nhân. Hiệu năng đơn luồng nhiều khả năng cao hơn Xeon 2,1 GHz đã dùng làm bench, nên CPU ít khả năng là điểm nghẽn cho bậc 1 đến 4. Cần bench thật trên máy (`docs/online/bench/README.md`). Khi chọn mua, lưu ý dòng mini PC thường dùng bản di động tiết kiệm điện của Ryzen 7 (tên có chữ U hoặc HS), nên cho tôi tên chính xác của CPU để so sánh.

**Rủi ro còn lại với gói gia đình, không phụ thuộc băng thông:**
- **DDoS:** vẫn là rủi ro lớn nhất cho game công khai. Một đợt tấn công làm nghẽn đường truyền là cả nhà mất mạng.
- **Điều khoản gói dân dụng:** nhiều gói gia đình ghi không dùng để chạy dịch vụ công khai. Cần hỏi FPT hoặc đọc hợp đồng. Đây là rủi ro bị khoá hoặc hạn chế dịch vụ khi lượng người chơi tăng.
- **IP công cộng và mở cổng:** chưa rõ, cần kiểm tra (mục 2 bên dưới). Nếu là CGNAT thì không mở cổng vào được.
- **Độ ổn định:** một đường truyền, một máy, một nguồn điện. Gián đoạn là cả server dừng. **Bạn đã chốt không cần high availability tuyệt đối**, nên chấp nhận có lúc ngừng. Điều kiện tối thiểu để chấp nhận: sao lưu hằng ngày ra ngoài nhà, máy tự khởi động lại dịch vụ khi mất điện (systemd), client tự nối lại khi mất kết nối (đã có trong kế hoạch C.5), và thông báo trước khi bảo trì.

**Kết luận cập nhật:** với FPT Sky và Ryzen 7, **bậc 1 đến 3 (đến ~200 CCU) có thể chạy tại nhà về mặt kỹ thuật** nếu đã kiểm tra IP và điều khoản. Từ bậc 4 trở đi (hoặc khi mở công khai rộng) nên có bảo vệ DDoS (dịch vụ che chắn phía trước hoặc colocation) và xin xác nhận bằng văn bản về điều khoản dịch vụ, vì rủi ro lúc đó là vận hành và điều khoản, không phải băng thông.

**Cần kiểm tra ở nhà trước khi mua hoặc trước khi mở công khai:**
1. Đo upload thật bằng speed test vào nhiều giờ, kể cả giờ tối. Ghi lại số thấp nhất.
2. Nhà bạn có **IP công cộng thật** hay đang dùng CGNAT: so địa chỉ IP trên trang router với IP mà một trang "IP của tôi" báo. Khác nhau thường là CGNAT, không mở cổng vào được.
3. Nhà mạng có cho mở cổng và chạy dịch vụ công khai không (điều khoản gói), có bán IP tĩnh không. Nếu IP động thì cần DDNS.
4. Tên miền cho game và chứng chỉ TLS (Let's Encrypt miễn phí).
5. Tách mini PC khỏi mạng cá nhân (VLAN hoặc tường lửa riêng), cập nhật hệ điều hành thường xuyên, chỉ mở đúng cổng cần dùng.
6. **Sao lưu ra ngoài nhà** hằng ngày (đám mây rẻ hoặc ổ đĩa ở nơi khác). Mất mini PC là mất dữ liệu người chơi.
7. Nhiệt độ và quạt khi chạy 24/7, UPS cho mất điện ngắn.

**Dịch vụ che chắn hoặc tunnel phía trước** có thể giải quyết CGNAT và một phần DDoS, nhưng cần kiểm tra điều khoản băng thông cho lưu lượng WebSocket của game và độ trễ thêm vào. Tôi chưa kiểm chứng, không nên giả định là dùng được cho 500 CCU.

**Đường nâng cấp ít rủi ro:** mini PC không bị phí. Khi tải thật vượt ~100 đến 150 CCU hoặc khi cần bảo vệ DDoS, có hai cách giữ nó có ích: đưa vào colocation nếu nhà cung cấp cho đặt máy nhỏ (cần hỏi, nhiều nơi chỉ nhận máy rack 1U), hoặc giữ làm máy dev, LAN host và dự phòng rồi thuê máy chủ riêng cho phần công khai (D.2 phương án B). Đây cũng là lý do mua mini PC là bước ít rủi ro nhất cho giai đoạn đầu.

### D.7b Giải thích hai địa chỉ IP, và Cloudflare

**Hai địa chỉ IP khác nhau chỗ nào (mục kiểm tra số 2):**
- **IP trên trang quản trị của router (mục WAN)** là địa chỉ mà FPT cấp cho **router nhà bạn**.
- **IP mà trang "IP của tôi" báo** là địa chỉ mà **Internet nhìn thấy** khi bạn truy cập từ nhà.
- Hai số **giống nhau** và không thuộc dải riêng (10.x.x.x, 172.16 đến 172.31.x.x, 192.168.x.x, 100.64 đến 100.127.x.x): router có **IP công cộng thật**, người ngoài nối vào được nếu mở cổng.
- Hai số **khác nhau**, hoặc số trên router là dải riêng như trên: nhà bạn nằm sau **CGNAT**, tức nhà mạng dùng chung một IP công cộng cho nhiều nhà. Khi đó người ngoài **không nối vào được** mini PC của bạn dù mở cổng trên router, trừ khi xin FPT cấp IP công cộng hoặc dùng tunnel như bên dưới.
- Dù có IP công cộng thật, nó có thể **đổi theo thời gian** (IP động). Khi đó cần tên miền có cập nhật tự động (DDNS) hoặc xin IP tĩnh.

**Cloudflare có giúp được không.** Có, và đúng hướng với game của bạn, vì giao thức game là WebSocket qua HTTPS. Dưới đây là điều tài liệu Cloudflare ghi và điều chưa rõ. Nguồn đọc: [WebSockets](https://developers.cloudflare.com/network/websockets/), [giới hạn kết nối](https://developers.cloudflare.com/fundamentals/reference/connection-limits/), [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/), [Spectrum](https://developers.cloudflare.com/spectrum/), [bảo vệ origin](https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/).

| Điều | Tài liệu nói gì | Ý nghĩa cho dự án |
| --- | --- | --- |
| WebSocket | Hỗ trợ trên **mọi gói**, kể cả Free. Cloudflare đóng kết nối nếu không có dữ liệu hai chiều trong một khoảng thời gian (**không nêu số giây**), khuyến nghị gửi ping/pong định kỳ. Khi Cloudflare triển khai bản mới có thể ngắt kết nối WebSocket | Cần ping/pong trong giao thức và client tự nối lại (đã có trong C.5) |
| Cloudflare Tunnel | Chương trình `cloudflared` trên server tạo kết nối **chỉ đi ra** tới Cloudflare, "không cần cổng mở vào, không cần IP công cộng", ẩn IP thật của server. Có trên mọi gói | **Giải quyết CGNAT** (tài liệu không nhắc CGNAT, nhưng vì chỉ kết nối đi ra nên về thiết kế không cần IP công cộng, đây là suy luận của tôi) và ẩn IP nhà bạn khỏi kẻ tấn công |
| Chống DDoS | Áp dụng cho lưu lượng đi qua proxy của Cloudflare. Tunnel được xếp là cách bảo vệ "rất an toàn" cho server gốc | Giảm đáng kể rủi ro DDoS lớn nhất ở nhà, miễn là IP nhà không bị lộ (xem bên dưới) |
| Spectrum (proxy cho TCP/UDP bất kỳ) | Cần gói trả phí, ứng dụng TCP/UDP tuỳ ý cần Enterprise | **Không cần**: WebSocket đi qua proxy thường. Chỉ cần nếu sau này dùng UDP hay WebRTC |
| WAF | Chỉ kiểm tra yêu cầu HTTP ban đầu (nâng cấp lên WebSocket), không kiểm tra từng tin nhắn sau đó | **Giới hạn tốc độ và chống lạm dụng ở tầng game vẫn là việc của server** |
| Giới hạn băng thông, điều khoản cho lưu lượng WebSocket nặng ở gói Free | **Các trang tôi đọc không nêu** | **Chưa biết.** 500 CCU có thể là khoảng 2 TB/tháng nếu gửi đơn giản (D.1). Cần đọc điều khoản dịch vụ của Cloudflare hoặc hỏi họ trước khi dựa vào |
| Độ trễ thêm | Không nêu | Lưu lượng đi vòng qua điểm Cloudflare gần nhất. **Chưa đo**, cần thử ping từ FPT qua tunnel |

Cách dùng đề xuất cho mini PC tại nhà ở bậc 1 đến 3 [SUY]: Cloudflare Tunnel cộng proxy, miễn phí về giá niêm yết, để vừa **qua được CGNAT** vừa **ẩn IP nhà** và hưởng lọc DDoS. Điều kiện và việc phải làm trước khi tin dùng:
1. **Không để lộ IP nhà:** không đặt máy chủ thư trên máy này, đổi IP sau khi bắt đầu dùng (nếu có thể), không để bản ghi DNS không qua proxy chứa IP nhà.
2. **Thử 100 bot qua tunnel** từ ngoài mạng nhà, đo độ trễ thêm, độ ổn định của WebSocket và có bị chặn bớt không, trước khi mở người chơi thật.
3. **Đọc điều khoản băng thông** cho lưu lượng WebSocket nặng, nhất là khi lên bậc 3 trở đi.
4. Giữ **phương án dự phòng**: nếu Cloudflare hạn chế, chuyển sang thuê máy chủ ở trung tâm dữ liệu trong nước có bảo vệ DDoS (D.2).
5. Giữ **giới hạn tốc độ ở tầng game** vì WAF không kiểm tra từng tin sau khi kết nối.
Ở bậc 4 đến 5 (350 đến 500), cần kiểm tra lại: lưu lượng liên tục ~35 Mbps qua Cloudflare Free có thể gặp giới hạn mà tài liệu không nêu.

### D.6 Cần bạn cung cấp

- CPU cụ thể của mini PC khi bạn chọn mua (hoặc kết quả bench ở `docs/online/bench/README.md` sau khi mua).
- Kết quả kiểm tra mạng nhà (upload thấp nhất, IP công cộng hay CGNAT, điều khoản nhà mạng). Bạn đã nói chưa có đường truyền doanh nghiệp, IP tĩnh hay quan hệ với trung tâm dữ liệu.
- Ngân sách hằng tháng (bạn nói chưa chốt). Phần cứng một lần: mini PC.

## Phụ lục E. Client: render, tương tác và giới hạn của DevTool

Đã đọc code client (`packages/runtime`, `packages/ui`, `packages/platform`) và host DevTool (`developer-desktop-utils`). Nhãn: **[ĐO]** từ code, **[SUY]**, **[GIẢ ĐỊNH]**, **[CHƯA ĐO]** là việc cần đo khi làm.

### E.1 Điều chặn quan trọng: DevTool plugin hiện không mở được WebSocket

- Game hiện **không có dòng WebSocket nào** trong mã. `PlatformSdk` chỉ có `storage`, `http.fetch`, `secrets`, `updates`. **[ĐO]**
- DevTool là ứng dụng Tauri với chính sách bảo mật nội dung (CSP) `connect-src 'self' ipc: http://ipc.localhost`. Nghĩa là trang trong ứng dụng **không được mở kết nối trực tiếp** tới máy chủ bên ngoài, kể cả WebSocket. Mọi cuộc gọi mạng của plugin đi qua `sdk.http.fetch`, bị giới hạn bởi danh sách `hosts` trong manifest (hiện chỉ `localhost`, `127.0.0.1`). **[ĐO, `src-tauri/tauri.conf.json`, `manifest.plugin.json`]**
- Hệ quả: **chế độ LAN và Global không chạy được trong DevTool plugin** nếu không đổi DevTool (thêm quyền WebSocket) hoặc dùng cách khác (kéo dữ liệu bằng `fetch` dài, chưa kiểm chứng DevTool có hỗ trợ truyền dòng). Bản **web** (`apps/web`, chạy trên trình duyệt) thì không bị chặn vì CSP do ta tự đặt khi triển khai. **[SUY]**
- Hệ quả thứ hai: **host LAN bằng DevTool plugin cũng không khả thi.** Plugin chạy trong trình duyệt nhúng, không chạy được máy chủ Node. DevTool có "sidecar Tier B" nhưng là tiến trình Rust nói JSONL với host, không phải Node. Bản đầu chỉ có `npm run host` (Node trên máy tính). Đóng gói thành một file chạy được cho người không cài Node là việc riêng, để sau. **[ĐO, `docs/plugin-sdk/04-tier-b-sidecars.md`]**
- **Cập nhật (2026-12-04):** bạn cho phép sửa DevTool nếu cần. Vì vậy hướng **(b) khả thi**: DevTool là Tauri nên có plugin WebSocket chính thức (`tauri-plugin-websocket`, WebSocket chạy ở phía Rust, không bị CSP của trang chặn). Việc cần làm ở repo `developer-desktop-utils`: thêm plugin vào `src-tauri`, cấp quyền (capability) cho cửa sổ plugin, thêm mặt `sdk.ws` vào SDK (`connect/send/close` + sự kiện), và thêm quyền `ws` (kèm danh sách host) vào manifest để plugin chỉ nối được tới host đã khai báo. **[SUY, chưa viết mã, chưa kiểm chứng cách cấp quyền theo từng plugin]** Ước tính 1 đến 2 tuần, làm ở một PR riêng bên DevTool, và chỉ cần cho bản chạy trong DevTool. Quyết định "không đổi catalog/ứng dụng cũ" của bản này vẫn giữ: phần sửa DevTool chỉ thêm khả năng, không đổi plugin cũ.
- **Việc cần bạn quyết:** (a) online chỉ trên bản web, DevTool plugin chỉ Offline (ít việc nhất), hoặc (b) thêm WebSocket vào DevTool để DevTool cũng chơi được LAN/Global (đề xuất nếu bạn muốn một ứng dụng duy nhất). Hướng (c) (dùng `fetch` kéo dài) không đề xuất vì chưa chắc có truyền dòng. Host LAN vẫn là `npm run host`, DevTool chỉ là client.

### E.2 Code client đang giả định một người chơi

| Vấn đề | Hiện trạng [ĐO] | Cần làm |
| --- | --- | --- |
| Vòng lặp chính | `GameCanvas.tsx` 1.538 dòng, biến `player` được nhắc 220 lần. Di chuyển, va chạm, chiến đấu, tương tác chạy trong một hàm `step(dt)` | Tách thành: thu thập đầu vào, ý định gửi lên server, dự đoán chuyển động của bản thân, vẽ. Đây là phần tốn nhất của M3c |
| Dữ liệu vẽ | `FrameState` chỉ có một `PlayerView`, các mảng `monsters`, `chests`. Không có khái niệm người chơi khác | Thêm `others[]`: vị trí nội suy, hướng, hoạt ảnh, ngoại hình |
| Thứ tự vẽ | Toàn bộ thực thể được đưa vào danh sách rồi sắp xếp theo độ sâu mỗi khung. NPC được thêm vào danh sách không cắt theo tầm nhìn (27 NPC thì nhẹ) | Cắt theo tầm nhìn cho người chơi và quái, nhất là khi đông người |
| Hình dạng người chơi khác | Nhân vật 3D dựng bằng `buildHuman` (bảng màu, tên `who`), có thể dùng mô hình KayKit. Không có dữ liệu ngoại hình riêng cho người chơi | Thêm trường ngoại hình nhỏ (bảng màu, trang bị hiện ra) lưu trong `character` và gửi cho người khác |
| Nhãn, bong bóng, thanh máu | Chưa có cho người chơi khác | Tên, bong bóng chat, thanh máu. Giới hạn số nhãn khi đông |
| Trò chuyện, danh sách người, báo cáo/chặn, biểu cảm | **Không có** trong `packages/ui`. Không thấy trò chuyện nào | Tối thiểu: trò chuyện theo vùng, danh sách người trong tầm nhìn, nút chặn và báo cáo. Bắt buộc trước khi mở công khai (kèm điều khoản, đang hoãn) |
| Giao diện React | `GameScreen.tsx` 1.293 dòng với khoảng 40 trạng thái `useState` | Snapshot mạng 10 lần mỗi giây **không được** đi qua `setState` mỗi lần. Đưa vào kho ngoài hoặc `ref`, giao diện chỉ cập nhật theo lát và khi có thay đổi có nghĩa |
| Cảm ứng, thiết bị di động | Không thấy xử lý cảm ứng (`touch`, `pointerdown`) trong runtime và giao diện chính | Chưa trong phạm vi. Cần bạn quyết có làm bản điện thoại không |
| Âm thanh | Không thấy `AudioContext` hay `Audio` trong runtime | Không cần cho mạng, ghi nhận để biết |

### E.3 Chi phí vẽ nhiều nhân vật: đã đo một phần

Đã dựng bài đo `docs/online/bench/render/` dùng **đúng `Renderer` và `Scene3D` của game** (cảnh làng thật, đổ bóng, SSAO, bloom, nhân vật KayKit 3D như NPC), thêm N "người chơi từ xa" đi lại quanh camera, màn hình 960×600.

**Kết quả đo trong container (Chromium không GPU, GL giả lập bằng phần mềm SwiftShader, 4 vCPU). [ĐO]**

| Người chơi từ xa thêm vào | Thời gian JS của `render()` (trung vị) | Khoảng cách giữa các khung (trung vị) | Khung vẽ so với cảnh trống |
| --- | --- | --- | --- |
| 0 | 5,2 ms | 417 ms | 1,00× |
| 20 | 5,9 ms | 517 ms | 1,24× |
| 40 | 6,1 ms | 633 ms | 1,52× |
| 80 | 7,3 ms | 800 ms | 1,92× |
| 150 | 7,7 ms | 1.083 ms | 2,60× |

Cách đọc, phân biệt rõ đo và suy luận:
- **Phần CPU (JS) rẻ [ĐO]:** thêm mỗi người chỉ tốn khoảng **0,017 ms** JS (0 → 150 người: 5,2 → 7,7 ms). Cập nhật bộ xương, đặt vị trí và gửi lệnh vẽ không phải điểm nghẽn.
- **Phần GPU là phần đáng quan tâm [ĐO tương đối, SUY tuyệt đối]:** số mili giây ở đây **không đại diện** máy người chơi (GPU giả lập chậm hơn GPU thật hàng trăm lần). Chỉ có **tỉ lệ** là có nghĩa: với cảnh làng hiện tại, **40 người từ xa làm khung tăng khoảng 50%, 80 người tăng khoảng 90%**. Mỗi người thêm khoảng 1% chi phí cảnh trống, vì mỗi nhân vật có lưới có xương và vẽ thêm một lần cho bản đồ bóng. Tỉ lệ này trên GPU thật có thể khác (GPU thật thường bị giới hạn bởi số lệnh vẽ và điền điểm ảnh, không giống bộ giả lập), nên coi là ước lượng thô.
**Kết quả đo thật trên Mac (Apple M1 Pro, Chromium/ANGLE Metal, màn hình mật độ cao dpr 2, 960×600, khung hình bị khoá ở 120 Hz của màn hình). [ĐO, 2026-12-04]**

| Người chơi từ xa | JS của `render()` (trung vị) | Khoảng khung (trung vị / p95) | fps |
| --- | --- | --- | --- |
| 0 | 1,8 ms | 8,3 / 8,4 ms | 120 |
| 40 | 2,2 ms | 8,3 / 9,3 ms | 120 |
| 80 | 2,6 ms | 8,4 / 16,7 ms | 119 |
| 150 | 3,2 ms | 8,8 / 17,2 ms | 114 |

**Safari 27.3 (WebKit, cùng engine với webview của DevTool trên Mac), cùng máy M1 Pro, dpr 2. [ĐO, 2026-12-04]** Safari giới hạn ở 60 Hz: 0, 40, 80, 150 người đều ra **58,8 fps** (khung 17 ms), JS của `render()` 2 đến 3 ms, không giảm khi thêm người. Lưu ý **lần vẽ đầu mất khoảng 12 giây** (biên dịch shader, cả hai dòng "0 người" đầu); cần màn hình tải và nên làm nóng shader trước khi vào game. Chrome/ANGLE Metal lần đầu chỉ mất khoảng 1 giây.

**Thử đẩy đến giới hạn (Safari, M1 Pro, 60 Hz, tất cả đứng chen trong khoảng 9 ô quanh camera). [ĐO, 2026-12-04]** 300 người: 62 fps (p95 32 ms); 500 người: 56 fps (p95 33 ms); **1000 người: 33 fps** (JS 10 ms, khung 30 ms). Khung chỉ bắt đầu dài ra từ khoảng 300 trở lên, tức GPU còn dư lớn ở mốc 40 đến 150. Đám đông thực tế khoảng 40 người nên có dư sức gấp 7 đến 10 lần trên máy loại này. Máy yếu vẫn chưa đo.

**Cùng bài đẩy giới hạn trên Chrome (ANGLE Metal, 120 Hz). [ĐO, 2026-12-04]** 150 người: 116 fps; 300: 61 fps (khung 16,3 ms); 500: 60 fps (p95 24 ms); **1000: 40,5 fps** (khung 24,7 ms). GPU bắt đầu là điểm nghẽn từ khoảng 300 người. Ở mức nặng Chrome nhỉnh hơn Safari (40,5 so với 33 fps ở 1000 người); ở mức đám đông thực tế (40 đến 150) hai bên đều dư sức.

- Trên máy mạnh, **150 người từ xa vẫn gần 120 fps**, mỗi khung chỉ khoảng 9 ms. Nghĩa là khoảng 40 người (con số đám đông thực tế ở 500 CCU) không còn là vấn đề trên loại máy này. Lỗi lệch nhỏ (p95 16,7 ms) là thỉnh thoảng rớt một nhịp 120 Hz.
- Bảng đo phần mềm ở trên chỉ còn giá trị tương đối, **không dùng để kết luận**: GPU thật nhanh hơn hàng trăm lần.
- **[CHƯA ĐO]:** máy yếu hơn (laptop văn phòng, GPU tích hợp cũ, Windows/WebView2, Linux WebKitGTK), điện thoại, và Safari/DevTool. Chỉ cần chạy lại cùng bài đo trên các máy đó.
- Đo chưa gồm: quái (141 trong khu có thể vẽ), nhãn tên, thanh máu, hiệu ứng chiến đấu của người khác, và việc tải mô hình ngoại hình riêng cho từng người.

**Kết luận render:** không phải điểm chặn. Máy mạnh dư sức; máy yếu chưa đo, nên vẫn **không vẽ tất cả đầy đủ ở 500 người tụ tập**. Cách giữ khung hình, xếp theo chi phí/giá trị:
1. Giữ giới hạn số người vẽ đầy đủ ở khoảng 30 đến 40 (khớp CAP của server, mục 3.2). Trên M1 Pro 150 người vẫn mượt, nên giới hạn này chủ yếu bảo vệ máy yếu, và có thể nới nếu máy yếu đo cũng ổn; người xa hơn hiện thành chấm hoặc bóng mờ, người vượt ngưỡng không vẽ.
2. Người từ xa **không đổ bóng** (bớt một lượt vẽ), dùng bóng tròn dưới chân như hiện có cho quái.
3. Dùng chung vật liệu và hình học (đã dùng chung mô hình KayKit), chỉ khác màu.
4. Bộ tự hạ chất lượng (`quality.ts`) đã có sẵn làm lưới an toàn.
5. Kiểu Pixel 2D (không 3D) rẻ hơn nhiều với đám đông vì chỉ là bản vẽ ảnh; có thể là chế độ mặc định khi máy yếu.

Còn lại là đo trên vài máy yếu, làm ở đầu M3c, không chặn quyết định kế hoạch.

### E.4 Tương tác và cảm giác chơi qua mạng

- **Di chuyển bằng chuột:** hiện client tự tìm đường (A*) rồi đi. Qua mạng: client gửi đích hoặc các điểm đường đi, server kiểm tra từng bước (tốc độ, `walkable`). Client dự đoán ngay, server sửa khi lệch. **[SUY]**
- **Chiến đấu thời gian thực:** hiện có hit-stop (làm chậm gameplay vài khung khi đòn mạnh) và lăn né có thời gian bất tử. Hit-stop chỉ là hiệu ứng client, giữ được. **Lăn né và trúng đòn ở ping 30 đến 80 ms là điểm khó nhất**: nếu server xét sát thương nghiêm ngặt thì người chơi thấy mình "đã né" nhưng vẫn bị trúng. Cần chọn mô hình: server cho phép khoảng thời gian dung sai theo ping (lag compensation) hoặc tin trạng thái né của client trong giới hạn hợp lý. Đây là quyết định thiết kế cần thử chơi, ghi vào M4. **[GIẢ ĐỊNH]**
- **Tab bị ẩn:** vòng vẽ đã bỏ qua khung khi `document.visibilityState === 'hidden'`. Khi online, trình duyệt làm chậm bộ hẹn giờ của tab nền (có thể xuống mức khoảng một lần mỗi phút sau vài phút ẩn). Tin WebSocket vẫn đến, nhưng nhịp tim gửi đi bằng `setInterval` có thể bị trễ và server tưởng đã rớt. Cách xử lý: đặt bộ hẹn giờ nhịp tim trong Web Worker, server chịu được khoảng trễ dài và coi người chơi ở tab nền là "đứng yên, an toàn" thay vì ngắt ngay. **[SUY]**
- **Cập nhật phiên bản:** client web phải khớp phiên bản giao thức của server. Lời chào đầu có số phiên bản (mục 3.2) và server từ chối bản cũ, kèm cách tải lại trang.

### E.5 Phục vụ file client cho nhiều người

Bản web (JS, ảnh, mô hình 3D) phải đến tay người chơi. Với 500 người, **không nên phục vụ từ mini PC tại nhà**: mỗi lần tải mô hình là một đợt băng thông lớn ngoài lưu lượng chơi. Nên đặt bản web ở dịch vụ tĩnh (CDN, Cloudflare Pages hoặc GitHub Pages) và để mini PC chỉ nhận WebSocket. Các mô hình đã đi qua Git LFS (`assets/runtime`), cần kiểm tra tổng dung lượng thật khi triển khai. Chế độ LAN thì host phục vụ luôn file client (mục 3.3) vì nhỏ và không qua Internet. **[SUY]**

### E.6 Kết luận phần client

Không có vấn đề **chặn tuyệt đối** về render và tương tác, nhưng có ba điều phải xử lý và làm tăng công sức:
1. **DevTool plugin không dùng được cho online và LAN nếu chưa đổi DevTool** (E.1). Bạn đã cho phép sửa, nên có hướng (b) thêm WebSocket (1 đến 2 tuần, PR riêng). Cần bạn chọn (a) chỉ web hoặc (b).
2. **Client giả định một người chơi:** tách `GameCanvas`, vẽ người chơi khác, trò chuyện, giao diện kết nối, thêm 3 đến 5 tuần (M3c). Tổng công sức dự án tăng khoảng 3 đến 5 tuần.
3. **Vẽ nhiều nhân vật khả thi nếu giới hạn số người vẽ đầy đủ** (E.3, đã đo tỉ lệ). Máy mạnh (M1 Pro) đã đo: 150 người vẫn khoảng 114 fps. Máy yếu và cảm giác chiến đấu qua mạng vẫn cần thử thật.
