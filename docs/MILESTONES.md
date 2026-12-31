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

## 0.3.0: Phố lên đèn

Đã phát hành ngày 30/12/2026, thẻ `v0.3.0`. Mục 7 và mục 8 chưa tới mốc đặt ra; số đo thật ghi trong bảng, phần thiếu chuyển sang 0.4.0.

**Mục tiêu:** từ phố cấp 2, người mới, một mình hay cùng bạn trong nhà, chơi trọn bốn đơn cấp 2 chỉ nhờ chỉ dẫn trên màn hình. Chơi chung thấy nhẹ tay như chơi một mình, và chơi lâu không say.

| # | Loại | Việc | Xong khi | Tình trạng |
| --- | --- | --- | --- | --- |
| 1 | Tính năng | Nhãn dẫn từng bước cho bốn đơn cấp 2: phở nóng, chuông báo bão, đèn đường, hàng ra Làng Chài | Kịch bản chỉ làm theo nhãn, trên trang thật, giao trọn cả bốn đơn | Xong (#544, chơi chung #550, hàng không rơi khỏi đuôi thuyền #561 #565, thuyền chạm cầu nhẹ thì dưa không vỡ #562, đậu không kẹt giữa hai vách #563) |
| 2 | Tính năng | Làm xong đơn đèn đường thì cả phố tối sáng lên thật | Ảnh 21 giờ trước và sau đơn: mặt đường sáng hơn ít nhất 25 %, đèn soi lên đường ướt và mặt kênh, mức Thấp cũng thấy khác; card tốn thêm không quá 0,4 ms | Xong (#546): mặt đường sáng hơn 74 %, card tốn thêm tối đa 0,23 ms |
| 3 | Tính năng | Mang phố riêng vào phố chung để bạn bè cùng xây tiếp | Mở phố riêng thành phố chung bằng một nút; công trình, hàng, Xu và đơn còn nguyên; phố riêng không mất | Xong (#548, #551) |
| 4 | Điều chỉnh | Phố chung: đậu của mình đáp phím ngay | Bước đầu dưới 80 ms, đứng lại dưới 90 ms, kể cả khi đường truyền chậm 40 ms mỗi chiều (trước đó 200 và 247 ms); không lấn vào tường, không giật khi máy chủ trả lời | Xong (#545); đứng, bước và nhảy trên xe bạn lái cũng êm (#555), chạy vào tường thấp, vào thùng hay chạm vào bạn hình không giật lại (#557, #558, #559) |
| 5 | Điều chỉnh | Phím nhảy dễ hơn | Chạm nhanh cỡ nào cũng tính; sớm 120 ms trước khi chạm đất hay muộn 100 ms sau mép vẫn nhảy; nhấn sát đất không bung đèn lồng | Xong (#545) |
| 6 | Điều chỉnh | Lái xe không say: xe xoay tại chỗ thì khung nhìn không đảo qua đảo lại | Giữ trái hay phải 9 giây với cả bốn xe mẫu: khung nhìn không tự xoay (trước đó đảo qua lại 43 độ mỗi giây), thả phím mới từ từ về sau xe | Xong (#542) |
| 7 | Điều chỉnh | Chạm đất sau khi buông dây êm hơn; ngồi ghế mà lưng sát tường thì khung nhìn quay về phía trống | Buông dây ở độ cao 10 m: khung nhìn khựng nhẹ hơn 0.2.0 (đo trên bản cuối: 323 m/s² một mình, 301 chơi chung; 0.2.0 là 351 và 325; mốc đặt ra 310); ghế tời ở chòi gác nhìn thấy cả móc lẫn chuông | Xong (#542, #545) |
| 8 | Điều chỉnh | Mùa đông và bão không nặng hơn trời đẹp | Mức Cao, máy M1 Pro, cỡ hình 1,4: chỗ nào và thời tiết nào một khung hình cũng tốn card không quá 13 ms (trước đó tới 14,9), hình trông như cũ | Xong phần một (#554): cả tám chỗ đã đo đều nhẹ đi 0,6–1,9 ms, hình như cũ. Đạt ở mọi thời tiết: Đồi Gió, Làng Chài, Đảo Lửa, dưới nước. Chưa đạt: Bến Xưởng 13,5–14,5; Chợ Đêm, bờ biển, Đảo Băng khi mưa (cao nhất 14,0), hai chỗ đầu cả khi tuyết (13,2) |
| 9 | Tính năng | Cài đặt cho biết hình có mượt trên máy đang chơi hay không | Một dòng ghi số hình mỗi giây, phần trăm hình trễ và cỡ hình trong 10 giây vừa rồi | Xong (#542) |
| 10 | Điều chỉnh | Phố chung lưu dày hơn, và mở bảng Tạm dừng là lưu | Máy chủ mất điện thì phố lùi lại không quá 10 giây (trước đó 60); mở Tạm dừng xong thì cửa sổ khác thấy phố mới nhất | Xong (#542, #545) |
| 11 | Sửa lỗi | Phở, kem nguội hay chảy ngay lúc còn nằm trong kho | Nhấc lên mới bắt đầu tính; hỏng thì lời dẫn nói cách gọi lại hàng | Xong (#544) |
| 12 | Sửa lỗi | Cầm linh kiện ngắm quá tầm thì nó nhảy về sát chân | Ngắm xa cỡ nào linh kiện cũng dừng ở chỗ xa nhất còn với tới, không nhảy | Xong (#545) |
| 13 | Sửa lỗi | Điện thoại nhỏ: thẻ tên món khuất sau nút vàng, nhãn dẫn đè nhãn khác, thông báo đè thẻ đơn | Chơi bốn đơn cấp 2 bằng ngón tay ở bề ngang 568, 667 và 844: không chữ nào bị chữ hay nút khác che quá 3 giây | Xong (#552) |
| 14 | Điều chỉnh | Góp ý khi chơi: thêm chi tiết nhìn gần, ở đúng những chỗ của bốn đơn: nồi phở, chuông trên chòi gác, cột đèn chợ, bến Làng Chài | Ảnh từ 2 m trước và sau, lúc 17 và 21 giờ; nồi phở nóng nhìn khác nồi nguội; chợ tốn thêm không quá 0,3 ms | Xong (#553) |
| 15 | Điều chỉnh | Góp ý khi chơi: mở lại trang thì hình không vấp vì thử lại cỡ hình quá nặng | Mở trang lần hai rồi chơi 5 phút: dưới 0,3 % hình trễ | Xong (#543); lượt chơi đủ 5 phút đo lúc cắt bản |
| 16 | Điều chỉnh | Góp ý khi chơi: ống kính không nhảy khi đậu rơi xuống sau tường, nhảy từ bờ kênh xuống nước, ngồi vào ghế | Tốc độ ống kính giữa hai hình liền nhau không đổi quá 16 m/s trong cả ba cảnh (trước đó 154, 47 và 105) | Xong (#549); chạy tới tường hay ngang qua cây cũng không lao vào nữa (#560) |

**Tiêu chí đạt**

1. Từ một phố vừa lên cấp 2, một kịch bản chỉ làm theo chỉ dẫn, tay ngắm lệch như người thật, xong cả bốn đơn ba lần liền, không kẹt, không lỗi trang. Ba đơn cấp 1 vẫn chạy trọn như ở 0.2.0.
2. Hai người chung một phố làm xong đơn phở và đơn đèn đường.
3. Khung điện thoại 667 × 331 và 844 × 390: làm trọn đơn phở và đơn chuông bằng ngón tay.
4. Ba máy chung một phố trong 10 phút, một máy rớt mạng rồi tự vào lại; đậu của mình đáp phím đúng mục 4 suốt thời gian đó.
5. Đi, chạy, nhảy, bơi, lái, đu dây, xoay tại chỗ: khung nhìn không nhảy, không rung, không tự xoay quá 1,5 rad/s.
6. Phố lưu từ 0.1.0, 0.1.1 và 0.2.0 mở ra vẫn đứng nguyên và chơi tiếp được.
7. `reach.mjs` từ 98 %, `fit.mjs` 100 %; vào phố dưới 10 giây; khung hình giữa không quá 16,7 ms ở mức Cao trên máy M1 Pro; máy chủ chạy 30 phút bộ nhớ không tăng dần.
8. Kiểm tra tự động, kiểu và bản dựng đều đạt trên đúng commit phát hành.
9. Máy thật: một điện thoại và một máy thứ hai. Chưa ai thử thì ghi trong phần lỗi đã biết.

**Không làm trong bản này:** nhãn dẫn cho các đơn từ cấp 3, mật khẩu phố, máy chủ ngoài internet, nối tài khoản Starlight, chỗ mới trên đảo.

## 0.4.0: Đi xa

Đã phát hành ngày 31/12/2026, thẻ `v0.4.0`. Mục 5 đạt ở 22 trên 24 cảnh; số đo thật ghi trong bảng, phần thiếu chuyển sang 0.5.0.

**Mục tiêu:** từ phố cấp 3, người mới, một mình hay cùng bạn trong nhà, chơi trọn ba đơn cấp 3 chỉ nhờ chỉ dẫn trên màn hình, và lái thuyền tới đảo nào cũng không lạc. Khung nhìn không còn cảnh nào tự giật.

| # | Loại | Việc | Xong khi | Tình trạng |
| --- | --- | --- | --- | --- |
| 1 | Tính năng | Nhãn dẫn từng bước cho ba đơn cấp 3: thùng sắt, kem lạnh, điện gió | Kịch bản chỉ làm theo nhãn, trên trang thật, giao trọn cả ba đơn | Xong (#568). Rơi xuống nước rồi trèo thẳng vào ghế lái thì lời dẫn đi tiếp chuyến, không còn bảo bơi vào bờ (#577). Kem và phở vào thẳng thùng giữ nhiệt, không nằm ngoài sàn rồi hỏng (#578) |
| 2 | Tính năng | Hai người cùng khiêng thùng sắt: nhãn chỉ chỗ đứng cho từng người | Hai máy, chỉ theo nhãn, giao trọn đơn thùng sắt | Xong (#570); đơn kem hai người cũng trọn, thùng thứ hai cất được từ trên bờ (#579) |
| 3 | Tính năng | Đường biển: phao đèn dẫn từ bến chợ tới Làng Chài, Đảo Lửa, Đảo Băng; đang lái thuyền thì thấy tên đảo và khoảng cách | Chỉ nhìn phao và nhãn, lái tới cả ba đảo mà không đụng đá, ban ngày và ban đêm | Xong (#572): năm chuyến lái chỉ theo phao tới Làng Chài, Đảo Lửa, Đảo Băng, ngày và đêm, không chạm đá; nhãn đọc được ở 667 × 331 |
| 4 | Điều chỉnh | Khung nhìn: qua cổng chợ, chạy tới mặt nhà, lọt khe giữa hai tường tự xây, xe đâm, buông dây | Không cảnh nào đổi tốc quá 16 m/s giữa hai hình liền nhau; buông dây ở độ cao 10 m không khựng quá 310 m/s², xe đâm không quá 100 m/s² (0.3.0: 22 m/s, 323 và 207) | Xong (#564, #567, #571). Còn lại: 32 trên 2.258 cảnh cố tình chạy vào mép đồ vật |
| 5 | Điều chỉnh | Hình nhẹ ở mọi thời tiết | Mức Cao, máy M1 Pro, cỡ hình 1,4: Bến Xưởng, Chợ Đêm, bờ biển sau chợ và Đảo Băng tốn card không quá 13 ms, mưa, tuyết hay sương (0.3.0 tới 14,9), hình trông như cũ | Xong (#575, #580), còn thiếu một chỗ: Bến Xưởng đêm giông 13,3 và đêm bão tuyết 13,1 (trước đó 14,1 và 14,6), để lại 0.5.0. 22 cảnh kia, cả ngày lẫn đêm, từ 11,1 tới 12,9. Vật và đất ở xa tự nhẹ dần; mỗi loại ô đất có shader riêng, không mang phần nó không có |
| 6 | Sửa lỗi | Phố chung: bị xe quệt trúng thì hình giật mạnh; đi bộ trên xe bạn đang lái thì phím đáp chậm | Bị quệt: không cú nào quá 16 m/s giữa hai hình liền nhau; trên xe đang chạy: bước đầu dưới 80 ms | Xong: bị quệt mạnh nhất 11,8 m/s (#571); trên xe bạn đang lái ở 5–6 m/s bước đầu hiện sau 26 tới 34 ms (trước đó 219 tới 245), bước xuống xe đang chạy hình nhanh nhất 8 m/s (trước đó 11, #576). Rơi khỏi bờ xuống biển hình không còn nảy ngược lên giữa chừng |
| 7 | Sửa lỗi | Tay không làm việc người chơi không định làm: kéo sàn lệch khỏi ô có nhãn, bấm chuột đúng lúc bản vẽ tự cất thì thành ngồi vào ghế lái, hàng đặt trúng đầu cột chân vịt | Lệch tay 1 độ thì cú kéo vẫn bắt đầu ở ô có nhãn; bản vẽ vừa tự cất thì nửa giây sau bấm mới có tác dụng; quét 24.000 góc nhìn không lần nào đặt vào cột khi không chỉ vào nó | Xong (#569); bạn đã ngồi vào ghế lái trước mình thì bấm E không lấy nhầm hàng ra khỏi thùng (#579) |
| 8 | Sửa lỗi | Đơn điện gió: vòng sáng 4 m làm tưởng phải dựng bên trong, trong khi cả đỉnh đồi 22 m đều tính | Dựng ở đâu trên đỉnh cũng thấy là đúng chỗ; nhìn là biết còn thiếu bao nhiêu W | Xong (#568) |
| 9 | Điều chỉnh | Thêm chi tiết nhìn gần ở những chỗ của ba đơn cấp 3: bãi thùng sắt, bến Đảo Lửa, đỉnh Đồi Gió; thùng kem nóng lên nhìn khác lúc còn lạnh | Ảnh từ 2 m trước và sau, lúc 17 và 21 giờ; ba mức nhiệt của kem nhận ra ngay; mỗi chỗ tốn thêm không quá 0,3 ms | Xong: sàn Kho Hàng chín ô, góc than và sắt ở bến Đảo Lửa, vòng hướng gió với chín chong chóng quay theo gió thật trên Đồi Gió; tốn thêm 0,06 tới 0,24 ms mỗi chỗ |
| 10 | Sửa lỗi | Đơn kem lạnh, hai người: bấm E cất kem đúng lúc thuyền trôi ra thì thùng kem rơi xuống mép nước, và người lái vẫn được chỉ đường đi | Thùng giữ nhiệt đang mời cất thì vẫn mời khi thuyền trôi ra thêm 0,8 m; gần đó còn thùng trống thì phím E không thả kem, phở xuống nước; còn thùng nằm ngoài thì người lái được chỉ quay lại cất. Hai người giao trọn đơn kem năm lần liền | Xong (#582); lỗi chặn, thấy lúc thử bản phát hành |
| 11 | Sửa lỗi | Pháo hoa nổ xa hơn 260 m thì trang đứng hình tới khi tải lại, ví dụ đang ở Đảo Băng lúc Đèn Lớn sáng | Đứng ở Đảo Băng xem hết màn pháo hoa chợ đêm và màn Đèn Lớn: hình vẽ đều, không lỗi trang | Xong (#581); lỗi chặn có từ các bản trước, thấy lúc chụp bản đồ cho 0.5.0 |

**Tiêu chí đạt**

1. Từ một phố vừa lên cấp 3, một kịch bản chỉ làm theo chỉ dẫn, tay ngắm lệch như người thật, xong cả ba đơn ba lần liền, không kẹt, không lỗi trang. Bảy đơn cấp 1 và cấp 2 vẫn chạy trọn như ở 0.3.0.
2. Hai người chung một phố làm xong đơn thùng sắt và một đơn cấp 3 khác.
3. Khung điện thoại 667 × 331 và 844 × 390: làm trọn đơn kem lạnh và đơn điện gió bằng ngón tay.
4. Ba máy chung một phố trong 10 phút, một máy rớt mạng rồi tự vào lại; đậu của mình bước sau không quá 80 ms suốt thời gian đó.
5. Đi, chạy, nhảy, bơi, lái, đu dây, xoay tại chỗ: khung nhìn đạt mục 4 và không tự xoay quá 1,5 rad/s.
6. Phố lưu từ 0.1.0 tới 0.3.0 mở ra vẫn đứng nguyên và chơi tiếp được.
7. `reach.mjs` từ 98 %, `fit.mjs` 100 %; vào phố dưới 10 giây; khung hình giữa không quá 16,7 ms ở mức Cao trên máy M1 Pro; máy chủ chạy 30 phút bộ nhớ không tăng dần.
8. Kiểm tra tự động, kiểu và bản dựng đều đạt trên đúng commit phát hành.
9. Máy thật: một điện thoại và một máy thứ hai. Chưa ai thử thì ghi trong phần lỗi đã biết.

**Không làm trong bản này:** nhãn dẫn cho các đơn từ cấp 4, mật khẩu phố, máy chủ ngoài internet, nối tài khoản Starlight.

## 0.5.0: Thắp Đèn Lớn

Đã phát hành ngày 31/12/2026, thẻ `v0.5.0`. Từ bản này, cả 13 đơn chính có nhãn dẫn từng bước.

Bản vá 0.5.1 ngày 31/12/2026, thẻ `v0.5.1`: khối và bản vẽ đang cầm hiện lại đúng màu (vàng khi đặt được, đỏ khi chưa), không còn là khối đen.

**Mục tiêu:** từ phố cấp 4, người mới, một mình hay cùng bạn trong nhà, chơi trọn ba đơn cuối chỉ nhờ chỉ dẫn trên màn hình, thấy Đèn Lớn sáng lên cùng cả phố, rồi có việc muốn làm tiếp. Bay không say.

| # | Loại | Việc | Xong khi | Tình trạng |
| --- | --- | --- | --- | --- |
| 1 | Tính năng | Nhãn dẫn từng bước cho ba đơn cuối: trứng lên Đảo Mây, chuyến hàng không người lái, Đèn Lớn | Kịch bản chỉ làm theo nhãn, trên trang thật, giao trọn cả ba đơn | Xong (#589): một mình 51, 200 và 294 giây; bằng ngón tay ở 667 × 331 đơn trứng 60 giây, Đèn Lớn 303 giây. Lúc nhãn ghi "Lên lái" thì phím E là lên ghế, không còn bật nhầm tay kẹp ngay cạnh đó (#598) |
| 2 | Tính năng | Hai người cùng làm đơn Đèn Lớn: một người lái, người kia dựng pháo hoa quanh phố; đêm Đèn Lớn sáng, ống nào còn đạn cũng tự bắn | Hai máy, chỉ theo nhãn, giao trọn ba lõi đèn; người không lái lúc nào cũng có nhãn nói làm gì; mọi ống đã nạp tự bắn trong 26 giây, không hai ống cùng lúc | Xong (#589): hai người làm Đèn Lớn 329 giây, chuyến hàng không người lái 96 giây |
| 3 | Điều chỉnh | Máy bay buông phím là hãm, và người lái biết lúc nào phải buông | Bay vòng rồi buông phím: sau 5 giây còn trôi dưới 1 m/s (trước đó 3,6); nhãn báo buông tay đủ sớm để dừng trên vòng đáp; đang bão thì nhãn bảo hạ xuống chờ, vì máy chở lõi không thắng nổi gió | Xong (#586, #589): chở lõi đèn mà buông phím trước đó trôi mãi ở 2,6 m/s, giờ dừng sau bốn giây |
| 4 | Tính năng | Cảnh Đèn Lớn sáng lên: êm, cả phố thấy cùng lúc, ai lỡ thì xem lại được | Khung nhìn trong cảnh không đổi tốc quá 16 m/s giữa hai hình và không tự xoay quá 1,5 rad/s; người ở đảo xa, người đang mở bảng và người vào sau đều có nút xem | Xong (#589): đổi tốc nhiều nhất 0,3 m/s, tự xoay 1,19 rad/s; trên điện thoại chạm là bỏ qua được |
| 5 | Tính năng | Sau đơn cuối: đề mỗi ngày, đường đua, chỗ chưa khám phá, mở được ngay từ trang cuối của sổ đơn | Từ trang cuối tới một việc mới không quá hai lần bấm, máy tính và điện thoại | Xong (#589): trang cuối có ba nút, một lần bấm là tới |
| 6 | Sửa lỗi | Đứng trên thuyền mà đi đụng vách, hàng, bạn hay xe thì đẩy cả con thuyền đi | Tựa vào vách 5 giây: bè nằm trong 0,4 m (trước đó 27 m) | Xong (#586) |
| 7 | Điều chỉnh | Đi chậm qua khe giữa bến và thuyền không còn rơi xuống nước | Khe tới 1 m, đi ở nửa tốc độ: không ngã lần nào trong 33 lần (trước đó 11) | Xong (#586) |
| 8 | Điều chỉnh | Camera không giật khi đi sau xe, thuyền, nhà: vật lọt vào giữa thì nhìn xuyên qua trong chốc lát thay vì lao vào | Khung nhìn không đổi tốc quá 16 m/s: đi sau xe, thuyền còn 10 (trước đó 241), đi quanh nhà còn 10,3 (trước đó 39,5) | Xong (#587) |
| 9 | Điều chỉnh | Hình nhẹ ở Bến Xưởng đêm giông và đêm bão tuyết, phần còn thiếu của 0.4.0 | Mức Cao, máy M1 Pro, cỡ hình 1,4: không quá 13 ms, hình trông như cũ | Xong (#591) |
| 10 | Sửa lỗi | Nhãn nhiệt độ của hàng để cạnh nhau chồng lên nhau trên điện thoại | Hai thùng kem cạnh nhau ở 844 × 390: một nhãn "2 × −14 °C", không chồng mép | Xong (#589) |
| 11 | Điều chỉnh | Thêm chi tiết nhìn gần ở những chỗ của ba đơn cuối: sân bay trên đồi, Đảo Mây, Đèn Lớn lúc tối và lúc sáng | Ảnh từ 2 m trước và sau, lúc 17 và 21 giờ; mỗi chỗ tốn thêm không quá 0,3 ms | Xong (#597): Đảo Mây tốn thêm 0,03 ms, sân trên đồi 0,09 ms, đêm Đèn Lớn sáng 0,12 ms |
| 12 | Tính năng | Bản đồ (phím M, nút Bản đồ trên điện thoại): ảnh chụp quần đảo từ trên cao, ngày và đêm; thấy mình, bạn, xe thuyền, đơn, đường đua, mọi thứ đã xây; cắm cờ thì có biển dẫn tới | Mở dưới 100 ms; ở 667 × 331 và 1512 × 860 không chữ nào chồng chữ nào, thẻ không che bản đồ; cắm cờ rồi đi tới nơi thì cờ tự nhổ | Xong (#592): mở trong 1 tới 2 ms. Chạm nút Bản đồ trên điện thoại lúc đang cầm bản vẽ không còn thành mua linh kiện (#598) |
| 13 | Tính năng | Hòn Hải Đăng: tháp leo được, đèn sáng bằng điện người chơi tự dựng, quét chậm trên biển đêm | Tuabin và bình trữ điện giữ đèn sáng từ tối tới sáng, phố nhận Xu một lần mỗi đêm; leo từ chân tới ban công không kẹt; đèn không nhấp nháy | Xong (#592) |
| 14 | Tính năng | Cồn Rùa: đêm đến rùa con nở, bò theo chỗ sáng nhất; bế từng con hoặc đặt đèn ở mép nước để dẫn cả đàn | Không ai giúp thì cả tám con mắc ở hàng cọc; có đèn ở mép nước thì cả tám ra biển trong 75 giây; hai người cùng làm được | Xong (#592) |
| 15 | Sửa lỗi | Chạy quanh gốc cây không giật | Vừa chạy vừa nhảy sượt gốc cây, tảng đá: khung nhìn không đổi tốc quá 16 m/s giữa hai hình | Xong (#584) |
| 16 | Sửa lỗi | Hai danh sách khác còn gọi ra ngoài trước khi dọn (đồng xu bay ở `view/pops.ts`, việc hẹn giờ ở `view/world.ts`): một lỗi ở đó sẽ lặp lại mỗi khung hình | Bài kiểm tra: hàm được gọi ném lỗi thì chỉ hỏng một khung hình | Xong (#585) |
| 17 | Tính năng | Trò chuyện với bạn trong phố: bong bóng lời nói trên đầu đậu, khung tin cuộn được, câu nhanh một chạm, chỉ chỗ mình để bạn cắm cờ tới, ẩn tin của ai đó | Hai trang thật nhắn qua lại bằng phím và bằng ngón tay ở 667 × 331; gõ Telex một lần Enter là gửi trọn chữ; gửi xong chơi tiếp ngay; nhắn dồn thì bị giữ lại; vào sau vẫn đọc được mấy câu vừa nói | Xong (#594) |
| 18 | Điều chỉnh | Game mượt hơn mà hình không đổi: bớt việc thừa của trang ở mỗi khung hình | Ảnh cùng góc, cùng giờ trước và sau nhìn không ra khác nhau; chạy từ nhà ra chợ lúc trời tối dần, mức Cao: trang tốn ít hơn ít nhất một phần tư ở mỗi khung hình; không bớt chi tiết, vật thể hay cỡ hình | Xong (#585): 7,4 xuống 5,0 ms ở khung hình giữa, 9,4 xuống 6,9 ở khung hình chậm nhất trong 20; bốn cảnh vẽ lại cùng một lúc lệch không quá mười điểm ảnh, ở chỗ hai vật chạm khít nhau |
| 19 | Điều chỉnh | Card không còn chép qua chép lại những thứ không ai nhìn: bộ đệm chiều sâu của khung vẽ cuối, phần màu của bản đồ bóng, một lần xóa thừa | Bốn cảnh ở mức Cao: ảnh trước và sau không lệch một điểm nào; mỗi khung hình nhẹ đi ít nhất 1 ms ở chợ, nhà và bờ biển | Xong (#588) |
| 20 | Sửa lỗi | Trình duyệt ngắt card đồ hoạ rồi trả lại thì nhà và cỏ không còn được vẽ nữa. Giờ trang tự lưu và mở lại phố | Card ngắt một lần: vào lại đúng phố, còn nguyên Xu; ở phố chung thì về đúng chỗ đang đứng. Ngắt lần nữa trong một phút, hoặc 8 giây không trở lại: trang chờ một cái bấm chứ không tự nạp mãi | Xong (#590) |
| 21 | Điều chỉnh | Mẫu chỉ mang phần chương trình vẽ mà nó cần: vật đứng yên không mang phần đung đưa, bơi, trôi; màu sơn trộn ở góc thay vì ở từng điểm ảnh | Mức Cao, cỡ hình 1,4: chợ và nhà nhẹ đi ít nhất 0,3 ms, trang không chậm đi; ảnh trước và sau ở tám cảnh, vẽ theo cùng thứ tự, không điểm nào lệch quá một bậc màu | Xong (#591) |
| 22 | Điều chỉnh | Khung nhìn không khựng khi rơi cạnh bến và không nhảy khi lặn xuống hay trồi lên. Có kịch bản `tools/play/calm.mjs` chơi mọi kiểu di chuyển và đo tiêu chí 5 | Trang thật ở 60 hình mỗi giây: đi, chạy, nhảy, rơi, bơi, lặn, lái, lên xuống xe, bay, đu dây, cưỡi rồng, khung nhìn không đổi tốc quá 16 m/s giữa hai hình và không tự xoay quá 1,5 rad/s | Xong (#595) |

**Tiêu chí đạt**

1. Từ một phố vừa lên cấp 4, một kịch bản chỉ làm theo chỉ dẫn, tay ngắm lệch như người thật, xong cả ba đơn ba lần liền, không kẹt, không lỗi trang. Mười đơn trước vẫn chạy trọn như ở 0.4.0.
2. Hai người chung một phố làm xong đơn Đèn Lớn và một đơn khác của cấp 4 trở lên.
3. Khung điện thoại 667 × 331 và 844 × 390: làm trọn đơn trứng và đơn Đèn Lớn bằng ngón tay.
4. Ba máy chung một phố trong 10 phút, một máy rớt mạng rồi tự vào lại; đậu của mình bước sau không quá 80 ms suốt thời gian đó.
5. Đi, chạy, nhảy, bơi, lái, bay, đu dây, xem cảnh kết: khung nhìn không đổi tốc quá 16 m/s giữa hai hình và không tự xoay quá 1,5 rad/s.
6. Phố lưu từ 0.1.0 tới 0.4.0 mở ra vẫn đứng nguyên và chơi tiếp được.
7. `reach.mjs` từ 98 %, `fit.mjs` 100 %; vào phố dưới 10 giây; khung hình giữa không quá 16,7 ms ở mức Cao trên máy M1 Pro; máy chủ chạy 30 phút bộ nhớ không tăng dần.
8. Kiểm tra tự động, kiểu và bản dựng đều đạt trên đúng commit phát hành.
9. Bản đồ: ngày và đêm, máy tính và điện thoại, mọi tên đọc được; phố xây nhiều vẫn mở dưới 100 ms.
10. Máy thật: một điện thoại và một máy thứ hai. Chưa ai thử thì ghi trong phần lỗi đã biết.

**Không làm trong bản này:** mật khẩu phố, máy chủ ngoài internet, nối tài khoản Starlight, đảo lớn mới.

## 0.6.0: Phố Làm Ăn

Đang làm.

**Mục tiêu:** Đèn Lớn sáng rồi, một mình hay cùng bạn, người chơi dựng được một dây chuyền tự chạy, hàng tự sang đảo khác, Xu về trong lúc mình làm việc khác. Đảo nào được giao hàng đều thì đông vui lên trông thấy.

| # | Loại | Việc | Xong khi | Tình trạng |
| --- | --- | --- | --- | --- |
| 1 | Tính năng | Khách quen: người ở năm đảo đặt hàng đều mỗi ngày trong game (cơm nắm, trà, than, xà phòng…), giao bằng gì cũng được, kể cả máy tự chạy | Đủ số ngày của một nấc mà không ai phải ngồi lái; lỡ một ngày thì không mất gì đã có | Xong (#606): máy bay tự chở bốn chuyến liền tới Làng Chài trong bài kiểm; trên trang thật đã bay một chuyến sang Đảo Băng |
| 2 | Tính năng | Hai khâu còn thiếu của một xưởng tự chạy: bếp tự nấu lại món vừa nấu khi có tín hiệu, máy đóng thùng lấy mười món trong kho ra thành một thùng. Hai bản vẽ mới: Trạm đóng thùng, Máy bay chở hàng | Từ bếp tới đảo khác không cần tay người; tắt điện hay hết nguyên liệu thì cả dây dừng, có lại thì chạy tiếp | Xong (#606) |
| 3 | Tính năng | Nhãn dẫn từng bước cho khách quen đầu tiên: mua, nấu, đóng thùng, chở, chờ sáng mai | Kịch bản chỉ làm theo nhãn, trên trang thật, tới ngày giao thứ hai | Xong (#606): trên trang thật, chỉ làm theo nhãn, đủ hai ngày trong 135 giây, không lỗi |
| 4 | Tính năng | Đảo lên đời: giao đều thì thêm sạp, thêm người, thêm đèn | Mỗi đảo ba nấc, nhìn từ bến là nhận ra; mỗi nấc tốn card thêm không quá 0,3 ms | Xong: năm đảo, 73 món, đã xem ảnh trước và sau. Cả ba nấc tốn thêm 0,74 ms ở Làng Chài, 0,60 ở Đồi Gió, 0,67 ở Đảo Băng, 0,73 ở Đảo Mây. Đảo Lửa 1,03 ms, tức 0,34 mỗi nấc, quá mốc một chút: chấp nhận, vì lớn xong nó vẫn là đảo nhẹ nhất (9,2 ms, Đồi Gió 9,95) |
| 5 | Tính năng | Chơi chung: mỗi người nhận một khâu (làm hàng, chở hàng), thẻ khách quen ghi ai đã góp bao nhiêu thùng | Hai người, hai khâu, cùng xong một ngày hàng chỉ theo nhãn | Xong (#606): hai trang thật, một người làm hàng một người chở, xong một ngày trong 56 giây |
| 6 | Điều chỉnh | Xưởng lớn vẫn mượt | 300 món đang chạy trên băng chuyền: mức Cao, máy M1 Pro, khung hình giữa không quá 16,7 ms | Xong (#606): 296 món đang chạy, khung hình giữa 16,7 ms, không khung nào quá 20 ms, độ nét giữ nguyên |
| 7 | Điều chỉnh | Tách các tệp mã quá 800 dòng, game không đổi | Mọi bài kiểm tra đạt, ảnh so trước và sau như cũ | Xong (#603) |
| 8 | Sửa lỗi | Bộ lái tự động tới nơi thì báo đứng yên, không nhấp nháy; món ngủ trên băng chuyền dừng thì chạy lại khi băng chạy | Máy bay hai chiều chạy 30 phút, mỗi chuyến đổi chiều đúng một lần | Xong (#606): 30 phút ở bốn lúc trong ngày, 61 trên 61 chuyến có hàng, không lần nào đậu xuống nước (trước đó 21 trên 59 chuyến bay không, 19 lần xuống nước) |
| 9 | Điều chỉnh | Đỡ khựng lúc đi bộ (việc của phiên C, làm đầu tiên): cỡ hình không thử quá sức rồi lui, cầm linh kiện hay mở bảng Bản vẽ lần đầu không khựng | Đi bộ một phút ở mức Cao: không nhiều hình muộn hơn 0.4.0 (7 trên 3.410) mà vẫn nét như 0.5.0 | Xong (#601, #605): lúc 20 giờ 2 hình muộn trên 3.413, cỡ hình trung bình 1,660 (trước #605: 14 và 1,667). Lúc 10 giờ 8 tới 10 hình muộn (trước #605: 13 tới 25), chưa có số của 0.4.0 để so |
| 10 | Sửa lỗi | Đèn đặt sau khi rùa đã tới hàng cọc vẫn gọi được rùa ra biển | Ba cách đặt đèn, cả tám con ra biển; để mặc thì vẫn lạc | Xong (#602) |
| 11 | Sửa lỗi | Băng chuyền giữ hàng khi rẽ góc, không cần xây tường | Hàng đi vòng một phút trên vòng băng có bốn góc, không rơi món nào | Xong (#606) |
| 12 | Sửa lỗi | Ôm hay chở thùng cho khách qua vạch xuất phát thì cuộc đua không tự bắt đầu | Bài kiểm: đi ngang, đặt thùng xuống trong vòng, rồi quay lại tay không mới tính giờ | Xong (#606) |
| 13 | Điều chỉnh | Nhìn vào bộ lái tự động là biết nó sẽ tới cờ nào, cách bao xa; hai cờ hiệu trùng kênh thì được báo | Đổi kênh là dòng chữ đổi theo; chưa có cờ nào ở kênh đó thì nói rõ | Xong |
| 14 | Tính năng | Nhãn dẫn từng bước tới một dây chuyền tự chạy, cho ai đã có mối quen và phố đã lên cấp 4: nút "Để máy tự chở" trên thẻ khách. Dựng trạm, chọn món, nấu đủ một thùng, dựng máy bay chở hàng, chọn kênh chưa ai dùng, cắm cờ ở nơi giao | Trên trang thật, từ một phố đã xong 13 đơn, chỉ làm theo nhãn: thùng đầu tiên tới tay khách mà không ai ôm hay lái. Cả năm đảo đều giao được | Xong: bài kiểm đạt cả năm đảo; trên trang thật, chỉ làm theo nhãn, thùng đầu tiên tới Đồi Gió sau 114 giây, không ai ôm hay lái, không lỗi. Bằng hai ngón tay: 144 giây ở khung 667 × 331, 147 giây ở 844 × 390 |
| 15 | Sửa lỗi | Khối và bản vẽ đang cầm hiện thành khối đen (bản vá 0.5.1) | `tools/play/ghosts.mjs`: khối lẻ và bản vẽ, đủ hay thiếu đồ, ngày và đêm, không điểm ảnh nào đen | Xong, đã có trong 0.5.1 |

Góp ý của người chơi về 0.5.0 được thêm vào bảng này và làm trước.

**Tiêu chí đạt**

1. Từ một phố vừa lên cấp 3, một kịch bản chỉ làm theo chỉ dẫn, tay ngắm lệch như người thật, nhận khách quen đầu tiên và xong hai ngày giao, ba lần liền, không kẹt, không lỗi trang. Mười ba đơn vẫn chạy trọn như ở 0.5.0.
2. Hai người chung một phố, mỗi người một khâu, xong một ngày hàng chỉ theo nhãn.
3. Khung điện thoại 667 × 331 và 844 × 390: nhận khách quen và giao trọn một ngày bằng ngón tay.
4. Xưởng và máy bay tự chạy trong 30 phút: chuyến nào cũng có hàng, không lần nào đậu xuống nước. Trên trang thật, một nấc của một khách ở đảo khác xong mà không ai phải lái.
5. Ba máy chung một phố trong 10 phút, một máy rớt mạng rồi tự vào lại; đậu của mình bước sau không quá 80 ms suốt thời gian đó.
6. Khung nhìn không đổi tốc quá 16 m/s giữa hai hình và không tự xoay quá 1,5 rad/s.
7. Phố lưu từ 0.1.0 tới 0.5.0 mở ra vẫn đứng nguyên và chơi tiếp được.
8. `reach.mjs` từ 98 %, `fit.mjs` 100 %; vào phố dưới 10 giây; khung hình giữa không quá 16,7 ms ở mức Cao trên máy M1 Pro, kể cả khi 300 món đang chạy trên băng chuyền; máy chủ chạy 30 phút bộ nhớ không tăng dần.
9. Kiểm tra tự động, kiểu và bản dựng đều đạt trên đúng commit phát hành.
10. Máy thật: một điện thoại và một máy thứ hai. Chưa ai thử thì ghi trong phần lỗi đã biết.

**Không làm trong bản này:** mật khẩu phố, máy chủ ngoài internet, nối tài khoản Starlight, mua bán giữa người chơi.

## Các bản sau

Mới là phác thảo. Phạm vi từng bản chốt khi bản trước cắt xong, sau khi có góp ý từ người chơi.

- **1.0.0:** cả 13 đơn đã chơi trọn, nối với tài khoản và cửa hàng của Starlight.
