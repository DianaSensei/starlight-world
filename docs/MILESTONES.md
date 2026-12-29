# Milestone và phát hành

Mọi tính năng, sửa lỗi và điều chỉnh đều thuộc một milestone. Phạm vi chốt trước khi làm, đạt mục tiêu thì cắt bản phát hành, nên lúc nào cũng có một bản ổn định để chơi.

## Cách làm

1. **Chốt phạm vi trước.** Mỗi milestone ghi mục tiêu, danh sách tính năng, lỗi phải sửa, điều chỉnh, tiêu chí đạt đo được, và những gì cố ý không làm. Mục nào cũng ghi "xong khi" nào. Chủ dự án xem danh sách và đổi được bất cứ lúc nào.
2. **`main` chỉ nhận việc có trong phạm vi.** PR nào cũng ghi số mục của nó. Ý mới hay lỗi nhỏ mới thấy thì vào danh sách của milestone sau. Chỉ hai thứ được chen vào: lỗi chặn (kẹt không chơi tiếp được, mất phố, sập trang, sập máy chủ) và góp ý của người chơi thử về đúng phần đang làm. Chen vào thì phải ghi thêm vào bảng.
3. **Xong hết thì đóng băng.** Từ lúc đó `main` chỉ nhận bản sửa lỗi cho tới khi cắt.
4. **Thử trên đúng commit sẽ phát hành**, đủ mọi tiêu chí. Trượt tiêu chí nào thì sửa rồi thử lại tiêu chí đó và mọi thứ nó đụng tới.
5. **Cắt bản.** Bỏ đuôi `-dev` của số trong `package.json` (trang hiện đúng số đó; còn đuôi thì hiện "Bản thử"), gắn thẻ `vX.Y.0`, viết phần có gì mới và lỗi đã biết, rồi mới đưa lên trang chơi (cổng 5189). Trang chơi chỉ chạy bản đã phát hành.
6. **Bản vá** `vX.Y.1`, `vX.Y.2` chỉ sửa lỗi của bản đã phát hành, tách ra từ thẻ của nó, không kèm tính năng.

Số giữa tăng theo milestone, số cuối tăng theo bản vá. Bản 1.0.0 là khi cả 13 đơn chính chơi trọn được chỉ nhờ chỉ dẫn trong game.

## 0.1.0: bản chơi thử đầu tiên

Đã phát hành ngày 25/12/2026, commit `cece67de`. Đủ 13 đơn chính, 61 linh kiện, 18 bản vẽ, chơi chung tới 8 đậu trong cùng mạng. Hai đơn đầu đã chơi trọn được chỉ nhờ chỉ dẫn; các đơn sau có lời giải chạy trong bộ kiểm tra nhưng chưa ai đi thử từng bước như người mới.

Bản vá 0.1.1 ngày 26/12/2026, commit `e29faf72`: lời nói dài không còn tràn ra ngoài bảng trò chuyện.

## 0.2.0: Chuyến xe đầu tiên

Đã phát hành ngày 30/12/2026, thẻ `v0.2.0`.

**Mục tiêu:** người mới, một mình hay cùng bạn trong nhà, máy tính hay điện thoại, chơi trọn ba đơn đầu của phố cấp 1 mà chỉ cần nhìn chỉ dẫn trên màn hình.

| # | Loại | Việc | Xong khi | Tình trạng |
| --- | --- | --- | --- | --- |
| 1 | Tính năng | Đơn xe thồ có nhãn dẫn từng bước: nới cầu, chống trụ, ráp xe, xếp hàng, lái qua, giao | Kịch bản chỉ làm theo nhãn đi từ lúc nhận đơn tới lúc giao đủ tám thùng | Xong (#528) |
| 2 | Tính năng | Bản vẽ tự tìm chỗ trống gần nhất để dựng | Ngắm vào chỗ có đậu, thùng hay cây thì bản vẽ Xe thồ vẫn dựng được bằng một cú bấm | Xong (#521) |
| 3 | Tính năng | Điện thoại: phố của bạn hiện ngay ở màn hình đầu, chụm hai ngón để xa, gần | Thấy phố của bạn ở màn hình 667 × 331 mà không phải cuộn; hai ngón không làm khối đang cầm nhích lên xuống | Xong (#516) |
| 4 | Tính năng | Rớt mạng hay tắt màn hình điện thoại thì tự vào lại đúng phố, đúng chỗ | Ngắt mạng 20 giây giữa lúc ôm thùng, và khởi động lại máy chủ: cả hai lần trang tự vào lại, phố và hàng còn nguyên | Xong (#529) |
| 5 | Tính năng | Mã QR trong bảng rủ bạn, điện thoại vào phố không phải gõ địa chỉ | Máy ảnh đọc ra đúng đường dẫn của phố; bộ mã hoá có bài kiểm tra riêng, không gọi dịch vụ ngoài | Xong (#520) |
| 6 | Tính năng | Số phiên bản ở màn hình đầu và bảng Tạm dừng | Cả hai chỗ hiện đúng số của bản đang chạy | Xong (#523) |
| 7 | Sửa lỗi | Sàn nằm trên đất vẫn gãy vì chỉ móng mới được tính là đỡ | Sàn 5 × 5 m một viên móng đứng vững khi người và két sắt ở góc xa; 48.000 tải ngẫu nhiên, không công trình nào yếu đi | Xong (#517) |
| 8 | Sửa lỗi | Hai cú giật cách xa nhau bị cộng dồn thành gãy | Giật lẻ nhiều lần không gãy, tải nằm lại thì gãy, với cả nhà có móng lẫn ván gác | Xong (#517) |
| 9 | Sửa lỗi | Điện thoại nhỏ: nút trong Cài đặt bị cắt mép, ô nhanh cuối nằm dưới nút Lăn | Không nút nào bị cắt hay che nhau từ 568 tới 1512 điểm bề ngang | Xong (#519, #533) |
| 10 | Điều chỉnh | Kéo một lần được sàn 4 × 6 m, đủ một cây cầu cho xe thồ | Kéo chéo từ mép kênh này sang mép kia ra đủ sàn trong một lần | Xong (#521) |
| 11 | Điều chỉnh | Máy chủ trong nhà giữ máy thức khi còn người chơi, tắt thì ghi lý do rồi tự chạy lại | Có người trong phố thì máy không ngủ, phố trống thì ngủ lại như thường | Xong (#526) |
| 12 | Điều chỉnh | Góp ý khi chơi: điều khiển và camera không làm say, khung nhìn không tự nhấp nhô, tự xoay nhanh hay rung | Nhảy tại chỗ khung nhìn nhích dưới 5 cm; tốc độ hiện trên hình khi đi đều lệch dưới 1 %; khung nhìn tự xoay không quá 1,5 rad/s | Xong (#522) |
| 13 | Điều chỉnh | Góp ý khi chơi: hình mượt hơn ở mức Cao | Giữa chợ, máy M1 Pro, cỡ hình 1,4: một khung hình tốn card dưới 12,5 ms theo `meter.mjs` (trước đó 14,8 ms), hình trông như cũ; màn 120 Hz có lựa chọn vẽ tới 120 hình mỗi giây: mức Vừa giữ trên 110 khi chạy giữa chợ, máy không kịp thì trong 15 giây tự về 60 đều | Xong (#530) |
| 14 | Sửa lỗi | Lời nói dài tràn ra ngoài bảng trò chuyện; bản 0.1.1 đã vá | Mọi lời nói trong game nằm gọn trong bảng, từ điện thoại nhỏ tới màn hình rộng | Xong (#525) |
| 15 | Sửa lỗi | Móng bờ bên kia của cây cầu rơi về cạnh viên đầu khi ngắm hơi cao | Đứng ở mép kênh, ngắm lệch từ 4° dưới tới 2° trên nhãn vàng thì móng vẫn vào đúng bờ bên kia | Xong (#531) |
| 16 | Điều chỉnh | Góp ý khi chơi: đu dây không làm say | Đu trên dây buông, một mình và trong phố chung: khung nhìn lên xuống dưới 1,5 m (trước đó 4,6 m), gia tốc không quá 10 m/s² (trước đó 30 lên xuống, 47 dọc nhịp đu); sau tường không nhảy xa hơn bản 0.1.1 | Xong (#532) |
| 17 | Sửa lỗi | Lỗi chặn: một địa chỉ vô nghĩa (`//`) làm sập máy chủ phố chung; file phố đọc hỏng một lần thì bị phố mới ghi đè | Địa chỉ nào không có mã phố cũng chỉ bị từ chối, phố đang mở vẫn chạy; file chưa đọc được thì phố báo trục trặc và file còn nguyên | Xong (#535) |
| 18 | Sửa lỗi | Chủ dự án chọn sửa ngày 27/12: tải lại thì đơn đèn đường mất nửa đã xong, sao rơi biến mất; nối hai công trình thì hàng trong thùng lạnh rơi ra và ấm lên | Lưu rồi mở lại: đơn đèn, món đã thả từ trên trời và sao rơi (đang rơi, nằm đất, trong thùng) còn y nguyên; nối công trình xong hàng vẫn ở trong thùng và vẫn lạnh; phố lưu từ trước vẫn mở được | Xong (#536) |
| 19 | Sửa lỗi | Lỗi chặn: phố riêng mở ở hai tab thì tab cũ ghi đè, mất tiến độ của tab kia | Tab đứng ở màn hình đầu không bao giờ lưu; tab mở sau được chơi tiếp, tab trước dừng lại và nói vì sao; phố lưu từ trước vẫn mở và lưu được | Xong (#537) |
| 20 | Điều chỉnh | Chủ dự án chọn sửa ngày 27/12: mua nguyên liệu ở sạp, chế rồi bán lại ngay cho sạp ra Xu vô hạn (rõ nhất là hydro) | Thử mọi công thức, mọi cỡ mẻ, mọi cách nung và nhiều bước nối nhau: không cách nào bán lại được hơn tiền đã mua; đồ thô và giá ở quầy tự mở giữ nguyên | Xong (#538) |
| 21 | Sửa lỗi | Đơn xe thồ: hàng đã đủ trên xe, đứng cuối xe nhìn về ghế lái thì nút vàng lại là "Ôm" và nhấc thùng xuống | Từ mọi phía với tới được xe, nút vàng đều là lên ghế lái; muốn lấy thùng xuống thì bấm Món khác | Xong (#540) |
| 22 | Sửa lỗi | Nhả ga lúc xe còn chạy thì mất lái: giữ trái hay phải xe cũng lệch cùng một phía, dễ tụt bánh khỏi mép cầu | Nhả ga ở 6 m/s thì xe vẫn rẽ đúng phía phím đang giữ và vẫn hãm; vào cầu nhanh rồi nhả ga vẫn ở trên cầu; đơn xe thồ giao đủ hàng với 25 nhịp lên xe khác nhau | Xong (#540) |

**Tiêu chí đạt**

1. Từ phố trống, một kịch bản chỉ làm theo chỉ dẫn trên màn hình, tay ngắm lệch như người thật, xong cả ba đơn ba lần liền, không kẹt, không lỗi trang.
2. Trên khung điện thoại 667 × 331 và 844 × 390: ôm, giao, đặt, kéo sàn, dựng bản vẽ và lái xe đều làm được bằng ngón tay, không nút nào nằm ngoài màn hình.
3. Ba máy chung một phố qua mạng trong 10 phút; một máy rớt mạng rồi tự vào lại, phố và hàng còn nguyên.
4. Phố lưu từ bản 0.1.0 mở ra vẫn đứng nguyên và chơi tiếp được.
5. Ngắm lệch vẫn dùng được đồ: `reach.mjs` từ 98 %, `fit.mjs` 100 %.
6. Vào phố dưới 10 giây, khung hình giữa không quá 16,7 ms ở mức Cao trên máy M1 Pro.
7. Máy chủ chạy 30 phút có người chơi, bộ nhớ không tăng dần.
8. Kiểm tra tự động, kiểu và bản dựng đều đạt trên đúng commit phát hành.
9. Máy thật: một điện thoại và một máy thứ hai vào được phố và làm xong đơn đầu. Việc này cần người cầm máy; tới lúc cắt mà chưa ai thử thì ghi rõ trong phần lỗi đã biết.

**Không làm trong bản này:** nhãn dẫn cho các đơn từ cấp 2, mang phố riêng vào phố chung, mật khẩu phố, máy chủ ngoài internet.

## Các bản sau

Mới là phác thảo. Phạm vi từng bản chốt khi bản trước cắt xong, sau khi có góp ý từ người chơi.

- **0.3.0, Phố lên đèn:** bốn đơn cấp 2 (phở nóng, chuông báo bão, đèn đường, hàng ra Làng Chài) có chỉ dẫn từng bước; mang phố riêng vào phố chung.
- **0.4.0, Đi xa:** ba đơn cấp 3 (thùng sắt, kem lạnh, điện gió) và đường đi giữa các đảo.
- **0.5.0, Thắp Đèn Lớn:** ba đơn cuối, cảnh kết, và những gì giữ người chơi ở lại sau đó.
- **1.0.0:** cả 13 đơn đã chơi trọn, nối với tài khoản và cửa hàng của Starlight.
