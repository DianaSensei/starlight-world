export const PAGES = { sea: 'Biển', sky: 'Trời', town: 'Đất', pets: 'Thú vật', lens: 'Ảnh' } as const;
/** What the town can find out. The book shows a picture and a hint until somebody has done it. */
export interface Find {
  id: string;
  /** Page of the book. */
  of: keyof typeof PAGES;
  name: string;
  /** What is behind it, told when it is found. */
  text: string;
  xu: number;
  /** A situation, never the recipe: finding out stays with the players. */
  hint: string;
  /** Picture, by the name of its icon. */
  icon: string;
  /** Takes two. */
  two?: boolean;
}

export const FINDS: readonly Find[] = [
  { id: 'dive', of: 'sea', icon: 'j_dive', xu: 30, name: 'Lặn', hint: 'Dưới mặt biển cũng có đường đi.', text: 'Nín thở được 25 giây. Chui vào cột bọt khí hay ngoi lên là đầy hơi lại. Trai khổng lồ há miệng thì bơi sát vào lấy ngọc: mỗi viên cho cả phố thêm 3 giây.' },
  { id: 'share', of: 'sea', icon: 'j_share', xu: 40, two: true, name: 'Chia nhau hơi thở', hint: 'Bạn lặn cùng sắp hết hơi, còn mình thì còn nhiều.', text: 'Hai thợ lặn ngậm chung một ống thở là cách cứu nhau có thật. Đứng sát nhau dưới nước thì ai còn nhiều hơi sẽ san cho người gần hết.' },
  { id: 'pearls', of: 'sea', icon: 'j_pearls', xu: 200, name: 'Trọn bộ ngọc trai', hint: 'Trai khổng lồ dưới các rạn san hô cứ há rồi lại khép.', text: 'Đủ 12 viên. Không ai ở quần đảo lặn lâu bằng phố này.' },
  { id: 'wreck', of: 'sea', icon: 'j_wreck', xu: 40, name: 'Ghe chở đèn', hint: 'Giữa Bến Xưởng và Đồi Gió có một cột buồm nhô lên khỏi mặt nước.', text: 'Đêm bão thổi bay đốm lửa của Đèn Lớn, chiếc ghe này đang chở đèn về Chợ Đêm. Người đã lên bờ hết, chỉ còn ghe nằm lại. Hòm hàng của ghe trôi khắp vùng biển này.' },
  { id: 'bell', of: 'sea', icon: 'j_bell', xu: 25, name: 'Chuông dưới nước', hint: 'Có thứ vẫn kêu được ở nơi không có không khí.', text: 'Tiếng chạy trong nước nhanh gấp hơn bốn lần trong không khí, gần 1.500 mét mỗi giây. Hai tai nghe gần như cùng lúc, nên lặn xuống thì khó đoán tiếng từ phía nào tới.' },
  { id: 'chest', of: 'sea', icon: 'c_chest', xu: 40, name: 'Dưới nước nhẹ hơn', hint: 'Hải âu lượn vòng mãi một chỗ ngoài khơi.', text: 'Nước đẩy lên một lực đúng bằng trọng lượng khối nước bị chiếm chỗ. Hòm 45 kg chiếm chỗ của 25 kg nước, nên dưới biển chỉ còn nặng 20 kg. Ác-si-mét tìm ra điều này hơn 2.200 năm trước.' },
  { id: 'cuddle', of: 'town', icon: 'j_cuddle', xu: 40, two: true, name: 'Đứng sát cho ấm', hint: 'Đảo Băng lạnh cóng, mà lửa trại thì ở xa.', text: 'Mỗi đậu toả nhiệt như một cái lò nhỏ. Đứng sát nhau, hay ôm một con gà, thì bớt lạnh chừng 5 °C mỗi bạn.' },
  { id: 'snowman', of: 'town', icon: 'j_snowman', xu: 40, name: 'Đậu tuyết', hint: 'Một quả tuyết to, một quả tuyết nhỏ.', text: 'Tuyết ép vào nhau thì chỗ chạm tan ra rồi đóng băng lại ngay, nên hai quả dính chặt.' },
  { id: 'thaw', of: 'town', icon: 'j_thaw', xu: 40, name: 'Tuyết hút nhiệt', hint: 'Nồi phở đang nóng hổi, trên tay lại sẵn quả tuyết.', text: 'Một ký tuyết tan nuốt 334 kJ, đủ làm một ký nước sôi nguội đi 80 °C.' },
  { id: 'isle', of: 'sky', icon: 'j_isle', xu: 60, name: 'Đặt chân lên Đảo Mây', hint: 'Có hòn đảo lơ lửng, nước từ đó đổ xuống không ngừng.', text: 'Thác đổ từ độ cao này không tới được mặt biển thành dòng. Giọt càng nhỏ thì sức cản của không khí càng lớn so với trọng lượng, nên nước vỡ dần thành bụi.' },
  { id: 'updraft', of: 'sky', icon: 'j_updraft', xu: 40, name: 'Cưỡi cột khí nóng', hint: 'Đèn lồng cứ rơi chậm dần, trừ khi bên dưới có gì đang nóng.', text: 'Khí nóng nở ra, nhẹ hơn khí lạnh quanh nó nên bốc lên. Diều hâu cũng lượn vòng trong những cột khí như vậy để lên cao mà không cần vỗ cánh.' },
  { id: 'wide', of: 'sky', icon: 'j_wide', xu: 40, name: 'Lượn thật xa', hint: 'Đứng ở chỗ cao nhất, thử xem tới được đảo nào.', text: 'Một chuyến lượn hơn 120 mét. Càng xuất phát cao thì càng đi xa, còn chở nặng thì rơi nhanh hơn theo căn bậc hai của khối lượng.' },
  { id: 'speed', of: 'town', icon: 'j_speed', xu: 40, name: 'Lăn nhanh như xe máy', hint: 'Đồi Gió thì dốc, mà đậu thì tròn.', text: 'Hơn 65 km một giờ! Độ cao biến thành tốc độ. Lăn từ đỉnh dốc cao gấp bốn thì xuống tới nơi nhanh gấp đôi, nặng hay nhẹ cũng vậy.' },
  { id: 'bow', of: 'sky', icon: 'j_bow', xu: 40, name: 'Cầu vồng', hint: 'Mưa vừa tạnh, sáng sớm hay chiều muộn, nắng xiên ở sau lưng.', text: 'Cầu vồng luôn nằm ở phía ngược với mặt trời, cách điểm đối diện mặt trời 42 độ. Mỗi người đứng một chỗ nên mỗi người nhìn thấy một cầu vồng của riêng mình.' },
  { id: 'toss', of: 'town', icon: 'j_toss', xu: 40, two: true, name: 'Bay bằng tay bạn', hint: 'Bạn nhẹ hơn thùng hàng, mà thùng hàng thì ném được.', text: 'Bay hơn 8 mét. Ném chếch 45 độ thì xa nhất. Chỗ rơi thấp hơn chỗ ném thì góc tốt nhất nhỏ hơn 45 độ một chút.' },
  { id: 'fly', of: 'sky', icon: 'j_fly', xu: 60, name: 'Ghế lái trên trời', hint: 'Không ai bảo ghế lái phải ở dưới đất.', text: 'Máy đẩy không khí xuống bằng một lực lớn hơn trọng lượng của nó, và không khí đẩy lại nó lên. Bay đứng yên một chỗ là lúc hai lực bằng nhau.' },
  { id: 'boat', of: 'sea', icon: 'j_boat', xu: 40, name: 'Ra khơi', hint: 'Bơi tới Làng Chài thì mệt. Gỗ và phao thì nổi.', text: 'Thuyền chìm xuống cho tới khi khối nước nó chiếm chỗ nặng đúng bằng cả thuyền lẫn người, rồi thôi không chìm nữa.' },
  { id: 'rod', of: 'sky', icon: 'j_rod', xu: 40, name: 'Cột thu lôi', hint: 'Giông tới. Sét thích những thứ cao và làm bằng sắt.', text: 'Sét tìm chỗ kim loại cao nhất quanh đó, đi theo sắt xuống đất nên không phá gì. Gắn thêm pin vào cột thì sét nạp cho pin.' },
  { id: 'star', of: 'sky', icon: 'c_star', xu: 40, name: 'Vì sao sao băng nóng', hint: 'Khoảng 20 tới 22 giờ, ngẩng lên nhìn trời.', text: 'Nó lao nhanh tới mức không khí phía trước bị nén lại không kịp tản ra. Khí bị nén nóng lên hàng nghìn độ, chứ không phải do cọ xát.' },
  { id: 'bubbles', of: 'town', icon: 'j_bubbles', xu: 25, name: 'Máy thổi bong bóng', hint: 'Xà phòng bôi được lên nhiều thứ, kể cả thứ đang quay.', text: 'Xà phòng làm sức căng mặt nước giảm, nên màng nước căng ra thành bong bóng mà không vỡ. Quạt thổi là bay.' },
  { id: 'burst', of: 'town', icon: 'j_burst', xu: 25, name: 'Đậu phun nước', hint: 'Uống nước có ga, rồi ăn kẹo.', text: 'Kẹo tổ ong đầy lỗ nhỏ, CO₂ trong nước có ga bám vào đó mà thoát ra cùng lúc.' },
  { id: 'flap', of: 'pets', icon: 'j_flap', xu: 25, name: 'Ôm gà nhảy dù', hint: 'Gà không bay nổi, nhưng vẫn cứ đập cánh.', text: 'Cánh gà đẩy không khí xuống, không khí đẩy lại gà lên. Gà không bay nổi, nhưng đủ để cả hai rơi thật chậm.' },
  { id: 'pigfly', of: 'pets', icon: 'j_pigfly', xu: 25, name: 'Heo biết bay', hint: 'Heo ăn gì cũng được, kể cả món làm đầy hơi.', text: 'Khí phụt xuống dưới thì heo bị đẩy lên trên, y như tên lửa. Lực nào cũng có phản lực.' },
  { id: 'snout', of: 'pets', icon: 'j_snout', xu: 25, name: 'Mũi heo', hint: 'Heo cứ dừng lại hít mãi một chỗ.', text: 'Heo có hơn một nghìn gen để ngửi mùi, người chỉ có chừng bốn trăm. Vì vậy từ xưa người ta đã dắt heo đi tìm nấm cục dưới đất.' },
  { id: 'duck', of: 'pets', icon: 'c_duck', xu: 25, name: 'Vịt sợ xà phòng', hint: 'Lông vịt không bao giờ ướt. Trừ khi vịt được tắm thật sạch.', text: 'Lông vịt phủ một lớp dầu nên nước trôi tuột. Xà phòng cuốn dầu đi, nước ngấm vào giữa các sợi lông, và vịt nặng dần rồi chìm. Để một lúc nó tự rỉa dầu lại.' },
  { id: 'sale', of: 'town', icon: 'j_sale', xu: 25, name: 'Khách đầu tiên', hint: 'Trong túi có món người khác cần.', text: 'Mỗi đảo cần thứ khác nhau. Càng xa nơi làm ra, món hàng càng được giá.' },
  { id: 'zipline', of: 'town', icon: 'j_zipline', xu: 60, name: 'Đường trượt dây', hint: 'Sợi dây căng từ chỗ cao xuống chỗ thấp thì để làm gì nữa?', text: 'Càng xuống thấp, thế năng càng đổi thành tốc độ. Đầu kia thấp hơn nhiều thì trượt nhanh, gần bằng nhau thì chỉ lững lờ.' },
  { id: 'swing', of: 'town', icon: 'j_swing', xu: 60, name: 'Đu dây nhảy xa', hint: 'Dây buộc trên cao, còn mình thì đang chạy đà.', text: 'Buông tay lúc đang lao lên thì bay xa nhất. Buông ở đỉnh thì hết đà, còn buông ở đáy thì nhanh nhất nhưng rơi sớm.' },
  { id: 'hoist', of: 'town', icon: 'j_hoist', xu: 60, name: 'Kéo hàng lên cao', hint: 'Thùng hàng ở dưới chân tường, còn mình thì ở trên.', text: 'Dây không làm món đồ nhẹ đi: nặng bao nhiêu phải kéo bấy nhiêu. Nhưng hai bạn nắm chung một đầu dây thì sức cộng lại.' },
  { id: 'half', of: 'town', icon: 'j_half', xu: 60, name: 'Kéo nhẹ đi một nửa', hint: 'Món hàng quá sức một đậu, mà quanh đây chẳng có ai để gọi.', text: 'Hàng treo vào ròng rọc thì hai đoạn dây cùng đỡ, tay chỉ chịu một nửa. Đổi lại phải kéo dây dài gấp đôi: được lợi về lực thì thiệt về đường đi.' },
  { id: 'weight', of: 'sky', icon: 'j_weight', xu: 60, name: 'Đối trọng', hint: 'Đầu dây bên kia đang treo một thứ nặng hơn mình.', text: 'Bên nặng đi xuống thì bên nhẹ đi lên. Thang máy thật cũng treo một khối nặng ở đầu cáp bên kia, nên mô tơ chỉ phải kéo phần chênh lệch.' },
  { id: 'cable', of: 'sky', icon: 'j_cable', xu: 80, name: 'Cáp treo', hint: 'Hai bờ cách nhau một quãng nước, mà xây cầu thì tốn quá.', text: 'Cabin lăn trên dây bằng ròng rọc nên gần như không có ma sát, và lúc nào cũng dừng ở chỗ dây võng thấp nhất. Cáp treo ra Hòn Thơm ở Phú Quốc dài gần 8 km, đi trên mặt biển.' },
  { id: 'tug', of: 'town', icon: 'j_tug', xu: 60, two: true, name: 'Kéo co', hint: 'Hai bạn cùng cầm một sợi dây, mà chẳng ai chịu buông.', text: 'Hai đầu dây kéo hai bên với lực bằng nhau. Ai thắng là do chân bám đất: dính keo hay ăn cơm nắm thì vững, dính xà phòng thì trượt.' },
  { id: 'tow', of: 'town', icon: 'j_tow', xu: 80, name: 'Kéo xe bằng dây', hint: 'Xe hết pin giữa đường, may mà còn một chiếc nữa.', text: 'Dây chỉ kéo chứ không đẩy được. Xe đầu đi êm thì dây chịu nhẹ, giật mạnh thì lực tăng gấp mấy lần rồi đứt.' },
  { id: 'kite', of: 'sky', icon: 'j_kite', xu: 80, name: 'Diều đậu', hint: 'Gió lớn, đèn lồng đang mở, mà đầu dây thì buộc chặt.', text: 'Gió lùa qua đèn lồng nâng bạn lên, còn dây giữ cho đèn không trôi đi. Dây chùng thì đèn trôi cùng gió, không còn gì nâng nữa, và diều rơi.' },
  { id: 'lead', of: 'pets', icon: 'j_lead', xu: 40, name: 'Dắt thú đi dạo', hint: 'Thú trong phố đi đâu tuỳ thích. Muốn chúng đi cùng mình thì sao?', text: 'Con thú đi theo dây, dù không chắc nó có đồng ý không.' },
  { id: 'drum', of: 'town', icon: 'j_drum', xu: 40, name: 'Giữ nhịp', hint: 'Sáu giờ tối, trống Chợ Đêm nổi lên. Dùi thì còn thừa một đôi.', text: 'Gõ giữa mặt trống thì cả mặt da cùng rung, chậm và sâu nên tiếng trầm. Gõ ra vành thì chỉ có gỗ rung, nhanh hơn nhiều nên nghe "cắc".' },
  { id: 'drums', of: 'town', icon: 'j_drums', xu: 60, two: true, name: 'Trống hội', hint: 'Cái trống nào cũng có hai mặt.', text: 'Hai tiếng gõ cách nhau dưới chừng 20 phần nghìn giây thì tai không phân biệt được tiếng nào trước. Gõ khớp tới vậy là cả hai đang nghe nhau chứ không nghe trống.' },
  { id: 'folks', of: 'town', icon: 'j_folks', xu: 100, name: 'Quen cả phố', hint: 'Ai trong phố cũng có chuyện để kể.', text: 'Phố đã chào đủ mọi người.' },
  { id: 'snap', of: 'lens', icon: 'j_snap', xu: 20, name: 'Tấm ảnh đầu tiên', hint: 'Trong túi có cái máy ảnh: bấm O, hoặc chạm hình máy ảnh ở hàng trên cùng.', text: 'Ảnh là ánh sáng đi qua một lỗ nhỏ rồi được giữ lại. Một cái hộp kín khoét lỗ bằng đầu kim cũng chụp được, chỉ có điều ảnh bị lộn ngược.' },
  { id: 'snap_pals', of: 'lens', icon: 'j_pals', xu: 40, two: true, name: 'Ảnh chung', hint: 'Hai đậu cùng nhìn vào một ống kính.', text: 'Ống kính nhìn càng rộng thì thứ ở gần càng to so với thứ ở xa. Vì vậy ai đứng sát máy nhất thì trông mặt to nhất.' },
  { id: 'snap_folk', of: 'lens', icon: 'j_folk', xu: 20, name: 'Chân dung', hint: 'Người trong phố ai cũng muốn có một tấm ảnh thật rõ mặt.', text: 'Lùi ra vài bước rồi phóng gần thì khuôn mặt cân đối hơn là đưa máy tới sát. Thợ chụp chân dung vẫn làm vậy.' },
  { id: 'snap_pet', of: 'lens', icon: 'j_pet', xu: 20, name: 'Cận cảnh', hint: 'Gà, vịt, heo con nào cũng ăn ảnh, miễn là chịu đứng yên.', text: 'Mắt gà và heo nằm hai bên đầu nên nhìn được gần khắp xung quanh. Đổi lại, nhìn thẳng bằng cả hai mắt thì chúng chỉ thấy một khoảng hẹp.' },
  { id: 'snap_gull', of: 'lens', icon: 'j_gull', xu: 30, name: 'Hải âu giữa trời', hint: 'Chụp thứ đang bay thì phải lia máy theo.', text: 'Hải âu lượn được lâu mà ít đập cánh, vì gió gặp sóng và bờ đá bị hắt lên, đỡ lấy đôi cánh dài và hẹp.' },
  { id: 'snap_sunset', of: 'lens', icon: 'j_sunset', xu: 30, name: 'Mặt trời sát chân trời', hint: 'Có lúc nhìn thẳng vào mặt trời mà không chói.', text: 'Mặt trời ở thấp thì nắng phải đi xuyên qua lớp không khí dày hơn. Màu xanh tản đi hết dọc đường, chỉ còn đỏ và cam tới được đây.' },
  { id: 'snap_moon', of: 'lens', icon: 'j_moon', xu: 30, name: 'Trăng đầy khung', hint: 'Đêm quang mây, phóng ống kính hết cỡ.', text: 'Trăng mới mọc trông to hơn chỉ vì mắt so nó với nhà cửa ở chân trời. Đo trên ảnh thì lúc nào trăng cũng to bằng nhau.' },
  { id: 'snap_lava', of: 'lens', icon: 'j_lava', xu: 30, name: 'Núi lửa ban đêm', hint: 'Có một nơi ban đêm lại rực rỡ hơn ban ngày.', text: 'Đá nóng trên khoảng 500 °C bắt đầu tự phát sáng: đỏ sẫm, rồi cam, rồi vàng. Nhìn màu dung nham là đoán được nó nóng tới đâu.' },
  { id: 'snap_town', of: 'lens', icon: 'j_town', xu: 30, name: 'Cả phố trong một tấm', hint: 'Lên cao, rồi lùi lại cho tới khi thấy hết Chợ Đêm.', text: 'Đứng càng cao thì chân trời càng lùi xa. Cao 25 mét nhìn được gần 18 km mặt biển, muốn nhìn xa gấp đôi thì phải cao gấp bốn.' },
  { id: 'snap_turtle', of: 'lens', icon: 'j_turtle', xu: 40, name: 'Bác rùa', hint: 'Có một bác bơi vòng quanh Rạn San Hô, chẳng bao giờ vội.', text: 'Rùa biển thở bằng phổi như mình, nhưng lúc nghỉ thì một hơi nằm dưới nước được vài giờ, vì tim nó khi đó đập rất chậm.' },
  { id: 'snap_clown', of: 'lens', icon: 'j_clown', xu: 40, name: 'Cá hề ở nhà', hint: 'Có loài cá dám ngủ giữa đám tua biết chích.', text: 'Lớp nhầy trên da giúp cá hề không bị hải quỳ chích. Cá có chỗ trốn, còn hải quỳ có người đuổi giúp kẻ tới gặm.' },
  { id: 'snap_jelly', of: 'lens', icon: 'j_jelly', xu: 40, name: 'Sứa giấy', hint: 'Ban ngày như giấy, ban đêm như đèn, mà không hề có tim.', text: 'Sứa không có tim, không có não, và khoảng 95% cơ thể là nước. Vậy mà chúng đã trôi trong biển hơn 500 triệu năm.' },
  { id: 'snap_koi', of: 'lens', icon: 'j_koi', xu: 60, name: 'Cá chép lồng đèn', hint: 'Đêm xuống, có ba ngọn đèn bơi từ rạn này sang rạn kia.', text: 'Nước nuốt màu đỏ trước tiên, nên xuống sâu thì mọi thứ ngả xanh. Thứ gì dưới đó còn đỏ rực là vì tự nó phát sáng.' },
];
const BY_ID = new Map(FINDS.map((f) => [f.id, f]));
export const findOf = (id: string): Find | undefined => BY_ID.get(id);
