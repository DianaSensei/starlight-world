import type { Mirror } from '@starlight/net';
import { dayAt, folkByName, FOODS, heartsOf, likingOf, MATS, secretOf, SEASONS, heatById, HEATS, type Liking, type MatId, type Reaction } from '@starlight/sim';

/** How somebody speaks of themselves and to the player, and what they alone would say. */
interface Voice {
  me: string;
  you: string;
  /** First meeting. */
  hello: string;
  /** Said to strangers, friends and best friends: the list gets longer with every heart. */
  say: readonly (readonly string[])[];
  /** To somebody who takes on work from them. */
  go: string;
  love: string;
  no: string;
}
const V: Record<string, Voice> = {
  'Bác Mộc': {
    me: 'bác', you: 'cháu', hello: 'Cháu mới tới à? Bác là Mộc, thợ mộc ở bến này. Cứ gọi bác khi cần gỗ.',
    say: [['Cứ xây thử đi. Gãy thì mình lại xây.', 'Dầm dày gấp đôi thì khoẻ gấp bốn. Bác học câu đó mất hai cái cầu.', 'Bão năm ấy bác đứng ngay đây, nhìn cầu trôi đi từng tấm ván.'], ['Bác có quyển sổ vẽ máy từ hồi trẻ. Cái nào cũng gãy, mà bác vẫn giữ.'], ['Cái bàn thợ này bác đóng cho con gái. Nó đi tàu xa, chắc đang nhìn Đèn Lớn mà về.'], ['Bác tính rồi. Mai mốt bác nghỉ, bến này giao cho cháu.']],
    go: 'Tốt. Cẩn thận tay chân nhé.', love: 'Cơm chiên trứng! Thơm từ đầu ngõ đã thấy.', no: 'Nước này sủi bọt lên tận mũi. Bác xin thôi.',
  },
  'Cô Sen': {
    me: 'cô', you: 'cháu', hello: 'Chào cháu, cô là Sen. Bếp cô đỏ lửa từ bốn giờ chiều tới khuya.',
    say: [['Khách đông thì bếp phải nóng, cháu nhỉ.', 'Phở mà nguội thì chỉ còn là nước với bún.', 'Cô nêm bằng tai đấy. Nghe nồi sôi là biết đủ chưa.'], ['Bí quyết của cô à? Rửa rau hai lần, cãi nhau một lần.'], ['Hồi chợ chưa tắt đèn, khách xếp hàng tới tận cổng. Cô nhớ cái tiếng ồn ấy.'], ['Bàn trong góc cô luôn để trống cho cháu.']],
    go: 'Cô trông cả vào cháu đấy.', love: 'Trà đá! Đứng bếp cả ngày chỉ thèm có vậy.', no: 'Mì cay của người ta à? Cô nếm là biết thiếu gì ngay.',
  },
  'Chú Tám': {
    me: 'chú', you: 'cháu', hello: 'Chú là Tám, thợ đèn. Phố tối thế này thì chú thất nghiệp mất.',
    say: [['Chú chờ trời tối để coi đèn sáng.', 'Mắt sáng với bộ hẹn giờ mà nối với nhau thì khỏi phải đi bật đèn.', 'Đèn lồng mà tắt thì chỉ là tờ giấy.'], ['Hồi nhỏ chú sợ tối. Lớn lên thì đi sửa đèn.'], ['Đếm thử đi, quanh chợ có bao nhiêu cái đèn. Chú thuộc từng cái.'], ['Có cháu, phố này chú hết lo.']],
    go: 'Vậy chú ngồi đây chờ sáng.', love: 'Đậu hầm! Ăn xong đứng xa chú một chút nhé.', no: 'Kẹo dính răng giả của chú mất.',
  },
  'Ông Năm': {
    me: 'ông', you: 'cháu', hello: 'Ông là Năm, dân chài. Ra được tới đây là giỏi rồi.',
    say: [['Biển êm là đi được thôi.', 'Ban ngày gió thổi vào làng, ban đêm thổi ra. Nhớ thế là khỏi tốn pin.', 'Phao nhiều chưa chắc đã vững. Nặng thì phải nằm dưới thấp.'], ['Đáy vịnh này có nhiều thứ lắm. Bão cuốn xuống mà.'], ['Ông từng thấy đèn sáng ở dưới nước. Kể ra chẳng ai tin.'], ['Thuyền ông cũ rồi, nhưng cho cháu mượn thì ông không tiếc.']],
    go: 'Đi sớm kẻo trở gió.', love: 'Mì cay! Ngoài khơi lạnh, có bát này là nhất.', no: 'Ông không uống thứ kêu xì xì.',
  },
  'Chị Than': {
    me: 'chị', you: 'em', hello: 'Chị là Than. Đứng xa lò ra, tóc xém đấy.',
    say: [['Nóng quá, nóng quá!', 'Sắt đỏ thì dẻo, sắt trắng thì chảy. Nhìn màu là biết.', 'Lò cần quạt. Có gió thì than mới lên tới một nghìn năm trăm độ.', 'Lội biển lên, chân còn ướt thì chạy qua suối lửa được đấy. Chân khô thì chỉ có nhảy tưng.'], ['Kem tan nhanh hơn người ta tưởng. Chị thử nhiều lần rồi.'], ['Núi lửa ngáy đấy, nghe không? Quen rồi thì ngủ ngon lắm.'], ['Chị rèn riêng cho em cái móc khoá rồi. Giấu kỹ, đừng khoe.']],
    go: 'Nhanh nhé, chị chảy ra bây giờ.', love: 'Trà đá! Em cứu mạng chị rồi.', no: 'Đồ nóng? Ở đây? Em đùa chị à?',
  },
  'Sư thầy Mây': {
    me: 'thầy', you: 'con', hello: 'Con lên tới đây chắc mỏi chân. Ngồi nghỉ, nghe gió một lát.',
    say: [['Gió chưa bao giờ ngừng ở đây.', 'Càng lên cao gió càng khoẻ. Người thì ngược lại.', 'Đám mây kia hôm qua cũng ở đó. Hay là mây khác?'], ['Đàn hạc trên Đảo Mây hót lúc bình minh. Con dậy sớm mà nghe.'], ['Thầy leo đồi này bốn nghìn lần. Lần nào cũng quên mang nước.'], ['Con tới, chuông gió tự kêu. Nó quen con rồi.']],
    go: 'Đi thong thả thôi con.', love: 'Trà nóng. Con pha vừa đúng, không vội.', no: 'Cay quá. Thầy xin giữ cái tâm yên.',
  },
  'Bà Tuyết': {
    me: 'bà', you: 'cháu', hello: 'Ôi, có khách! Bà là Tuyết. Đứng gần bếp lửa cho ấm.',
    say: [['Mặc ấm vào nhé.', 'Tuyết nắm chặt thì ném xa, nắm lỏng thì vỡ trên đầu. Bà thích kiểu thứ hai.', 'Trà nóng uống trước khi ra gió, đừng đợi run rồi mới uống.'], ['Bà đan khăn cho cả phố. Còn thiếu mỗi cỡ của cháu.'], ['Đêm nào trời trong, dải sáng trên kia múa đấy. Bà ngồi xem tới khuya.'], ['Nhà bà lúc nào cũng có chỗ cho cháu.']],
    go: 'Bà đợi được, đừng vội.', love: 'Trà nóng! Ấm tới tận ngón chân.', no: 'Đồ lạnh thì bà có cả hòn đảo rồi.',
  },
  'Bé Na': {
    me: 'em', you: 'bạn', hello: 'Em là Na! Em năm tuổi. Bạn là đậu gì thế?',
    say: [['Bạn chơi đuổi bắt không? Em chạy vòng quanh cây đa đấy.', 'Gà nhà em tên là Bánh Mì. Đừng ăn nó nhé.', 'Trong cái đèn quay có người tí hon đi bộ hoài không mỏi.'], ['Em cho bạn xem bí mật: dưới gốc cây đa có hòn sỏi hình trái tim.'], ['Lớn lên em sẽ lái khinh khí cầu. Bạn ngồi ghế sau.'], ['Bạn là bạn thân nhất của em. Sau Bánh Mì.']],
    go: 'Hứa rồi đấy nhé!', love: 'Kẹo tổ ong! Cho em thật à? Em ăn liền đây.', no: 'Oái, cay! Em uống nước đã!',
  },
  'Anh Lực': {
    me: 'anh', you: 'em', hello: 'Anh là Lực, khuân vác ở bến. Cần nhấc gì thì hú một tiếng.',
    say: [['Khiêng gì cứ gọi anh.', 'Bảy chục ký thì hai người khiêng. Đừng gồng một mình.', 'Tay kẹp giỏi thật, nhưng nó không biết kể chuyện cười.'], ['Anh ăn sáng hai lần. Lần thứ hai là để dành cho buổi trưa.'], ['Anh nâng được mọi thứ, trừ tâm trạng của chị Mận.'], ['Em với anh mà chung một đội thì núi cũng dời được.']],
    go: 'Được đấy! Mỏi thì đổi tay.', love: 'Cơm chiên trứng! Anh khoẻ thêm mười ký rồi này.', no: 'Kẹo à? Anh đang giữ dáng.',
  },
  'Dì Út': {
    me: 'dì', you: 'cháu', hello: 'Dì là Út, bán dưa. Mẹ của Na đấy, thấy nó đâu thì gọi về ăn cơm giúp dì.',
    say: [['Dưa hôm nay ngọt lắm.', 'Gõ quả dưa nghe bộp bộp là chín. Nghe cộc cộc là gõ nhầm đầu mình.', 'Na lại chạy đâu rồi không biết.'], ['Dưa sợ nhất là rơi. Lót cái đệm cao su là yên.'], ['Hồi tắt đèn, dì vẫn mở sạp. Có người còn bày hàng thì phố còn là phố.'], ['Cháu ăn cơm chưa? Dì hỏi thật đấy, không phải chào đâu.']],
    go: 'Nhẹ tay giúp dì nhé.', love: 'Trà nóng à? Cháu để ý dì khản tiếng rồi.', no: 'Uống vào nấc cả buổi, sao mà rao hàng.',
  },
  'Cụ Đồ': {
    me: 'cụ', you: 'cháu', hello: 'Cụ là thầy đồ, viết chữ thuê. Cháu muốn xin chữ gì?',
    say: [['Chữ xấu cũng được, miễn là mình viết.', 'Sáng nào cụ cũng đi mười vòng quanh chợ. Hôm nay mới ba vòng.', 'Mực của cụ là than củi mài với nước. Than ngon thì chữ đậm.'], ['Thằng Tí viết chữ A như cái thang. Mà leo lên được thật.'], ['Tên các quầy trong chợ đều do cụ viết. Có một chữ sai, cụ chờ xem ai thấy.'], ['Cụ viết sẵn cho cháu một chữ rồi. Chữ Bạn.']],
    go: 'Cụ chúc cháu chân cứng đá mềm.', love: 'Trà nóng. Mài mực mà có chén này thì nhất.', no: 'Thứ này làm run tay cụ, viết sao được.',
  },
  'Chị Mận': {
    me: 'chị', you: 'em', hello: 'Chị là Mận, nhuộm vải. Áo em màu đẹp đấy, giấy thật à?',
    say: [['Vải mới nhuộm, đừng chạm vào nhé.', 'Dù che bàn ngoài kia là chị may. Mười hai múi, đếm thử đi.', 'Màu xanh khó nhất. Phải nhúng bảy lần.'], ['Anh Lực bưng vải giúp chị, xong in cả bàn tay lên đó. Giờ thành mốt.'], ['Chị đang may cờ cho ngày Đèn Lớn sáng lại. Khâu mãi chưa xong, chị cũng không vội.'], ['Mảnh vải đẹp nhất chị để dành cho em làm buồm.']],
    go: 'Cảm ơn em, chị yên tâm rồi.', love: 'Xà phòng! Tay chị xanh lè cả tuần nay rồi.', no: 'Mùi này ám vào vải là chị đền không nổi.',
  },
  'Thằng Tí': {
    me: 'tớ', you: 'cậu', hello: 'Tớ là Tí, hội trưởng hội máy tí hon. Hội có một người.',
    say: [['Tớ chạy nhanh nhất phố đấy.', 'Máy to thì ai chẳng làm được. Máy tí hon mới khó.', 'Sáu giờ tối tớ đánh trống. Cậu đứng gần là ù tai.'], ['Kẹo tổ ong với nước có ga thì không được ăn chung. Tớ biết, tớ thử rồi.'], ['Tớ thấy trên trời có đảo thật. Người lớn bảo mây, nhưng mây sao có cây.'], ['Tớ phong cậu làm hội phó. Giờ hội có hai người.']],
    go: 'Tớ bấm giờ đây nhé!', love: 'Nước có ga! Ợ. Xin lỗi. Ợ.', no: 'Eo, đồ người lớn.',
  },
  'Cô Ba': {
    me: 'cô', you: 'cháu', hello: 'Cô là Ba, bán bún. Cái tô trên đầu cô sạch đấy, đừng lo.',
    say: [['Ăn gì chưa cháu?', 'Sáng sớm bán bún, tối bán bún. Trưa thì cô ăn cơm.', 'Nước dùng cạn thì thêm nước. Bạn bè cạn thì thêm bún.'], ['Tí nhà cô ăn bằng ba người, học bằng nửa người.'], ['Cô với cô Sen thi nấu mười năm rồi, chưa ai thắng. Vui thế còn gì.'], ['Cô để dành phần cháy đáy nồi cho cháu. Người nhà mới có đấy.']],
    go: 'Xong về đây cô múc cho bát đầy.', love: 'Ớt! Đúng loại cô tìm. Cay này mới là cay.', no: 'Mì gói ngoài kia à? Cô buồn đấy nhé.',
  },
};
const COMMON = { hello: '{Me} chào {you}.', go: 'Cảm ơn {you} nhé.' };

const voice = (name: string): Voice | undefined => V[name];
/** Puts the words for "I" and "you" of this person into a line. */
function said(name: string, line: string): string {
  const v = voice(name);
  const me = v?.me ?? 'tôi';
  const you = v?.you ?? 'bạn';
  const big = (s: string): string => s[0].toUpperCase() + s.slice(1);
  return line.replaceAll('{me}', me).replaceAll('{you}', you).replaceAll('{Me}', big(me)).replaceAll('{You}', big(you));
}

const SEASON_LINES: Record<(typeof SEASONS)[number], readonly string[]> = {
  'Mùa xuân': ['Hoa rơi đầy sân, quét xong lại rơi. {Me} thôi quét.', 'Cây quất trước cửa sai quả lắm. {You} hái một quả lấy may đi.'],
  'Mùa hạ': ['Hè mà, chiều nào cũng có giông. {You} nhớ xem trời.', 'Nắng này thì pin mặt trời no nê.'],
  'Mùa thu': ['Lá đỏ rồi. Gió mùa này hợp thả buồm.', 'Trời thu mát, đi bộ một vòng là ngủ ngon.'],
  'Mùa đông': ['Lạnh thế này, {you} đứng sát vào nhau cho ấm.', 'Hồ dán đông cứng cả rồi. Mùa đông làm gì cũng chậm.'],
};

/** What is on everybody's lips right now, the most pressing first. */
function talkOfTheTown(m: Mirror, name: string): string[] {
  const t = m.town!;
  const out: string[] = [];
  const add = (on: unknown, ...l: string[]): void => void (on && out.push(...l));
  const me = m.players.get(m.you);
  const { h } = dayAt(m.shown);
  const sky = m.sky;
  const has = (id: string): boolean => t.done.includes(id);
  add(me?.soapy, 'Sao {you} trơn tuột thế kia? Đi khéo ngã.');
  add(me?.sticky, '{You} dính gì đầy người vậy? Đứng xa vải của người ta ra.');
  add(me?.spicy, 'Mặt {you} đỏ như đèn lồng. Lại ăn mì cay phải không?');
  add(m.me.fx.some(([k]) => k === 'gas'), 'Có mùi đậu hầm. Thôi, {me} không hỏi.');
  add(me?.freezing, '{You} run cầm cập rồi! Uống trà nóng đi.');
  add(sky.thunder > 0.4, 'Sấm to thế mà {you} còn ngoài đường à? Tìm mái hiên đi.');
  add(sky.rain > 0.25 && sky.thunder <= 0.4, 'Mưa thì đội tạm lá sen. Lát là tạnh thôi.', 'Mưa thế này, mặt sân bóng như gương.');
  add(sky.snow > 0.3, 'Tuyết rơi kìa! Vo một nắm ném thử đi, {me} không mách ai đâu.');
  add(sky.gale > 0.4 && sky.rain < 0.2 && sky.snow < 0.2, 'Gió này mà dựng tua-bin thì khỏi lo pin.');
  add(sky.fog > 0.4 && sky.rain < 0.2, 'Sương dày quá. Đi thuyền thì nhìn đèn bến mà lái.');
  add(sky.bow > 0.5, 'Nhìn kìa, cầu vồng! Ở phía ngược với mặt trời ấy.');
  add(t.dragon !== undefined && m.shown < t.dragon, 'Nghe nói đàn cá trên Đảo Mây hôm nay no lắm. Tối nay {you} nhớ nhìn lên trời nhé.');
  add(t.dragon !== undefined && m.shown > t.dragon, 'Rồng! {You} thấy chưa? Nó hay ghé nghỉ cạnh sân hội đấy.');
  add(h > 19 && h < 20, 'Tám giờ có pháo hoa. Ra bờ đông chợ đứng là thấy rõ nhất.');
  add(h >= 20 && h < 20.8, 'Pháo hoa đấy! Đẹp không?');
  add(h > 23 || h < 5.6, 'Khuya rồi, {you} chưa ngủ à?');
  add(h >= 5.6 && h < 8, 'Dậy sớm thế! Sáng nào phố cũng yên như này.');
  add(m.players.size > 1, `Hôm nay phố có ${m.players.size} đậu, vui hẳn.`);
  add((t.stats.toss ?? 0) > 25, `Nghe nói có đậu bay tới ${Math.round(t.stats.toss!)} m. Ai ném mà khoẻ thế?`);
  add((t.stats.kite ?? 0) > 50, `Có con diều lên tới ${t.stats.kite} m đấy. {Me} ngó mỏi cả cổ.`);
  add(h > 14 && h < 18.5 && sky.season[1] > 0.5 && sky.rain < 0.1 && sky.thunder < 0.2, 'Chiều nay gió đẹp. Giá diều ở cạnh sân hội ấy, {you} cứ lấy mà thả.');
  add(has('great'), 'Đèn Lớn sáng lại rồi. Tối nào {me} cũng ngước lên nhìn một lúc.');
  add(has('lamps') && !has('great'), 'Đèn quanh chợ tự sáng lúc nào {me} chẳng hay. Khéo thật.');
  add(has('cart') && !has('lamps'), 'Đèn chợ sáng lại được một góc rồi đấy. {Me} đếm từng cái.');
  add(has('bridge') && !has('cart'), '{Me} đi thử cây cầu {you} bắc rồi. Không rung tí nào.');
  add(!has('bridge'), 'Từ hôm bão, cầu trôi, đèn tắt. Phố buồn hẳn.');
  add(true, ...SEASON_LINES[SEASONS[sky.season.indexOf(Math.max(...sky.season))]]);
  return out.map((l) => said(name, l));
}

/** A recipe as a friend would tell it. */
function recipe(name: string, r: Reaction): string {
  const things = (Object.keys(r.in) as MatId[]).map((k) => `${r.in[k]} ${MATS[k].name.toLowerCase()}`).join(', ');
  const heat = r.electric ? heatById('cell') : HEATS.find((h) => h.t >= r.min && h.t <= r.max && !('electric' in h));
  return said(name, `{Me} mách nhé: ${things}, ${r.food ? 'bỏ vào bếp' : 'bỏ vào lò phản ứng'}, chọn ${heat?.name.toLowerCase() ?? 'đúng nhiệt'}. Ra ${r.name.toLowerCase()} đấy.`);
}

/** Turns of talk so far with each of them, so that nobody says the same thing twice in a row. */
const turns = new Map<string, number>();

export const helloOf = (name: string): string => said(name, voice(name)?.hello ?? COMMON.hello);
export const thanksOf = (name: string): string => said(name, voice(name)?.go ?? COMMON.go);
/** One line about what is going on, or a line of their own; friends also tell recipes. */
export function chatOf(m: Mirror, name: string): string[] {
  const n = turns.get(name) ?? 0;
  turns.set(name, n + 1);
  const t = m.town!;
  const hearts = heartsOf(t.bonds[name]);
  const own = (voice(name)?.say ?? [[COMMON.hello]]).slice(0, hearts + 1).flat();
  const news = talkOfTheTown(m, name);
  const no = folkByName(name)?.no ?? 0;
  const secret = hearts > 0 && n % 3 === 1 ? secretOf(no, t.found) : undefined;
  // What has just been unlocked is said first.
  const mine = own[(own.length - 1 - (n >> 1) + own.length * 99) % own.length];
  if (secret) return [recipe(name, secret)];
  return [n % 2 ? said(name, mine) : news[((n >> 1) + no) % Math.min(3, news.length)] ?? mine];
}
export function giftLine(name: string, mat: MatId): { text: string; how: Liking } {
  const how = likingOf(name, mat);
  const v = voice(name);
  const thing = MATS[mat].name.toLowerCase();
  if (how === 'love') return { how, text: v?.love ?? COMMON.go };
  if (how === 'no') return { how, text: v?.no ?? COMMON.go };
  return { how, text: said(name, how === 'like' ? `${thing[0].toUpperCase()}${thing.slice(1)}! {Me} thích lắm, cảm ơn {you}.` : FOODS[mat] ? `{Me} cảm ơn {you}. ${FOODS[mat]!.drink ? 'Uống' : 'Ăn'} cũng được đấy.` : COMMON.go) };
}
/** Asks about work that is still open. */
export const askAfter = (name: string, done: number, total: number): string => said(name, total > 1 && done ? `Được ${done} trên ${total} rồi đấy. Cố lên {you}.` : 'Việc {me} nhờ tới đâu rồi {you}? Cứ từ từ thôi.');
