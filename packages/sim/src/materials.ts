export const MATS = {
  bamboo: { name: 'Tre', kind: 'raw', price: 3 },
  wood: { name: 'Gỗ', kind: 'raw', price: 4 },
  stone: { name: 'Đá', kind: 'raw', price: 3 },
  ironore: { name: 'Quặng sắt', kind: 'raw', price: 5 },
  copperore: { name: 'Quặng đồng xanh', kind: 'raw', price: 6 },
  sand: { name: 'Cát', kind: 'raw', price: 2 },
  latex: { name: 'Mủ cao su', kind: 'raw', price: 5 },
  sulfur: { name: 'Lưu huỳnh', kind: 'raw', price: 6 },
  limestone: { name: 'Đá vôi', kind: 'raw', price: 3 },
  ice: { name: 'Băng', kind: 'raw', price: 3 },
  seawater: { name: 'Nước biển', kind: 'raw', price: 1 },
  soda: { name: 'Soda', kind: 'raw', price: 5 },
  vinegar: { name: 'Giấm', kind: 'raw', price: 5 },
  sugar: { name: 'Đường', kind: 'raw', price: 4 },
  rice: { name: 'Gạo', kind: 'raw', price: 3 },
  beans: { name: 'Đậu xanh', kind: 'raw', price: 3 },
  tea: { name: 'Lá trà', kind: 'raw', price: 4 },
  chili: { name: 'Ớt', kind: 'raw', price: 4 },
  coconut: { name: 'Dừa', kind: 'raw', price: 5 },
  egg: { name: 'Trứng', kind: 'raw', price: 9 },
  fish: { name: 'Cá tươi', kind: 'raw', price: 8 },
  squid: { name: 'Mực tươi', kind: 'raw', price: 12 },
  charcoal: { name: 'Than củi', kind: 'made', price: 6 },
  iron: { name: 'Sắt', kind: 'made', price: 14 },
  copper: { name: 'Đồng', kind: 'made', price: 16 },
  glass: { name: 'Kính', kind: 'made', price: 12 },
  rubber: { name: 'Cao su', kind: 'made', price: 15 },
  salt: { name: 'Muối', kind: 'made', price: 5 },
  silicon: { name: 'Silic', kind: 'made', price: 22 },
  chip: { name: 'Mạch điện', kind: 'made', price: 24 },
  quicklime: { name: 'Vôi sống', kind: 'made', price: 8 },
  heatpack: { name: 'Gói tự nóng', kind: 'made', price: 20 },
  coldpack: { name: 'Gói siêu lạnh', kind: 'made', price: 18 },
  co2: { name: 'Bình CO₂', kind: 'made', price: 20 },
  hydrogen: { name: 'Hydro', kind: 'made', price: 26 },
  helium: { name: 'Heli', kind: 'made', price: 45 },
  spark: { name: 'Bột pháo màu', kind: 'made', price: 15 },
  candy: { name: 'Kẹo tổ ong', kind: 'made', price: 25 },
  water: { name: 'Nước ngọt', kind: 'made', price: 3 },
  riceball: { name: 'Cơm nắm', kind: 'made', price: 10 },
  stew: { name: 'Đậu hầm', kind: 'made', price: 12 },
  hottea: { name: 'Trà nóng', kind: 'made', price: 9 },
  icetea: { name: 'Trà đá', kind: 'made', price: 14 },
  pop: { name: 'Nước có ga', kind: 'made', price: 15 },
  noodles: { name: 'Mì cay', kind: 'made', price: 14 },
  friedrice: { name: 'Cơm chiên trứng', kind: 'made', price: 24 },
  grilled: { name: 'Cá nướng', kind: 'made', price: 28 },
  sour: { name: 'Canh chua cá', kind: 'made', price: 20 },
  sauce: { name: 'Nước mắm', kind: 'made', price: 18 },
  oil: { name: 'Dầu dừa', kind: 'made', price: 10 },
  lye: { name: 'Xút', kind: 'made', price: 14 },
  soap: { name: 'Xà phòng', kind: 'made', price: 9 },
  glue: { name: 'Hồ dán', kind: 'made', price: 4 },
  slag: { name: 'Xỉ', kind: 'made', price: 0 },
} as const satisfies Record<string, { name: string; kind: 'raw' | 'made'; price: number }>;

export type MatId = keyof typeof MATS;
export const MAT_IDS = Object.keys(MATS) as MatId[];
export type Bag = Partial<Record<MatId, number>>;

export const has = (bag: Bag, cost: Bag, n = 1): boolean =>
  (Object.keys(cost) as MatId[]).every((m) => (bag[m] ?? 0) >= (cost[m] ?? 0) * n);
/** What is still missing for a cost. */
export function lack(bag: Bag, cost: Bag): Bag {
  const out: Bag = {};
  for (const m of Object.keys(cost) as MatId[]) if ((bag[m] ?? 0) < cost[m]!) out[m] = cost[m]! - (bag[m] ?? 0);
  return out;
}
/** Price at the stall, or 0 when something in it is not for sale. */
export function priceOf(b: Bag): number {
  let sum = 0;
  for (const m of Object.keys(b) as MatId[]) {
    if (!MATS[m].price) return 0;
    sum += MATS[m].price * b[m]!;
  }
  return sum;
}
export const times = (b: Bag, n: number): Bag => Object.fromEntries(Object.entries(b).map(([m, k]) => [m, k * n]));
export const bagText = (b: Bag): string => (Object.keys(b) as MatId[]).map((m) => `${b[m]} ${MATS[m].name.toLowerCase()}`).join(', ');
export const bagNames = (b: Bag): string => (Object.keys(b) as MatId[]).map((m) => MATS[m].name.toLowerCase()).join(', ');
export function put(bag: Bag, cost: Bag, n = 1): void {
  for (const m of Object.keys(cost) as MatId[]) {
    const v = (bag[m] ?? 0) + (cost[m] ?? 0) * n;
    if (v > 0) bag[m] = v;
    else delete bag[m];
  }
}
