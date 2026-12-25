import type { Bag, MatId } from './materials';

/** Ways to run the reactor. Each one has a temperature the reaction happens at. */
export const HEATS = [
  { id: 'cold', name: 'Không nung', t: 28, text: 'Chỉ trộn ở nhiệt độ phòng.' },
  { id: 'boil', name: 'Đun sôi', t: 100, fuel: { wood: 1 }, text: 'Đốt 1 gỗ dưới nồi nước. Nước sôi giữ đúng 100 °C.' },
  { id: 'warm', name: 'Lửa nhỏ', t: 155, fuel: { wood: 1 }, text: 'Đốt 1 gỗ, khoảng 155 °C.' },
  { id: 'wood', name: 'Lửa gỗ', t: 600, fuel: { wood: 1 }, text: 'Đốt 1 gỗ, khoảng 600 °C.' },
  { id: 'coal', name: 'Lửa than', t: 1100, fuel: { charcoal: 1 }, text: 'Đốt 1 than củi, khoảng 1.100 °C.' },
  { id: 'blast', name: 'Than và quạt gió', t: 1500, fuel: { charcoal: 1 }, fan: true, text: 'Cần quạt đẩy đang chạy sát lò, khoảng 1.500 °C.' },
  { id: 'arc', name: 'Hồ quang điện', t: 2000, wh: 120, text: 'Tốn 120 Wh từ pin gắn cùng lò, khoảng 2.000 °C.' },
  { id: 'cell', name: 'Điện phân', t: 28, wh: 80, electric: true, text: 'Tốn 80 Wh từ pin gắn cùng lò, tách chất bằng dòng điện.' },
] as const satisfies readonly { id: string; name: string; t: number; fuel?: Bag; fan?: boolean; wh?: number; electric?: boolean; text: string }[];
export type HeatId = (typeof HEATS)[number]['id'];
/** A stove only goes this far. */
export const STOVE_HEATS: readonly HeatId[] = ['cold', 'boil', 'warm'];
export const heatById = (id: string): { id: HeatId; name: string; t: number; fuel?: Bag; fan?: boolean; wh?: number; electric?: boolean; text: string } | undefined => HEATS.find((h) => h.id === id);

export interface Reaction {
  id: string;
  name: string;
  in: Bag;
  out: Bag;
  /** Temperature window, °C. */
  min: number;
  max: number;
  electric?: boolean;
  /** Cooking: listed in the kitchen book. */
  food?: boolean;
  /** Balanced equation or process. */
  eq: string;
  why: string;
}

export const REACTIONS: readonly Reaction[] = [
  { id: 'pyrolysis', name: 'Than củi', in: { wood: 3 }, out: { charcoal: 2 }, min: 300, max: 900, eq: 'Gỗ → C + khí gỗ + hơi nước', why: 'Gỗ bị nung khi thiếu không khí thì không cháy hết mà để lại than.' },
  { id: 'iron', name: 'Luyện sắt', in: { ironore: 2, charcoal: 1 }, out: { iron: 2 }, min: 1000, max: 1700, eq: 'Fe₂O₃ + 3CO → 2Fe + 3CO₂', why: 'Than sinh ra khí CO, khí này lấy oxy khỏi quặng và để lại sắt.' },
  { id: 'copper', name: 'Luyện đồng', in: { copperore: 2, charcoal: 1 }, out: { copper: 2 }, min: 900, max: 1700, eq: 'Cu₂CO₃(OH)₂ → 2CuO + CO₂ + H₂O; 2CuO + C → 2Cu + CO₂', why: 'Quặng malachit phân huỷ thành oxit, rồi than khử oxit thành đồng.' },
  { id: 'lime', name: 'Vôi sống', in: { limestone: 2 }, out: { quicklime: 2 }, min: 850, max: 1700, eq: 'CaCO₃ → CaO + CO₂', why: 'Từ khoảng 850 °C đá vôi nhả CO₂.' },
  { id: 'heatpack', name: 'Gói tự nóng', in: { quicklime: 1, seawater: 1 }, out: { heatpack: 1 }, min: 0, max: 90, eq: 'CaO + H₂O → Ca(OH)₂ + 64 kJ/mol', why: 'Vôi sống gặp nước toả nhiệt rất mạnh. Bỏ vào thùng giữ nhiệt là hâm được phở mà không cần điện.' },
  { id: 'coldpack', name: 'Gói siêu lạnh', in: { salt: 1, ice: 3 }, out: { coldpack: 2 }, min: -30, max: 90, eq: 'NaCl + băng → nước muối ở −21 °C', why: 'Muối làm băng tan ở nhiệt độ thấp hơn, và băng tan thì hút nhiệt.' },
  { id: 'co2', name: 'Bình CO₂', in: { soda: 1, vinegar: 1 }, out: { co2: 1 }, min: 0, max: 90, eq: 'NaHCO₃ + CH₃COOH → CH₃COONa + H₂O + CO₂', why: 'Soda gặp giấm sủi khí CO₂. Nén lại là có tên lửa.' },
  { id: 'salt', name: 'Muối', in: { seawater: 3 }, out: { salt: 2, water: 2 }, min: 100, max: 900, food: true, eq: 'Nước biển → NaCl + hơi nước; hơi nước → nước ngọt', why: 'Nước bay hơi ở 100 °C, muối ở lại. Hứng hơi cho nguội là có nước ngọt.' },
  { id: 'hydrogen', name: 'Hydro', in: { seawater: 2 }, out: { hydrogen: 1 }, min: 0, max: 90, electric: true, eq: '2H₂O → 2H₂ + O₂', why: 'Dòng điện tách nước. Hydro nhẹ hơn heli nhưng gặp lửa là nổ.' },
  { id: 'rawrubber', name: 'Cao su đông', in: { latex: 3, vinegar: 1 }, out: { rubber: 1 }, min: 0, max: 90, eq: 'Mủ + axit → cao su đông tụ', why: 'Axit làm các hạt cao su trong mủ dính vào nhau. Mềm nên hao nhiều.' },
  { id: 'vulcan', name: 'Lưu hoá cao su', in: { latex: 3, sulfur: 1 }, out: { rubber: 4 }, min: 120, max: 200, eq: 'Cao su + S → mạch nối S–S', why: 'Lưu huỳnh bắc cầu giữa các sợi cao su, làm nó vừa bền vừa đàn hồi.' },
  { id: 'glass', name: 'Kính', in: { sand: 3, soda: 1, limestone: 1 }, out: { glass: 4 }, min: 1400, max: 2100, eq: 'SiO₂ + Na₂O + CaO → thuỷ tinh', why: 'Soda hạ điểm chảy của cát, vôi giúp kính không tan trong nước.' },
  { id: 'purequartz', name: 'Kính thạch anh', in: { sand: 3 }, out: { glass: 2 }, min: 1720, max: 2100, eq: 'SiO₂ (rắn) → SiO₂ (lỏng)', why: 'Cát nguyên chất chỉ chảy từ khoảng 1.710 °C.' },
  { id: 'silicon', name: 'Silic', in: { sand: 1, charcoal: 2 }, out: { silicon: 2 }, min: 1850, max: 2100, eq: 'SiO₂ + 2C → Si + 2CO', why: 'Phải tới gần 1.900 °C than mới giật được oxy khỏi cát.' },
  { id: 'chip', name: 'Mạch điện', in: { silicon: 1, copper: 1 }, out: { chip: 3 }, min: 120, max: 400, eq: 'Hàn silic lên mạch đồng', why: 'Silic làm chỗ đóng mở dòng điện, đồng làm dây dẫn.' },
  { id: 'spark', name: 'Bột pháo màu', in: { copperore: 1, vinegar: 1 }, out: { spark: 2 }, min: 0, max: 200, eq: 'Cu²⁺ + axit axetic → muối đồng', why: 'Ion đồng trong lửa phát ánh sáng xanh lục.' },
  { id: 'candy', name: 'Kẹo tổ ong', in: { sugar: 2, soda: 1 }, out: { candy: 1 }, min: 145, max: 180, food: true, eq: '2NaHCO₃ → Na₂CO₃ + H₂O + CO₂', why: 'Soda sinh khí trong đường chảy nên kẹo phồng lên đầy lỗ.' },
  { id: 'riceball', name: 'Cơm nắm', in: { rice: 2, water: 1 }, out: { riceball: 2 }, min: 90, max: 130, food: true, eq: 'Tinh bột + nước → hồ tinh bột', why: 'Từ khoảng 70 °C hạt tinh bột ngậm nước, nở ra và dính lại, nên cơm nắm được.' },
  { id: 'stew', name: 'Đậu hầm', in: { beans: 3, salt: 1, water: 1 }, out: { stew: 2 }, min: 90, max: 130, food: true, eq: 'Đường trong đậu → H₂ + CO₂ (men ruột)', why: 'Đậu có loại đường mà bụng không tiêu được. Vi khuẩn lên men nó thành khí, và khí thì phải ra.' },
  { id: 'hottea', name: 'Trà nóng', in: { tea: 1, water: 1 }, out: { hottea: 2 }, min: 70, max: 110, food: true, eq: 'Lá trà + nước nóng → caffeine hoà tan', why: 'Nước càng nóng thì caffeine và chất chát tan ra càng nhanh.' },
  { id: 'icetea', name: 'Trà đá', in: { hottea: 1, ice: 1 }, out: { icetea: 1 }, min: -30, max: 40, food: true, eq: 'Băng tan hút 334 kJ/kg', why: 'Băng lấy nhiệt của trà để tan, nên một cục băng làm nguội được nhiều trà.' },
  { id: 'pop', name: 'Nước có ga', in: { sugar: 1, co2: 1, water: 2 }, out: { pop: 3 }, min: -30, max: 40, food: true, eq: 'CO₂ + H₂O ⇌ H₂CO₃', why: 'Khí CO₂ bị nén thì tan vào nước. Mở nắp là nó đòi ra.' },
  { id: 'noodles', name: 'Mì cay', in: { rice: 1, chili: 2, water: 1 }, out: { noodles: 2 }, min: 90, max: 130, food: true, eq: 'Capsaicin → thụ thể nóng TRPV1', why: 'Chất cay trong ớt bật đúng cảm biến báo nóng của cơ thể, nên lưỡi tưởng đang cháy.' },
  { id: 'friedrice', name: 'Cơm chiên trứng', in: { rice: 2, egg: 1, oil: 1 }, out: { friedrice: 2 }, min: 140, max: 190, food: true, eq: 'Axit amin + đường → màu nâu thơm (Maillard)', why: 'Trên 140 °C, đạm trong trứng và đường trong cơm phản ứng với nhau, tạo hàng trăm chất thơm. Luộc thì không bao giờ đủ nóng để thơm như vậy.' },
  { id: 'grilled', name: 'Cá nướng', in: { fish: 2, salt: 1 }, out: { grilled: 1 }, min: 140, max: 190, food: true, eq: 'Muối kéo nước ra, đạm + đường → màu nâu thơm (Maillard)', why: 'Muối rút nước khỏi mặt cá nên da khô, vượt được 140 °C và vàng giòn. Còn ướt thì nó chỉ nóng tới 100 °C, tức là luộc.' },
  { id: 'sour', name: 'Canh chua cá', in: { fish: 2, vinegar: 1, chili: 1, water: 2 }, out: { sour: 2 }, min: 90, max: 130, food: true, eq: '(CH₃)₃N + H⁺ → (CH₃)₃NH⁺', why: 'Mùi tanh là trimethylamine, một chất bay hơi có tính bazơ. Axit trong giấm biến nó thành muối, không bay lên mũi được nữa.' },
  { id: 'sauce', name: 'Nước mắm', in: { fish: 3, salt: 1 }, out: { sauce: 2 }, min: 0, max: 60, food: true, eq: 'Đạm cá + men trong ruột cá → axit amin', why: 'Muối chặn vi khuẩn làm thối, còn men của chính con cá thì vẫn làm việc: cắt đạm thành axit amin, thứ cho vị ngọt đậm.' },
  { id: 'glue', name: 'Hồ dán', in: { rice: 1, water: 3 }, out: { glue: 4 }, min: 90, max: 130, food: true, eq: 'Tinh bột + nhiều nước → hồ dính', why: 'Nhiều nước thì cơm nát ra, các sợi tinh bột vướng vào nhau và vào mọi thứ chúng chạm.' },
  { id: 'oil', name: 'Dầu dừa', in: { coconut: 2 }, out: { oil: 2 }, min: 90, max: 180, food: true, eq: 'Cùi dừa đun → nước bay hơi, dầu nổi lên', why: 'Dầu nhẹ hơn nước và không tan trong nước, nên đun cạn là dầu tách ra.' },
  { id: 'lye', name: 'Xút', in: { salt: 2, water: 2 }, out: { lye: 2, hydrogen: 1 }, min: 0, max: 90, electric: true, eq: '2NaCl + 2H₂O → 2NaOH + H₂ + Cl₂', why: 'Dòng điện tách nước muối: hydro bay lên một cực, xút ở lại trong nước.' },
  { id: 'soap', name: 'Xà phòng', in: { oil: 2, lye: 1 }, out: { soap: 6 }, min: 60, max: 130, food: true, eq: 'Chất béo + 3NaOH → glycerin + 3 xà phòng', why: 'Xút cắt chất béo ra. Mẩu còn lại có một đầu ưa nước, một đầu ưa dầu, nên vừa tẩy vừa trơn.' },
];

/** What happens when these go into the reactor at this heat. */
export function react(mix: Bag, heat: { t: number; electric?: boolean }): { hit?: Reaction; hint: string } {
  const ids = (Object.keys(mix) as MatId[]).filter((m) => (mix[m] ?? 0) > 0);
  const same = REACTIONS.filter((r) => {
    const need = Object.keys(r.in) as MatId[];
    return need.length === ids.length && need.every((m) => ids.includes(m));
  });
  if (!same.length) return { hint: 'Không có phản ứng nào. Nguyên liệu còn nguyên.' };
  const hot = same.filter((r) => heat.t >= r.min && heat.t <= r.max && !!r.electric === !!heat.electric);
  if (!hot.length) {
    const r = same[0];
    if (r.electric && !heat.electric) return { hint: 'Hỗn hợp này đang chờ một thứ khác ngoài nhiệt.' };
    return { hint: heat.t < Math.min(...same.map((s) => s.min)) ? 'Có vẻ hợp nhau, nhưng chưa đủ nóng.' : 'Có vẻ hợp nhau, nhưng quá nóng.' };
  }
  const ok = hot.find((r) => (Object.keys(r.in) as MatId[]).every((m) => (mix[m] ?? 0) === r.in[m]));
  return ok ? { hit: ok, hint: ok.why } : { hint: 'Đúng chất, đúng nhiệt, nhưng tỉ lệ chưa khớp nên phản ứng dở dang.' };
}
