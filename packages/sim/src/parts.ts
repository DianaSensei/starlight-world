import type { MatId } from './materials';

export type Category = 'frame' | 'motion' | 'energy' | 'logic' | 'goods' | 'fun';
export const CATEGORY_NAMES: Record<Category, string> = {
  frame: 'Khung',
  motion: 'Chuyển động',
  energy: 'Năng lượng',
  logic: 'Điện tử, tình báo',
  goods: 'Tủ, bếp, chế biến',
  fun: 'Vui chơi',
};

/** What the free setting of a part means; `null` when it has none. */
export interface CfgDef {
  label: string;
  values: readonly number[];
  start: number;
  names?: readonly string[];
}

export interface PartDef {
  name: string;
  cat: Category;
  /** Mass, kg. */
  kg: number;
  /** Bending moment its joints can take, N·m. */
  strength: number;
  /** Volume of water it pushes away, m³. */
  vol: number;
  cost: Partial<Record<MatId, number>>;
  /** Town level that unlocks it. */
  level: number;
  text: string;
  /** Electric power used at full effort, W. */
  use?: number;
  /** Electric power it can supply, W. */
  supply?: number;
  /** Stored energy, Wh. */
  store?: number;
  cfg?: CfgDef;
  /** Takes signals from wires. */
  input?: boolean;
  /** Sends signals through wires. */
  output?: boolean;
  friction?: number;
  bounce?: number;
}

const AXIS: CfgDef = { label: 'Phím từ ghế lái', values: [0, 1, 2], start: 0, names: ['A / D', 'W / S', 'Space / C'] };
const CHANNEL: CfgDef = { label: 'Kênh', values: [1, 2, 3, 4, 5, 6, 7, 8, 9], start: 1 };
const SCALE: CfgDef = { label: 'Nốt', values: [0, 1, 2, 3, 4, 5, 6, 7], start: 0, names: ['Đô', 'Rê', 'Mi', 'Sol', 'La', 'Đố', 'Rế', 'Mí'] };

export const PARTS = {
  foundation: { name: 'Móng đá', cat: 'frame', kg: 200, strength: 9000, vol: 0.1, cost: { stone: 3 }, level: 1, text: 'Cắm cọc xuống đất hoặc đáy nước sâu tới 6 m. Phần khung nối với móng sẽ đứng yên.' },
  bamboo: { name: 'Khung tre', cat: 'frame', kg: 1, strength: 300, vol: 0.004, cost: { bamboo: 1 }, level: 1, text: 'Nhẹ nhất. Mối nối chịu 300 N·m.' },
  wood: { name: 'Khối gỗ', cat: 'frame', kg: 5, strength: 700, vol: 0.011, cost: { wood: 1 }, level: 1, text: 'Nổi được một chút. Mối nối chịu 700 N·m.', friction: 0.7 },
  iron: { name: 'Khung sắt', cat: 'frame', kg: 12, strength: 3500, vol: 0.0015, cost: { iron: 1 }, level: 2, text: 'Nặng nhưng khoẻ. Mối nối chịu 3.500 N·m.' },
  brick: { name: 'Gạch', cat: 'frame', kg: 40, strength: 150, vol: 0.02, cost: { stone: 1 }, level: 1, text: 'Nặng, chịu nén tốt, chịu uốn kém.' },
  glass: { name: 'Kính', cat: 'frame', kg: 8, strength: 220, vol: 0.0032, cost: { glass: 1 }, level: 3, text: 'Trong suốt, dễ vỡ khi va mạnh.' },
  wedge: { name: 'Dốc gỗ', cat: 'frame', kg: 3, strength: 500, vol: 0.006, cost: { wood: 1 }, level: 1, text: 'Nửa khối gỗ vát chéo, làm bờ dốc cho xe và cho đậu leo.', friction: 0.9 },
  float: { name: 'Phao', cat: 'frame', kg: 2, strength: 260, vol: 0.12, cost: { rubber: 1, bamboo: 1 }, level: 2, text: 'Chiếm 120 lít nước nên nâng được khoảng 118 kg khi chìm hết.' },
  ice: { name: 'Khối băng', cat: 'frame', kg: 60, strength: 260, vol: 0.0655, cost: { ice: 2 }, level: 4, text: 'Trơn như không ma sát. Tan dần ở nơi trên 0 °C.', friction: 0.02 },
  pad: { name: 'Đệm nhún', cat: 'fun', kg: 3, strength: 300, vol: 0.01, cost: { rubber: 2 }, level: 2, text: 'Hất ngược mọi thứ rơi lên mặt đệm.', bounce: 1.15 },

  wheel: { name: 'Bánh xe', cat: 'motion', kg: 5, strength: 500, vol: 0.02, cost: { rubber: 1, iron: 1 }, level: 1, text: 'Quay tự do quanh trục.', friction: 1.3 },
  motor: { name: 'Bánh mô-tơ', cat: 'motion', kg: 8, strength: 500, vol: 0.02, cost: { rubber: 1, iron: 1, copper: 1 }, level: 1, text: '750 W, lực xoắn tối đa 170 N·m. Xe có ghế lái thì tự nối dây.', use: 750, input: true, friction: 1.3 },
  hinge: { name: 'Bản lề', cat: 'motion', kg: 4, strength: 900, vol: 0.004, cost: { iron: 1, copper: 1 }, level: 2, text: 'Thứ gắn ở mặt trước gập 90° rồi dừng gấp khi có tín hiệu. 900 N·m.', use: 700, input: true, cfg: AXIS },
  rotor: { name: 'Mâm xoay', cat: 'motion', kg: 8, strength: 1500, vol: 0.006, cost: { iron: 2, copper: 2 }, level: 3, text: 'Quay liên tục thứ gắn ở mặt trước. 900 W, 450 N·m. Lái bằng A, D hay W, S thì quay chậm, có phanh.', use: 900, input: true, cfg: AXIS },
  piston: { name: 'Pít-tông', cat: 'motion', kg: 6, strength: 1500, vol: 0.004, cost: { iron: 2, copper: 1 }, level: 3, text: 'Đẩy thứ gắn ở mặt trước dài thêm 1 m khi có tín hiệu.', use: 400, input: true, cfg: { ...AXIS, start: 2 } },
  fan: { name: 'Quạt đẩy', cat: 'motion', kg: 2, strength: 400, vol: 0.003, cost: { iron: 1, copper: 2 }, level: 3, text: 'Cánh 90 cm, đẩy 125 N theo mũi tên, dùng 1.500 W. Quạt hướng lên cộng con quay thì bay được.', use: 1500, input: true },
  prop: { name: 'Chân vịt', cat: 'motion', kg: 5, strength: 500, vol: 0.004, cost: { iron: 1, copper: 1 }, level: 2, text: 'Chỉ đẩy khi ở dưới nước: 350 N, dùng 800 W. Tự ghìm ga khi mũi thuyền bốc lên.', use: 800, input: true },
  sail: { name: 'Buồm', cat: 'motion', kg: 6, strength: 1500, vol: 0.006, cost: { bamboo: 3, wood: 1 }, level: 2, text: 'Buồm cánh dơi 4,3 m², không tốn điện. Tự xoay để đón gió xiên, chỉ chịu thua khi gió thổi ngược mũi. Có ghế lái thì giữ W để kéo buồm.', input: true },
  rudder: { name: 'Bánh lái', cat: 'motion', kg: 4, strength: 900, vol: 0.006, cost: { wood: 2 }, level: 2, text: 'Gắn ở đuôi thuyền cho lưỡi chìm xuống nước. Thuyền chạy càng nhanh thì bẻ lái càng mạnh. Hết gió thì nó là mái chèo, tới hay lui đều được.', input: true },
  balloon: { name: 'Bóng heli', cat: 'motion', kg: 3, strength: 500, vol: 0.004, cost: { rubber: 2, helium: 1 }, level: 4, text: '45 m³ heli nâng được 46 kg. To và cản gió nhiều.' },
  hydro: { name: 'Bóng hydro', cat: 'motion', kg: 2, strength: 500, vol: 0.004, cost: { rubber: 2, hydrogen: 1 }, level: 4, text: '45 m³ hydro nâng được 50 kg. Gặp lửa hoặc nơi trên 150 °C là nổ.' },
  rocket: { name: 'Tên lửa soda', cat: 'motion', kg: 6, strength: 500, vol: 0.008, cost: { iron: 1, co2: 1 }, level: 3, text: 'CO₂ nén đẩy 1.400 N trong 1,5 giây. Dùng một lần, nạp lại bằng bình CO₂.', input: true },
  belt: { name: 'Băng chuyền', cat: 'motion', kg: 8, strength: 700, vol: 0.006, cost: { rubber: 1, iron: 1, copper: 1 }, level: 2, text: 'Mặt trên chạy 2,5 m/s theo mũi tên. Không nối dây thì luôn chạy.', use: 120, input: true, friction: 0.9 },
  clamp: { name: 'Tay kẹp', cat: 'motion', kg: 4, strength: 900, vol: 0.003, cost: { iron: 1, copper: 1 }, level: 2, text: 'Giữ chặt món hàng chạm mặt trước khi có tín hiệu, nhả ra khi tắt.', use: 60, input: true },

  pulley: { name: 'Ròng rọc', cat: 'motion', kg: 3, strength: 1500, vol: 0.002, cost: { wood: 1, iron: 1 }, level: 2, text: 'Luồn dây thừng qua thì dây chạy trơn và đổi hướng. Treo ròng rọc vào hàng thì kéo nhẹ đi một nửa, còn gắn lên nóc khoang rồi căng dây ngang thì thành cáp treo.' },
  winch: { name: 'Tời', cat: 'motion', kg: 14, strength: 1500, vol: 0.004, cost: { iron: 2, copper: 1 }, level: 2, text: 'Buộc dây thừng vào rồi cho điện: cuốn dây bằng 800 W, kéo tối đa 1.500 N, hàng càng nặng cuốn càng chậm. Tắt đi thì phanh giữ dây. Ngồi ghế lái: Space cuốn vào, C nhả ra.', use: 800, input: true, cfg: { ...AXIS, start: 2 } },

  battery: { name: 'Pin lithium', cat: 'energy', kg: 5, strength: 500, vol: 0.004, cost: { copper: 2, chip: 1 }, level: 1, text: '500 Wh, cấp tối đa 3.000 W.', supply: 3000, store: 500 },
  saltcell: { name: 'Pin muối', cat: 'energy', kg: 9, strength: 400, vol: 0.008, cost: { copper: 1, iron: 1, salt: 1 }, level: 2, text: 'Đồng, sắt và nước muối tạo ra điện. 150 Wh, tối đa 400 W, không sạc lại được.', supply: 400, store: 150 },
  solar: { name: 'Pin mặt trời', cat: 'energy', kg: 4, strength: 300, vol: 0.003, cost: { glass: 1, chip: 1 }, level: 3, text: 'Cấp 110 W lúc giữa trưa, ban đêm bằng 0. Phần dư nạp vào pin.', supply: 110 },
  turbine: { name: 'Tua-bin gió', cat: 'energy', kg: 9, strength: 900, vol: 0.006, cost: { iron: 2, copper: 2 }, level: 3, text: 'Công suất tăng theo luỹ thừa ba của tốc độ gió. Càng cao càng nhiều điện.', supply: 900 },
  generator: { name: 'Máy phát than', cat: 'energy', kg: 25, strength: 900, vol: 0.02, cost: { iron: 3, copper: 2 }, level: 2, text: 'Đốt than củi, cấp 2.500 W. Bấm E để nạp than: mỗi phần than cho 400 Wh.', supply: 2500 },
  charger: { name: 'Trạm sạc', cat: 'energy', kg: 20, strength: 900, vol: 0.02, cost: { iron: 1, copper: 2, chip: 1 }, level: 1, text: 'Sạc đầy pin của mọi máy đỗ trong vòng 6 m. Phải gắn vào công trình có móng, ở nơi có điện lưới: ngoài các hòn nhỏ giữa biển thì không.' },

  seat: { name: 'Ghế lái', cat: 'logic', kg: 6, strength: 500, vol: 0.006, cost: { wood: 1, chip: 1 }, level: 1, text: 'Bấm E để ngồi. W A S D lái, Space và C để lên, xuống. Tự nối dây tới bánh mô-tơ, quạt, chân vịt.', output: true },
  autopilot: { name: 'Lái tự động', cat: 'logic', kg: 3, strength: 500, vol: 0.003, cost: { chip: 3, copper: 1 }, level: 4, text: 'Như ghế lái không người: tự tìm tới cờ hiệu cùng kênh, tới nơi thì phát tín hiệu.', output: true, input: true, use: 20, cfg: CHANNEL },
  beacon: { name: 'Cờ hiệu', cat: 'logic', kg: 2, strength: 400, vol: 0.003, cost: { chip: 1, bamboo: 1 }, level: 4, text: 'Điểm đến cho bộ lái tự động cùng kênh. Tắt bằng tín hiệu thì máy bỏ qua cờ này.', input: true, cfg: CHANNEL },
  gyro: { name: 'Con quay cân bằng', cat: 'logic', kg: 1, strength: 400, vol: 0.002, cost: { chip: 2 }, level: 3, text: 'Chia lực giữa các quạt hướng lên để giữ máy thăng bằng và giữ độ cao.', use: 20 },
  lever: { name: 'Công tắc', cat: 'logic', kg: 0.5, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 1, text: 'Bấm E để bật, tắt. Người khác cũng bấm được.', output: true },
  plate: { name: 'Bàn cân', cat: 'logic', kg: 2, strength: 500, vol: 0.003, cost: { chip: 1, iron: 1 }, level: 2, text: 'Bật khi có vật đè lên nặng hơn mức đặt.', output: true, cfg: { label: 'Từ (kg)', values: [5, 10, 20, 40, 80, 160], start: 10 } },
  eye: { name: 'Mắt thần', cat: 'logic', kg: 0.5, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 2, text: 'Bật khi có vật phía trước trong tầm đặt.', output: true, cfg: { label: 'Tầm (m)', values: [1, 2, 4, 8, 16], start: 4 } },
  altimeter: { name: 'Đo độ cao', cat: 'logic', kg: 0.5, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 3, text: 'Bật khi cách mặt đất hoặc mặt nước dưới mức đặt.', output: true, cfg: { label: 'Dưới (m)', values: [2, 5, 10, 20, 30, 50], start: 10 } },
  thermo: { name: 'Nhiệt kế', cat: 'logic', kg: 0.3, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 3, text: 'Đo thùng giữ nhiệt kế bên, hoặc không khí. Bật khi nóng hơn mức đặt.', output: true, cfg: { label: 'Trên (°C)', values: [-10, 0, 20, 30, 40, 60, 80], start: 30 } },
  lightsensor: { name: 'Mắt sáng', cat: 'logic', kg: 0.3, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 2, text: 'Bật khi trời tối.', output: true },
  and: { name: 'Cổng VÀ', cat: 'logic', kg: 0.3, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 2, text: 'Bật khi mọi đầu vào đều bật.', input: true, output: true },
  or: { name: 'Cổng HOẶC', cat: 'logic', kg: 0.3, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 2, text: 'Bật khi có ít nhất một đầu vào bật.', input: true, output: true },
  not: { name: 'Cổng KHÔNG', cat: 'logic', kg: 0.3, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 2, text: 'Đảo tín hiệu: vào tắt thì ra bật.', input: true, output: true },
  timer: { name: 'Hẹn giờ', cat: 'logic', kg: 0.3, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 2, text: 'Truyền tín hiệu chậm lại đúng số giây đặt.', input: true, output: true, cfg: { label: 'Trễ (giây)', values: [0.5, 1, 2, 3, 5, 10], start: 1 } },
  pulse: { name: 'Nhịp', cat: 'logic', kg: 0.3, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 2, text: 'Tự bật tắt đều đặn. Có dây vào thì chỉ chạy khi đầu vào bật.', input: true, output: true, cfg: { label: 'Chu kỳ (giây)', values: [0.5, 1, 2, 4, 8], start: 2 } },
  memory: { name: 'Bộ nhớ', cat: 'logic', kg: 0.3, strength: 300, vol: 0.001, cost: { chip: 1 }, level: 3, text: 'Mỗi lần đầu vào bật lên thì đổi trạng thái và giữ nguyên.', input: true, output: true },
  radio: { name: 'Bộ đàm', cat: 'logic', kg: 0.5, strength: 300, vol: 0.001, cost: { chip: 2 }, level: 3, text: 'Nhận tín hiệu rồi phát tới mọi bộ đàm cùng kênh, kể cả ở máy khác.', input: true, output: true, cfg: CHANNEL },

  icebox: { name: 'Thùng giữ nhiệt', cat: 'goods', kg: 4, strength: 500, vol: 0.09, cost: { rubber: 1, wood: 1 }, level: 2, text: 'Bấm E khi đang ôm hàng để cất vào. Mất nhiệt chậm hơn 14 lần so với để ngoài.' },
  heater: { name: 'Bếp điện', cat: 'goods', kg: 4, strength: 500, vol: 0.004, cost: { iron: 1, copper: 1 }, level: 3, text: 'Hâm nóng thùng giữ nhiệt ở sát bên, tối đa 90 °C. Dùng 600 W.', use: 600, input: true },
  cooler: { name: 'Máy lạnh', cat: 'goods', kg: 7, strength: 500, vol: 0.006, cost: { iron: 1, copper: 2, chip: 1 }, level: 3, text: 'Làm lạnh thùng giữ nhiệt ở sát bên, tối thiểu −25 °C. Dùng 300 W.', use: 300, input: true },
  furnace: { name: 'Lò phản ứng', cat: 'goods', kg: 60, strength: 900, vol: 0.03, cost: { stone: 4 }, level: 1, text: 'Bấm E để trộn nguyên liệu với nhiệt. Có quạt đang chạy kề bên thì nóng thêm 400 °C. Nối dây thì hễ có tín hiệu là nó làm lại mẻ vừa rồi, 6 giây một mẻ.', input: true },
  stove: { name: 'Bếp nấu', cat: 'goods', kg: 20, strength: 600, vol: 0.02, cost: { stone: 2, iron: 1 }, level: 1, text: 'Bấm E để nấu đồ ăn, thức uống. Nối dây thì hễ có tín hiệu là nó nấu lại món vừa nấu, 6 giây một mẻ. Tới 155 °C thôi, muốn nóng hơn thì dùng lò phản ứng.', input: true },
  drill: { name: 'Đầu khoan', cat: 'goods', kg: 10, strength: 900, vol: 0.004, cost: { iron: 3, copper: 1 }, level: 3, text: 'Khi mặt trước chạm mỏ hoặc cây, tự lấy nguyên liệu về kho. Dùng 700 W.', use: 700, input: true },
  packer: { name: 'Máy đóng thùng', cat: 'goods', kg: 18, strength: 700, vol: 0.02, cost: { iron: 2, wood: 1, chip: 1 }, level: 3, text: 'Bấm E để chọn món. Cứ 4 giây lấy mười món trong kho đóng một thùng, đẩy ra theo mũi tên. Chỗ ra còn thùng thì nó đợi. Dùng 200 W.', use: 200, input: true },
  table: { name: 'Bàn', cat: 'goods', kg: 6, strength: 400, vol: 0.01, cost: { wood: 1 }, level: 1, text: 'Mặt bàn để bày hàng.', friction: 0.8 },

  stall: { name: 'Quầy hàng', cat: 'goods', kg: 14, strength: 500, vol: 0.02, cost: { wood: 3, bamboo: 2 }, level: 2, text: 'Bày hàng bán cho khách qua lại. Nóng thì họ mua đồ mát, lạnh thì mua đồ nóng. Buổi tối nhớ thắp đèn.', cfg: { label: 'Giá', values: [80, 100, 130, 170, 220], start: 100, names: ['Rẻ', 'Vừa', 'Hơi cao', 'Đắt', 'Cắt cổ'] } },

  lamp: { name: 'Đèn lồng', cat: 'fun', kg: 1, strength: 200, vol: 0.02, cost: { bamboo: 1, copper: 1 }, level: 1, text: '15 W. Sáng khi có tín hiệu; không nối dây thì luôn sáng.', use: 15, input: true },
  horn: { name: 'Loa', cat: 'fun', kg: 1, strength: 300, vol: 0.003, cost: { copper: 1, chip: 1 }, level: 2, text: 'Kêu một nốt mỗi lần có tín hiệu. Ghép với Nhịp và Hẹn giờ để soạn nhạc.', input: true, use: 10, cfg: SCALE },
  bell: { name: 'Chuông đồng', cat: 'fun', kg: 60, strength: 1500, vol: 0.007, cost: { copper: 3, wood: 1 }, level: 2, text: 'Bấm E để gõ. Dây kéo, gió lớn, ném trúng hay có tín hiệu thì nó cũng kêu, và lúc kêu nó phát tín hiệu. Nốt càng cao chuông càng nhỏ: Đô nặng 60 kg, Mí chưa tới 4 kg.', input: true, output: true, cfg: { ...SCALE, start: 3 } },
  firework: { name: 'Ống pháo hoa', cat: 'fun', kg: 3, strength: 300, vol: 0.006, cost: { bamboo: 1, spark: 1 }, level: 2, text: 'Bắn một chùm pháo hoa khi có tín hiệu. Màu theo màu sơn. Dùng một lần, nạp lại bằng bột màu. Đêm Đèn Lớn sáng lên, ống nào trong phố còn đạn cũng tự bắn.', input: true },
} as const satisfies Record<string, PartDef>;

export type PartKind = keyof typeof PARTS;
export const PART_KINDS = Object.keys(PARTS) as PartKind[];
export const partDef = (k: PartKind): PartDef => PARTS[k];

/** How much higher each note of the scale sounds than the lowest one. */
export const NOTES = [1, 1.125, 1.25, 1.5, 5 / 3, 2, 2.25, 2.5] as const;
/** Size of a bell next to the one with the lowest note: one that sounds twice as high is half as big every way. */
export const bellSize = (note: number): number => 1 / (NOTES[note] ?? 1);
const share = (p: { kind: PartKind; cfg?: number }): number => (p.kind === 'bell' ? bellSize(p.cfg ?? 0) ** 3 : 1);
/** What one part weighs, kg, and the water it pushes away, m³. */
export const kgOf = (p: { kind: PartKind; cfg?: number }): number => partDef(p.kind).kg * share(p);
export const volOf = (p: { kind: PartKind; cfg?: number }): number => partDef(p.kind).vol * share(p);

/** Parts whose front face carries a separate moving body. */
export const isJoint = (k: PartKind): boolean => k === 'hinge' || k === 'rotor' || k === 'piston';
/** Parts a rope runs through or is wound up on. */
export const isGear = (k: PartKind): boolean => k === 'pulley' || k === 'winch';
/** Parts a driver works by hand rather than by current. */
export const isRigging = (k: PartKind): boolean => k === 'sail' || k === 'rudder';
/** Parts that spin on the face behind them. */
export const isWheel = (k: PartKind): boolean => k === 'wheel' || k === 'motor';
export const isThruster = (k: PartKind): boolean => k === 'fan' || k === 'prop' || k === 'rocket';

export const WHEEL_RADIUS = 0.38;
export const WHEEL_HALF_WIDTH = 0.15;
export const PAINTS = ['#f3c98b', '#ff5a5f', '#3da5ff', '#ffc233', '#4cd964', '#b06bff', '#ff8a3d', '#2fd4c8', '#ff6fb5', '#f6f1e7', '#4a4458'] as const;

/** Colour a part gets when the player has not chosen one. */
const COLOURS: Partial<Record<PartKind, number>> = {
  wheel: 9, motor: 2, hinge: 3, rotor: 6, piston: 6, fan: 7, prop: 7, balloon: 1, hydro: 2, rocket: 1, sail: 6, rudder: 0, belt: 3, clamp: 1, pulley: 3, winch: 1, battery: 4, saltcell: 2, generator: 6, charger: 4,
  packer: 7, seat: 1, autopilot: 5, beacon: 1, plate: 3, eye: 7, altimeter: 2, radio: 5, icebox: 7, heater: 1, cooler: 2, stall: 1, lamp: 3, horn: 3, bell: 1, firework: 8, pad: 8, float: 6, turbine: 9,
};
export const defaultPaint = (k: PartKind): number => COLOURS[k] ?? 0;
