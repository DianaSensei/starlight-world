# Phố Đậu: thiết kế

Bản này mô tả đúng những gì đang có trong mã nguồn. Việc chưa làm nằm ở mục cuối.

## Ý tưởng

Bão thổi tắt hết đèn trên quần đảo. Người chơi nhận đơn giao hàng, và **tự nghĩ cách** đưa hàng tới: ôm tay, bắc cầu, ráp xe, đóng thuyền, chế máy bay, làm máy ném, hoặc gửi một cái máy tự chạy. Game chỉ chấm kết quả: hàng tới nơi, còn nguyên, còn nóng hay còn lạnh. Xong một đơn chính là sáng thêm một góc đảo.

Ba nguyên tắc:

1. **Linh kiện có logic, không có công thức máy.** Không có món "xe" hay "thuyền" để bấm chế. Xe là khung, bánh mô-tơ, pin, ghế lái và dây nối.
2. **Vật lý và hoá học thật.** Khối lượng, trọng tâm, lực nổi, lực đẩy, gió, nhiệt, độ bền mối nối. Phản ứng nào cũng có phương trình.
3. **Sai không bị phạt nặng.** Gãy thì nhặt lại nguyên liệu, trộn sai không mất nguyên liệu, hàng vỡ thì gọi lại.

## Vòng chơi

Nhận đơn → nghĩ cách → xây, thử, gãy, sửa → giao → nhận Xu, phố lên cấp, mở linh kiện mới → đơn khó hơn.

| Cấp | Đơn chính | Bài toán |
| --- | --- | --- |
| 1 | Chuyến đầu tay, Bắc lại cây cầu, Tám thùng một chuyến | Ôm hàng, kết cấu chịu lực, xe đầu tiên |
| 2 | Phở phải còn nóng, Chuông báo bão, Đèn đường tự biết giờ, Hàng ra Làng Chài | Giữ nhiệt và leo dốc, đưa đồ nặng lên cao, mạch cảm biến, lực nổi |
| 3 | Thùng sắt bảy chục ký, Kem cho Đảo Lửa, Điện cho Đồi Gió | Cẩu kẹp, giữ lạnh, điện gió |
| 4 | Trứng lên trời, Chuyến xe không người | Bay, tự động hoá |
| 5 | Thắp Đèn Lớn | Tải 135 kg lên độ cao 46 m |

**Đơn đầu tay** dạy cách đi lại, không chỉ ôm và đặt. Thùng thứ nhất ở kho, thùng thứ hai nằm trên chòi gác cao 5 m bên bờ kênh (`lookout.ts`): leo thang lên, thấy cả đảo, ôm thùng nhảy ra rồi giữ Space là bay về tới vòng giao hàng. Chòi dựng hoàn toàn bằng linh kiện trong game nên tháo, sửa, học theo được. Chỉ phố mới lập mới có chòi. Phố đã lưu từ trước mà chưa xong đơn này thì thùng thứ hai nằm dưới đất ngay chỗ đó.

**Chuông báo bão** quay lại đúng cái chòi đó (`belltower.ts`). Bão giật rơi quả chuông 60 kg xuống bãi cỏ dưới chân chòi, việc là đưa nó lên sàn cao 5 m. Ba cách đều có test chạy thật: hai đậu khiêng lên cầu thang rộng 1 m, tời gắn trên sàn, hoặc bản vẽ **Cột tời** dựng dưới cỏ. Nhận đơn thì bác Mộc dựng lại những khối chòi đã mất và thay khung sắt, để kéo chuông lên mà chòi không sập. Giao xong chuông được treo dưới mái, và từ đó mỗi lần gió bão nổi lên thì nó tự kêu, cả phố nhận tin.

**Cảnh kết** (`play/finale.ts`): Đèn Lớn sáng thì máy quay lượn một vòng quanh đèn rồi lùi lên cao nhìn ra cả quần đảo sáng đèn dưới pháo hoa, 13 giây, bấm phím bất kỳ là bỏ qua. Ai đang ở xa hơn 60 m thì không bị cướp máy quay, vì có thể họ đang lái.

Sau đơn cuối phố vẫn mở: việc vặt không hết, chế độ sáng tạo, bản vẽ chia sẻ.

## Đi lại: lăn, bay, đốm lửa

Đi lại phải vui trước đã, rồi mới tới chở hàng.

- **Lăn** (giữ C): đậu cuộn tròn, bật tới 9 m/s rồi chạy theo quán tính. Xuống dốc thì nhanh dần, tối đa 23 m/s; mặt trơn gần như không giảm tốc; chân chỉ để lái. Lăn nhanh trúng bạn thì bạn văng đi, tính vào kỷ lục ném đậu.
- **Đèn lồng bay** (giữ Space khi đang rơi): rơi chậm 1,9 m/s và trôi theo không khí. Chở càng nặng rơi càng nhanh, theo căn bậc hai của khối lượng. Bên dưới trống hơn 2,6 m thì đèn mở ngay khi bấm; thấp hơn thì đợi 0,3 giây, để nhảy tại chỗ vẫn là nhảy.
- **Không khí thật**: gió đẩy đèn; gió gặp sườn đồi bị hắt lên; máy sưởi, máy phát và miệng núi lửa tạo cột khí nóng; quạt và tên lửa thổi ngược với hướng đẩy, nên quạt gắn úp xuống thành thang máy gió. Luật nằm ở `packages/sim/src/air.ts`.
- **Đẩy quả tròn**: sườn dưa hấu hay quả tuyết là thứ để đẩy, không phải bậc thềm. Trước đây mặt bóng đang quay hất đậu lên cao mấy mét.
- **Bơi và trèo**: bơi về phía cầu cảng, sàn thuyền hay bè cao không quá 1,2 m trên mặt nước (cả bè chở nặng, sàn ngang mặt nước) là đậu tự nhấc mình lên. Vách đá thì không trèo được. Giữ phím đi chậm thì vẫn bơi luồn bên dưới.
- **Nhảy lên mép** (`players.ts`, test `edges.test.ts`): nhảy cao đúng 1 m, còn thiếu dưới 40 cm mà vẫn giữ hướng tới thì tay tự kéo lên, nên khối 1 m lần nào cũng lên được, khối 1,5 m thì không. Áp sát tường mà nhảy vẫn đủ cao, đứng đẩy vào tường khối thì chân vẫn yên trên đất. Mép có lan can thì thôi, và không ai trèo lên đầu bạn đang bơi.
- **Đi trên cầu hẹp** (`surefoot` trong `sidestep.ts`): trên thứ do người xây, bước lệch tới chừng 20° mà sắp hụt chân thì chân tự nắn theo mép, nên cầu rộng một khối vẫn chạy qua được. Quay hẳn ra phía mép thì vẫn bước xuống như thường. Đất đá tự nhiên thì không nắn gì cả, nhìn đâu đi đó.
- **Bãi lên bờ**: chín bãi cát nhỏ cắt vào bờ đá quanh các đảo (`COVES`) và hai lối dốc ở mỗi bờ kênh (`SLIPS`), rộng đủ ba đậu đi ngang hoặc một xe thồ. Trước đây hơn nửa bờ biển là vách, rơi xuống là kẹt. Giờ không chỗ nào quanh đảo cách lối lên quá 78 m. Người đang bơi thì không thấy bãi nằm đâu, nên sau 1,4 giây dưới nước hiện nhãn "Lên bờ" chỉ tới chỗ gần nhất tính theo đường bơi (`ashore.ts` tính một lần từ địa hình lúc tải game). Lên được bốn lần rồi thì nhãn thôi hiện. `ashore.test.ts` thả một trăm đậu quanh mọi bờ và bắt cả trăm phải lên được.
- **Bến thuyền**: ba bến (Chợ Đêm, Làng Chài, Đảo Lửa) có cầu cảng gỗ cao 1 m (`t_dock`), nước sâu ngay cạnh mép. Đứng trên cầu ráp thuyền thẳng xuống nước rồi chuyền hàng qua.
- **Đốm lửa**: 70 đốm rải khắp quần đảo, trên mái nhà, giữa biển, dọc đường lăn, trên cột khí núi lửa, trên Đảo Mây, 10 đốm dưới đáy biển. Mỗi đốm 5 Xu. Cứ 10 đốm thì đèn lồng cả phố lên một cấp: rơi chậm hơn 7%, bay nhanh hơn 4,5%, thưởng 80 Xu.

## Lặn biển

Biển trước đây chỉ là chỗ rơi xuống. Giờ dưới đó là một vùng để đi chơi. Luật ở `packages/sim/src/dive.ts`, hình ở `view/reef.ts`, mô hình ở `tools/art/reef.py`.

- **Bơi theo hướng nhìn**: đang bơi thì giữ C là lặn, nhìn đâu bơi tới đó, giữ Space là ngoi. Nhìn chếch lên xuống dưới 11° vẫn tính là đi ngang, để không phải canh góc. Nước giữ quán tính nên thả phím vẫn trôi thêm một đoạn.
- **Hơi thở**: 25 giây. Bơi nhanh tốn gấp 1,6 lần, nước có ga giảm còn một nửa. Hết hơi không chết: đậu buông đồ và tự vọt lên mặt nước.
- **Cột bọt khí**: 9 chỗ có bọt dâng từ đáy, chui vào là thở được. Nhờ vậy lượt lặn thành đường đi từ cột này sang cột kia.
- **Trai khổng lồ**: 12 con, há rồi khép theo nhịp 11 giây. Há miệng thì bơi sát vào lấy ngọc: 25 Xu, và cả phố nín thở thêm được 3 giây. Đủ 12 viên thì được thưởng 200 Xu, lặn được 61 giây.
- **Mang đồ theo**: ôm được gì thì lặn cùng được, càng nặng bơi càng chậm. Buông ra thì món kín nổi lên, món hở chìm xuống đáy, có lực cản và khối nước kèm theo nên không món nào bắn vọt khỏi mặt biển. Sao rơi xuống biển giờ lặn xuống nhặt được. Vịt chịu lặn, gà và heo thì tự thoát ra.
- **Chia nhau hơi thở**: hai đậu sát nhau dưới 1,4 m thì ai còn nhiều hơi sẽ san cho người gần hết. Đi hai người lặn được xa và sâu hơn hẳn đi một.
- **Rạn san hô**: ba nơi (Rạn San Hô giữa Chợ Đêm và Làng Chài, Rừng Rong, Suối Bọt gần Đảo Lửa) có san hô, rong, đàn cá tản ra khi có người bơi tới, cá hề, rùa, sứa; ban đêm có cá chép lồng đèn. Tất cả tính theo đồng hồ của phố nên ai cũng thấy giống nhau mà không tốn đường truyền.
- **Thang Sứa** (Suối Bọt, `jelly.ts`): sứa nào chạm vào cũng hất đậu lên. Tám con to đứng thành cầu thang xoắn từ sát đáy tới mặt nước, con này ném sang con kế, con cuối ném khỏi mặt nước 4 m. Mỗi nhịp nửa giây; bấm Space một cái ở mỗi con thì cao dần tới 8 m, trễ tới 0,28 giây vẫn tính để chơi qua mạng chậm không thiệt. Hai bạn leo sát nhau thì cả hai lên tới gần 14 m. Trên không có ba **đèn trời** treo chuông: đèn 3,4 m ai cũng chạm được, đèn 7,4 m phải bấm đúng nhịp, đèn 11 m chỉ hai bạn cùng leo mới tới. Độ cao tốt nhất ghi vào sổ vàng của phố. Vị trí sứa suy ra từ đồng hồ nên không phải gửi hay lưu gì. Bị bạn chen lệch thì nước tự đưa về con kế tiếp.
- **Cụ Rùa**: cụ rùa già bơi một vòng 160 giây ở vùng biển phía đông, theo đồng hồ của phố nên không phải gửi hay lưu gì: nghỉ 18 giây ngoài bãi Chợ Đêm, lướt trên Rạn San Hô, nghỉ ngoài Làng Chài, rồi lặn qua Rừng Rong về. Bơi sát vào là leo được lên mai. Lúc Cụ lặn thì đậu tự bám, bấm hướng nào cũng buông ra được, còn 2,5 giây hơi thì tự buông và nổi lên. Đường lặn đi qua các cột bọt khí nên đi trọn vòng vẫn đủ hơi. Cụ chỉ đẩy nhẹ thuyền bè sang bên, không làm lật hay đứt dây neo (`sim/elder.ts`). Chuông ở cổ nghe được từ 75 m, ban đêm có đèn lồng trên mai.
- **Ghe đắm** (`packages/sim/src/wreck.ts`, `view/wreck.ts`, `tools/art/wreck.py`): chiếc ghe chở đèn nằm nghiêng ở độ sâu 12 m giữa Bến Xưởng và Đồi Gió, cột buồm nhô khỏi mặt nước nên đứng trên bờ cũng thấy. Chui vào khoang qua lỗ thủng bên hông hay cửa hầm phía trên. Trong ghe có cái chuông, bơi sát vào là kêu, và có cột bọt khí ngay cạnh để thở.
- **Hòm chìm**: hòm đầu nằm trong khoang ghe, sau đó mỗi ngày trong phố có một hòm mới, luân phiên 10 chỗ dưới đáy. Không có mũi tên chỉ đường: ban ngày hải âu lượn vòng phía trên, ban đêm mặt nước chỗ đó lấp lánh, tới gần thì thấy bọt sủi. Mở được khi hòm nằm yên trên chỗ khô; đang kéo dở thì hòm nằm lại đúng chỗ đó tới lần chơi sau. Trong hòm có 60 tới 200 Xu và vật liệu hiếm.
- **Mét cuối mới khó**: dưới nước hòm chỉ còn nặng 20 kg, một đậu ôm được. Lên khỏi mặt nước là đủ 45 kg nên tuột tay. Một mình thì tìm bãi cát rồi kéo lê lên, ăn cơm nắm thì ôm thẳng lên bờ, hai đậu thì khiêng.

## Dây thừng

Một món đồ, nhiều việc: buộc, kéo, dắt, treo, đu, trượt, thả diều. Vật lý ở `packages/sim/src/rope.ts`, buộc và gỡ ở `roping.ts`, chỗ dây vắt qua mép ở `edge.ts`, chân bám đất ở `brace.ts`; hình ở `view/ropes.ts`, phím ở `play/rope.ts`.

- **Buộc vào gì cũng được**: linh kiện, món hàng, con vật, cây, tường, cọc đóng xuống đất, một người bạn hay chính mình. U, bấm chuột trái vào chỗ thứ nhất, đi tới chỗ thứ hai rồi bấm lần nữa. Dây dài nhất 40 m, bện bằng 3 tre, gỡ ra lấy lại đủ.
- **Dây thật**: chỉ kéo chứ không đẩy, giãn ra một chút khi nặng, quá chừng 610 kg thì đứt. Nhờ độ giãn đó dây dài chịu giật giỏi hơn dây ngắn. Cân và dầm cảm thấy món đang treo dưới chúng. Xe đỗ chỉ nhả phanh khi có người hay có xe khác kéo.
- **Sức tay có hạn**: một đậu kéo được chừng 30 kg (48 kg khi ăn cơm nắm), món nhẹ kéo nhanh hơn món nặng. Bị giật quá 90 kg thì dây tuột qua tay một đoạn, giật mãi mới vuột hẳn. **Nhiều bạn nắm chung một đầu thì sức cộng lại**, đứng đâu cũng được.
- **Vắt qua mép**: dây nằm theo mặt đất và mép tường. Món hàng lên tới mép thì được nhấc qua chứ không kẹt bên dưới, và bạn đang bám dây cũng vậy.
- **Ném đầu dây** (G): tới bạn trong vòng 10,5 m, ngắm gần đúng là được, có thành kênh che ở giữa cũng không sao.
- **Đu, leo, trượt**: dây buộc trên cao thì WASD lấy đà, Space leo lên, C tụt xuống, E nhảy ra; leo tới mép cứ giữ W là bước lên bờ. Dây căng giữa hai chỗ chắc thì nhảy lên mà trượt, tay tự hãm trước nút buộc. Lấy đà lâu mấy cũng không đu qua đầu.
- **Vớt hòm chìm ở bờ dựng đứng**: một bạn lặn xuống buộc rồi ném đầu dây lên, một bạn kéo hòm tới mặt nước, bạn kia leo dây lên, cả hai kéo qua thành kênh. Kịch bản này chạy bằng phím thật trong `rope.test.ts` và trên trình duyệt.
- **Đường truyền và lưu**: chỉ gửi khi có gì đổi (ai nắm, dài bao nhiêu, sức căng theo nấc 5 kg), còn hình sợi dây mỗi máy tự tính. Lưu phố thì còn lại những dây buộc giữa máy móc và chỗ chắc.

### Ròng rọc và tời

Luật ở `packages/sim/src/tackle.ts`, luồn dây ở `roping.ts`, bánh xe và trống quay ở `view/gear.ts`. Không có công thức "nhẹ đi mấy lần" nào trong mã: mọi thứ dưới đây tự ra từ việc sợi dây chạy trơn qua bánh xe mà tổng chiều dài không đổi.

- **Luồn dây**: đang cầm đầu dây thì bấm chuột trái vào ròng rọc, một sợi chạy qua được 8 cái. Ròng rọc treo trên cao đổi hướng kéo: kéo xuống thì hàng đi lên, và dùng được cả sức nặng của mình.
- **Nhẹ một nửa**: gắn ròng rọc lên chính món hàng, một đầu dây buộc chỗ chắc ở trên. Hai nhánh dây cùng đỡ nên chỉ kéo nửa sức, đổi lại phải thu gấp đôi dây.
- **Đối trọng**: hàng nặng hơn mình ở đầu kia mà mình nhảy lên thì được kéo lên theo. Bám đất thì chân ghì được chừng 42 kg.
- **Cáp treo**: dây căng giữa hai chỗ chắc chạy qua ròng rọc dưới sàn thì cả cái sàn trượt dọc theo dây.
- **Tời** 800 W, kéo tối đa 1.500 N, tức treo thẳng được chừng 150 kg. Vướng hay quá nặng thì côn trượt chứ tời không giật đứt dây, cũng không kéo sập cột. Nối dây tín hiệu với ghế lái thì Space cuốn, C nhả; công tắc, hẹn giờ hay mắt thần cũng điều khiển được. Không có tín hiệu hoặc hết điện thì phanh giữ nguyên, hàng không rơi.
- **Không giật**: dây bắt đầu và ngừng chạy từ từ ở mọi chỗ (tay kéo, tay nhả, tời), hàng lên tới sát ròng rọc thì dừng chứ không đập vào.
- **Móc cẩu**: đầu dây thả lỏng của tời hay ròng rọc có móc. E cầm móc, chuột trái móc vào hàng, chuột phải tháo ra. Tháo thì chỉ rời đúng đầu đó, dây vẫn nằm trên cẩu; bấm hai lần cũng không mất dây. Móc nặng nên dây chùng tự chạy qua ròng rọc xuống phía móc, và tời ngừng nhả khi dây đã chùng 0,8 m, tức hàng đã đứng vững hoặc móc đã chạm đất.
- **Dây nằm trong bản vẽ**: lưu một máy thì dây buộc trên máy đó vào bản vẽ luôn (hai đầu, các ròng rọc, độ dài). Mã chia sẻ, bốn hướng xoay, ảnh bản vẽ và giá (3 tre mỗi dây) đều có dây; hoàn tác hay tháo máy thì trả dây lại. Đầu dây buộc sang máy khác thì trong bản vẽ thành đầu thả lỏng. Mã cũ không có dây vẫn đọc được.
- **Cần cẩu tời** là bản vẽ có sẵn: nhấc 70 kg lên hơn 7 m rồi quay một vòng, cột sắt chịu dư sức (`derrick.test.ts`). Một đậu làm được cả việc, hai đậu thì một người lái một người móc hàng.
- **Cột tời** nhỏ hơn: cột sắt 7,5 m, tay cần thò ra 1 m, công tắc ở chân cột. Dựng sát mép nhà hay mép vách là kéo đồ lên được, vừa đúng đơn Chuông báo bão.
- **Người lái cẩu nhìn thấy móc**: ống kính nghiêng về phía móc, vòng chấm sáng báo chỗ sẽ hạ xuống (đổi màu khi trúng vòng giao, thùng xe hoặc món hàng), bảng lái ghi số ký trên dây và độ cao còn lại (`pilot.ts`, `ui/gauge.ts`). Tời quá sức thì bảng lái nhắc gắn thêm ròng rọc.

## Câu cá

Bấm I là có cần. Luật ở `packages/sim/src/angling.ts` (quăng, cắn, giằng co), `swim.ts` (cá bơi), `fish.ts` (loài nào ở đâu, lúc nào), `catch.ts` (cân, làm cá, sổ cá), `haul.ts` (móc lên bờ); phím ở `play/rod.ts` và `play/catch.ts`, hình ở `view/angling.ts`, mô hình ở `tools/art/{fishes,tackle,catches}.py`.

- **Không có thanh may rủi**: dây câu là một sợi dây thừng như mọi sợi khác, chỉ mảnh hơn. Cá kéo bằng sức đuôi thật của nó, cần cong và guồng kêu đúng theo lực đó. Quá 60 N, tức treo chừng 6 kg, trong hơn một giây là đứt. Guồng tự nhả ở 42 N, trừ lúc đang quấn: vì vậy nó lao đi thì buông tay, nó nghỉ thì quấn.
- **Quăng**: giữ chuột lấy đà, trên mặt nước có vòng báo chỗ phao rơi. Mồi lấy trong túi (cơm, trứng, cá, mực, ớt, đốm lửa) hoặc để lưỡi trần. Quăng trúng thùng hàng, trúng bạn hay trúng máy thì lưỡi câu móc vào đó và kéo được thật.
- **Cắn câu**: rỉa thử thì phao nhấp nháy, nuốt thì phao chìm hẳn. Giật sớm hai lần là nó bỏ đi. Giật trễ 0,6 giây vẫn tính, để chơi qua mạng chậm không thiệt.
- **Mười một loài và một chiếc dép lẻ**: mỗi loài có chỗ ở, giờ ăn, mùa và món mồi riêng, tính ra từ đồng hồ và thời tiết của phố nên không phải gửi hay lưu gì. Đèn sáng sát mặt nước ban đêm gọi mực tới. Cá đuối điện giật tê tay và sạc luôn pin đặt cạnh nó, cá nóc phồng lên thành quả bóng gai, mực phun đen mặt người ôm nó ra khỏi vùng sáng, cá chuồn bay trên sóng, cá lồng đèn tự soi đường. Mỗi lúc có bảy đàn cá đi quanh vịnh, thả câu vào giữa đàn là cắn ngay.
- **Con to thì cần cách, không cần may**: con cá ngừ 60 kg kéo hơn 200 N. Để nó chạy cho mệt, rủ bạn quăng dây thứ hai rơi trong vòng 4,5 m quanh nó (cá từ 6 kg trở lên), đứng trên thuyền cho nó kéo cả thuyền đi, hay buộc dây vào thứ gì chắc. Mỏi tay thì đưa cần cho bạn (G) ngay giữa lúc giằng co: bạn nhận cả cần lẫn cá, còn mình rảnh tay đi lấy sào móc.
- **Để cần đó mà đi**: buộc dây vào linh kiện nào cũng được, cần tự đứng trên cái chạc gỗ. Cá tự mắc câu chừng một nửa số lần, buộc vào chuông thì chuông reo gọi mình về.
- **Móc cá lên** (`view/gaff.ts`): con đã kiệt sức mà nặng quá sức dây thì bấm E. Sào móc dài 3,6 m nhấc nó thẳng lên dọc thành kênh rồi mới đưa vào qua mép, chân mình vẫn đứng yên trên bờ. Một đậu móc được 35 kg, hai đậu 70 kg; bạn đứng gần rảnh tay thì không cần ngắm trúng con cá. Lên bờ rồi thì khiêng chung thẳng ra cân.
- **Cân cá** ở hai bến đông người và trên lối lên bờ phía nam đảo nhà: trả theo ký và theo độ tươi. Trời 28 °C thì sau 15 phút là ươn hẳn, mát hơn 10 độ thì giữ được lâu gấp đôi, nên thùng giữ nhiệt và xe đông lạnh có thêm việc. Bán nhiều một loài trong ngày thì giá xuống dần. Con nào nặng nhất thì sổ cá ghi tên người bắt.
- **Làm cá** ở bếp hay ở bàn: nửa ký ra một miếng, dùng để nấu hoặc làm mồi cho con lớn hơn.
- **Cá bơi trong shader** (`gfx/swim.ts`): một sóng uốn chạy từ mũi xuống đuôi, từng lát thân luôn vuông góc với đường sống lưng nên chỗ uốn không bị bẹp; nằm trên bờ thì gập người như cánh cung mà quẫy. Độ mạnh và nhịp nằm gọn trong một con số của mỗi con, nên cả đàn chỉ là một lần vẽ. Mực bóp thân để phụt đi, vây lượn sóng, râu trôi phía sau.
- **Nước bắn** (`fx.splash`, `fx.drop`, `fx.stir` trong `view/fx.ts`): vật rơi xuống nước dựng một vành nước mỏng, mép vành đứt thành giọt, giọt rơi lại xuống mặt nước thành vòng sóng. To nhỏ theo khối lượng và tốc độ thật, dùng chung cho đậu nhảy xuống biển, chân vịt thuyền, rồng và cá quẫy.

## Sổ khám phá

Tab "Khám phá" trong Sổ đơn (J). Luật ở `packages/sim/src/journal.ts` và `sights.ts`, trang ở `ui/journal.ts`, hình ở `tools/art/finds.py`.

- **110 điều để tìm ra**, chia năm trang: Biển, Trời, Đất, Thú vật, Ảnh. Chưa ai tìm ra thì chỉ thấy bóng và một câu gợi ý; câu đó tả một tình huống chứ không chỉ cách làm. Tìm ra rồi thì đọc lại được phần giải thích bất cứ lúc nào, vì tấm thẻ hiện lúc phát hiện chỉ ở trên màn hình vài giây.
- **Việc ngoài trời không cần đơn hàng**: lên Đảo Mây, cưỡi cột khí nóng, lượn hơn 120 m, lăn hơn 65 km/giờ, ngắm cầu vồng (phải đứng quay lưng về mặt trời), ném bạn hơn 8 m, bay bằng ghế lái, ra khơi.
- **Đếm chung**: đốm lửa, ngọc trai, huy chương vàng, công thức, mũ, bạn thân; bên dưới là 14 người trong phố với số tim của từng người.
- Thêm một phát hiện: ghi một dòng vào `FINDS`, vẽ một hình `j_…`, rồi gọi `g.discover('tên')` ở chỗ luật xảy ra. Test `journal.test.ts` báo khi thiếu một trong ba thứ.

## Bản đồ

Bấm M (trên điện thoại chạm nút Bản đồ). Khung ở `ui/chart.ts`, luật về dấu và chữ ở `ui/marks.ts`, có test riêng.

- **Nền là ảnh chụp chính quần đảo trong game từ trên cao**, một tấm ban ngày, một tấm ban đêm, hoà vào nhau theo giờ trong phố. `node tools/play/chart.mjs` chụp lại cả hai; chạy lại mỗi khi đất hay nhà cửa thay đổi.
- **Mọi thứ người chơi xây** được vẽ đè lên ảnh theo đúng màu sơn, nên cây cầu mới hay cả con đường tự dựng đều thấy trên bản đồ.
- **Dấu**: mình (mũi tên xoay theo hướng nhìn), bạn bè, người có việc nhờ, nơi lấy và giao hàng, xe thuyền máy bay, đường đua, rạn san hô. Chưa lặn lần nào thì rạn chỉ là "Vùng nước lạ". Chỗ nào chật thì chữ kém quan trọng nhường chỗ, không bao giờ chồng lên nhau.
- **Cắm cờ** ở một nơi, một chiếc xe hay một điểm bất kỳ: trên đường đi có biển chỉ về đó, cắm vào thuyền trôi thì cờ trôi theo. Tới nơi thì cờ tự nhổ. "Chỉ cho bạn" làm cả nhóm thấy chỗ đó trong vài giây.

## Hai hòn nhỏ

Đất ở `ISLETS` trong `packages/sim/src/terrain.ts`, mô hình ở `tools/art/islets.py`. Ngoài đó không có điện lưới (`onGrid`): trạm sạc không ra điện, pin cũng không tự đầy.

- **Hòn Hải Đăng** (phía bắc Bến Xưởng). Ngọn đèn cần 200 W, lấy từ máy phát và bình trữ điện đứng trong vòng 9 m quanh chân tháp (`lighthouse.ts`). Đủ 92 % là sáng. Tuabin lúc có lúc không, pin mặt trời chỉ có ban ngày, nên muốn sáng cả đêm phải có chỗ trữ. Sáng từ 90 % đêm trở lên thì phố nhận 30 Xu. Cầu thang đá xoắn một vòng lên ban công. Chùm sáng quay một vòng 26 giây, sáng dần rồi tắt dần chứ không nháy, và mờ hẳn khi chiếu thẳng vào mắt (`gfx/beam.ts`).
- **Cồn Rùa** (phía nam con kênh). Sau 19 giờ 24, hễ có người tới gần thì tám rùa con chui lên và bò về chỗ sáng nhất (`turtles.ts`). Đèn phố nặng bằng một ngọn đèn cách 24 m, nên để mặc thì cả đàn mắc ở hàng cọc phía phố, và một ngọn đèn ở mép nước phía nam vẫn gọi được cả đàn từ đó quay lại. Đèn trên thuyền, đèn tự dựng, sao rơi, cá lồng đèn, diều đèn và lồng đèn cầm tay đều kéo được chúng; độ sáng giảm theo bình phương khoảng cách. Bế từng con ra nước cũng được. Mỗi con ra tới biển được 6 Xu, trả khi đủ tám con hoặc lúc trời sáng.

## Máy ảnh

Bấm O (trên điện thoại chạm hình máy ảnh) để đưa máy lên ngắm. Ống kính ở `play/lens.ts`, cách nhận ra vật trong khung ở `play/subjects.ts`, luật ở `packages/sim/src/snaps.ts`, album ở `play/album.ts` và `ui/album.ts`.

- **Ngắm**: khung 3:2, lăn chuột phóng từ 0,8 tới 7 lần, càng phóng gần thì chuột càng chậm lại. R quay máy về phía mình để tự chụp, lúc đó lăn chuột là đưa tay ra xa hay gần. Vẫn đi, nhảy, bơi, bay, lái được khi đang ngắm, vì cảnh đẹp thường ở những chỗ đó.
- **Ai cũng nhìn vào máy**: đậu đứng yên trong vòng 9 m quay mặt về ống kính trên màn hình người chụp. Bạn bè thấy người chụp giơ máy lên và thấy ánh đèn nháy.
- **Săn cảnh**: 13 phát hiện ở trang Ảnh của Sổ khám phá. Khung ngắm đổi vàng khi trong hình có thứ phố chưa từng chụp, nhưng không nói đó là gì; chụp rồi thì hiện tên. Vật phải nằm trong khung, đủ to và không bị che. Trang web tự xét điều này vì phần lớn thú hoang chỉ có ở phía máy khách, còn luật chỉ từ chối điều không thể có, như chụp trăng giữa trưa.
- **Album** là một tab trong Sổ đơn. Ảnh nằm trong trình duyệt (IndexedDB), không gửi đi đâu, giữ 80 tấm, lưu về máy được.
- **Tường ảnh** ở phía nam Chợ Đêm: 12 khung, mỗi khung là một cảnh nhỏ dựng bằng model của game chứ không phải ảnh thật, nên không phải gửi ảnh của ai cho ai. Cả phố chụp được cảnh nào thì khung đó hiện ra, nhãn ghi tên người chụp đầu tiên. Khung trống thì nhãn cho gợi ý. Bấm E mở trang Ảnh. Đủ 12 khung thì nhận được Mũ nồi. Vẽ ở `view/wall.ts`, model ở `tools/art/wall.py`.

## Đua vòng, sao rơi, mũ

Ba thứ để lúc nào quần đảo cũng có việc chơi ngoài chở hàng.

- **Đua vòng**: 5 đường (`packages/sim/src/races.ts`). Qua vòng đầu là bắt đầu tính giờ, qua đủ các vòng theo thứ tự là về đích, đi bằng gì cũng được. Đang chở hàng của đơn thì đi qua cổng không bật giờ. Mỗi huy chương trả thưởng một lần: đồng 40, bạc 60, vàng 100 Xu. Kỷ lục là của cả phố, có ghi tên người lập.

| Đường | Cách đi hợp nhất | Vàng, bạc, đồng (giây) |
| --- | --- | --- |
| Lăn Đồi Gió | Lăn | 5; 7,5; 14 |
| Bay Đảo Lửa | Đèn lồng bay | 9,5; 12; 20 |
| Vòng quanh Làng Chài | Thuyền tự đóng | 38; 50; 75 |
| Dốc tuyết | Lăn | 8; 11; 18 |
| Đường lên Đảo Mây | Cột khí nóng núi lửa rồi thả đèn lồng | 44; 50; 65 |

- **Sao rơi**: mỗi đêm một ngôi, trong khoảng 20 tới 22 giờ 36, rớt xuống một đảo bất kỳ, nặng 22 kg, nóng 900 °C. Mang về gốc đa Chợ Đêm trước 6 giờ sáng được 120 Xu, còn trên 300 °C thêm 80 Xu. Ôm vật trên 120 °C thì nóng dần rồi phải buông; trà đá chịu được. Rơi xuống biển thì nguội nhanh. Tắt game rồi mở lại trong đêm đó, sao vẫn ở chỗ cũ và nóng như cũ. Gốc đa ở bên kia kênh, nên sao chỉ rơi khi đã bắc được cầu, và không rơi ngay lúc phố vừa xong một đơn.
- **Mũ**: 18 chiếc, mua bằng Xu hoặc nhận khi xong thử thách (đốm lửa, huy chương vàng, sao). Chỉ để đẹp, cả phố dùng chung. Đậu mới tới được phát một chiếc miễn phí mà chưa ai trong phố đội, để nhìn sau lưng vẫn nhận ra nhau.
- **Pháo hoa Chợ Đêm**: 20 giờ tới 20 giờ 45 mỗi tối, chỉ để ngắm.

## Đề hôm nay

Mỗi ngày ba đề ráp máy, đổi lúc nửa đêm giờ Việt Nam, phố nào cũng nhận đúng ba đề đó nên khoe và so được với nhau (`packages/sim/src/daily.ts`). Mở từ Sổ đơn, sau khi đã bắc cầu.

| Luật | Ý nghĩa |
| --- | --- |
| Một chuyến | Mọi món phải nằm trong vòng cùng một lúc |
| Cấm bánh xe | Máy có bánh chạm vào hàng là hàng quay về kho |
| Cấm ôm | Không ai được ôm hàng |
| Từ trên trời | Hàng phải rơi tự do từ 6 m trở lên xuống vòng |
| Máy tí hon | Máy chạm vào hàng không quá 14 linh kiện |
| Không người | Lúc hàng tới nơi, không đậu nào đứng trong vòng 25 m |
| Không điện | Máy chạy điện hay tên lửa chạm vào hàng là hàng quay về kho. Buồm, mái chèo, bóng heli, dốc trượt thì được |

- **Chỉ tính giờ chở.** Đồng hồ chạy từ lúc món đầu tiên rời kho, nên ráp và thử máy bao lâu cũng được. Tới nơi là có đồng, nhanh thì bạc, vàng. Mốc giờ đặt theo lời giải đã chạy thử trong máy tính.
- Làm lại bao nhiêu lần cũng được; huy chương cao hơn chỉ trả phần thưởng còn thiếu.
- Nút **Chép khoe** chép một câu có ngày, luật, thời gian để gửi bạn ở phố khác.

## Vật nuôi

Gà, vịt, heo là hàng hoá có ý muốn riêng (`critters.ts`): ôm, ném, kẹp, nhốt thùng, chở xe, thả trôi được như mọi món hàng, nhưng chúng tự đi.

- Cho ăn (G khi ngắm vào, hoặc mời bằng món trong túi) thì con vật theo bạn 150 giây, tự nhảy lên xe. Đi tới đâu thì nơi đó thành nhà mới của nó, và được lưu lại.
- Còi, tiếng nổ, xe chạy nhanh và đậu đang lăn làm chúng bỏ chạy, nên có thể lùa đàn bằng còi.
- Ôm gà hoặc vịt mà nhảy thì rơi chậm. Gà ăn no thì đẻ trứng; trứng, cơm và dầu dừa nấu trên 140 °C thành cơm chiên trứng.
- **Quen chuông** (`pavlov.ts`): rung chuông rồi cho ăn trong vòng 14 giây, ba lần như vậy là con vật nhớ nốt đó. Từ đó chuông cùng nốt kêu thì nó chạy tới, dù chuông kêu vì tay, dây điện, bàn cân hay gió. Mỗi con nhớ riêng, nên dạy gà nốt Mi, heo nốt Đô được; ngắm vào là thấy nó quen chuông nào. Gọi suông năm lần thì nó thôi tin, cho ăn một lần là nhớ lại; gió rung thì không tính.
- Heo đã ăn đánh hơi được hũ Xu chôn trong vòng 26 m. Mỗi ngày có ba hũ: một gần xưởng, một gần chợ, một ở đâu đó.
- Món lạ có tác dụng lạ: ớt và mì cay làm chúng phóng như tên, nước có ga làm nhảy tưng tưng, đậu hầm làm bay lên.
- Vịt bôi xà phòng thì lông thấm nước và chìm tới cổ.
- Hàng rơi xuống biển chịu lực đẩy thật: gỗ, dưa, thùng kín nổi; thùng sắt, lõi đèn, sao rơi chìm.

## Linh kiện

61 món, chia sáu nhóm:

- **Khung**: móng đá, khung tre, khối gỗ, khung sắt, gạch, kính, dốc gỗ, phao, khối băng.
- **Chuyển động**: bánh xe, bánh mô-tơ, bản lề, mâm xoay, pít-tông, quạt đẩy, chân vịt, buồm, bánh lái, bóng heli, bóng hydro, tên lửa soda, băng chuyền, tay kẹp, ròng rọc, tời.
- **Năng lượng**: pin lithium, pin muối, pin mặt trời, tua-bin gió, máy phát than, trạm sạc.
- **Điện tử, tình báo**: ghế lái, lái tự động, cờ hiệu, con quay, công tắc, bàn cân, mắt thần, mắt sáng, đo độ cao, nhiệt kế, cổng VÀ, HOẶC, KHÔNG, hẹn giờ, nhịp, bộ nhớ, bộ đàm.
- **Tủ, bếp, chế biến**: thùng giữ nhiệt, bếp nấu, bếp điện, máy lạnh, lò phản ứng, đầu khoan, bàn, quầy hàng.
- **Vui chơi**: đệm nhún, đèn lồng, loa, chuông đồng, ống pháo hoa.

Lưới 0,5 m. Có móng thì công trình đứng yên và được tính độ bền từng mối nối (bấm T để soi). Không móng thì thả ra là một cái máy có vật lý thật (bấm F).

### Khối liền nhau thành một công trình

Khối đặt cạnh nhau thì ghép lại như thợ làm, không còn là dãy hộp giống nhau (`view/blocks.ts`, model trong `tools/art/blocks.py`). Chỉ là hình ảnh: luật, sức chịu và ô lưới không đổi.

- **Gỗ**: ván chạy suốt qua nhiều ô, đầu ván so le từng hàng, mỗi tấm một sắc. Nẹp chỉ nằm ở mép tự do, góc có bịt sắt. Sàn lát theo chiều dài, tường lát ngang, cột đứng thì ván đứng.
- **Gạch, đá**: mạch gạch đi vòng qua góc tường, đá móng mỗi viên một cỡ.
- **Tre**: hai khung cạnh nhau dùng chung cây tre và chung mối buộc.
- **Sắt**: thanh giằng đan chéo qua lại như cột cẩu thật.
- **Kính**: một khung ngoài, nẹp mảnh giữa các ô, nhìn xuyên được vào trong nhà.
- **Dốc**: dốc cạnh nhau chung một mặt ván, chỉ hai đầu mới có má.
- Sơn nay phủ lên gỗ, gạch, tre và sắt thật (trước đây sơn các khối này không thấy gì). Trên gỗ và gạch thì sơn ngấm nên nhạt hơn trên sắt.
- Khối vừa đặt còn đang nảy thì đứng riêng, nảy xong mới ghép vào tường. Soi lực (T) thì hiện lại từng ô, vì cần đọc theo từng khối.
- Mép tự do luôn đi theo ranh giới ô, nên lúc xây vẫn đếm được ô.

### Nhìn bộ phận là biết nó đang làm gì

Mỗi bộ phận có cơ cấu của máy thật, và phần động chạy theo đúng số liệu của luật chơi, nên đọc máy bằng mắt được trước khi phải soi tín hiệu (X). Cách từng món chuyển động nằm ở `view/works.ts`.

- **Truyền động**: bản lề gập quanh chốt cùng thứ nó mang; mâm xoay có vành 40 răng ăn khớp bánh nhỏ 9 răng; pít-tông thò cần đúng bằng quãng đẩy; mũi tên trên băng chuyền trôi đúng chiều và đúng tốc độ kéo hàng; kẹp khép ngón khi giữ hàng.
- **Đồng hồ và cảm biến**: kim đo độ cao chỉ số mét thật, vạch đỏ là mức đặt; cột thuỷ ngân lên xuống theo nhiệt độ chỗ đó; mắt thần lim dim, thấy vật thì mở to; mặt cân lún xuống khi đủ nặng.
- **Mạch**: đồng hồ cát lật lại trong lúc tín hiệu còn trên đường; con lắc của Nhịp gõ đúng chu kỳ; bộ Nhớ lật bảng 0 hoặc 1.
- Quạt, cánh ngầm, tua-bin quay lên và dừng dần chứ không bật tắt đột ngột. Vô lăng xoay theo xe. Pháo đã bắn thì còn ống rỗng, nhìn là biết phải nạp. Than trong lò, bếp và máy phát bập bùng.
- **Lửa**: miệng lò và miệng nồi nung có lửa thật, tối thì hắt sáng ra quanh. Quạt thổi đủ mạnh vào lò thì lửa vọt cao: nhìn lửa là biết lò đã nóng thêm 400 °C chưa. Lửa bếp liếm quanh đáy nồi, nồi phở bốc hơi.
- **Bóng mờ lúc đặt** cho thấy đúng mặt ngoài của món đồ, đủ cả phần động, không nhìn xuyên vào ruột máy.
- Hàng hoá là món thật: gùi đan có khăn buộc màu theo món, két sắt 70 kg, nồi phở, hộp kem, rổ trứng, quả dưa, thùng thuốc nổ, lõi sao.

### Đồ không có móng

Luật nằm ở `strain.ts`. Máy đang ráp được giữ yên giữa không trung cho dễ làm, nhưng không ai đi nhờ được chỗ giữ đó:

- Giữ tạm là như có cọc chống dài 1 m ở dưới. Chỗ nào bên dưới 1 m không có gì thì không đỡ được người hay hàng: đứng lên chừng nửa giây là cả món được thả ra.
- **Bấm F lúc đang chạy** là cho máy đứng yên, trên nước là neo thuyền. Hàng và người trên đó dừng theo chứ không văng ra trước. Nước đỡ nổi cả thuyền lẫn hàng thì thuyền nằm yên tại chỗ; chở quá nặng thì game báo và thuyền vẫn được thả ra. Người lái buông phím rồi nhấn ga lại là chạy tiếp.
- **Ván gác** (chỉ gồm khối, không bánh, phao hay khớp): nằm lên hai bờ thì đi qua được, và gãy đúng như dầm thật khi quá tải. Game báo rõ là sàn đang nằm gác hay đã rơi, và vì sao.
- Kéo sàn ra chỗ trống khi chưa có móng thì khung chuyển vàng, ghi "chưa có móng".
- Ván thả ra nằm gần thẳng thì khi giữ lại tự khớp vào lưới, nên vẫn nối móng vào được.

### Chuông đồng

Luật ở `packages/sim/src/bell.ts` và `tolls.ts`, hình ở `view/bells.ts`, tiếng ở `play/bronze.ts`. Mỗi quả chuông là một con lắc, bên trong có con lắc nhỏ hơn là cái dùi. Chuông kêu khi hai cái chạm nhau, không có lệnh "phát tiếng" nào khác.

- **Tám nốt** của thang năm âm (Đô Rê Mi Sol La, rồi lên quãng tám). Cao gấp đôi thì nhỏ bằng nửa mọi chiều, nên nhẹ đi tám lần: nốt Đô trầm 60 kg, nốt cao nhất 4 kg. Chuông to ngân lâu và nghe xa hơn.
- **Kêu bằng gì cũng được**: bấm E, dây điện, kéo dây thừng, ném trúng, gió mạnh, nổ, sét, hay giá treo bị xóc. Kéo đúng nhịp thì một tay đung đưa được cả quả 60 kg.
- **Chuông cũng là cảm biến**: mỗi tiếng phát ra tín hiệu nửa giây, nối dây là máy khác nghe được. Thêm bộ nhớ ở giữa thì ném trúng chuông là mở cửa, gió to là tự bật đèn báo.
- **Ngân theo**: quả cùng nốt trong vòng 12 m tự ngân theo, khác nốt thì không. Loa cùng nốt cũng làm chuông ngân.
- **Đàn chân** là bản vẽ có sẵn: tám bàn cân nối tám quả chuông, chạy qua là thành câu nhạc, hai bạn thì chơi được hai bè.
- **Gọi nhau**: bạn nào rung chuông bằng tay thì cả phố thấy tên và chỗ đứng của bạn ấy.
- Chuông đứng yên thì không tính gì cả. Đường truyền chỉ gửi góc nghiêng của quả đang lắc.

### Gió, buồm và luồng quạt

Luật nằm ở `sail.ts`, `air.ts` và `wind()` trong `terrain.ts`. Tất cả tính bằng số thật:

- **Gió** yếu trên đảo, mạnh dần theo độ cao, mạnh trên Đồi Gió và ngoài khơi (khoảng 6 tới 8 m/s sát mặt nước). Ban ngày gió thổi về phía Làng Chài, từ 18 giờ 30 tới 20 giờ 30 thì quay ngược lại, sáng ra lại đổi về, như gió đất, gió biển ở vùng ven bờ. Muốn đỡ công thì đi theo gió.
- **Buồm** là tấm phẳng 4,3 m²: lực đẩy bằng áp suất gió tương đối nhân với diện tích, hướng theo pháp tuyến. Cánh buồm tự xoay tới góc nằm giữa hướng gió và mũi thuyền, là góc kéo tốt nhất. Xuôi gió, ngang gió, chếch gió đều đi được; mũi chỉ thẳng vào gió thì buồm không kéo, phải đi chữ chi. Giữ W để căng, thả ra thì buồm xếp xuống như quạt.
- **Bánh lái** là lưỡi gỗ chìm dưới nước, thuyền càng nhanh bẻ càng mạnh. Thả phím ra thì nó tự giữ hướng đang đi. Thuyền đứng yên thì nó là mái chèo: chèo tới, chèo lui và quay chậm, nên không ai bị kẹt trong góc khuất gió. Lúc bẻ lái, cánh buồm nào cản thì tự nới ra, nhờ vậy mũi thuyền trở qua được hướng gió.
- **Luồng gió sau quạt và tên lửa** đẩy được đồ rời: dưa hấu lăn đi, thùng gỗ đứng yên trên nền đá nhưng trượt trên băng, thú nuôi thì bỏ chạy. Có vách chắn thì không tới. Luồng gió cũng thổi được vào buồm, nhưng không bao giờ cho nhiều hơn lực mà quạt đã đẩy, nên tự thổi vào buồm của mình thì không đi tới đâu.
- Bảng lái của thuyền buồm có hoa gió: mũi tên chỉ hướng gió so với mũi thuyền, đỏ lên khi gió ngược. Cờ đuôi nheo trên đỉnh cột cũng bay theo gió thật.

Bản vẽ **Thuyền buồm** mở ở cấp 2, cùng đơn Hàng ra Làng Chài.

### Kéo để xây

- **Bản vẽ tự tìm chỗ** (`play/planning.ts`, test cùng tên): ngắm trúng chính mình, thùng hàng, cây hay máy khác thì bản vẽ dời sang chỗ trống gần nhất trong vòng 4,5 m, ưu tiên phía trước mặt, và nói là đã dời. Không tụt xuống kênh, không leo lên mái, không thò nửa thân ra ngoài mép. Hết chỗ thì đứng yên tại điểm ngắm và báo lý do. Bóng mờ báo đỏ đúng những ô mà luật sẽ từ chối (`pick.test.ts` so từng ô quanh công trình, cây, đá, xe và hàng).
- Giữ chuột trái rồi kéo là đặt cả dãy, cả sàn hay cả bức tường, tối đa 112 khối một lần (sàn 4 × 7 m, đủ bắc qua kênh cho xe thồ) (`packages/sim/src/row.ts`, `building.ts`). R đổi giữa trải ngang và dựng đứng, chuột phải để thôi, Z gỡ cả lần kéo. Trên điện thoại giữ nút Đặt và kéo cùng ngón đó.
- Khung sáng quanh phần sắp xây: vàng là được, cam là có điều cần xem, đỏ là không đặt được. Thiếu vật liệu thì các ô không đủ hiện đỏ, bấm M mua đủ cả phần còn thiếu một lần.
- Kéo sang bờ bên kia thì hai công trình nối làm một.
- Cầm móng ngắm vào mặt sàn đang treo thì móng chui xuống dưới, chống từ dưới lên.

### Báo trước sức chịu

Sức chịu được tính trước khi đặt, bằng đúng luật làm gãy cầu (`packages/sim/src/structure.ts`):

- "Chịu thêm N kg mỗi chỗ": tính ở chỗ yếu nhất, thử khắp mặt cầu chứ không chỉ vài điểm (công trình lớn thì thử thưa hơn). Dưới 27 kg (đậu ôm một thùng) thì cảnh báo.
- "Xe thồ đầy hàng qua được": lăn thử bốn bánh, mỗi bánh 83 kg, dọc theo mặt cầu ở ba làn. Tải quá 1,00 lần sức chịu thì cầu rụng, nhưng từ 0,90 trở lên game đã báo "sát sức chịu, xóc là rụng" và chỉ chỗ chống thêm (`FIRM`): cầu ở mức 0,95 mà lái thật với tốc độ 3,6 tới 9 m/s thì 5 trong 42 chuyến làm rụng ván, chống thêm một trụ thì 42 chuyến đều nguyên. Mốc 0,85 thì lại đòi trụ thừa: 216 chuyến qua sáu cây cầu ở mức 0,87 tới 0,95 đều nguyên. Chỗ chống được chọn theo mối nối đang nặng nhất, không theo tổng của mọi mối, vì cách sau từng xin tới 14 trụ cho một cây cầu. Đã so với 17 cây cầu có xe thật chạy qua, dự báo đúng cả 17; năm cây là test (`bridge.test.ts`).
- Khớp chỉ gãy khi chính nó quá tải ở hai lần xem liền nhau, cách nhau 0,2 giây, hoặc quá gấp ba. Vì vậy cú nhún hay cú nhảy lẻ tẻ không làm sập nhà, và xe phóng thật nhanh có khi lọt qua cây cầu mà đi chậm thì sập. Dự báo tính cho xe đi chậm.
- Các mối nối kề nhau chia tải cho nhau: tấm sàn rộng ba khối chịu hơn hẳn ba thanh rời, và một khối yếu kẹp giữa hai khối khoẻ không còn bị xé riêng.
- Người chỉ đường bảo đặt móng ở đâu thì ngắm gần nhãn là viên móng vào đúng chỗ đó, sai chừng 0,9 m vẫn được. Lăn chuột nâng hạ thì đặt tự do như thường.
- Cầu còn yếu thì có ô xanh và mũi tên chỉ chỗ cần chống. Đó là chỗ mà một trụ giúp được nhiều nhất: game đặt thử trụ ở từng nơi rồi cho đậu ôm thùng, hoặc xe thồ, đi hết mặt cầu (`weakSpot`). Ngắm gần ô xanh là móng tự hút vào đó. Kéo gỗ kiểu nào từ móng bờ này sang móng bờ kia cũng chỉ cần một trụ là ôm thùng qua được (`bridge.test.ts` thử hơn năm mươi kiểu); cầu rộng 4 m cho xe thồ cũng một trụ.

### Đất đỡ những gì nằm trên nó

Luật ở `lying` và `frameOf` trong `structure.ts`. Khối nào nằm trên đất, chìm trong đất, hay cách đất không quá 15 cm thì được đất đỡ như móng đỡ:

- Sàn trải trên cỏ chỉ cần một viên móng là đứng góc nào cũng vững. Trước đây sàn mười khối vuông gãy khi có người và két sắt đứng ở góc xa.
- Cột gỗ dựng từ mặt đất lên là trụ thật, không cần viên móng ở chân.
- Cầu gác lên hai bờ thì cả hai bờ cùng đỡ: gỗ rộng hai hàng qua kênh là ôm thùng đi được, một hàng thì vẫn cần trụ, còn cầu 4 m cho xe thồ thì cần đúng một trụ.
- **Lái qua cầu hẹp**: cầu 4 m mà xe rộng 3,5 m, phím thì chỉ có trái với phải. Vì vậy xe có bánh tự nắn tay lái chút ít (`packages/sim/src/keep.ts`): nó dò mặt đường phía trước, thấy mép cầu hay mép vực gần bánh thì né vào, chỗ trống hai bên thì không đụng gì tới tay lái. Người lái luôn thắng: gõ phím nặng hơn phần xe tự nắn, giữ phím quá 0,4 giây thì xe thôi nắn hẳn, muốn lao xuống nước vẫn được. Thả tay hoàn toàn, xe lệch tới 1,2 m vẫn qua cầu 36/36 lần. Xe chạy càng nhanh thì bánh bẻ càng ít, để không văng ngang (tối đa 4 m/s²).
- Đất ở đây là đảo, sườn dốc, đáy kênh, đáy biển và Đảo Mây. Đá tảng, bến tàu, nhà và mặt băng thì không tính. Vẫn phải có ít nhất một viên móng thì công trình mới đứng yên.
- Đất không bao giờ làm công trình yếu đi. Mỗi lần tính, lực được thử đi cả hai đường, xuống cả đất lẫn móng hoặc chỉ xuống móng, rồi lấy đường nhẹ hơn cho các khớp: một công trình còn đứng chừng nào còn một cách truyền lực mà khớp nào cũng chịu nổi. Đã thử 48.000 tải trên công trình ngẫu nhiên, không khớp nào phải chịu nhiều hơn trước, nên phố đã lưu không tự gãy.

### Ráp máy

Một chiếc xe chạy được cần sáu lần bấm: kéo sàn, hai cặp bánh, ghế lái, pin, thả ra. Phần phải nghĩ là hình dáng, sức kéo và trọng tâm, không phải đi dây.

- **Đặt cả hai bên** (`workshop.ts`): bánh, quạt, phao, tên lửa gắn một bên thì bên kia có luôn; kéo cả dãy cũng vậy. Bánh thì soi theo trục, thứ khác soi qua giữa máy. Y bật tắt cho từng loại, Z gỡ cả cặp.
- **Tự nối dây**: máy có đúng một ghế lái (hoặc lái tự động) thì bánh mô-tơ, quạt, chân vịt, bản lề, mâm xoay, pít-tông mới gắn tự có dây. Ghế gắn sau cùng thì tự nối tới những món chưa có dây. Dây đã gỡ thì không tự mọc lại. Cảm biến và cổng logic vẫn do người chơi nối.
- **Nối dây bằng một cú quét** (`wiring.ts`): X, bấm vào nơi phát (chấm hồng) rồi giữ chuột quét qua mọi nơi nhận (chấm xanh) là nối cả loạt. Chấm hiện xuyên qua vật che nên cảm biến nằm khuất vẫn chọn được. Quét chỉ thêm dây; đảo chiều hay gỡ thì bấm riêng từng cái.
- **Xếp vào ô nhanh**: mỗi đơn chính có danh sách linh kiện hợp với đơn (`kit` trong `orders.ts`). Sổ đơn có nút xếp cả bộ vào ô 1–9, để người mới không phải lục kho. Đây là gợi ý, không phải công thức: làm bằng thứ khác vẫn được.
- Ghế lái tự quay theo hướng bánh lăn; R để xoay.
- **Phím nào làm gì** thì đọc từ dây tín hiệu của chính ghế đó (`helm` trong `pilot.ts`): cánh tay tự ráp có mâm xoay, bản lề, tời sẽ hiện "A D quay, W S gập, Space cuốn dây" lúc mới ngồi vào. Trên điện thoại hai nút lớn đổi tên theo.
- **Chân vịt tự xuống đáy** (`keel` trong `workshop.ts`): đứng trên bờ ngắm vào mặt sàn thuyền là chân vịt gắn dưới đáy cột đó, chìm dưới nước. Chân vịt thứ hai đẩy cùng hướng với cái đầu.
- **Ghìm ga** (`trim` trong `afloat.ts`): chân vịt nằm thấp hơn trọng tâm nên thuyền ngắn mà ga mạnh là bốc mũi rồi lật. Máy tự giảm ga theo góc và tốc độ ngẩng của mũi. Bè 1,5 × 2,5 m với hai chân vịt: trước nghiêng 174°, nay 7°. Thuyền dựng cân thì không bị giảm.
- **Con quay giữ máy bay** (`flight.ts`): độ cao đi trước tốc độ. Quạt đã chạy hết sức mà máy vẫn chìm thì con quay bớt nghiêng cho tới khi giữ được độ cao, nên gạt cần loạn xạ khi chở nặng chỉ hụt vài mét. Giữ W và Space cùng lúc từ mặt đất vẫn cất cánh được. Khi hạ xuống, nó bỏ độ nghiêng đã nhớ lúc bay tới nên máy đáp thẳng, không trôi (`flight.test.ts`).
- **Buông cần là đứng yên một chỗ**: gió thổi lệch thì máy tự về, sai chưa tới 1,6 m trong 20 giây.
- **Hạ xuống gắp hàng**: máy có tay kẹp dưới bụng, giữ C là nó tự trượt tới món hàng gần nhất trong vòng 2,6 m, chờ ngay trên món đó cho thẳng rồi mới đáp và kẹp (`below` trong `handling.ts`). Đơn "Thắp Đèn Lớn" được bot chơi đúng như vậy, cả ba chuyến.
- **Nhìn được chỗ đáp** (`pilot.ts`): dây dọi và vòng chấm sáng hiện xuyên qua thân máy, đổi màu khi ngay dưới kẹp có hàng hoặc đã vào vòng giao. Giữ C thì máy quay ngả xuống, nhả ra thì về như cũ. Bóng heli che trước mặt người lái thì thành trong suốt.
- **Thẻ Khám máy** (`forecast.ts`) tính từ linh kiện, trước khi thả máy: thiếu ghế, thiếu điện, ghế quay ngang, nặng lệch sẽ đổ, khung lê đất, thiếu con quay; leo dốc bao nhiêu độ, chở thêm bao nhiêu ký lên Đồi Gió, trên nước, trên không, pin đủ mấy phút. Kiểm thử so với máy chạy thật: dốc nghiêng, đường lên Đồi Gió, bè chở gạch, máy bay treo gạch.

- **Bảng Bản vẽ** (`plans.ts`): mỗi bản vẽ có ảnh chụp máy thật, dựng từ đúng model của từng linh kiện trong một phòng chụp riêng (`portrait.ts`), nên máy bạn tự ráp cũng có ảnh ngay. Bản vẽ hợp với đơn đang nhận đứng đầu và có viền vàng (`plansFor`), bản vẽ chưa mở được đứng cuối.

Hình xem trước tô đỏ đúng ô đang vướng và nói vướng gì. Mâm xoay lái bằng A, D hay W, S thì quay chậm và có phanh (hợp với cẩu); nối công tắc hoặc Space thì quay hết tốc độ. Bản lề gập 90° rồi dừng gấp nên làm được máy ném: thứ nằm trong muỗng, kể cả đậu, bay đi theo quán tính.

## Phản hồi khi chơi

### Dùng đồ mà không phải canh góc

Bản đầu chỉ nhận vật nằm đúng trên tia giữa màn hình. Tia đó đi qua vai đậu nên bay trên đầu mọi thứ thấp ở gần: đứng sát bếp, lò, công tắc mà bấm E thì không có gì xảy ra. Nay `reach.ts` xét mọi thứ trong tầm tay và chấm điểm theo khoảng cách, hướng nhìn, hướng mặt đậu và độ lệch với tâm ngắm.

- Tâm ngắm chạm đúng vật dùng được thì vật đó thắng. Không chạm gì thì lấy vật hợp lý nhất quanh đậu, miễn không bị tường che.
- Chấm vàng và nhãn nằm ngay trên vật đang chọn. Có nhiều loại đồ sát nhau thì R để đổi món.
- Đang ôm hàng thì tự nhắm vào thùng xe, thùng giữ nhiệt hoặc quầy ở trước mặt, nhãn ghi sẵn "Xếp lên xe".
- Đứng cạnh máy mà nhìn hụt ra đất phía sau thì linh kiện vẫn gắn vào máy (`play/fit.ts`): khối khung nối tiếp mép sàn, ghế và pin đứng trên mặt sàn, bánh xe luôn vào sườn, cùng trục với bánh đã có. Ngắm trúng bánh xe thì món đồ sang khối bên cạnh. Muốn gắn bánh lên mặt trên thì bấm Shift R trước. Đất ở ngay cạnh máy, không xa hơn máy, thì vẫn là đất, để còn xây cái mới.
- Khi linh kiện nằm lệch tâm ngắm, nhãn đi theo linh kiện chứ không che nó.
- Cọ sơn, xà phòng, hồ và nước rửa cũng bắt lấy khối gần tâm ngắm nhất của máy đứng cạnh.
- Dây tín hiệu bắt đầu mối gần tâm ngắm nhất trong khoảng 17°; lúc giữ chuột quét thì chỉ bắt thứ đi trúng qua, để không nối nhầm.
- Cầm linh kiện mà nhìn ngang thì bóng mờ rơi xuống chỗ gần nhất bên dưới. Máy đang đỗ, không ai lái, thì tự được giữ lại khi gắn thêm; máy đang chạy vẫn phải bấm F.
- Bấm E sớm 0,35 giây trước khi tới nơi vẫn được tính.

`node tools/play/reach.mjs` đứng ở 40 chỗ ngẫu nhiên quanh từng loại đồ, nhìn lệch tới 26° rồi hỏi E sẽ làm gì. Trước thay đổi này trúng 33%, sau là 99%.

### Đặt, giao, ném

- Đang ôm hàng thì hiện bóng mờ đúng chỗ món đó sẽ nằm: xuống đất, lên sàn xe, chồng lên thùng khác. Bấm E là đậu đặt vào đúng chỗ, món hàng đứng thẳng, không quăng bừa. Chỉ lệch mép vòng giao một chút thì tự nhích vào trong.
- Đang ôm hàng mà ngắm vào xe thì món đó vào ô trống gần nhất của thùng xe, nhấc qua thành xe và xoay thẳng theo xe (`bed.ts`). Hết ô thì chồng lên trên. Không bao giờ đặt lên lan can.
- Thùng giữ nhiệt đã có hàng thì món thứ hai tự vào thùng trống gần nhất của máy. Máy không còn chỗ trên sàn nhưng còn thùng trống thì ngắm vào đâu trên máy cũng cất được. Tay kẹp không nối dây cũng nhận hàng từ tay: ôm thùng, ngắm vào máy, bấm E.
- Máy lạnh và bếp điện chạy ngay cả khi máy còn đang giữ lại để ráp, nên kem không ấm lên trong lúc xếp hàng.
- Đi thẳng vào cột đèn, thân cây thì đậu tự lách sang bên gần hơn (`sidestep.ts`). Hàng trên tay mắc sau cột thì được kéo vòng qua, miễn là trước tay còn chỗ.
- **Ôm hàng đi sát tường** (`carry.ts`): đậu dừng sớm hơn đúng bằng chỗ món hàng cần, quay mặt vào tường thì tự lùi nửa bước, nên hàng không lún vào người. Bóng mờ chỉ hiện ở chỗ còn trống: trước tường thì sát chân, hết chỗ phía trước thì sang bên. Thử trước 43 loại vật trong phố, mỗi loại bốn phía: chỗ nào cũng đặt được, lệch không quá 3 cm.
- Nhìn qua đầu xe mà không trúng gì thì tay vẫn tìm thùng xe trong khoảng 25° hai bên (`glance`): xếp lên xe từ 88% lên 100% trong `reach.mjs`.
- Giữ chuột trái thì thấy đường bay, thả ra là ném, chuột phải để thôi. Trên điện thoại giữ nút Ngắm rồi ném và kéo cùng ngón đó để ngắm.
- Vừa đi vừa nhìn xuống thì hàng vẫn được nâng cao, không kéo lê dưới đất.
- Nơi giao hàng có viền gỗ sơn và chiếu cói cố định (`places.ts`). Có đơn thì viền sáng lên, từ xa thấy một cột sáng mờ.
- Thẻ thông báo hiện từng cái một, chờ lúc màn hình rảnh.
- Thẻ chỉ đường nằm ở mép màn hình có mũi tên quay đúng hướng cần đi. Đơn đi biển có thêm thẻ Bến thuyền khi hàng còn ở nơi lấy.
- Hàng của đơn bị rơi hay lăn đi đâu đó giữa đường có thẻ riêng ghi tên món và còn cách bao nhiêu mét (`strayed` trong `ui/race.ts`). Lõi đèn là lồng đai đồng nên va vào chỉ lăn hơn một mét rồi nằm lại, dưa hấu thì vẫn lăn khắp nơi.
- Bóng heli, bóng hydro nhìn từ phía sau chỉ còn viền mỏng, không che đường bay của người lái.
- Ngồi vào ghế lái thì thanh linh kiện nhường chỗ cho bảng lái (`gauge.ts`): tốc độ, pin, độ cao nếu bay được, và hàng đang chở kèm nhiệt độ của món nguy nhất (vàng là sắp hỏng, đỏ là khách không nhận). Phím lái chỉ hiện trong vài lần đầu.
- Máy quay không chui vào tán cây: lá chắn đường lùi thì nó tiến lại gần đậu.
- Gợi ý phím cạnh tâm ngắm (Đặt, Xoay, Tháo…) tự biến mất từng dòng sau khi người chơi đã làm việc đó bốn lần. Trợ giúp (H) luôn có đủ.
- Khối vừa đặt nảy ra rồi mới đứng yên, khối gỡ thì thu nhỏ lại. Bản vẽ mọc từ dưới lên. Đặt liền tay thì tiếng gõ leo dần theo âm giai.
- Mỗi món giao xong có vòng sáng nở ra và hàng xóm nhảy mừng. Món cuối của đơn bắn ra đồng Xu bay về phía bạn, số Xu trên màn hình chạy tăng dần. Các bảng lớn (xong đơn, lên cấp, sao rơi) hiện lần lượt chứ không đè nhau.
- Đèn chưa thắp là giấy xám bạc màu, đèn đã thắp thì rực màu (`kOut` trong `gfx/material.ts`), nên ban ngày nhìn từ xa cũng biết góc nào còn tối. Đơn chính xong thì đèn lồng của góc đảo đó bật lần lượt từ gần ra xa, mỗi đèn một tiếng chuông.
- Nhạc tự sinh, mỗi đảo một nhịp và một thứ nhạc cụ, luôn trong giọng La trưởng (hoặc Fa thăng thứ cùng nốt) nên mọi tiếng leng keng của trò chơi hợp với nhạc. Ban ngày có chim, ban đêm có dế, gần biển có hải âu, Đảo Lửa có tiếng ầm.
- Thác của Đảo Mây ầm ở chỗ nước chạm biển và rì rào dọc đường rơi. Trên thuyền nghe nước vỗ mạn, thuyền càng nhanh càng rõ. Buồm no gió thì ù, buồm ngược gió thì phần phật, nên nghe cũng biết phải đổi hướng.
- Âm thanh nghiêng về tai bên nào gần nguồn hơn.
- Dây và tời có tiếng riêng (`play/reel.ts`), tính từ số mét dây chạy qua: bánh ròng rọc gõ mỗi nan một tiếng và kêu cọt kẹt mỗi vòng khi có tải, tời kêu tách tách khi cuốn, xì phanh khi thả, trầm và rung khi kéo không nổi. Dây chịu từ 30% sức trở lên thì kẽo kẹt, càng gần đứt càng dày và cao, nên nghe là biết sắp đứt.
- Thằng Tí đánh trống ở Chợ Đêm từ 17 giờ 36 tới 18 giờ 48 (`packages/sim/src/drum.ts`), điệu "tùng dinh dinh, cắc tùng dinh". Nhịp đi theo đồng hồ của thế giới nên cả phòng nghe cùng một nhịp, và dùi chạm mặt trống đúng lúc có tiếng. Tới bắt chuyện thì Tí ngừng tay.
- Người chơi gõ trống cùng: đứng ở một trong hai mặt trống, E gõ "tùng", G gõ "cắc". Đúng nhịp là khi khớp với Tí (sớm 0,08 giây, trễ 0,12 giây), khớp với bạn (lệch dưới 0,1 giây), hoặc tự gõ đều tay. Tính theo lúc người gõ nghe thấy chứ không theo lúc tin tới máy chủ. Lỡ nhịp chỉ đếm lại từ đầu, không mất gì. Càng đúng nhịp lâu thì đèn chợ bừng theo từng tiếng, người quanh đó nhảy múa, và cứ đủ 16 nhịp chung thì có pháo hoa. Gõ dồn dập thì đèn giữ sáng đều, không nháy quá 3 lần mỗi giây (`view/band.ts`).

### Mười phút đầu

- Lời dặn ở góc trái đổi theo việc đã làm được: nhìn và đi, tìm bác Mộc, ôm thùng, giao, rồi xây cầu. Mỗi lúc chỉ có một việc. Chưa xong chuyến xe đầu tiên thì lời dặn luôn chỉ tới người đang có việc, còn đề hôm nay và dây thừng để sau.
- Đơn xây cầu có nhãn vàng ngay tại chỗ: đặt móng ở đây, móng bờ bên kia, kéo gỗ từ đây, kéo tiếp từ đây. Lời dặn nhìn vào thứ đang đứng ở kênh (`crossing` trong `play/bridge.ts`), không đếm số khối đã đặt, nên gỡ ra xây lại vẫn đúng. Đứng xa quá tầm tay thì lời dặn bảo lại sát mép kênh trước, nếu không móng thứ hai sẽ rơi cạnh móng thứ nhất. Chưa có cầu thì chưa hiện nhãn đi lấy hàng.
- Sàn sang tới bờ rồi mà ôm thùng ra giữa còn gãy thì nhãn "Chống móng ở đây" nằm đúng chỗ cần trụ, và vẫn chưa bảo đi lấy hàng. Cầu gãy thì lời dặn nói gỗ còn nguyên: Z lấy lại cả dãy, kéo lại rồi chống thêm. Đã mang lọt một thùng qua thì thôi dặn.
- Đơn xe thồ cũng có nhãn cho từng bước (`play/carting.ts`): nới cầu, chống trụ, ráp xe, ôm thùng, đặt lên xe, lên lái, vào cầu, đi thẳng. Bước kế tiếp suy ra từ những gì đang có trong phố, nên làm ngược thứ tự, bạn làm giúp hay tự ráp xe kiểu khác thì nhãn vẫn đúng.
- Bốn đơn cấp 2 cũng vậy. Phở và thuyền đi chung đường với xe thồ, khác nhau ở bản vẽ, chỗ dựng, cách xếp hàng và lối đi (`play/trips.ts`); chuông ở `play/hoisting.ts`, đèn đường ở `play/lighting.ts`.
- Cầm bản vẽ hay móng đá ngắm gần nhãn thì nó vào đúng ô được chỉ. Cột tời lệch nửa mét là chuông treo ngoài mái, nên chỗ này không để người chơi canh bằng mắt.
- Dưa vỡ, phở nguội, kem chảy thì lời dẫn nói cách gọi lại hàng. Hàng nóng, hàng lạnh giữ nguyên nhiệt khi còn nằm ở kho, nhấc đi mới bắt đầu nguội hay chảy.
  - Nới cầu: game tìm dải kênh đủ rộng cho xe mà cần thêm ít gỗ nhất, đếm cả bánh thò ra hai bên và chừa 0,3 m. Chỉ gỗ nằm ngang mặt bờ mới tính, vì xe không leo được bậc. Kéo từ nhãn này sang nhãn kia là đủ sàn; ngắm lệch trong tầm 0,9 m vẫn hút đúng ô, và gỗ có sẵn thì kéo đè lên được, chỉ ô trống nhận gỗ mới.
  - Đếm thùng: thùng nằm trên sàn xe mới tính là đã xếp. Nhãn ghi 3/8, và chỉ thùng gần chân người chơi nhất trong những thùng ở quanh xe. Thùng lỡ rơi xuống nước thì lời dặn chỉ chỗ xin lại hàng.
  - Lái: nhãn đi trước đầu xe 5 m và nằm giữa làn cầu, để người lái ngắm vào đó mà thẳng xe trước khi lên cầu.
  - Vội bấm E hai lần khi đặt thùng lên xe thì lần thứ hai không làm rơi thùng.
- Đang bơi thì trên màn hình chỉ còn nhãn "Lên bờ", nhãn của các đơn tạm ẩn.
- Hàng đang chờ ở gần chân cũng có nhãn, ghi tên món. Hàng đã nằm trên xe thì thôi.
- Nhìn qua mắt của đậu thì món đang ôm nằm thấp xuống, không che đường và chỗ đặt.
- Ở màn hình đầu, đậu đứng ở phần trống bên cạnh khung chọn, nhìn về phía người chơi và nhảy lên khi đổi màu.

## Đồ ăn, thức uống và thân nhiệt

Gạo, đậu, trà, ớt mọc trên đảo. Nước ngọt lấy bằng cách đun nước biển, muối còn lại dùng để nấu. Mỗi món phải tự tìm ra tỉ lệ ở **bếp nấu**.

| Món | Tác dụng |
| --- | --- |
| Cơm nắm | Ôm được tới 48 kg (thường 30 kg), đủ để ôm lõi đèn 45 kg |
| Đậu hầm | Nhảy thêm ba lần giữa không trung, bằng hơi |
| Trà nóng | Chịu được lạnh, chân nhanh hơn một chút |
| Trà đá | Chịu được nóng |
| Nước có ga | Nhảy cao hơn |
| Mì cay | Chạy rất nhanh 45 giây, chống lạnh |
| Kẹo tổ ong | Chạy nhanh hơn |

Món ăn có tác dụng chồng lên nhau theo logic: đậu hầm cộng mì cay thì hơi bốc cháy và đẩy mạnh hơn; kẹo tổ ong cộng nước có ga thì phóng đậu lên cao hơn 10 m.

Đứng lâu ở Đảo Băng thì cóng, ở Đảo Lửa thì lả đi: chân chậm lại chứ không chết. Trà, mì cay, hoặc bếp điện đang chạy bên cạnh sẽ giúp.

## Mùa và thời tiết

Mỗi ngày trong phố (24 phút) là một mùa: xuân, hạ, thu, đông, đổi lúc 5 giờ sáng. Chiều đầu tiên và ngày đầu là mùa xuân. Mỗi mùa có ba kiểu ngày soạn sẵn, năm sau gặp kiểu khác. Thời tiết tính thẳng từ đồng hồ của phố (`packages/sim/src/weather.ts`) nên ai trong phòng cũng thấy giống nhau mà không phải gửi gì thêm.

| Mùa | Cảnh | Hay gặp | Ảnh hưởng khi chơi |
| --- | --- | --- | --- |
| Xuân | Anh đào nở, cánh hoa rơi | Sương sớm, mưa nhỏ | Đường ướt trơn hơn |
| Hạ | Cây xanh đậm, nắng gắt | Mưa giông | Sét; quầy bán trà đá chạy hàng |
| Thu | Lá vàng, cỏ úa | Gió lớn, sương, mưa | Buồm, tua-bin và đèn lồng bay được nhiều gió |
| Đông | Cây trụi lá, tuyết phủ | Tuyết, bão tuyết | Trơn hơn cả mưa, lạnh; quầy bán trà nóng chạy hàng |

- **Bốn kiểu hoàng hôn**: vàng, san hô, tím, đỏ rực. Trời quang sau mưa có cầu vồng.
- **Mưa** làm bánh xe và thùng hàng bám đất kém đi, bớt nắng cho pin mặt trời, rửa trôi xà phòng và hồ dán ở chỗ không có mái.
- **Sét** đánh vào kim loại cao từ 4 m trở lên trong vòng 50 m, không có thì đánh xuống đất. Sét không phá gì; pin nối cùng cột sắt được nạp tới 600 Wh. Lần đầu bị sét đánh trúng máy thì được tính là một phát hiện (`elements.ts`).
- **Bão tuyết** lạnh thêm 7 °C ở chỗ trống. Đứng dưới mái thì hết phần lạnh thêm, kể cả mái tự xây. Rét nhẹ chỉ làm run, không làm cóng.
- Đảo Băng lúc nào cũng có tuyết, trên Đảo Lửa thì mưa bốc hơi gần hết.
- **Tuyết chơi được** (`snowball.ts`): nhìn xuống tuyết, bấm E là nắm một quả 4 kg. Lăn trên tuyết thì nó to thêm 12 mm bán kính mỗi mét, tới 172 kg; trên 30 kg thì phải đẩy. Ném trúng thì vỡ: bạn bị đẩy lùi và thấy lạnh, món nóng mất nhiệt đúng theo 334 kJ mỗi ký tuyết tan. Quả nhỏ đặt lên quả to thì dính lại thành đậu tuyết đội nón lá. Trời ấm thì tuyết tan theo nhiệt độ thật, gặp nước biển tan nhanh hơn 30 lần, bỏ vào thùng giữ nhiệt thì giữ thùng ở 0 °C.
- Ô cạnh đồng hồ báo mùa, thời tiết đang có và thứ sắp tới trong ba giờ. Sắp có giông hay bão tuyết thì báo trước chừng 45 giây. Ghế đá cho chờ tới sáng, tới đêm hoặc tới mùa sau.
- Chế độ sáng tạo gọi được mùa và thời tiết tuỳ ý, ở ghế đá hoặc trong bảng Tạm dừng.

### Hội làng

- Cạnh Chợ Đêm có sân hội 24 × 16 m (`FAIR` trong `terrain.ts`): đất nện viền gạch, phẳng tuyệt đối, mở về phía chợ, không nằm trên lối xe. Vạch vôi giữa sân phía biển dành cho kéo co. `fairAt(a, b)` đổi toạ độ trong sân ra toạ độ bản đồ.
- Từ ngày thứ hai, khoảng 17 đến 20 giờ, lần lượt năm người dân ra đứng xem ở mép sân phía biển, chỗ nhìn được cả sào lẫn dây kéo co. Mưa thì họ về nhà. Chợ lúc nào cũng còn người bán.
- Mỗi chiều từ 16 giờ đến 22 giờ có hội, mỗi mùa một kiểu (`fair.ts`): xuân nhảy sạp, hè thả diều, thu rước đèn, đông kéo co trên băng. Bốn ngày là đủ một vòng, chừng 96 phút.
- Dân phố treo cờ từ 10 giờ sáng, dỡ xuống lúc khuya. Buổi tối đầu tiên của phố mới chỉ treo dở, như lời hẹn cho hôm sau.
- Mưa, bão, bão tuyết thì hội tạm nghỉ. Mọi thứ suy ra từ đồng hồ và thời tiết nên không cần gửi hay lưu.
- Trò chơi trong sân lúc nào cũng chơi được; hội chỉ thêm người, nhạc, đèn và phần thưởng.
- **Nhảy sạp** (`sap.ts`): sáu cặp sào tre, mỗi cặp một màu đầu sào. Bước tới gần là bà con chạy lại ngồi gõ, chín giây không ai nhảy thì thôi; ngày hội xuân thì gõ suốt buổi. Sào đập nhịp ba: mở, mở, chập. Một bài có 16 nhịp chậm (1,5 giây) rồi 12 nhịp nhanh (1,2 giây).
  - Bước vào giữa hai sào lúc mở, ra trước lúc chập là qua một cặp. Chỉ tính cặp khác cặp vừa qua, mỗi nhịp một cặp, nên chạy thẳng một mạch không ăn điểm. Bị kẹp thì sào hất sang khoảng trống bên cạnh và đếm lại từ đầu.
  - Mỗi cái chạm phím là một bước: thả phím thì đậu tự trôi tới giữa cặp sào hoặc khoảng trống đang đi tới. Nhấc chân trễ 0,18 giây sau tiếng chập vẫn thoát. Nhờ vậy mạng trễ 130 ms mỗi chiều vẫn nhảy được trọn hàng.
  - Cú hất rơi xuống trước nhịp kế tiếp, nên ai cứ bấm đều tay thì vào lại đúng nhịp.
  - Có một người nhảy mẫu, ngày hội thì hai. Phố giữ kỷ lục số cặp qua liền; ngày hội xuân ai qua liền 12 cặp thì cả phố được 20 Xu, mỗi hội một lần.
  - Ba khám phá: qua hết một hàng sào, hai bạn cùng nhảy, nhảy trọn một bài.
- **Kéo co** (`tug.ts`, hình ở `view/tug.ts`, bảng nhịp ở `ui/tug.ts`): mỗi bên bốn chỗ. E là nắm dây, đứng đầu nào thì vào đội ấy, người trong phố lo các chỗ còn lại. Một mình chơi được, tám bạn chia hai phe cũng được.
  - Sợi dây kéo hai bên bằng nhau, hơn thua ở chân. Kéo đều thì chẳng ai nhúc nhích; phải cả bốn người giật cùng lúc mới thắng được chân bên kia. Vừa giật xong thì chân yếu 0,6 giây, hơn một giây không giật thì chân tự ghì chắc.
  - Chỉ một phím (Space, chuột trái, hoặc nút to trên điện thoại): lúc rảnh là hô HÒ, 0,65 giây sau cả đội DÔ, bấm đúng lúc đó thì giật mạnh nhất. Không ai hô thì người trong phố hô. Giật mãi thì hết hơi.
  - Hay nhất là hô HÒ ngay lúc bên kia DÔ, để mình DÔ khi chân họ đang yếu.
  - Năm đội, thắng liền thì đội sau mạnh hơn: Bé Na, Chợ Đêm, Làng Chài, Đồi Gió, Đảo Lửa. Đo trong máy tính với người bấm lệch chừng 0,06 giây: canh đúng nhịp thắng 99, 83, 62, 33, 14% số keo; biết chọn lúc hô thì 100, 96, 89, 53, 25%; đứng im hoặc bấm loạn gần như luôn thua.
  - Khăn đỏ qua cờ mốc của bên nào thì bên đó thắng. Cờ đứng ở 2 m trong 20 giây đầu, rồi tiến dần vào giữa, sau 30 giây nữa chỉ còn 0,35 m (`lineAt`). Nhờ vậy keo khó cũng xong trong khoảng 25 đến 50 giây, không phải chờ hết giờ. Đã thử cho chân mỏi nhanh hơn: không ăn thua, hai bên mỏi như nhau.
  - Ngày hội, mỗi đội bị hạ lần đầu trong buổi mang về 10 đến 50 Xu cho cả phố.
  - Cơm nắm, keo và xà phòng có tác dụng như ở chỗ khác. Mùa đông sân đóng băng: chân bám kém 20% và đã trượt thì trượt lâu, nên chọn đúng lúc càng đáng giá.
  - Mạng chậm không làm lệch nhịp: trang gửi thời điểm đang thấy trên màn hình, luật tính theo đó, tối đa 0,45 giây.
  - Lúc không ai chơi thì sợi thừng nằm sẵn trên vạch vôi, khăn đỏ ở giữa; giờ hội có ba người phố đứng chờ và vẫy. Có người nắm dây thì họ chạy lại đủ đội trong 6 giây. Phân thắng bại thì bên thua ngã sấp chừng hai giây, bên thắng nhảy, người xem reo.
  - Tiếng HÒ DÔ của hai đội (`play/heaving.ts`, `play/shout.ts`) tính từ nhịp trong luật chứ không từ tin nhắn trên mạng, nên nghe đúng lúc vạch khép lại. Khán giả đứng sau dây không giành phím E của sợi dây.
  - Ba khám phá: thắng một keo, hai bạn cùng đội giật đúng một tiếng DÔ rồi thắng keo ấy, hạ cả năm đội liền nhau.
- **Đập niêu** (`pots.ts`, hình ở `view/pots.ts` và `gfx/cloth.ts`, tiếng ở `play/clay.ts`, trang chơi ở `play/pots.ts` và `ui/blind.ts`): năm niêu đất treo trên xà ở nửa sân phía chợ. Tới cọc để khăn bấm E là bịt mắt, cầm gậy; hai người chơi cùng lúc được.
  - Bị xoay 2,4 giây, dừng ở hướng nào không ai biết trước, và trong lúc ấy năm niêu được treo lại theo thứ tự mới. Rồi có 45 giây và ba gậy. Gậy trúng khi niêu ở trước mặt không quá 1,6 m và lệch không quá 0,46 m; lệch hơn chút nữa thì niêu chỉ đung đưa.
  - Dưới khăn chỉ còn vệt sáng, một khe hở bên mũi thấy đất dưới chân, và tiếng: chữ hiện ở đúng phía người gọi đang đứng, tiếng cũng vang từ phía đó.
  - Bạn bè đứng trong 16 m thấy sáu ô chữ thay cho thanh linh kiện: Trái, Phải, Tới, Lùi, Quay lại, Đập! (phím 1 đến 6, hoặc chạm). Không ai gọi thì Bống và Tèo gọi: Bống luôn đúng, Tèo luôn ngược. Người máy chỉ nghe Bống thắng cả 12 lượt thử, giữa chừng 7 giây một lượt.
  - Niêu nào cũng nghe được: đứng dưới niêu bấm E để lắc (tiền leng keng, kẹo lộc cộc, nước óc ách, bột với muội im lìm). Bạn bè lắc đúng niêu tiền là người bịt mắt nghe ra hướng. Nhảy đội đầu vào niêu cũng làm nó lắc.
  - Trong niêu: tiền và kẹo (chỉ có trong giờ hội; ba niêu đầu mỗi tối được 30 Xu hoặc 3 viên kẹo, sau đó 5 Xu hoặc 1 viên), bột mì, nước, muội bếp, chuông, gà. Bột phủ trắng, muội phủ đen cho tới khi gặp nước. Bột rơi gần lửa thì nổ bụi. Mùa đông niêu nước đóng thành băng. Con gà trong niêu là một con có thật của phố, và chuông niêu cũng gọi được thú đã quen tiếng chuông.
  - Gậy vung trúng bạn thì bạn văng ra, trúng hàng hoá thì hàng lăn đi. Đi ra khỏi sân là lượt chơi hết.
  - Mọi tiếng của trò này đến từ đúng chỗ của nó quanh đầu (`Sound.around`, HRTF): lệch trái phải khoảng 5,6 dB khi ở ngang tai, sau lưng thì đục hơn nên nghe loa ngoài cũng đoán được. Nhạc nhỏ lại khi đang bịt mắt. Sáu lời hô có đủ dấu thanh (`play/shout.ts`), dạng phổ đã so với giọng tiếng Việt của máy; Bống giọng cao, Tèo giọng trầm.
  - Người đứng ngoài nhìn kỹ thì đoán được ruột niêu: nước nhỏ giọt (mùa đông có băng rủ), bột hoặc muội rơi lả tả, lông gà thò ra, giấy kẹo ló miệng, xu lấp lánh. Vỡ rồi thì cổ niêu còn treo trên dây.
  - Bốn khám phá: đập trúng một niêu, đập ngay sau tiếng "Đập!" của bạn, bụi bột nổ, gà trong niêu.
- **Diều trên trời** (`view/kites.ts`, `tools/art/kites.py`, tiếng ở `play/flute.ts`): chiều hè từ 16 giờ, trời khô, sáu đứa trẻ ở sân hội, Đồi Gió, đảo đầu tiên và Chợ Đêm thả diều tới 22 giờ. Có ba loại: diều sáo mang mặt trời trống đồng và ba ống sáo tre, diều cá chép, diều bướm gắn đèn cho buổi tối.
  - Chỗ của từng con diều suy ra từ đồng hồ và gió (`wind`), nên không phải gửi hay lưu gì. Dây võng theo phần dây thừa, đuôi giấy bay theo gió thổi qua diều.
  - Giá diều cho người chơi đứng cạnh sân hội, phía đường lớn, lúc nào cũng treo đủ ba con (`rack` trong `view/kites.ts`). Diều sáo nằm trên xà như tấm biển nên từ xa đã thấy.
  - Diều đang cầm được vẽ dựng đứng bên phải người, cá chép đưa mũi ra trước, hai loại kia đưa cánh ra trước, để không che ống kính và không quệt đất. Người giữ dây cầm cuộn dây bằng hai tay và ngả ra sau theo lực kéo. Buông tay thì cuộn dây rơi xuống và bị diều kéo đi.
  - Sáo ngân theo ngũ cung hợp với nhạc của phố: gió dưới 2,6 m/s thì im, càng mạnh càng vang; dây càng dài tiếng càng trầm. Nghe được trong khoảng 200 m, nhưng nhỏ hơn nhạc.
- **Thả diều** (`kite.ts`, `kiting.ts`, `line.ts`, trang chơi ở `play/kiting.ts` và `ui/kite.ts`): lấy một con ở giá, bấm E để đổi hoặc treo lại. Quanh năm ai cũng thả được, tối đa mười con cùng lúc.
  - Diều là một món hàng buộc trên dây mảnh, chạy chung luật với dây thừng nhưng dài tới 90 m. Gió đẩy vào giấy theo bình phương tốc độ gió thổi qua diều, và chỉ khi dây đang căng; dây chùng thì diều chao như lá. Càng lên cao gió càng mạnh, nên khó nhất là chục mét đầu.
  - Quay ra đầu gió, tung bằng chuột trái rồi chạy. Diều kéo khoẻ thì dây tự ra tới 18 m, không phải giữ nút nào. Gió trên 5 m/s (Đồi Gió, ngoài biển) thì tung là bay, khỏi chạy. Cũng có thể đặt diều xuống cỏ, dắt dây ra xa rồi chạy, hoặc nhờ bạn ôm diều đứng xa: diều sáo nặng cần cách này khi gió nhẹ.
  - Giữ chuột phải thì thả dây, nhưng tay vẫn hãm nhẹ để diều không mất sức kéo. Giữ chuột trái thì thu dây, càng căng thu càng chậm và dừng trước khi dây đứt. Khi diều sụt thì đi ngược gió; thu dây lúc ấy chỉ kéo nó xuống.
  - Dây chịu được 110 N (cá chép, nhẹ nhất), 130 N (diều đèn), 200 N (diều sáo). Quá sức chừng 0,8 giây là đứt, diều trôi theo gió rồi rơi, nhặt lại được. Bảng số cuối màn hình cho biết độ cao, sức kéo, chiều dài dây, hướng gió và việc nên làm ngay lúc ấy. Một người máy chỉ đọc bảng đó mà làm theo đưa được diều cá chép lên 22 m trong 45 giây.
  - Buông tay thì diều kéo cuộn dây chạy trên cỏ, ai chụp được thì cầm tiếp. Giữ V để nhìn xuống từ sau lưng con diều. Diều không ai ngó tới sau 90 giây thì về giá, đang buộc vào đâu đó thì 10 phút. Diều không nằm trong bản lưu.
  - Dây diều buộc được vào cọc, vào máy, vào bè. Bè gỗ phao có diều sáo kéo chạy 2 tới 5 m/s ngoài biển. Gió lớn mà nhảy lên khi cầm dây thì bay xa vài chục mét. Trời dông thì sét chạy theo dây ướt xuống người cầm, hoặc nạp thẳng vào pin ở đầu dây.
  - Hai diều sáo cách nhau dưới 90 m, dây dài ngắn khác nhau, hợp quãng ba trở lên thì thành hoà âm.
  - Mùa hè lúc có hội, ba con diều đầu tiên đứng trên 40 m đủ 30 giây được 20 Xu cho phố. Bảy khám phá.
- **Rước đèn** (`march.ts`): tối mùa thu, lúc 17 giờ 54 và 20 giờ 27, chín đứa trẻ xếp hàng từ sân hội đi vào chợ, vòng quanh cây đa rồi vòng ngoài sân hội ra mép biển, chừng 85 giây. Đứa đi đầu đánh trống con. Chỗ của từng đứa suy ra từ đồng hồ nên không phải gửi. Tối đó có mưa thì nghỉ.
  - Đi sát hàng thì được đưa một cây đèn: ông sao, cá chép hoặc thỏ. Ai chưa rước lần nào thì thấy biển chỉ đường tới hàng, dù vào phố muộn.
  - Nến sợ không khí thổi qua nó, dù là gió thổi hay do mình chạy. Đi bộ thì cháy tốt, trừ khi đi mãi thẳng ngược gió; chạy thì một đến ba giây là tắt, trừ khi gió thổi từ sau lưng. Có người đứng phía đầu gió thì chỉ còn 35 phần trăm gió.
  - Nến tắt thì đứng sát một cây đèn đang cháy, của trẻ con hay của bạn, là bén lại.
  - Tới biển, cả hàng quay mặt ra khơi rồi lần lượt thả đèn hoa. Đứng yên ở mép nước là đèn của mình cũng xuống theo. Gió đất đẩy đèn ra xa; đèn của người chơi ra tới khơi thì cả phố được 15 Xu.
  - Mỗi lượt rước mỗi người một cây đèn. Bỏ hàng đi quá xa, hay tay bận việc khác, thì đèn được trả lại.
  - Ba khám phá: thả đèn, châm lại nến, xin lửa của bạn.
- **Múa lân** (`lion.ts`, hình ở `view/lion.ts` và `view/luck.ts`, trang chơi ở `play/lion.ts` và `ui/lion.ts`, mẫu ở `tools/art/lion.py`): hai con lân ngủ trên bàn gỗ ở mép sân hội phía chợ, ngày nào cũng vào múa được, lại gần thì nó mở mắt. Người vào trước đội đầu, người vào sau cầm đuôi. Chơi một mình thì có bé trong phố múa đuôi, bấm C là đứng lên vai bé, bấm lần nữa thì xuống. Đứng yên thì đầu lân quay theo hướng nhìn.
  - Tấm vải dài 1,65 m nối hai người, căng thì người này kéo người kia. Mỗi người tự đi bằng chân mình, nên muốn đi đẹp phải nhìn nhau.
  - Giữ Space là nhún gối, thả ra là nhảy, và bạn mình thấy gối mình nhún. Thả lệch không quá 0,15 giây thì cả con lân bật cao 1,5 m. Lệch tới 0,4 giây thì lân vấp, càng lệch càng thấp. Nhảy một mình thì tấm vải níu lại, chỉ nhấc được chân.
  - Nhảy một mình lúc bạn cầm đuôi đang nhún thì đáp xuống vai bạn. Đứng đó cao thêm 1,14 m, được 12 giây. Người dưới thả Space là tung người trên lên tới 3 m.
  - Mạng chậm không làm hỏng nhịp: luật lấy phần lớn theo thời điểm trên màn hình người nhảy, một phần theo lúc tin tới, nên hai người đếm "một, hai, ba" qua điện thoại hay nhảy theo tiếng trống đều khớp. Cú đớp cũng tính theo chỗ cái miệng đang ở trên màn hình của người đớp.
  - **Hái lộc**: giờ hội, năm sạp chìa sào treo cây xà lách với bao đỏ, mỗi ngày một thứ tự khác. Hai cây thấp đứng đất đớp được, hai cây ở 2,35 và 2,6 m phải nhảy, cây 3,5 m phải tung từ trên vai. Mỗi cây 10 đến 40 Xu, ăn hết cả năm thêm 60 Xu và cả chợ đốt pháo giấy.
  - Đứng dưới lộc thì ô chữ cuối màn hình nói cách lấy theo độ cao của nó. Trống và chập cheng đi theo con lân gần nhất, lân càng hứng thì đánh càng dồn; đớp, vẫy đuôi đáp lại và nhảy trúng nhịp đều làm nó hứng.
  - Đớp trúng bạn đứng trước miệng thì bạn nảy lên và được may mắn cả năm. Đang múa thì không còn tay nào cho việc khác. Xuống nước hoặc lên xe là rời con lân.
  - Pháo giấy nháy không quá ba lần một giây.
  - Ba khám phá: hai bạn bật cùng lúc, hái lộc từ trên vai bạn, hái hết lộc cả chợ.

### Dung nham

Luật ở `packages/sim/src/lava.ts`, hình ở `gfx/lava.ts`, tiếng ở `play/lava.ts`. Năm dòng chảy từ miệng núi lửa theo cùng một công thức ở luật và ở shader, nên chỗ nào trông nóng thì chỗ ấy nóng thật. Hai dòng đổ ra biển, nước bốc hơi trắng.

- Đậu giẫm lên thì bật nảy về bờ mình đứng lúc nãy, người nóng lên một ít, không mất gì cả.
- Vừa ở biển lên (trong 14 giây) thì lớp hơi dưới chân đỡ được 3,2 giây, đủ chạy qua. Cõng bạn trên đầu thì hơi hết nhanh gần gấp đôi.
- Không khí sát mặt dung nham nóng 700 °C, nên những luật có sẵn tự chạy: kem chảy, thùng pháo nổ, gạch băng tan, quả tuyết bốc hơi, gà vịt heo nhảy tưng. Nồi phở nguội đặt lên thì nóng lại trong chừng mười giây, sôi ở 100 °C và dừng ở đó.
- Ba khám phá: chạy qua bằng chân ướt, cõng bạn qua, hâm nồi phở.

### Cá chép hoá rồng

- Ao trên Đảo Mây có đàn cá chép. Mang đồ ăn lên, đứng cạnh ao bấm E để thả; hoặc ném cả thùng đồ ăn xuống ao. Mỗi ngày (tính từ 5 giờ 30 sáng) chúng chỉ ăn mỗi món một lần: gạo, đậu xanh, trứng, kẹo tổ ong, cơm nắm, và ba món nấu ở bếp. Đủ năm món khác nhau thì tối đó con cá vàng hoá rồng.
- 18 giờ 30 (hoặc ngay lúc đó nếu trời đã tối), cá vàng nhảy theo suối, qua mép đảo, rơi xuống biển. Bảy giây sau rồng vọt lên từ chân thác, có tiếng cồng và tiếng gầm vọng tới mọi đảo.
- **Đường bay**: mỗi vòng 904 m, 132 giây, đi ngang mọi đảo: miệng núi lửa, Làng Chài, lướt sát mặt biển trên rạn san hô, sân hội, Bến Xưởng, Đảo Băng. Nó nghỉ 16 giây ở bờ nam Đảo Mây và 16 giây cạnh sân hội. Bay tới gần sáng rồi lẫn vào mây. Mưa bão vẫn bay.
- **Cưỡi**: đi sát vào lưng rồng lúc nó nghỉ, hoặc rơi từ trên cao trúng lưng lúc nó bay. Đi tới đi lui được trên lưng dài 10 m, hai bạn ngồi cách nhau 0,75 m. Đang kéo hàng, cầm dây hay nhấc bạn thì buông ra; đang ôm thùng thì vẫn ôm.
- **Ngọc rồng**: viên ngọc bay trước mũi rồng 3 m. Lên tận đầu, vừa chạy tới vừa nhảy thì với tới, vì người nhảy giữ nguyên tốc độ của rồng. Mỗi đêm một viên, cả phố được 80 Xu.
- **Tính từ đồng hồ**: chỗ của rồng suy ra từ giờ và lúc nó bay lên (`dragonAt`, `spine`), nên chỉ cần gửi và lưu một con số. Mọi máy thấy rồng ở cùng một chỗ, người cưỡi lệch khỏi lưng dưới 1 cm kể cả khi mạng trễ.
- **Gọi bằng chuông**: ai gõ chuông, giật dây hay ném trúng chuông mà tiếng vang tới chỗ rồng thì nó quay đầu về phía chuông và gầm đáp, mỗi vòng một lần, kèm một dòng báo nó ở phía nào, cách bao xa. Chuông càng to, gõ càng mạnh thì vang càng xa (tối đa 260 m). Đàn cá trong ao cũng bơi về phía có tiếng chuông trong vòng 20 m.
- Năm khám phá: cho cá ăn, cá hoá rồng, cưỡi rồng, hai bạn cùng cưỡi, chộp ngọc.

Luật nằm ở `packages/sim/src/dragon.ts`; hình ở `apps/web/src/view/dragon.ts` và `tools/art/dragon.py`; tiếng ở `apps/web/src/play/dragon.ts`.

## Đồ tiêu dùng: xà phòng và hồ dán

Hai món này bôi được lên bất kì linh kiện nào, và chỉ đổi đúng một thứ: độ bám.

- **Xà phòng**: dừa đun ra dầu, nước muối điện phân ra xút, dầu cộng xút đun lên thành xà phòng. Mặt bôi xà phòng có hệ số ma sát 0,015. Một đậu đẩy được thùng 70 kg; dốc thành cầu trượt; băng chuyền mất tác dụng; quạt đang chạy thì thổi bong bóng.
- **Hồ dán**: gạo nấu với nhiều nước. Hệ số ma sát 2,4 và giữ hàng với lực tối đa 220 N, nên thùng gỗ 15 kg dính được cả lên tường, còn thùng sắt 70 kg thì tuột. Bánh xe bôi hồ leo dốc tốt hơn, chân đậu thì đi chậm.
- Nước ngọt rửa được cả hai. Phần nào chìm xuống biển cũng tự trôi sạch.

Đậu đẩy hàng bằng chân với lực tối đa 260 N và không vượt quá độ bám dưới chân, nên đứng trên sàn trơn thì đẩy cũng yếu đi.

## Cư dân

- **Ai có tên là có thật**: bảy người gửi việc vặt (Bé Na, Anh Lực, Dì Út, Cụ Đồ, Chị Mận, Thằng Tí, Cô Ba) sống ở Chợ Đêm, có nhà ở phía nam chợ và có giờ giấc: sáng mở sạp, trẻ con học chữ với Cụ Đồ, trưa ăn dưới dù, chiều đuổi bắt và khuân hàng từ bến, 20 giờ ra bờ đông xem pháo hoa, khuya về ngủ. Ngày chẵn ngày lẻ có khác nhau.
- **Theo trời**: mưa thì ai không có mái che về nhà, giông và bão tuyết thì cả phố về; ai còn ở ngoài đội lá sen và khoác áo tơi, mùa đông đội mũ len và quàng khăn.
- **Áo quần theo nghề** (`view/wear.ts`, mô hình ở `tools/art/wear.py`): Bác Mộc đeo tạp dề da, túi đồ nghề và để ria mép; Chị Than có kìm rèn và kính bảo hộ; Sư thầy Mây khoác y vàng, đeo tràng hạt; Cụ Đồ mặc áo dài, đội khăn đóng, để râu và giắt bút lông. Khách qua đường thay phiên mười một bộ. Đứng xa cả quảng trường vẫn nhận ra ai là ai.
- **Tính từ đồng hồ**: chỗ đứng của mỗi người suy thẳng từ giờ và thời tiết, như thời tiết suy từ giờ. Máy nào cũng thấy giống nhau mà không phải gửi hay lưu gì. Đường đi được tìm trên lưới 0,5 m, vòng qua sạp, nhà và cây. Đang nói chuyện hoặc bị chắn lối thì người ấy dừng lại rồi đi nhanh hơn một chút để kịp giờ. Gặp đồ người chơi xây thì đi xuyên, không leo lên.
- **Nói chuyện**: đứng cách chừng ba mét là gọi được. Bấm E, lời hiện trong khung nhỏ phía dưới, chuột vẫn ở trong game, bước đi là thôi. Máy quay tự đứng sang bên để thấy cả hai người trên khung lời, đụng chuột là trả lại cho người chơi (`play/meeting.ts`). Người có việc thì nói việc, bấm E lần nữa là nhận. Còn lại họ nói về trời, mùa, đèn đã thắp, thứ dính trên người bạn. Mỗi người xưng hô một kiểu và có giọng cao thấp riêng.
- **Thân dần**: lúc nói chuyện bấm số để mời món đang có. Món ruột được 3 điểm, món thích 2, món khác 1, món ghét 0; mỗi người một lần mỗi ngày trong game. Ba nấc tim ở 2, 6 và 12 điểm: nấc một họ mách công thức mà phố chưa tìm ra, nấc hai gửi quà, nấc ba treo thêm đèn trước chỗ mình và thưởng 150 Xu. Tình thân là của cả phố.

Luật nằm ở `packages/sim/src/residents.ts`, `ways.ts` và `bonds.ts`; lời thoại ở `apps/web/src/ui/lines.ts`.

## Chơi cùng bạn

- **Rủ bạn cùng mạng**: chạy `npm run lan` trên một máy, các máy khác mở địa chỉ mà lệnh in ra (cũng hiện ở màn hình đầu của máy đó). Màn hình đầu liệt kê các phố đang có người, bấm tên phố là vào, khỏi gõ mã. Trong phố chung, nút Dừng có link dẫn thẳng tới phố ấy để chép gửi bạn. Mã phố gõ kiểu nào cũng nhận ("Nhà Đậu" thành NHADAU), và máy nhớ mã phố vào lần trước. Ai vào, ai rời phố thì cả phố được báo. Còn người trong phố thì máy Mac chạy máy chủ không tự ngủ, người cuối ra được mười phút thì thôi giữ; gập máy thì vẫn ngủ. Máy chủ tắt vì lý do gì cũng được ghi lại rồi chạy lại ngay, phố còn như lần lưu cuối: tắt bình thường thì không mất gì, sập máy thì mất nhiều nhất 10 giây.
- **Mang phố riêng vào phố chung**: trong phố riêng, bảng Tạm dừng có mục Rủ bạn vào phố này. Bảng nói rõ mang theo những gì, cho sẵn một mã phố (đổi được), rồi gửi một bản của phố lên máy chủ (`POST /towns/<MÃ>`) và vào luôn đó với mã QR cho bạn bè. Người mang phố tới là chủ phố, mọi công trình có sẵn là của người đó. Phố riêng vẫn còn nguyên ở máy; từ đó hai phố đi riêng. Máy chủ không bao giờ ghi đè một phố đã có.
- **Rớt mạng thì tự vào lại** (`play/line.ts`, `packages/net/src/host.ts`): trang im tiếng 5 giây hay đứt hẳn thì hiện "Mất mạng. Đang nối lại với phố…", thử lại sau 0,5 giây rồi thưa dần tới 5 giây một lần, và thử ngay khi có mạng trở lại hoặc khi mở lại màn hình điện thoại. Trang đang ẩn thì chờ bao lâu cũng được; trang đang mở thì thôi sau 40 lần. Lúc chưa thấy phố, nút Dừng (phím Esc) vẫn mở được và chỉ còn cài đặt với "Về màn hình đầu". Phố giữ nguyên đậu ấy 45 giây, cả thùng đang ôm lẫn ghế đang ngồi, bạn bè thấy "(mất mạng)" cạnh tên. Về trễ hơn, hay máy chủ vừa khởi động lại, thì đậu đứng đúng chỗ cũ trong vòng 30 phút, còn thùng nằm dưới chân. Tải lại trang hay điện thoại tự đóng trang giữa chừng cũng vào thẳng phố cũ; bấm "Về màn hình đầu" mới là rời hẳn. Cùng một phố mở ở hai thẻ là hai đậu.
- **Phố riêng chơi ở một tab**: mỗi lần lưu có một dấu riêng (`play/link.ts`), tab nào thấy bản lưu mang dấu lạ thì không ghi đè. Mở phố ở tab thứ hai rồi bấm chơi thì tab trước dừng, về màn hình đầu và nói vì sao; bấm Chơi tiếp ở đó là mở lại bản mới nhất. Tab ẩn đi thì lưu ngay, còn đứng ở màn hình đầu thì không lưu gì.
- **Nhấc và ném**: ngắm bạn, bấm E để nhấc lên đầu, chuột trái để ném. Đậu bị ném bay theo trọng lực thật; phố giữ kỷ lục ném xa. Ăn cơm nắm thì ném mạnh hơn. Đậu chồng được thành tháp.
- **Không ai bị giữ ép**: đang bị nhấc thì bấm Space là nhảy ra.
- **Máy cũng chơi được**: tay kẹp gắp cả đậu, nên cẩu bốc được người, mâm xoay gắn tay kẹp thành máy ném đậu và được tính kỷ lục.
- **Đặt vào ghế**: đang nhấc bạn mà bấm E vào ghế lái thì bạn ngồi vào đó.
- **Không nhấc nhầm**: bạn đứng chắn trước món mà nhãn hướng dẫn đang chỉ (bếp, thùng hàng, ghế lái) thì E vẫn vào món đó, nhìn trúng bạn cũng vậy. Muốn nhấc bạn lúc ấy thì bấm R đổi món.
- **Mời ăn, bôi, rửa**: món ăn, xà phòng, hồ dán, nước ngọt đều dùng được lên bạn hoặc lên chính mình (phím R). Đậu dính xà phòng thì trượt chân và không ai ôm nổi; đậu dính hồ thì đi chậm nhưng không trượt trên băng. Tác dụng 25 giây, xuống biển là trôi.
- **Khiêng chung**: hàng nặng thì bấm E, máy chưa có móng thì bấm K, bao nhiêu đậu cùng nắm cũng được. Mỗi đậu gánh chừng 35 kg (ăn cơm nắm thì 56 kg), đủ tay thì đồ nhấc khỏi mặt đất. Thùng sắt 70 kg cần hai đậu, máy bay chở hàng cần ba, xe thồ 200 kg cần sáu (ăn cơm nắm thì bốn). Lực đặt đúng chỗ tay nắm nên một người chỉ nhấc được một đầu; đi ngược nhau thì tuột tay. Đứng cách vài bước mà bấm thì đậu tự bước tới. Khiêng đồ nặng thì bước chậm lại, hàng tự xoay về dọc hướng đi nên qua được cầu thang rộng 1 m, và chân không bước hụt khỏi mép trừ khi nhảy. Thử hai đậu đi vụng, không ai nhìn ai, khiêng chuông lên chòi: luật cũ tới nơi 22 trên 48 lượt, luật này gần như lượt nào cũng tới.
- **Chỉ chỗ** (L, chuột giữa, hoặc nút Chỉ chỗ): cả phố thấy dấu sáng màu của bạn ở nơi đang ngắm, kèm tên món đồ và khoảng cách, trong 8 giây.
- **Tới chỗ bạn ấy**: trong nút Dừng, chọn tên bạn là tới ngay cạnh, kể cả khi bạn đang trên thuyền. Tay phải trống, đang đua thì không được, mỗi 10 giây một lần. Bạn ở xa hơn 26 m có mũi tên và khoảng cách trên màn hình.
- **Đứng sát cho ấm**: mỗi bạn trong vòng 1,35 m bớt lạnh 5 °C, tối đa ba bạn; ôm một con vật thì thêm 4 °C.

Luật nằm ở `packages/sim/src/friends.ts`, `haul.ts` và `mates.ts`.

### Trò chuyện

Bấm Enter (điện thoại: nút bong bóng, có chấm hồng khi có tin mới) là mở khung ở góc trái: các dòng cũ, tám câu nói sẵn, ô để gõ. Game không dừng, chuột được thả ra; Enter là gửi rồi chơi tiếp, Esc là về phố mà chữ đang gõ dở vẫn còn, mũi tên lên gọi lại câu vừa rồi.

- **Bong bóng trên đầu**: đậu nói từng chữ, miệng mấp máy, giọng lí nhí cao thấp theo màu của mình. Bong bóng ở lại vừa đủ để đọc (2,6 giây cộng 0,06 giây mỗi chữ, nhiều nhất 9 giây), ai đứng gần thì được đặt trước, người sau xếp lên trên. Xa quá 45 m thì chỉ còn dòng chữ ở góc. Bong bóng của chính mình dạt sang bên, không che chỗ đang ngắm. Đang gõ thì trên đầu có ba chấm.
- **Câu nói sẵn** đi kèm biểu cảm: "Qua đây nè!" thì vẫy tay, "Đi thôi!" thì nhảy, "Ha ha ha" thì múa.
- **Chỉ chỗ mình** gửi nơi đang đứng, người nhận bấm một cái là có cờ dẫn tới đó.
- **Bấm vào tên** trong khung: tới ngay cạnh người ấy, hoặc ẩn tin của họ (chỉ ở máy mình, bấm lại là hiện).
- **Gõ tiếng Việt**: chữ đang ghép dở (Telex, VNI) được ghép xong rồi mới gửi, bấm Enter một lần là đủ.
- **Người vào sau** thấy 30 dòng cuối trong vòng 30 phút. Máy chủ chỉ giữ trong bộ nhớ, không ghi vào phố và không ghi ra tệp nào; tắt máy chủ là hết.
- **Không ngập tin**: nói liền được năm câu, sau đó 2,5 giây một câu. Mỗi câu nhiều nhất 120 chữ; ký tự vô hình, ký tự đảo chiều chữ và chồng dấu bị bỏ.

Chưa làm, và phải có trước khi mở ra internet: lọc từ xấu, báo cáo người chơi, tắt trò chuyện cho trẻ em.

Luật nằm ở `packages/net/src/gossip.ts`, màn hình ở `apps/web/src/ui/chatter.ts`.

### Phố của ai

- Đậu đầu tiên vào một mã phố là **chủ phố**. Trình duyệt giữ một khoá bí mật nên lần sau vào lại vẫn đúng là mình; tệp lưu của phòng chỉ giữ dấu băm của khoá, và không bao giờ gửi cho người khác.
- Mỗi công trình nhớ ai làm ra nó, còn nguyên sau khi máy chủ khởi động lại.
- Chủ phố chọn một trong hai luật ở nút Dừng: **Ai cũng sửa** (mặc định, hợp với nhóm bạn) hoặc **Đồ ai nấy sửa**. Ở luật thứ hai chỉ người làm, người được họ cho phép và chủ phố mới xây thêm, tháo, nối dây, sơn, giữ hay thả máy được. Lái xe, chất hàng, bấm nút vẫn dùng chung.
- Xây sát đồ của người khác thì thành công trình riêng, hai bên không dính vào nhau.
- Chủ phố mời ra được một đậu, 10 phút sau đậu đó mới vào lại được.

Luật nằm ở `packages/sim/src/deeds.ts`.

## Buôn bán: quầy hàng của người chơi

Bán thẳng ở sạp chỉ được 50% giá, và không bao giờ quá tiền nguyên liệu rẻ nhất để làm ra món đó (`shop.ts`), nên mua đồ về chế rồi bán lại ngay cho sạp thì không lời. Muốn lời thì tự mở **quầy hàng**: xây ở đâu cũng được, gắn lên xe thì thành xe bán rong (có sẵn bản vẽ).

- **Khách mua theo nhu cầu lúc đó**: nhiệt độ không khí thật quyết định trà đá hay trà nóng, giờ ăn quyết định cơm và mì, thợ rèn cần xà phòng, pháo màu chỉ bán được ban đêm.
- **Càng xa trả càng cao**: Bến Xưởng, Chợ Đêm ×1; Đồi Gió ×1,4; Làng Chài ×1,5; Đảo Lửa ×1,9; Đảo Băng ×2,1; Đảo Mây ×2,8. Mua ở sạp rồi bán lại ngay tại chỗ với giá Vừa thì không lời.
- **Tự đặt giá** (80% tới 220%): thứ đang cần gấp thì bán đắt vẫn chạy, thứ có cũng được thì khách bỏ đi.
- **Khách biết chán**: bán liền một món ở một nơi thì nhu cầu giảm, vài phút sau mới hồi. Nên bày nhiều món, đi nhiều nơi.
- **Hàng phải tự chở**: kho chung chỉ với tới quầy ở Bến Xưởng và Chợ Đêm. Nơi khác phải đóng thùng (10 phần, 12 kg) rồi chở bằng xe, thuyền, máy bay; đặt thùng sát quầy là tự xếp lên. Băng chuyền đưa thùng tới quầy cũng được.
- Buổi tối quầy cần đèn sáng trong vòng 6 m, không có đèn thì chỉ còn 30% khách.
- Quầy đang lăn bánh hoặc treo cao quá 3 m thì không ai mua.

Luật nằm ở `packages/sim/src/trade.ts`.

### Khách quen

Năm người ở năm đảo cần hàng đều mỗi ngày trong game. Nhận mối trong sổ (**J**, mục Khách quen), đặt thùng vào vòng ở chỗ họ là họ nhận và trả Xu ngay.

| Ai | Ở đâu | Nấc 1 | Nấc 2 | Nấc 3 |
| --- | --- | --- | --- | --- |
| Cô Ba | Đồi Gió | 1 cơm nắm | 2 trà nóng | 3 món hầm |
| Ông Năm | Làng Chài | 1 cơm nắm | 2 trà đá | 3 cơm chiên |
| Bà Tuyết | Đảo Băng | 1 trà nóng | 2 than | 3 món hầm |
| Chị Than | Đảo Lửa | 1 trà đá | 2 xà phòng | 3 nước ngọt |
| Sư thầy Mây | Đảo Mây | 1 trà nóng | 2 kẹo | 3 cơm chiên |

Số trong bảng là số thùng mỗi ngày, một thùng mười món. Nấc 1 cần đủ hai ngày, hai nấc sau ba ngày.

- **Lỡ ngày nào cũng không mất gì.** Các ngày đã đủ vẫn còn, nghỉ bao lâu quay lại cũng được. Ngày mới bắt đầu lúc 6 giờ sáng.
- **Chở bằng gì cũng được**: ôm đi bộ, xe, thuyền, máy bay, kể cả máy không có ai ngồi. Họ trả cao hơn khách ở quầy 30%.
- **Thùng dư cứ để trong vòng**, hôm sau họ lấy tiếp.
- **Khách đầu tiên có nhãn dẫn từng bước**: mua gì, đặt bếp ở đâu, nấu gì, đóng thùng, ôm tới đâu, và làm gì trong lúc chờ sáng.
- **Bếp nhớ khách cần gì**: mở bếp là thấy ai cần món nào, mỗi mẻ gồm những gì, cần mấy mẻ. Cùng một nút lần lượt là Mua đủ, Cho vào nồi (đủ nguyên liệu, đúng lửa), Nấu, rồi Đóng thùng. Hai khách gần nhất hiện trước.
- **Đi chung thì chia khâu**: người lo làm hàng, người lo chở. Thẻ của khách ghi mỗi người đã góp bao nhiêu thùng. Ai rời phố thì khâu đó trống lại cho người khác.

Luật nằm ở `packages/sim/src/regulars.ts`, lời dẫn ở `apps/web/src/play/dealing.ts`.

### Đảo lớn dần

Giao đủ một nấc thì đảo đó có thêm sạp, nhà, người bán, người mua và dây đèn, mỗi đảo ba nấc. Chúng nhô lên khỏi mặt đất lần lượt từng món, có tiếng gõ, và ở lại luôn. Chỗ nào người chơi đã xây hoặc đang có ai đứng thì món đó đợi tới khi trống. Mở lại phố cũng theo luật đó: món nào vừa có người xây sát bên, trong khoảng 0,6 m, thì lần mở sau nó nhường chỗ, dọn trống là nó lên lại.

Phố nhớ từng món theo số thứ tự trong `packages/sim/src/growth.ts`, nên danh sách đó chỉ được thêm vào cuối, không chen giữa và không xoá.

### Xưởng tự chạy

Muốn khỏi làm tay thì nối ba thứ có sẵn thành một dây:

1. **Bếp có tín hiệu** nấu lại đúng món vừa nấu, 6 giây một mẻ.
2. **Máy đóng thùng** lấy mười món trong kho thành một thùng, 4 giây một thùng, đẩy ra theo mũi tên. Chỗ ra còn thùng thì nó đợi. Chỉ chạy ở Bến Xưởng và Chợ Đêm, vì kho chỉ với tới đó.
3. **Máy bay chở hàng** tự bay giữa hai cờ hiệu, đậu mỗi đầu 5 giây.

Băng chuyền giữ hàng ở giữa băng, nên rẽ góc không cần xây tường, đồ tròn như dưa hấu cũng không lăn ra ngoài.

Hết nguyên liệu, hết điện hay đầy hàng thì cả dây dừng và nói lý do, có lại thì chạy tiếp. Sổ bản vẽ có sẵn Trạm đóng thùng và Máy bay chở hàng.

Bộ lái tự động hạ cánh theo ba bước: dừng ở trên cao, dò quanh cờ xem chỗ nào đỡ được đủ bốn chân, rồi mới hạ. Đang đợi thì quạt vẫn chạy để gió không đẩy đi. Ở nhà nó tìm thùng có người đang chờ trước, đồ rơi vãi sau. Chạy thử 30 phút ở bốn lúc khác nhau trong ngày: 61 trên 61 chuyến có hàng, không lần nào đậu xuống nước.

**Có nhãn dẫn tới một xưởng như vậy.** Phố lên cấp 4 và đã có một mối quen thì thẻ của khách đó có nút **Để máy tự chở**. Nhãn dẫn từng bước: dựng trạm, chọn món, nấu đủ một thùng, dựng máy bay chở hàng, chỉnh kênh, cắm cờ giữa vòng của khách. Bước nào có sẵn thì bỏ qua, và mỗi lúc chỉ dẫn cho một khách. Đi chung thì người ở nhà dựng máy, người ở đảo cắm cờ.

Cờ nào cũng bắt đầu ở kênh 1, mà máy bay tới lá gần nhất cùng kênh. Vì vậy lời dẫn tự tìm một kênh chưa ai dùng, rồi nhắc chỉnh cả cờ lẫn máy sang kênh đó. Thùng đầu tiên tới nơi mà không ai ôm hay lái là một phát hiện trong Sổ khám phá: Xưởng tự chạy.

Luật nằm ở `packages/sim/src/works.ts` và `packages/sim/src/autopilot.ts`, lời dẫn ở `apps/web/src/play/automating.ts`.

## Điều khiển

Máy tính dùng chuột hoặc trackpad cùng bàn phím. Rê chuột hay vuốt hai ngón là nhìn quanh, nhấc ngón lên thì khung nhìn dừng êm ngay chỗ đó chứ không trôi tiếp như khi cuộn trang; lăn chuột hay chụm, xoè hai ngón là gần, xa (lúc xây là nâng, hạ); phím − và = làm việc y như con lăn; ← → xoay người khi đi bộ, bẻ lái khi lái máy. Trang tự nhận ra con lăn hay trackpad từ chính các lần cuộn (`play/scroll.ts`). Nhận nhầm thì chọn tay trong Cài đặt, cùng chỗ với đảo chiều lên xuống và tắt gia tốc chuột của máy.

Cảm giác tay mỗi người một khác, nên trang "Chuột, camera, zoom" trong Cài đặt có thanh trượt riêng cho từng thứ: chuột, vuốt hai ngón, phím ← →, nhìn lên xuống so với nhìn ngang, zoom, độ êm khung nhìn và góc nhìn rộng. Các độ nhạy đi từ 20% đến 500%, 100% nằm giữa, mỗi nấc nhanh hơn nấc trước 2%; gõ thẳng con số cũng được, và "Đặt lại" đưa tất cả về như ban đầu. Độ êm 0% là khung nhìn theo tay ngay, càng cao càng lướt êm và trễ hơn, nhưng luôn đi đúng quãng tay đã đi. Zoom nhanh đến mấy cũng dừng sau lưng đậu, lăn thêm một lần nữa mới vào mắt. Lúc xây, một nấc lăn vẫn là một nấc nâng hạ, dù zoom chỉnh thế nào.

**Khung nhìn không làm ai say.** Say là khi hình tự chuyển động mà tay không làm gì, nên mọi thứ tự đẩy khung nhìn đều phải khởi hành êm, tới nơi êm và không bao giờ nhanh; cái gì chỉ là việc của con đậu thì khung nhìn không theo:

- Đậu nhảy, lên bậc hay xóc trên xe thì đậu nhấp nhô trong hình, còn khung nhìn gần như đứng yên (nhảy 1 m, khung nhìn nhích 2 cm; bung đèn thì theo từ từ). Nhìn từ mắt đậu thì theo đúng như thật, để nhảy lên còn ngó được qua tường.
- Đu trên một sợi dây buông thì đậu đu trong hình, còn khung nhìn lùi ra thêm 3 m, đang zoom gần thì lùi tới 7,6 m, và ở lại gần giữa nhịp đu: đậu lên xuống 4,7 m thì khung nhìn lên xuống 1,3 m, gia tốc dưới 10 m/s². Buông tay hay chạm đất thì khung nhìn về lại sau lưng đậu trong khoảng một giây. Có tường chắn giữa nhịp đu và khung nhìn thì khung nhìn đi theo sát như thường, vì đứng xa mà đậu khuất sau tường thì phải nhảy một bước dài.
- Bờ đất, tảng đá đội khung nhìn lên thành một con dốc thoải chứ không thành bậc.
- Lúc trò chuyện, lái xe, cưỡi rồng, kéo co, khung nhìn tự xoay thì tăng tốc và dừng dần, không quá 1,5 rad/s, xe lắc nhẹ thì bỏ qua.
- Nổ rung, chạm đất nhún, chạy nhanh giãn hình đều nằm ở thanh "Rung, giật khung hình" và mặc định là 0; ai thích mạnh thì kéo lên.
- Hình đi đều theo đồng hồ: thế giới bước 60 lần mỗi giây, mỗi khung hình chiếu đúng thời điểm của nó giữa hai bước (chơi mạng: giữa hai bản tin). Chuột và trackpad báo lệch nhịp với màn hình, nên mỗi khung hình nhận phần tay đã đi trong đúng quãng thời gian của nó, chậm hơn tay nhiều nhất 14 ms, không mất và không thêm chút nào.

Phần này nằm ở `play/calm.ts`, `play/hand.ts` và `packages/net/src/mirror.ts`.

Điện thoại, máy tính bảng thì ngón trái kéo để đi (kéo hết cỡ là chạy, trên xe là lái; đang cầm đèn rước thì kéo hết cỡ vẫn là đi bộ, vì chạy thì nến tắt), ngón phải kéo để nhìn, còn các việc làm được lúc đó hiện thành nút bấm ở góc phải. Mọi gợi ý phím trên màn hình đều có nút tương ứng, và lời dặn gọi tên nút thay cho tên phím; hoàn tác, biểu cảm và trợ giúp nằm trong nút Dừng, trò chuyện có nút bong bóng riêng ở hàng trên khi trong phố có bạn. Màn hình thấp (dưới 380 điểm) thì bảng Linh kiện xếp màu sơn thành một hàng vuốt ngang để thấy đủ hai hàng linh kiện, nút "Cầm lên" luôn nằm trong tầm mắt; thẻ khám máy đứng chung cột với đơn đang làm, và nhãn vàng không chui xuống dưới hàng nút trên cùng.

Câu của luật chơi viết cho bàn phím ("Lại gần bấm E"). Trên điện thoại, `ui/thumbs.ts` đổi tên phím thành tên nút ("chạm nút vàng") ở mọi câu báo, thẻ linh kiện, bản vẽ và đơn; có bài kiểm giữ cho không câu nào còn sót phím. Thẻ báo thiếu nhiều nguyên liệu mà hết chỗ thì chỉ kể hai món đầu.

## Số thật đang dùng

| Thứ | Giá trị |
| --- | --- |
| Phao | chiếm 120 lít mỗi khối, nâng 118 kg |
| Bánh mô-tơ | 750 W, 170 N·m |
| Đường lên Đồi Gió | chỗ dốc nhất 25° |
| Quạt đẩy | 125 N, 1.500 W mỗi quạt |
| Buồm | 4,3 m², chừng 120 N khi gió 5 m/s thổi thẳng vào |
| Thuyền buồm | khoảng 3,5 m/s ngoài khơi |
| Tời | 800 W, kéo tối đa 1.500 N |
| Dây câu | guồng nhả ở 42 N, đứt ở 60 N |
| Pin lithium | 500 Wh mỗi khối, xả tối đa 3.000 W |
| Tua-bin gió | công suất theo luỹ thừa ba của tốc độ gió |
| Quá trình chậm (nhiệt, sạc) | chạy nhanh gấp 60 lần |
| Một ngày | 24 phút thật |

## Kinh tế và hệ sinh thái Starlight

- Trong game chỉ có **Xu**, kiếm bằng giao hàng, tiêu cho nguyên liệu. Xu là tiền chơi, không đổi ra tiền và không nối với Credit.
- Credit, quota, shop và auction của Starlight **chưa nối vào game**. Khi nối, hướng đã chọn là bán đồ trang trí do hệ thống bán, không bán sức mạnh, và không cho người chơi mua bán vật phẩm bằng tiền thật (Nghị định 147/2024/NĐ-CP). Cần luật sư xem trước khi mở bán.
- Cổng Starlight Arcade ở Chợ Đêm mở trang arcade ở thẻ mới.

## Kỹ thuật

- `packages/sim` là luật chơi duy nhất, chạy giống nhau ở trình duyệt, máy chủ và kiểm thử.
- Chơi một mình: `Host` chạy ngay trong trang. Chơi chung: `Host` chạy ở máy chủ, 20 ảnh chụp trạng thái mỗi giây, trình duyệt nội suy trễ 0,11 giây.
- Trang tự tìm máy chủ ở đúng máy đã mở trang, nên một bản dựng chạy được dưới mọi tên và số của máy ấy (`play/where.ts`). Máy chủ mở ra mạng nội bộ chỉ nhận trang lấy từ chính nó (`ALLOWED_ORIGINS=near`): trang web lạ mà ai đó trong mạng đang xem không chen vào phố được. Danh sách phố đang chơi cũng chỉ kể trong mạng nội bộ; máy chủ mở cho cả thế giới thì giữ kín mã phố.
- Mọi lệnh từ trình duyệt đi qua `parseClientMsg` và `parseCommand`; có kiểm thử bắn 40.000 lệnh ngẫu nhiên.
- Mô hình dựng hoàn toàn bằng kịch bản Blender trong `tools/art`, không dùng `game_assets`, không tốn credit dịch vụ ngoài.
- **Đồ bày biện của phố** nằm riêng trong `dress.bin`, tải sau khung hình đầu nên vào game không chậm thêm: tám sạp là tám nghề (trái cây, hải sản, vải lụa, đồ chơi, phở, gia vị, hoa tươi, gốm sứ), bốn xe đẩy bán chè, bánh mì, trà đá, kẹo bông; mỗi nhà một chủ với câu đối, số nhà, chiếu chùi chân và đồ nghề riêng; bảng tin có tin để đọc; cổng có tên. Người chơi không chạm được vào chúng nên máy chủ không cần biết.
- **Mặt đất nhìn từ tầm chân** (`gfx/ground.ts`): khe đá mọc rêu, viên đá mẻ góc, vài viên nứt, cỏ ngả lên hàng đá ngoài cùng; sân Bến Xưởng là tranh khảm gốm men, vòng sóng quanh hình hạt đậu. Tuyết có gờ do gió chải và hạt lấp lánh khi mắt đi qua, Đảo Lửa có cát đen lấp vào kẽ đá. Mức Nhẹ chỉ giữ tranh khảm. Chỗ tuyết đã phủ kín thì không tính gì ở dưới (`shut`).
- **Mỗi loại ô đất một shader** (`gfx/parts.ts`): shader dài thì card chạy chậm ở mọi điểm ảnh, kể cả khi bỏ qua đoạn không dùng, nên ô đất ngoài Đảo Lửa không mang dung nham, ô không có sân lát thì không mang sân. Có tám loại ô: biển, băng, lửa, cát, sân Bến Xưởng, đường và Đồi Gió, sân chợ, phố chợ. Mỗi loại là một shader phải dựng lúc vào phố nên không chia nhỏ hơn; card bắt đầu dựng chúng ngay khi file mô hình còn đang tải (`lay` trong `main.ts`), và lúc đó phải có sẵn trời và một vật đổ bóng, thiếu một thứ thì thành shader khác, dựng xong lại bỏ. Vẽ thêm thứ gì chỉ có ở một nơi thì ghi nơi đó vào `parts.ts` và bọc đoạn GLSL trong `#ifdef`.
- Tối đến mỗi sạp thắp hai đèn nhỏ, mỗi xe đẩy một đèn, lần lượt từ khoảng 18 giờ 05 (`view/dress.ts`). Đèn lồng lớn vẫn là phần thưởng của cốt truyện.
- **Đậu** (`tools/art/beans.py`, `view/beans.ts`, `view/face.ts`): thân có gân như vỏ đậu, mặt là một mảng cong riêng với mắt, mí, mày và miệng đổi theo việc đang làm; găng có ngón, giày có đế và dây buộc. Tay không nối với thân nên `beans.test.ts` canh cho mọi tư thế: hai tay trong tầm với và không che mắt. Quần áo nằm trong `dress.bin`, hiện ra sau khung hình đầu một nhịp.
- Thứ gì đứng nhiều lần trong phố, đậu và quần áo của đậu có thêm một bản nhẹ (`.far`). Mắt thấy bản nhẹ từ khoảng cách mà tam giác của bản đầy đủ chỉ còn một hai điểm ảnh (`span` trong `view/batches.ts`), còn bóng đổ thì dùng bản nhẹ: hai bản nằm chung một bộ đệm, tầng bóng chỉ vẽ phần nhẹ (`dark` trong `gfx/kit.ts`). Đồ dệt hoa văn như khăn rằn, mũ len phải giữ nhiều tam giác hơn, ít quá thì hoa văn vỡ thành đốm. Bản nhẹ của bộ phận máy không rút gọn từ bản đầy đủ, vì rút gọn làm mất hẳn mặt phẳng và rách vạch chia: chính hàm vẽ đó chạy lại lần nữa, bỏ những gì nhỏ hơn một điểm ảnh ở khoảng cách đổi bản, còn mảng tối thì lấy từ bản đầy đủ (`light` trong `tools/art/kit.py`). Bề mặt nhìn gần có vân mịn hơn, cạnh sờn, bụi ở chân tường, rêu trên đá; mức Nhẹ bỏ lớp này.
- **Càng xa càng ít tam giác** (`gfx/thin.ts`, `gfx/thinner.ts`): mỗi mẫu và mỗi ô đất có tới tám bậc nhẹ dần, bậc sau cho bề mặt xê dịch gấp rưỡi bậc trước và chỉ được dùng khi độ xê dịch đó nhỏ hơn nửa điểm ảnh. Các bậc không nằm trong file `.bin`: lần đầu cần tới, một luồng nền tính ra từ chính mẫu đó, chưa xong thì vẽ bản đầy đủ. Tính xong, nó tự vẽ mẫu từ bảy phía (`gfx/glance.ts`), so từng ô 2 và 5 điểm ảnh với bản đầy đủ, chỗ nào nhìn khác thì giữ nguyên các góc ở đó rồi làm lại. Vì thế thêm mẫu mới không phải làm gì thêm. Cờ, cá và mực giữ đủ góc vì shader còn uốn chúng (`LIVELY`): thêm chất liệu biết uốn mới thì ghi vào đó, bài test sẽ nhắc. Rong chỉ uốn theo độ cao, nên độ uốn được tính vào phép giảm (`drift`): nhẹ đi mà vẫn mềm. Một lô vẽ theo bản gần mắt nhất của nó. Bậc xa nào không ngắn hơn bậc gần thì dùng luôn danh sách của bậc gần.
- **Bộ phận máy** nằm trong `drives.py`, `power.py`, `chips.py`, `workshop.py`, `aloft.py` (buồm, bánh lái, hai loại bóng), hàng hoá trong `cargo.py`, chi tiết dùng chung (bu lông, nhãn, dây, đèn báo) trong `fittings.py`. Chỗ nghỉ của phần động ghi một lần trong bảng `REST` ở đó, đi theo `kit.bin` vào game: máy đang chạy, bóng mờ lúc đặt, ảnh bản vẽ và icon đều đọc chung bảng này (`view/pieces.ts`).
- **Bóng bay đứng theo gió** (`view/works.ts`): quả bóng luôn hướng lên trời dù máy nghiêng, ngả theo gió đúng bằng tỉ lệ giữa lực cản và lực nâng, giật lại phía sau khi máy vọt đi, và các quả buộc gần nhau thì đẩy nhau ra. Đây chỉ là hình: lực nâng trong luật chơi vẫn đặt ở chỗ buộc. Đêm xuống bóng heli sáng dịu như đèn lồng, bóng hydro thì tối vì cấm lửa, nên nhìn từ xa cũng biết quả nào nổ được. Buồm có dây kéo, thanh nẹp và cờ đuôi nheo riêng; căng tới đâu thì vải mở tới đó.
- Đèn báo nhỏ không có điện thì tối như hạt kính, có điện mới sáng, để giữa trưa vẫn nhìn ra máy bật hay tắt. Biểu tượng của mỗi bộ phận chụp đúng màu sơn mặc định của nó (`build.py` đọc bảng màu trong `parts.ts`).
- Trên các sườn dốc và mép biển có 230 tảng đá đặt theo luật (`crags.ts`): va chạm thật, tránh sân, đường, bến, mỏ, vòng đua. Đỉnh đá có rêu, tuyết hoặc bazan đen tuỳ đảo.
- **Vách đá có thớ** (`gfx/bake.ts`, lớp đá): đá xếp thành từng lớp ngang, mỗi khối trượt lệch một chút nên các lớp không khớp nhau qua khe; khe nứt chỗ hiện chỗ mất, có địa y khi nhìn gần. `gfx/slopes.ts` rải dương xỉ, dây leo, cỏ và đá vụn lên chỗ quá dốc cho cây lớn; đảo lửa chỉ có xỉ đen còn âm ỉ đỏ, đảo tuyết có đá đội tuyết. Dây leo đo mặt đất dọc theo chiều dài của nó: chỗ vách lõm vào thì dây ngắn lại hoặc không mọc (`slopes.test.ts`).
- **Đá rời cùng chất với vách** (`tools/art/stone.py`, `rocks.py`, `gfx/crag.ts`): mỗi tảng được mài từ một khối trên lưới mịn (cạnh tròn, thớ ngang, khe nứt) rồi mới giảm tam giác mà giữ hướng sáng của lưới mịn. Màu, rêu và tuyết do shader vẽ bằng chính lớp đá của vách. Đá tự đổi theo đảo nó nằm: Đảo Lửa thì sẫm và không rêu, Đảo Băng thì tuyết đọng mặt trên. Quặng nhận ra bằng dải màu chạy xuyên khối (gỉ đỏ, xanh đồng), đá vôi là các phiến trắng chồng nhau. Bụi cây và tảng đá trang trí không mọc sát chỗ khai thác.
- **Khúc gỗ** (`tools/art/wood.py`): vỏ là từng mảng có rãnh, mặt cưa có vòng năm và vết nứt; dùng chung cho ghế quanh bếp lửa, củi, đống gỗ, đế đe.
- **Nắng và gió trên biển** (`gfx/sea.ts`): nhìn từ xa, sóng nhỏ hơn một điểm ảnh nên vệt nắng vẽ bằng từng đốm loé rời nhau (`glitter`), dày ở giữa và thưa dần ra rìa; trước đây nó là một mảng trắng phẳng. Trời nhiều mây thì vệt nắng tắt. Gió nằm không đều trên mặt nước: vệt nước lặng, sáng hơn, kéo dài theo gió (`calm`), và mảng gợn sẫm chạy qua (`paw`); trong vệt lặng nắng gom lại, chỗ gợn nắng toả rộng. Nhiễu cho các thứ này đọc từ một ảnh chấm 256×256 (`n1`), rẻ bằng một phần tư so với tính bằng `sin`; riêng chỗ bẻ cong sóng vẫn tính đủ (`n2`) vì ảnh chỉ có 256 mức.
- **Chân trời khi bão tuyết** (`airTame` trong `gfx/air.ts`): trời quang thì trời bị ép dưới ngưỡng loé sáng, trời kín mây thì không, để trời sáng đúng bằng lớp sương phủ trên cảnh vật. Nếu ép cả hai trường hợp thì bão tuyết hiện một dải tối dọc chân trời.
- **Tuyết giữa trưa nắng**: màu sáng nhất của tuyết và cát được uốn cong dần lên gần trắng (`finalDiffuse` trong `gfx/air.ts`) thay vì tràn ngưỡng loé sáng, nên sườn tuyết vẫn còn nếp chứ không thành một mảng trắng. Trên đó có hai cỡ nếp (`drifts()` trong `gfx/ground.ts`): dải tuyết rộng nhìn thấy từ xa, chỗ trũng ngả xanh, và gờ nhỏ do gió chải khi lại gần.
- **Dấu trên tuyết, cát và tro** (`gfx/prints.ts`, `view/prints.ts`): mọi thứ đi hay lăn đều để lại vệt của riêng nó: giày của đậu, chân gà vịt, móng heo, gân lốp xe, rãnh quả tuyết, hố khi rơi mạnh. Dấu được đóng vào một tấm bản đồ quanh mắt nhìn, chia 8 × 8 ô; đi tới đâu ô xa nhất được dùng lại tới đó, nên bản đồ không phải chép đi chép lại. Chỗ nào sâu hơn thì thắng, nên đi nhiều lần thành lối mòn. Ngày lặng dấu còn chừng bốn phút, trên Đảo Băng gần ba phút vì lúc nào cũng có tuyết bay, bão tuyết thì nửa phút; sóng xoá ngay. Cỏ và sân lát đá không in dấu. Đảo Băng và bãi biển Làng Chài có sẵn vệt cũ (`oldTracks`): lối quanh bếp lửa, vệt xe trượt, ván trượt, cáo, thỏ, hải âu. Mức đồ hoạ thấp không có dấu.
- **Tiếng bước chân** (`play/steps.ts`): mỗi lần bàn chân chạm đất là một tiếng, đúng lúc dấu giày in xuống: cỏ sột soạt, tuyết lạo xạo từng hạt, cát mềm, tro giòn, đá và ván gỗ lộp cộp, mép nước bì bõm; trời mưa thì đá, cỏ và gỗ kêu lép nhép. Sàn do người chơi xây kêu theo vật liệu của nó: móng, gạch và kính như đá, khung sắt và tấm thép kêu coong, băng thì lách cách, còn lại như ván gỗ; sàn nghiêng hay đang chạy cũng vậy. Chạy thì nặng chân hơn, nhảy xuống thì hai chân cùng chạm. Bạn chơi chung ở trong vòng 15 m nghe được từ đúng phía họ đang đi, nên ai lại gần sau lưng cũng biết.
- **Tuyết đọng trên đồ vật** (`gfx/air.ts`) nằm thành từng gò mềm: chỗ trũng ngả xanh, mép tuyết tròn lại, nhìn gần thấy hạt. Tính một lần nhiễu ra cả độ cao lẫn độ dốc nên không chậm hơn trước. Trăng trên gợn nước gần mắt là những vệt mềm có lõi sáng, không còn là mảnh trắng gắt.
- **Sóng tràn bờ** (`gfx/swash.ts`): sóng chạy vào tới mép nước thì tràn lên cát rồi rút xuống. Mép nước trắng bọt, bọt thủng lỗ dần rồi chỉ còn sợi; chỗ sóng quay đầu để lại một vệt bọt mỏng, cát vừa ướt thì sẫm và loáng ánh trời một lúc. Có đợt nhỏ, lâu lâu một đợt lớn, trời bão thì sóng lên cao hơn. Mặt biển và mặt đất tính cùng một nhịp và cùng một hoa văn bọt, nên không thấy đường nối giữa hai bên.
- **Lá sát mắt**: khi máy quay lọt vào tán cây, lá và cành thông cách mắt dưới 1,35 m không vẽ nữa để khỏi che hình; bóng của chúng trên đất vẫn còn. Phần này tính ngay ở đỉnh tam giác (`APART` trong `gfx/material.ts`) nên không tốn thêm vật liệu.
- **Sân làng chài** (`gfx/hamlet.ts`, mô hình ở `tools/art/beach.py`): từ cầu tàu có lối ván cũ chìm nửa trong cát, rẽ ba nhánh tới ba căn chòi. Hai bên lối là nong phơi cá, tôm, mực, lưới trải phơi, giỏ cá, hũ bẫy bạch tuộc, phao thuỷ tinh, dừa và một lâu đài cát. Đi trên ván thì tiếng chân là tiếng gỗ. Không món nào cản đường, và xây gì lên đó thì chúng tự nhường chỗ.
- **Hồ băng** (`packages/sim/src/ice.ts`, `gfx/pond.ts`) nằm sau hai nhà tuyết: mặt băng phẳng ở độ cao 3,9 m trong một bờ tuyết thấp, trên đó một tấm va chạm mỏng gần như không ma sát. Đậu chạy rồi buông phím thì lướt thêm chừng 5 m, thùng hàng đẩy một cái là đi gần hết hồ; ai trượt cũng để lại vết xước trắng. Băng vẽ trong bộ tô mặt đất nên nhận bóng, đèn và sương như thường: nhìn xuyên xuống thấy vết nứt ăn sâu thành vách trắng, bọt khí đông cứng thành chồng, cá chép bơi chậm bên dưới; mặt băng soi bầu trời, đèn lồng và cực quang (`gfx/aurora.ts`, dùng chung với bầu trời).
- **Biển giông** (`gfx/sea.ts`): bọt trắng bám dọc theo ngọn của hai lớp sóng dài nhất, mép trước sắc và tan dần phía sau, đến theo từng đợt; gió lớn kéo bọt cũ thành vệt dài. Mép bọt răng cưa theo gió, và chỗ nào bọt yếu thì dải bọt cũng hẹp lại nên hai đầu thon dần (`capOf`). Nếu để sóng và vệt bọt thẳng băng, đầu cụt, thì nhìn từ trên cao chúng cắt nhau thành hàng rào.
- **Nền đất cắt ô** (`landTiles` trong `gfx/land.ts`): mặt đất chia thành ô 45 m, chỉ vẽ ô nằm trong tầm mắt, ô gần vẽ trước. Trước đây cả bản đồ là một khối 225 nghìn tam giác, lúc nào cũng vẽ hết. Ô ở xa còn 20 tới 40 % tam giác, mép ô giữ nguyên mọi góc nên hai ô khác bậc vẫn khít nhau.
- **Đảo trời** (`gfx/isle.ts`): thân đảo dựng từ các lớp đá gấp nếp và đứt gãy, thụt vào thò ra từng thớ, dưới đáy có bảy mũi đá nhọn. Rêu, dương xỉ và màn dây leo treo ở mép, chừa hai dòng thác. Phần đậu đứng và chạm vào vẫn đúng bằng khối va chạm: hình chỉ được thò ra tối đa 0,7 m, có test giữ. Mặt nào khuất hẳn trong khối đá khác thì bỏ, mặt ngoài vẽ trước.
- **Dây leo và quặng trên dốc**: dây leo (`vines` trong `tools/art/light.py`) là nhánh uốn lượn, chẻ đôi, lá hai thuỳ xoè nhiều hướng nên nhìn nghiêng không còn thành sợi kẽm. Từ 20 m trở ra dùng `p_vine2`, cùng các nhánh đó nhưng chỉ 144 tam giác. Đá và quặng ngả theo bốn phần năm độ dốc dưới chân (`leanOf` trong `view/world.ts`), cây cối vẫn mọc thẳng.
- Mọi thứ trong phố phải đứng trên đất: `town.test.ts` báo ngay khi có công trình lơ lửng hoặc lún quá 25 cm.
- Sân Bến Xưởng là vườn: quảng trường tròn khảm hình đậu, bốn lối đi, bốn thảm cỏ. Cỏ tự nhường chỗ khi có người xây lên.
- Đường nối các sân lát đá phiến, viên ngoài rìa mẻ dần vào cỏ; bãi cỏ trống có từng vạt cúc dại. `town.test.ts` giữ cho đồ trang trí không lấn vào lối xe chạy.
- Đêm hội đèn: dây lồng đèn dày hơn, mỗi đèn có quầng sáng mềm (`gfx/halo.ts`, một lệnh vẽ cho tất cả), hai đèn kéo quân có bóng ngựa và đậu xoay chậm. Ban ngày nắng át ánh đèn nên quảng trường không bị cháy sáng.
- Mây cụm là khối hơi nước 3D dựng sẵn bằng `tools/art/clouds.py`: ánh sáng được cho đi xuyên khối từ nhiều hướng rồi lưu vào hai ảnh, nhờ vậy trong game mây đổ sáng tối đúng theo mặt trời ở mọi giờ (`gfx/sky.ts`). Trừ chính mặt trời, không vùng trời nào sáng quá ngưỡng loé; bóng của mây lướt trên đất và mặt biển (`airCloud` trong `gfx/air.ts`).
- Hoa mọc thành từng vạt cùng màu, mép vạt có bụi cây và đá. Hoa xa quá 11 m và bụi cây xa quá 24 m dùng mô hình nhẹ.
- `gfx/sight.ts` chỉ gửi cho card đồ hoạ những vật camera thấy được hoặc có bóng đổ lọt vào khung hình. Mỗi tầng bóng chỉ vẽ những vật có bóng rơi vào tầng đó.
- **Nhịp hình** (`gfx/pace.ts`): hai hình liền nhau luôn cách nhau đúng một số lần quét của màn hình (60 hình một giây, trên màn 120 Hz cũng vậy), và cỡ ảnh tự chỉnh để card đồ hoạ luôn vẽ kịp. Hình đều và không phải xếp hàng chờ vẽ thì tay rê chuột mới thấy chính xác. Hình đều chưa chắc là tay không trễ: card hơi quá sức thì vẫn nhận hình đều đặn rồi để xếp hàng, mắt thấy chậm hơn tay tới 0,1 giây. Vì vậy sau mỗi hình có một dấu cho biết card đã vẽ xong chưa. Có trình duyệt báo dấu muộn dù card rảnh, nên chỉ tin dấu sau khi đã thấy tám hình liền đến đúng giờ mà gần như không phải chờ, và sau mỗi lần lui cỡ phải thấy lại như vậy. Bốn hình còn chờ mà hàng dài ra từ từ thì sau 0,2 giây là lui cỡ, lui vừa đúng phần card không kịp; hết cỡ để lui thì giữ hàng ngắn chứ không để dồn. Hàng dài vọt lên thì đợi 0,7 giây xem có tự hết không: tới chỗ mới card hay chậm một lúc vì nạp cảnh, mà lui cỡ đúng lúc nhiều hình đang chờ thì trang đứng lại 0,1 giây. Vấp lẻ vài hình không làm ảnh nhỏ đi; cỡ hợp với máy được nhớ cho lần sau. Máy yếu quá thì chuyển hẳn sang 30 hình đều thay vì lúc nhanh lúc chậm.
- **Mượt tới 120 hình** (Cài đặt, "Nhịp hình"; chỉ hiện trên màn từ 120 Hz): vẽ ở mọi lần quét thay vì cách một lần. Mức Nhẹ mặc định như vậy, mức Vừa và Đẹp thì người chơi tự chọn, vì ảnh nhỏ đi và mềm hơn. Mỗi nhịp nhớ cỡ ảnh riêng. Cỡ nhỏ nhất vẫn trễ quá 12 % thì khử răng cưa còn 2 mẫu mỗi điểm ảnh; vẫn trễ nữa thì tự về 60 đều với cỡ ảnh cũ, 15 phút sau mới thử lại, lần sau nữa lâu gấp đôi. Máy nóng, card chậm đi cũng đi theo đường đó. Chạy pin thì game giữ lựa chọn của người chơi; chế độ tiết kiệm pin của máy hạ màn hình xuống 60 Hz và game theo ngay. Dòng "Vừa rồi" trong Cài đặt cho biết 10 giây trước đó vẽ được bao nhiêu hình mỗi giây, bao nhiêu phần trăm đến trễ và độ nét còn bao nhiêu.
- **Một lượt vẽ cuối** (`gfx/finish.ts`): bóng mềm ở khe, quầng sáng, phơi sáng, góc tối, tông màu và độ nét được tính trong một lượt phủ màn hình duy nhất. Card tốn thời gian chở cả bức hình qua lại hơn là tính toán, nên bốn lượt riêng như trước chậm hơn 1 đến 2 ms.
- **Shader chỉ mang thứ mô hình có** (`traitsOf` trong `gfx/material.ts`): đoạn vẽ vân đá núi và lá theo mùa chỉ nằm trong shader của mô hình có đá, có lá. Đoạn mã dài làm chậm cả những điểm ảnh bỏ qua nó. `gfx/shade.ts` để mỗi điểm ảnh tự tính chỗ của nó trong tầng bóng cần xem, thay vì nhận sẵn số của cả ba tầng.
- Vùng tính bóng lấy theo cả bản đồ (`shadowCastersBoundingInfo` trong `gfx/stage.ts`). Để Babylon tự đo thì nó không thấy các vật vẽ theo lô, và buổi sáng mọi đảo ở xa phía mặt trời đều mất bóng.
- Nhìn về phía mặt trời thấp thì có **tia nắng** (`gfx/shafts.ts`): chỗ sáng quanh mặt trời được kéo dài ra khỏi nó trên một ảnh nhỏ bằng một phần tư rồi phủ lên ảnh cuối, nên lá, cột và mái nhà cắt nắng thành vệt. Trưa và đêm trăng chỉ còn thoáng qua; trời âm u, dưới nước, khi bịt mắt và ở mức Nhẹ thì không có. Chỉ tốn 0,2 đến 0,4 ms khi mặt trời nằm trong khung hình, lúc khác không tốn gì.
- Nắng ban ngày mạnh, ánh sáng trời yếu để khối và bóng rõ; 15 giờ nắng còn trắng, tới 16 giờ 40 mới ngả vàng. Ảnh được làm nét nhẹ ở bước cuối.
- Không gì được che người chơi: dây đèn treo cao quá tầm mắt, khách đi đường thu nhỏ khi lọt vào giữa ống kính và đậu (`room` trong `view/beans.ts`), dù quán tự cụp rồi bung lại (`shades` trong `view/town.ts`). Đi qua cổng thì ống kính luồn dưới xà hoặc vượt trên mái, êm chứ không nhảy lại gần (`duck` trong `play/lane.ts`). Chỉ vách rộng (nhà, tường khối của công trình đứng yên) mới chặn ống kính; cột, lan can, thùng, bảng lớn, xe, thuyền, cẩu và người thì không, xoay camera cạnh chúng không được giật. Ống kính dò trước hai bên và lướt vào trước khi chạm vách (`play/lane.ts`, `play/camera.ts`), **không bao giờ lao vào**: vật nào chen vào giữa ống kính và đậu thì tan thành lưới chấm quanh đường nhìn (`SEEN` trong `gfx/material.ts`; linh kiện nào thì `between` trong `view/machines.ts`, nhà nào thì `view/hiders.ts`: chỉ loại nhà đang chắn mới dùng shader tan, vì nó làm card chậm thêm tới 0,4 ms), nên ống kính có thể nằm trong tường tối đa 0,3 m trong 0,07 giây thay vì giật; đồ mảnh và cây nhỏ ở sát ống kính tự thu lại (`SLIM`, `SHY` trong `view/town.ts`). Khi lái máy, camera chỉ tự quay về sau xe khi chuột đã nghỉ 2,4 giây (`play/riding.ts`).
- Dung nham hắt sáng lên đá và lên người đứng gần; ban đêm cả Đảo Lửa ngả ấm (`lava` trong `view/ambient.ts`, `ember` trong `gfx/sky.ts`).
- Tin lớn và tin nhỏ nằm chung một cột (`.says`), tin nhỏ luôn ở ngay dưới tin lớn dù tin lớn dài mấy dòng.
- Mặt biển (`gfx/sea.ts`): 17 lớp sóng nhọn đỉnh, lớp nhỏ uốn lượn và dày mỏng theo từng mảng để vệt nắng không hiện hoa văn ô lưới, màu nước theo quãng đường ánh sáng đi trong nước, bọt chạy vào mọi bờ, nhìn từ dưới lên có khúc xạ và phản xạ toàn phần.
- Nước trong tới đáy khi đứng gần (chừng 40 m trở lại): nhìn từ trên xuống thấy rạn san hô, đàn cá, tàu đắm và ban đêm thấy sứa phát sáng; ra xa, nhìn xiên hoặc gặp bão thì nước đục dần thành màu biển. Vật dưới nước tự mất bớt màu đỏ theo độ sâu (`gfx/air.ts`) vì lớp nước chỉ có một độ trong cho cả ba màu. Mặt trời và mặt trăng in xuống nước gần thành nhiều đốm lấp lánh nhờ gợn sóng nhỏ hơn một gang tay (`fine`), không còn một mảng trắng.
- Dưới nước (`gfx/air.ts`): màu mất dần theo quãng đường ánh sáng đi trong nước, đỏ mất trước; vân nắng chạy trên đáy và trên lưng người bơi; tia nắng xiên theo hướng mặt trời thật. Vách đảo chìm dưới nước là đá, chỗ thoải là cát. San hô xa quá 14 m dùng bản nhẹ, quá 48 m thì nước đã che nên không vẽ. Tiếng trên bờ nghe đục đi khi đầu chìm (`play/water.ts`).
- Nước quanh người chơi là **mô phỏng sóng thật** (`gfx/ripple.ts`): lưới 256×256 ô, mỗi ô 17 cm, giải phương trình sóng 60 lần mỗi giây trên card đồ hoạ. Vật nào cắt mặt nước (đậu, thú, hàng, thuyền, trụ) thì chiếm chỗ và đẩy nước đi, nên vòng sóng, sóng mũi, vệt rẽ và bọt tự sinh ra; sóng đi chậm ở chỗ nông và tắt ở bờ. Nước lặng 14 giây thì ngừng tính.
- Đèn soi xuống biển: từ mỗi điểm trên mặt nước, tia phản xạ được dò tới đúng độ cao treo đèn trên bản đồ ánh đèn của cả quần đảo, nên dãy đèn nào cũng có vệt sáng riêng, kể cả ở xa.
- Mưa và tuyết (`gfx/fall.ts`) tính hoàn toàn trên card đồ hoạ. `gfx/tops.ts` giữ độ cao của thứ cao nhất ở từng ô 25 cm trên cả bản đồ, gồm cả máy người chơi xây, nên mưa tuyết không xuyên mái, dưới ô dù đất vẫn khô và mái nhà mới đọng tuyết. Khói, sương và quầng sáng cũng dùng bản đồ này để tan dần khi chạm đất.
- Mùa và thời tiết đi vào mọi vật liệu qua `gfx/air.ts`: tuyết đọng ở mặt hướng lên (mặt dưới của lá và của vải dù thì không), đồ ướt thì sẫm và bóng. Lối lát đá chỉ đọng tuyết loang lổ để vẫn thấy đường.
- Cánh hoa mùa xuân và lá mùa thu nằm thành từng vạt trên cỏ, thưa hơn ở chỗ người đi. Sân lát đá ba sắc, có viên ghép đôi, kẽ có rêu.
- Đêm giông, đêm bão tuyết và hoàng hôn tím, đỏ vẫn phải nhìn rõ mặt đất. Sửa `gfx/looks.ts` hay `gfx/sky.ts` thì chụp lại các giờ đó.
- Đêm mưa, 20 đèn gần nhất được tính vệt phản chiếu riêng trên nền đá ướt (`gF` trong `gfx/ground.ts`). Máy để mức Nhẹ thì bỏ phần này.
- **Bóng khe** (`gfx/crease.ts`): chỗ vật chạm nhau thì tối đi. Bóng tính từ độ sâu của chính hình vừa vẽ nên không phải vẽ cảnh lần thứ hai. Cứ bốn điểm ảnh gộp thành một và lấy điểm **xa nhất**: dây, song tre và lá cỏ mảnh hơn hai điểm ảnh thì bỏ qua, nếu không bóng của chúng chớp theo từng bước chân. Chỗ tối ngả theo màu của vật chứ không xám đi, và nhạt dần từ 18 m tới 90 m.
- Độ sâu không cho biết trước mặt có vật trong suốt nào. Vì vậy nước, kính, mây, thác, khói, sương và quầng sáng ghi độ che của mình vào kênh alpha (phần trên 1), và bước ghép ảnh bớt bóng khe ở đúng những chỗ đó. Vật liệu trong suốt mới cũng phải ghi như thế.
- Tiếng mưa, gió rít và sấm nằm ở `play/storm.ts`. Sấm tới trễ theo khoảng cách, 340 m mỗi giây; đứng dưới mái thì mưa nghe lộp độp trên đầu.
- Cờ phướn bay theo gió, giữ chặt ở cán và thanh ngang (`WAVE` trong `gfx/material.ts`). Thông có từng tầng cành rủ và tuyết đọng, dừa có từng lá chét; ở xa quá 26 m dùng bản nhẹ.
- Tán lá là lá rời hình thuôn quanh một lõi tối (`leafy` trong `tools/art/kit.py`); cây hoa là những chùm hoa năm cánh nhuỵ vàng (`bloom`), xa quá 24 m dùng bản nhẹ; cây đa có rễ, cành và rễ phụ thật, tán có lá cả mặt dưới vì người chơi đứng ngay bên dưới. Nắng xuyên qua lá và cánh hoa, nên phía khuất nắng vẫn sáng trong, rõ nhất khi nhìn ngược nắng (`gfx/material.ts`). Ô che dùng chung `shade`, mái rơm dùng `thatch`. Xem mô hình ở tầm mắt nhân vật chứ không chỉ nhìn từ trên xuống.
- **Tài nguyên nhìn là biết lấy được gì** (`tools/art/nature.py`): đá có lỗ nêm và khối đã đẽo, quặng sắt và đồng chạy thành vân xuyên tảng đá rồi lộ thành chùm núm, lưu huỳnh mọc kim quanh miệng khí, đá vôi xếp lớp có vỏ ốc, lúa trĩu bông, đậu leo giàn, trà hái phẳng ngọn, ớt đủ độ chín, cây cao su có vết cạo và chén hứng mủ.
- **Lồng đèn kiểu Hội An** (`tools/art/light.py`): nan tre, lụa võng giữa các nan, viền gấm, nhành mai vẽ tay. Bên trong sáng lên thì nét vẽ hiện thành bóng.
- **Đèn Lớn** (`tools/art/landmarks.py`) đứng trong một phương đình: bệ sen đá, bốn cột sơn son, hai con rồng quấn cột, diềm lụa, mái ngói. Đây là đích của cả câu chuyện nên phải nổi bật nhất Đảo Mây. Ba chòi biển mỗi chòi một chủ: người đánh cá, người bán dừa, thợ đóng thuyền.
- **Bến nước** (`tools/art/shore.py`): thuyền ghép ván thật, mũi vẽ mắt, trong lòng có lưới, lờ và rổ cá; thuyền mui lợp phên tre, phơi áo trên sào; thúng chai đan nan trát dầu rái, đáy khô. Cầu cảng có cọc quấn thừng, thang tre, hà và rong bám ngang mực nước. Hoa sen có búp, hoa nở và đài hạt.
- **Đồ vật trong phố** (`tools/art/things.py`): đèn kéo quân có mái cong, lan can tiện và bốn tầng bóng cắt giấy (người cưỡi trâu, múa lân, đèn ông sao, cá chép, thuyền buồm) chạy quanh; giàn phơi treo cá xẻ và mực, bên dưới là nia cá cơm; lưới vá dở còn một lỗ rách; đậu tuyết đội xô, quàng khăn len và có bạn nhỏ ngồi cạnh; đe đặt trên gốc cây đai sắt, thanh thép còn đỏ; xe goòng chạy trên ray thật; hồ Đảo Mây có cá chép, súng, cỏ nến và bờ đá. Mỗi thứ là dấu vết của một người đang làm dở việc gì đó, không chỉ là hình trang trí.
- **Cây bụi và hoa đồng** (`tools/art/shrubs.py`, `tools/art/meadow.py`, `gfx/shrubs.ts`): bên cạnh bụi thường có dâm bụt (đỏ, hồng, vàng, trắng), ráy lá to và huyết dụ. Ráy mọc chỗ thấp gần nước, dâm bụt và huyết dụ quanh nhà, mỗi loại mọc thành cụm. Hoa đồng là cúc chín cánh; vạt đỏ và vạt tím là xác pháo. Dâm bụt và ráy xanh quanh năm.
- **Ba bậc cho đá** (`LOW` trong `gfx/land.ts`): từ 58 m trở ra đá và vách dùng mẫu chừng 200 tam giác, mẫu này cũng đổ bóng thay cho mẫu giữa. Cả phố nhẹ đi chừng 250 nghìn tam giác mỗi khung.
- **Vật nhỏ nằm sát đất** (`tools/art/litter.py`, `gfx/litter.ts`): mỗi đảo có thứ của riêng mình. Làng Chài có rau muống biển, cỏ cồn, gỗ dạt, sỏi, tàu dừa khô và vệt rong thuỷ triều để lại dọc mép nước; Đảo Lửa có xỉ núi lửa, phiến dung nham nứt, dương xỉ đầu mùa và lỗ phun khí viền lưu huỳnh thở khói từng hơi; Đảo Băng có gờ tuyết theo chiều gió, cỏ khô, chồng tuyết viên và khối băng đang cưa dở; đồng cỏ có gốc cây và cành gãy. Không thứ nào cản đường, và chỗ nào người chơi xây lên thì chúng nhường. Mô hình nằm trong `dress.bin`, tải sau khung hình đầu tiên.
- **Lửa** (`gfx/fire.ts`, `view/hearths.ts`): mỗi ngọn là một tấm hình quay theo mắt, hai lớp nhiễu trôi ngược lên uốn thân lửa và ăn dần ngọn thành từng lưỡi; gió mạnh thì lửa rạp xuống. Chậu lửa là đỉnh đồng ba chân có chân thú, hai quai và dải mây xanh gỉ đồng. Đốm lửa để gom cũng cháy thật trong lồng đồng.
- **Thuyền đậu phải nổi trên nước**: chỗ neo nằm trong `MOORED` của `packages/sim/src/town.ts`, và `town.test.ts` đo nước dưới thuyền từ mũi tới lái. Trước đó bốn trong năm chiếc nằm trong lòng đất mà không ai thấy. Mỗi thuyền có một nắp vô hình ngay dưới mép (`gfx/dry.ts`): nắp chỉ ghi độ sâu, nên nước biển không vẽ vào lòng thuyền, kể cả khi thuyền lắc trong bão.
- **Đá nhìn gần là đá vỡ** (`LAYER.chip` trong `gfx/bake.ts`): mặt vỡ gặp nhau ở cạnh, không có rãnh quanh từng miếng như giấy bạc vò. Vân đá chiếu theo mặt thật của vách, mặt phẳng thì chiếu từ trên xuống, nên chỗ đường cắt qua núi không bị kéo sọc.
- **Tán hoa anh đào** có hai lớp: hoa to nằm úp quanh lõi, hoa nở và lá non ở ngoài. Kẽ hở nào nhìn vào cũng thấy cánh hoa.
- Đường lên Đồi Gió đi theo `roadX(z)` trong `terrain.ts` (mặt đất, trụ đèn, vòng đua, cây cỏ đều dùng); shader đất chép lại đúng công thức đó, sửa một chỗ thì sửa cả hai.
- Đảo Mây nằm giữa một dải mây, có hai suối chảy tràn qua mép rồi đổ 46 m xuống biển (`gfx/falls.ts`). Dòng nước đứt thành sợi và rơi nhanh dần đúng theo gia tốc trọng trường, nhìn đúng góc 41° so với hướng ngược nắng thì thấy cầu vồng. Mây hứng nắng khác khói: ánh sáng đi xuyên qua, nên ngược sáng vẫn trắng.
- Hai hồ trên Đảo Mây (`gfx/springs.ts`) có nước mạch trào lên, chảy về phía mép và réo qua đá. Đáy sỏi được vẽ ở đúng chỗ tia nhìn khúc xạ gặp đáy nên hồ trông sâu hơn thật, chỉ tốn một lần vẽ. Mỗi hồ có năm con cá chép: có người đứng bờ thì chúng bơi lại gần chờ ăn, có ai lội xuống thì chúng vụt đi, nước gợn vòng quanh chân.
- Mỗi đảo có đồ trang trí riêng (`tools/art/islands.py`): Đảo Lửa có chậu lửa, đá vỏ chai, đe và xe goòng; Đảo Băng có tinh thể băng, đậu tuyết, lửa trại; Làng Chài có dù, lưới, giàn phơi cá; Đảo Mây có hồ, chùa nhỏ và hạc. `town.test.ts` giữ cho đường xe và đường đua luôn trống.
- Lúc mặt trời thấp, bóng mây nhận trời xanh ở trên và trời đỏ ở dưới nên ngả tím hồng.
- 3D là bắt buộc. Máy không mở được WebGL2 thì game báo lý do, không có bản 2D thay thế.
- Bánh xe nhẹ dưới khung nặng làm bộ giải vật lý rung và trượt bánh, nên một phần khối lượng khung được tính vào bánh; tổng khối lượng không đổi (`machine.ts`). Xe kẹp trước chỉ chạy 2,7 m/s, giờ gần 7 m/s.

## Cách kiểm thử

- `npm test` chơi hết 13 đơn chính bằng bot dùng đúng luật như người chơi, cộng kiểm thử xe, thuyền, máy bay, lưu và tải, máy chủ.
- `tools/play/reach.mjs` và `tools/play/fit.mjs` đo tỉ lệ dùng được đồ và lắp được linh kiện khi chỉ đứng gần và nhìn đại khái. Sửa cách ngắm thì chạy lại cả hai.
- `tools/play/ghosts.mjs` cầm khối lẻ và bản vẽ, đủ đồ rồi thiếu đồ, và đếm điểm ảnh đen. Vật liệu vẽ hai lượt (độ sâu trước, màu sau) có hai shader: nhớ nhầm shader của lượt đầu thì hình mờ ra đen, như ở 0.5.0. Sửa cách vẽ thì chạy lại.
- `tools/play/meter.mjs` đo card cần bao lâu cho một khung hình, chính xác tới khoảng 0,1 ms, và so được nhiều trang với nhau. Sửa shader hay mô hình thì đo lại chợ và rừng.
- `tools/play/drive.mjs` mở Chrome và chơi bằng phím, chuột thật để chụp ảnh và đo tốc độ khung hình.

## Chưa có

- Chơi thử trên điện thoại thật. Cảm ứng mới chỉ kiểm bằng trình giả lập.
- Tài khoản và nối Credit, quota, shop, auction.
- Tài khoản thật cho phòng chung: khoá nằm trong trình duyệt, xoá dữ liệu trang là mất quyền chủ phố. Xu và nguyên liệu của phố vẫn là của chung, ai trong phòng cũng tiêu được.
- Máy chủ công khai. Hiện chỉ mở được trong mạng nội bộ, và ai trong mạng cũng vào được, chưa có mật khẩu.
