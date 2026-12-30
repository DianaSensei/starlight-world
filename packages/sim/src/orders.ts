import { cargoDef, isCritter, type CargoKind } from './cargo';
import type { Brief } from './daily';
import { FALLEN, ON_TOP } from './lookout';
import type { Bag } from './materials';
import type { Vec } from './math';
import type { PartKind } from './parts';
import type { PresetId } from './presets';
import { DEPOTS, PLACE_NAMES, ZONES } from './town';

export type OrderKind = 'deliver' | 'lights' | 'power';
export interface OrderDef {
  id: string;
  title: string;
  who: string;
  text: string;
  /** Shown while the order is open. */
  tip: string;
  kind: OrderKind;
  cargo?: { kind: CargoKind; n: number }[];
  /** Places for some of the goods, in their order, when they are not at the depot. */
  spots?: readonly (Vec | null)[];
  from?: string;
  to: string;
  /** No bean may be near the goods when they arrive. */
  unmanned?: boolean;
  /** Lamps to light, or watts to supply. */
  goal?: number;
  xu: number;
  /** Materials that come with the pay. */
  gift?: Bag;
  /** Parts that one common answer is made of, to have at hand. */
  kit?: readonly PartKind[];
  /** Town level it belongs to. */
  level: number;
  story?: boolean;
  /** Story order that has to be finished first. */
  after?: string;
  /** Set when it is one of the briefs of a day. */
  brief?: Brief;
}

/** The story: each finished order lights a part of the islands. */
export const STORY: readonly OrderDef[] = [
  { id: 'first', title: 'Chuyến đầu tay', who: 'Bác Mộc', text: 'Đèn cả quần đảo tắt từ sau trận bão. Muốn thắp lại thì hàng phải đi được đã. Ôm giúp bác hai thùng gỗ về bàn cuối sân: một thùng ở kho, một thùng bác để quên trên chòi gác.', tip: 'Nhìn vào thùng gỗ rồi bấm E để ôm, bấm E lần nữa để đặt xuống vòng sáng. Thùng trên chòi thì khỏi vác xuống thang: ôm nó nhảy ra, giữ phím nhảy là mở đèn lồng bay về.', kind: 'deliver', cargo: [{ kind: 'crate', n: 2 }], spots: [null, ON_TOP], from: 'home', to: 'bench', xu: 60, level: 1 },
  { id: 'bridge', title: 'Bắc lại cây cầu', who: 'Bác Mộc', text: 'Bão cuốn mất cầu sang Chợ Đêm. Kênh rộng 6 m. Xây kiểu gì cũng được, miễn hai thùng hàng sang tới nơi.', tip: 'Mỗi bờ một móng đá, rồi kéo khối gỗ từ móng này sang móng kia. Chữ vàng báo sắp gãy thì cầm móng ngắm vào giữa sàn để chống từ dưới lên, hoặc làm dầm dày hơn: dày gấp đôi thì khoẻ gấp bốn.', kind: 'deliver', cargo: [{ kind: 'crate', n: 2 }], from: 'home', to: 'market', xu: 140, gift: { wood: 80, stone: 24 }, kit: ['foundation', 'wood'], level: 1, after: 'first' },
  { id: 'cart', title: 'Tám thùng một chuyến', who: 'Cô Sen', text: 'Chợ mở lại rồi! Cô cần tám thùng hàng. Ôm từng thùng thì tới sáng, cháu ráp cái xe đi.', tip: 'Bản vẽ Xe thồ nằm trong mục Bản vẽ. Xe rộng 3,5 m nên cầu phải rộng chừng 4 m: kéo thêm sàn bên cạnh, thêm móng chống bên dưới. Muốn tự ráp thì nối dây ghế lái tới bánh mô-tơ (bấm X), có pin là chạy.', kind: 'deliver', cargo: [{ kind: 'crate', n: 8 }], from: 'home', to: 'market', xu: 260, kit: ['wood', 'motor', 'seat', 'battery'], level: 1, after: 'bridge' },

  { id: 'pho', title: 'Phở phải còn nóng', who: 'Cô Sen', text: 'Khách ở Đồi Gió gọi ba nồi phở. Dưới 60 °C là họ trả lại. Đường lên dốc lắm.', tip: 'Nồi còn ở kho thì vẫn nóng, nhấc ra ngoài trời thì hơn một phút là dưới 60 °C. Cất vào thùng giữ nhiệt thì nguội chậm hơn 14 lần. Dốc đứng cần nhiều bánh mô-tơ và nhiều pin. Đỗ xe trong vòng sáng là khách tự dỡ hàng.', kind: 'deliver', cargo: [{ kind: 'pho', n: 3 }], from: 'market', to: 'hill', xu: 360, kit: ['wood', 'motor', 'seat', 'battery', 'icebox'], level: 2 },
  { id: 'bell', title: 'Chuông báo bão', who: 'Bác Mộc', text: 'Đêm bão, gió giật rơi quả chuông trên chòi gác xuống cỏ. Không có nó thì chẳng ai biết bão sắp tới mà về bờ. Đưa nó lên sàn chòi giúp bác, bác thay khung sắt rồi treo lại.', tip: 'Chuông nặng 60 kg. Hai đậu cùng khiêng thì đi cầu thang lên được. Một mình thì gắn tời và công tắc lên sàn chòi, bấm X nối dây điện, lấy dây thừng (U) buộc từ tời xuống quai chuông rồi bật. Hoặc dựng bản vẽ Cột tời dưới bãi cỏ, tay cần thò vào dưới mái.', kind: 'deliver', cargo: [{ kind: 'bell', n: 1 }], spots: [FALLEN], from: 'home', to: 'lookout', xu: 380, kit: ['winch', 'pulley', 'lever', 'wood', 'bamboo'], level: 2 },
  { id: 'lamps', title: 'Đèn đường tự biết giờ', who: 'Chú Tám', text: 'Chợ tối om. Chú muốn năm cái đèn quanh sân chợ, trời tối thì tự sáng, trời sáng thì tự tắt. Chú không thích phải đi bật.', tip: 'Mắt sáng phát tín hiệu khi trời tối. Nối nó với đèn lồng, thêm pin. Ghế đá ở Bến Xưởng cho phép chờ tới tối hoặc sáng.', kind: 'lights', goal: 5, to: 'market', xu: 300, kit: ['foundation', 'battery', 'lightsensor', 'bamboo', 'lamp'], level: 2 },
  { id: 'boat', title: 'Hàng ra Làng Chài', who: 'Ông Năm', text: 'Làng Chài nằm ngoài khơi phía đông. Gửi cho ông bốn thùng gỗ với hai quả dưa. Dưa rơi mạnh là vỡ đấy.', tip: 'Bến thuyền ở bờ đông chợ, đứng trên cầu gỗ mà ráp thẳng xuống nước. Mỗi phao nâng 118 kg. Đẩy bằng chân vịt chìm dưới nước, hoặc dựng buồm: ban ngày gió thổi về phía làng, ban đêm thổi ngược lại. Cắm tre làm thành quanh sàn, kẻo dưa lăn xuống biển.', kind: 'deliver', cargo: [{ kind: 'crate', n: 4 }, { kind: 'melon', n: 2 }], from: 'market', to: 'village', xu: 420, kit: ['float', 'wood', 'prop', 'seat', 'battery', 'sail', 'rudder', 'bamboo'], level: 2 },

  { id: 'heavy', title: 'Thùng sắt bảy chục ký', who: 'Ông Năm', text: 'Hai thùng sắt này không ai ôm nổi. Mang từ Bến Xưởng sang Chợ Đêm giúp ông.', tip: 'Hai đậu cùng khiêng thì nhấc nổi một thùng. Đi một mình thì tay kẹp giữ được hàng nặng, pít-tông và mâm xoay làm thành cẩu. Băng chuyền hoặc bờ dốc cũng đưa được hàng lên xe. Bôi xà phòng xuống sàn thì đẩy tay cũng đi.', kind: 'deliver', cargo: [{ kind: 'heavy', n: 2 }], from: 'home', to: 'market', xu: 480, kit: ['iron', 'clamp', 'piston', 'rotor', 'motor', 'seat', 'battery'], level: 3 },
  { id: 'cream', title: 'Kem cho Đảo Lửa', who: 'Chị Than', text: 'Lò rèn 46 °C, thợ sắp chảy ra rồi. Cho chị hai thùng kem, phải lạnh hơn −5 °C.', tip: 'Máy lạnh hoặc gói siêu lạnh (muối và băng) giữ thùng giữ nhiệt dưới 0 °C.', kind: 'deliver', cargo: [{ kind: 'cream', n: 2 }], from: 'market', to: 'forge', xu: 560, kit: ['icebox', 'cooler', 'battery', 'wood', 'prop', 'float', 'seat'], level: 3 },
  { id: 'wind', title: 'Điện cho Đồi Gió', who: 'Sư thầy Mây', text: 'Trên đồi gió thổi suốt ngày đêm. Con dựng giúp thầy nguồn điện 600 W, đừng đốt gì cả.', tip: 'Chỉ tính tua-bin gió và pin mặt trời đặt trên đỉnh đồi. Đặt càng cao, gió càng mạnh; công suất tăng theo luỹ thừa ba.', kind: 'power', goal: 600, to: 'hill', xu: 560, kit: ['foundation', 'turbine', 'solar', 'bamboo'], level: 3 },

  { id: 'eggs', title: 'Trứng lên trời', who: 'Sư thầy Mây', text: 'Đảo Mây ở độ cao 46 m có đàn hạc đang đói. Mang hai giỏ trứng lên, đừng để vỡ quả nào.', tip: 'Quạt đẩy cộng con quay thì bay được; bóng heli gánh bớt trọng lượng. Đáp nhẹ thôi.', kind: 'deliver', cargo: [{ kind: 'eggs', n: 2 }], from: 'hill', to: 'sky', xu: 760, gift: { copper: 24, iron: 8, chip: 10 }, kit: ['bamboo', 'fan', 'gyro', 'balloon', 'seat', 'battery', 'icebox'], level: 4 },
  { id: 'ghost', title: 'Chuyến xe không người', who: 'Bà Tuyết', text: 'Đảo Băng lạnh lắm, đậu ra đó là đông cứng. Gửi cho bà một thùng hàng mà không cần ai đi theo.', tip: 'Uống trà nóng rồi ra Đảo Băng đặt cờ hiệu. Về nhà lắp bộ lái tự động cùng kênh. Tay kẹp dưới bụng máy giữ hàng. Máy đậu yên trong vòng sáng là được nhận. Không ai được đứng trong vòng 25 m.', kind: 'deliver', cargo: [{ kind: 'crate', n: 1 }], from: 'home', to: 'frost', unmanned: true, xu: 900, gift: { copper: 24, iron: 12, chip: 6 }, kit: ['float', 'prop', 'autopilot', 'beacon', 'clamp', 'battery'], level: 4 },

  { id: 'great', title: 'Thắp Đèn Lớn', who: 'Bác Mộc', text: 'Ba lõi đèn, mỗi lõi 45 kg. Đưa cả ba lên Đảo Mây là Đèn Lớn sáng lại, cả quần đảo sẽ thấy.', tip: 'Không cần đi một chuyến. Máy bay lớn, khinh khí cầu, tên lửa soda, cầu thang 46 m: cách nào cũng được tính.', kind: 'deliver', cargo: [{ kind: 'core', n: 3 }], from: 'home', to: 'sky', xu: 2000, kit: ['iron', 'fan', 'gyro', 'balloon', 'clamp', 'seat', 'battery'], level: 5 },
];
STORY.forEach((s) => (s.story = true));
export const MAX_LEVEL = 6;

/** Side orders without end. */
export function randomOrder(rng: () => number, level: number, n: number): OrderDef {
  const goods: [CargoKind, number][] = [['crate', 1], ['melon', 1], ['pho', 2], ['eggs', 2], ['hen', 2], ['duck', 2], ['pig', 3], ['cream', 3], ['heavy', 3], ['boom', 4]];
  const open = goods.filter(([, l]) => l <= level);
  const [kind] = open[Math.floor(rng() * open.length)];
  const reach = level >= 5 ? ['home', 'market', 'hill', 'village', 'frost', 'forge', 'sky'] : level >= 3 ? ['home', 'market', 'hill', 'village', 'forge'] : level >= 2 ? ['home', 'market', 'hill', 'village'] : ['home', 'market'];
  const starts = reach.filter((p) => DEPOTS[p]);
  const from = starts[Math.floor(rng() * starts.length)];
  const ends = reach.filter((p) => p !== from);
  const to = ends[Math.floor(rng() * ends.length)];
  const d = cargoDef(kind);
  const a = DEPOTS[from];
  const b = ZONES[to];
  const far = Math.hypot(a.x - b.x, a.z - b.z) + Math.abs(a.y - b.y) * 2;
  const count = kind === 'heavy' ? 1 + Math.floor(rng() * 2) : 1 + Math.floor(rng() * 4);
  const hard = 1 + (d.min !== undefined || d.max !== undefined ? 0.5 : 0) + (d.fragile || isCritter(kind) ? 0.3 : 0) + (d.kg > 30 ? 0.7 : 0);
  const who = ['Bé Na', 'Anh Lực', 'Dì Út', 'Cụ Đồ', 'Chị Mận', 'Thằng Tí', 'Cô Ba'][Math.floor(rng() * 7)];
  return {
    id: `side${n}`, title: `${count} ${d.name.toLowerCase()} tới ${PLACE_NAMES[to]}`, who, text: `Nhờ chở ${count} ${d.name.toLowerCase()} từ ${PLACE_NAMES[from]} tới ${PLACE_NAMES[to]}. ${d.text}`, tip: d.text,
    kind: 'deliver', cargo: [{ kind, n: count }], from, to, xu: Math.round((30 + far * 0.55 * (0.7 + count * 0.3)) * hard * 0.1) * 10, level,
  };
}

/** Parts that one common answer to a story order is made of. */
export const kitOf = (id: string): readonly PartKind[] => STORY.find((s) => s.id === id)?.kit ?? [];

const PLANS: Record<string, readonly PresetId[]> = {
  first: [], bridge: [], cart: ['cart'], pho: ['hillvan'], bell: ['mast'], lamps: ['lights'], boat: ['boat', 'junk'], heavy: ['tug', 'crane'], cream: ['coldboat'], wind: ['windmill'], eggs: ['drone'], ghost: ['ghost'], great: ['lifter'],
};
const OVERSEA = ['village', 'forge', 'frost'];
/** Ready-made drawings that suit an order: its own, or whatever takes the way it goes. */
export function plansFor(o: { id: string; from?: string; to: string }): readonly PresetId[] {
  const ends = [o.from ?? o.to, o.to];
  return PLANS[o.id] ?? (ends.includes('sky') ? ['drone', 'lifter'] : ends.some((e) => OVERSEA.includes(e)) ? ['boat'] : ends.includes('hill') ? ['hillvan'] : ['cart']);
}
