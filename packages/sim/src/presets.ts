import { toBlueprint, type Blueprint } from './blueprint';
import { Builder } from './builder';
import type { Construct } from './construct';

export interface Preset {
  name: string;
  text: string;
  build(b: Builder): void;
}

/** Ready-made drawings. All of them face +X (yaw 1). */
export const PRESETS = {
  cart: {
    name: 'Xe thồ',
    text: 'Bốn bánh mô-tơ, thùng xe rộng ba ô có thành, xếp vừa chín thùng hàng một lớp. Khung cơ bản để cải tiến.',
    build(b) {
      b.box('wood', 0, 0, -2, 4, 0, 2);
      b.box('wood', 5, 0, -1, 5, 0, 1);
      const seat = b.put('seat', 5, 1, 0, { yaw: 1 });
      b.put('battery', 4, 1, 0);
      for (const x of [0, 4]) for (const s of [1, -1] as const) b.wire(seat, b.put('motor', x, 0, 3 * s, { dir: s > 0 ? 4 : 5 }));
      for (const z of [-2, 2]) b.box('bamboo', 0, 1, z, 4, 1, z);
      b.box('bamboo', 0, 1, -1, 0, 1, 1);
      for (const z of [-1, 1]) {
        b.put('bamboo', 4, 1, z);
        b.put('lamp', 6, 0, z, { dir: 0 });
      }
    },
  },
  hawker: {
    name: 'Xe bán rong',
    text: 'Ba quầy hàng trên bốn bánh, có đèn để bán đêm. Chạy tới chỗ khách cần, dừng hẳn lại là có người ghé mua.',
    build(b) {
      b.box('wood', 0, 0, -1, 5, 0, 1);
      const seat = b.put('seat', 5, 1, 0, { yaw: 1 });
      b.put('battery', 4, 1, -1);
      for (const x of [0, 4]) for (const s of [1, -1] as const) b.wire(seat, b.put('motor', x, 0, 2 * s, { dir: s > 0 ? 4 : 5 }));
      for (const [x, paint] of [[1, 1], [2, 3], [3, 7]]) b.put('stall', x, 1, 1, { paint });
      b.box('bamboo', 2, 1, -1, 2, 2, -1);
      b.put('lamp', 2, 3, -1);
    },
  },
  boat: {
    name: 'Thuyền phao',
    text: 'Phao hai bên, hai chân vịt đuôi, khoang hàng rộng ba ô có thành. Chở được khoảng 800 kg. Không ai lái thì tự thả neo.',
    build(b) {
      b.box('wood', 0, 0, -2, 5, 0, 2);
      b.box('wood', 6, 0, -1, 7, 0, 1);
      for (const z of [-3, 3]) b.box('float', 0, 0, z, 5, 0, z);
      const seat = b.put('seat', 5, 1, 0, { yaw: 1 });
      b.put('battery', 4, 1, 0);
      for (const z of [-2, 2]) {
        const post = b.put('wood', -1, 0, z);
        b.wire(seat, b.put('prop', -1, -1, z, { dir: 0, on: post }));
        b.box('bamboo', 0, 1, z, 4, 1, z);
      }
      b.box('bamboo', 0, 1, -1, 0, 1, 1);
      for (const z of [-1, 1]) b.put('bamboo', 4, 1, z);
      b.put('lamp', 7, 1, 0);
    },
  },
  junk: {
    name: 'Thuyền buồm',
    text: 'Hai cánh buồm, một bánh lái, pin chỉ để thắp đèn. Xuôi gió, ngang gió đều chạy, ngược gió thì đi chữ chi. Ra khơi gió mới mạnh.',
    build(b) {
      b.box('wood', 0, 0, -1, 8, 0, 1);
      b.box('wood', 9, 0, 0, 10, 0, 0);
      for (const z of [-2, 2]) b.box('float', 0, 0, z, 7, 0, z);
      const seat = b.put('seat', 0, 1, 0, { yaw: 1 });
      const stern = b.put('wood', -1, 0, 0);
      b.wire(seat, b.put('rudder', -2, 0, 0, { on: stern }));
      for (const x of [2, 6]) b.wire(seat, b.put('sail', x, 1, 0, { yaw: 1 }));
      for (const z of [-2, 2]) b.box('bamboo', 1, 1, z, 6, 1, z);
      b.box('bamboo', 1, 1, -1, 1, 1, 1);
      b.put('battery', 0, 1, 1);
      b.put('lamp', 10, 1, 0);
    },
  },
  coldboat: {
    name: 'Thuyền lạnh',
    text: 'Thuyền phao gắn hai thùng giữ nhiệt và máy lạnh, chở được kem qua Đảo Lửa.',
    build(b) {
      b.box('wood', 0, 0, -1, 7, 0, 1);
      for (const z of [-2, 2]) b.box('float', 0, 0, z, 7, 0, z);
      const seat = b.put('seat', 5, 1, 0, { yaw: 1 });
      b.put('battery', 4, 1, 0);
      b.put('battery', 4, 1, 1);
      for (const z of [-2, 2]) {
        const post = b.put('wood', -1, 0, z);
        b.wire(seat, b.put('prop', -1, -1, z, { dir: 0, on: post }));
      }
      for (const z of [-1, 1]) b.put('icebox', 1, 1, z);
      b.put('cooler', 1, 1, 0);
      b.put('lamp', 7, 1, 0);
    },
  },
  drone: {
    name: 'Máy bay 8 quạt',
    text: 'Giữ Space để lên, C để xuống. Hai thùng trước ghế giữ hàng khỏi rơi và khỏi va đập.',
    build(b) {
      b.box('bamboo', -1, 0, -1, 1, 0, 1);
      for (const s of [1, -1]) {
        b.box('bamboo', Math.min(2 * s, 3 * s), 0, 0, Math.max(2 * s, 3 * s), 0, 0);
        b.box('bamboo', 0, 0, Math.min(2 * s, 3 * s), 0, 0, Math.max(2 * s, 3 * s));
      }
      for (const [x, z] of [[3, 1], [3, -1], [-3, 1], [-3, -1], [1, 3], [-1, 3], [1, -3], [-1, -3]]) b.put('bamboo', x, 0, z);
      const seat = b.put('seat', 0, 1, 0, { yaw: 1 });
      b.put('gyro', -1, 1, 0);
      b.put('battery', 0, 1, 1);
      b.put('battery', 0, 1, -1);
      b.put('battery', -1, 1, 1);
      b.put('battery', -1, 1, -1);
      for (const z of [1, -1]) b.put('icebox', 1, 1, z);
      for (const [x, z] of [[3, 1], [3, -1], [-3, 1], [-3, -1], [1, 3], [-1, 3], [1, -3], [-1, -3]]) b.wire(seat, b.put('fan', x, 1, z));
    },
  },
  door: {
    name: 'Cửa tự động',
    text: 'Mắt thần thấy người thì mở cửa và bật đèn.',
    build(b) {
      b.box('foundation', 0, 0, -2, 0, 0, 3);
      for (const z of [-2, 3]) b.box('wood', 0, 1, z, 0, 4, z);
      b.box('wood', 0, 4, -1, 0, 4, 2);
      const hinge = b.put('hinge', 0, 2, -1, { dir: 4, yaw: 1, on: b.at(0, 2, -2) });
      b.put('bamboo', 0, 2, 0, { on: hinge });
      for (const [y, z] of [[2, 1], [2, 2], [1, 0], [1, 1], [1, 2], [3, 0], [3, 1], [3, 2]]) b.put('bamboo', 0, y, z, { on: b.at(0, y, z - 1)?.kind === 'bamboo' ? b.at(0, y, z - 1) : b.at(0, 2, z) });
      const or = b.put('or', 0, 5, 3);
      b.put('battery', 0, 5, -2);
      b.wire(b.put('eye', 1, 1, -2, { dir: 0, cfg: 2 }), or);
      b.wire(b.put('eye', -1, 1, -2, { dir: 1, cfg: 2 }), or);
      b.wire(or, hinge);
      b.wire(or, b.put('lamp', 0, 5, 0));
      b.wire(or, b.put('lamp', 0, 5, 1));
    },
  },
  crane: {
    name: 'Cẩu kẹp',
    text: 'Ngồi ghế: giữ S để hạ kẹp, giữ Space để gắp, thả S là nâng lên. A, D quay cần. Gắp được cả thùng 70 kg.',
    build(b) {
      b.box('foundation', -1, 0, -1, 1, 0, 1);
      b.box('iron', 0, 1, 0, 0, 7, 0);
      const seat = b.put('seat', -1, 1, 0, { yaw: 1 });
      b.put('charger', 0, 1, 1);
      const rotor = b.put('rotor', 0, 8, 0, { dir: 2 });
      b.put('iron', 0, 9, 0, { on: rotor });
      b.box('iron', 1, 9, 0, 6, 9, 0);
      b.put('brick', -1, 9, 0);
      b.put('brick', -2, 9, 0);
      // The jaw hangs 2 m up, room for goods on a truck, and two pistons bring it to the ground.
      const p1 = b.put('piston', 6, 8, 0, { dir: 3, on: b.at(6, 9, 0), cfg: 1 });
      const mid = b.put('bamboo', 6, 7, 0, { on: p1 });
      const p2 = b.put('piston', 6, 6, 0, { dir: 3, on: mid, cfg: 1 });
      const low = b.put('bamboo', 6, 5, 0, { on: p2 });
      const clamp = b.put('clamp', 6, 4, 0, { dir: 3, on: low });
      b.wire(seat, rotor, -1).wire(seat, p1, -1).wire(seat, p2, -1).wire(seat, clamp);
    },
  },
  mast: {
    name: 'Cột tời',
    text: 'Buộc đầu dây vào hàng rồi lên ghế: giữ Space để cuốn, C để thả. Tay cần vươn 2,5 m, đưa hàng lên sàn cao 5 m.',
    build(b) {
      b.box('foundation', -1, 0, -1, 1, 0, 1);
      b.box('iron', 0, 1, 0, 0, 14, 0);
      b.box('iron', 1, 14, 0, 5, 14, 0);
      b.put('iron', 1, 13, 0);
      const seat = b.put('seat', -1, 1, 0, { yaw: 1 });
      b.put('charger', 0, 1, 1);
      const winch = b.put('winch', 2, 13, 0, { dir: 3, yaw: 1 });
      const wheel = b.put('pulley', 5, 13, 0, { dir: 3 });
      b.rope(7.5, winch, [wheel]);
      b.wire(seat, winch);
    },
  },
  derrick: {
    name: 'Cần cẩu tời',
    text: 'Buộc đầu dây vào hàng rồi lên ghế: giữ Space để cuốn, C để thả, A, D quay cần. Nâng thùng 70 kg lên cao 4 m.',
    build(b) {
      b.box('foundation', -1, 0, -1, 1, 0, 1);
      b.box('iron', 0, 1, 0, 0, 9, 0);
      const seat = b.put('seat', -1, 1, 0, { yaw: 1 });
      b.put('charger', 0, 1, 1);
      const rotor = b.put('rotor', 0, 10, 0, { dir: 2 });
      b.put('iron', 0, 11, 0, { on: rotor });
      b.box('iron', 1, 11, 0, 8, 11, 0);
      b.box('iron', 0, 12, 0, 4, 12, 0);
      b.box('brick', -3, 11, 0, -1, 11, 0);
      const winch = b.put('winch', 2, 10, 0, { dir: 3, yaw: 1 });
      const wheel = b.put('pulley', 8, 10, 0, { dir: 3 });
      b.rope(6.4, winch, [wheel]);
      b.wire(seat, rotor, -1).wire(seat, winch);
    },
  },
  sling: {
    name: 'Máy ném',
    text: 'Leo bậc thang, đặt hàng vào muỗng hoặc tự đứng vào, rồi gạt cần. Thùng gỗ bay chừng 10 m, đậu còn bay xa hơn.',
    build(b) {
      const [H, n] = [4, 7];
      b.box('foundation', -1, 0, -1, 1, 0, 1);
      const hinges = [-1, 1].map((z) => {
        b.box('iron', 0, 1, z, 0, H - 1, z);
        return b.put('hinge', 0, H, z, { dir: 1, yaw: 1, on: b.at(0, H - 1, z) });
      });
      // The arm hangs between two towers, so its tail can swing down through the gap.
      const root = b.put('iron', -1, H, 0, { on: b.put('iron', -1, H, -1, { on: hinges[0] }) });
      b.put('iron', -1, H, 1, { on: root });
      let arm = root;
      for (let x = 2; x <= n + 2; x++) {
        arm = b.put(x === 2 ? 'iron' : 'bamboo', -x, H, 0, { on: arm });
        // Two cells deep: a bean must not rub against the back while the arm speeds up.
        if (x >= n) for (const z of [-1, 1]) b.put('bamboo', -x, H, z, { on: arm });
      }
      for (const z of [-1, 0, 1]) b.put('bamboo', -n - 2, H + 1, z, { on: b.at(-n - 2, H, z) });
      // A rail on the far side stops beans that walk in too fast; they step over anything one cell high.
      for (const x of [-n - 1, -n]) for (const y of [H + 1, H + 2]) b.put('bamboo', x, y, -1, { on: b.at(x, y - 1, -1) });
      b.put('brick', 2, H, 0, { on: b.put('iron', 1, H, 0, { on: b.put('iron', 0, H, 0, { on: root }) }) });
      b.box('foundation', -8, 0, 2, -1, 0, 2);
      b.box('foundation', -8, 0, 3, -4, 0, 3);
      for (const z of [2, 3]) {
        b.box('wood', -8, 1, z, -5, 1, z);
        b.box('wood', -8, 2, z, -6, 2, z);
        b.box('wood', -8, 3, z, -7, 3, z);
      }
      // On a post: beans would step onto a lever that stands on the landing.
      b.put('wood', -8, 4, 3);
      const lever = b.put('lever', -8, 5, 3);
      b.put('battery', 1, 1, 1);
      for (const h of hinges) b.wire(lever, h);
    },
  },
  hillvan: {
    name: 'Xe leo dốc giữ nhiệt',
    text: 'Sáu bánh mô-tơ, ba thùng giữ nhiệt, hai pin. Leo được đường lên Đồi Gió.',
    build(b) {
      b.box('wood', 0, 0, -1, 6, 0, 1);
      const seat = b.put('seat', 5, 1, 0, { yaw: 1 });
      b.put('battery', 4, 1, 0);
      b.put('battery', 3, 1, 0);
      for (const x of [0, 3, 6]) for (const s of [1, -1] as const) b.wire(seat, b.put('motor', x, 0, 2 * s, { dir: s > 0 ? 4 : 5 }));
      for (const z of [-1, 0, 1]) b.put('icebox', 1, 1, z);
      b.put('lamp', 7, 0, 0, { dir: 0 });
    },
  },
  lights: {
    name: 'Hàng đèn tự sáng',
    text: 'Mắt sáng thấy tối thì bật năm đèn lồng, thấy sáng thì tắt. Trạm sạc nuôi điện.',
    build(b) {
      b.put('foundation', 0, 0, 0);
      b.box('bamboo', 0, 1, 0, 0, 5, 0);
      b.box('bamboo', 1, 5, 0, 8, 5, 0);
      b.box('bamboo', 8, 4, 0, 8, 1, 0);
      b.put('foundation', 8, 0, 0, { on: b.at(8, 1, 0) });
      b.put('charger', 0, 1, 1);
      const eye = b.put('lightsensor', 4, 6, 0);
      for (const x of [0, 2, 4, 6, 8]) b.wire(eye, x === 4 ? b.put('lamp', 4, 4, 0, { dir: 3 }) : b.put('lamp', x, 5, 1, { dir: 4, paint: 1 + x / 2 }));
    },
  },
  keys: {
    name: 'Đàn chân',
    text: 'Tám bàn cân nối với tám quả chuông. Chạy qua là thành một câu nhạc, thêm bạn thì chơi được cả bè. Chuông nào kêu, đèn chuông đó sáng.',
    build(b) {
      b.box('foundation', 0, 0, -1, 0, 0, 8);
      for (const z of [-1, 8]) {
        b.put('foundation', -1, 0, z);
        b.box('iron', -1, 1, z, -1, 5, z);
      }
      b.box('iron', -1, 5, 0, -1, 5, 7);
      b.put('charger', -1, 6, -1);
      // Low notes on the left of whoever stands in front.
      for (let i = 0; i < 8; i++) {
        const z = 7 - i;
        const bell = b.put('bell', -1, 4, z, { yaw: 1, cfg: i, on: b.at(-1, 5, z) });
        b.wire(b.put('plate', 0, 1, z, { cfg: 5, paint: 1 + i }), bell);
        b.wire(bell, b.put('lamp', -1, 6, z, { paint: 1 + i }));
      }
    },
  },
  tug: {
    name: 'Xe kẹp',
    text: 'Đi chậm tới cho tay kẹp chạm thùng sắt, nó tự giữ và nhấc lên một chút. Gạch phía sau làm đối trọng.',
    build(b) {
      b.box('wood', 0, 0, -1, 5, 0, 1);
      const seat = b.put('seat', 3, 1, 0, { yaw: 1 });
      b.put('battery', 2, 1, 0);
      b.put('battery', 2, 1, 1);
      for (const x of [0, 5]) for (const s of [1, -1] as const) b.wire(seat, b.put('motor', x, 0, 2 * s, { dir: s > 0 ? 4 : 5 }));
      for (const z of [-1, 1]) {
        b.put('clamp', 6, 0, z, { dir: 0 });
        b.put('brick', 0, 1, z);
      }
      b.put('brick', 0, 1, 0);
    },
  },
  windmill: {
    name: 'Cột tua-bin',
    text: 'Bốn tua-bin gió trên cột sắt. Dựng trên đỉnh đồi mới đủ gió.',
    build(b) {
      b.box('foundation', 0, 0, 0, 1, 0, 1);
      b.box('iron', 0, 1, 0, 0, 8, 0);
      b.box('iron', 0, 8, -3, 0, 8, 3);
      for (const z of [-3, -1, 1, 3]) b.put('turbine', 0, 9, z, { yaw: 0 });
      b.put('battery', 1, 1, 0);
    },
  },
  ghost: {
    name: 'Máy bay tự lái',
    text: 'Bay tới cờ hiệu cùng kênh đã cắm ở nơi đến. Ôm thùng lại, bấm E đưa vào tay kẹp, rồi bấm F là bay.',
    build(b) {
      b.box('bamboo', -1, 0, -1, 1, 0, 1);
      for (const s of [1, -1]) {
        b.box('bamboo', Math.min(2 * s, 3 * s), 0, 0, Math.max(2 * s, 3 * s), 0, 0);
        b.box('bamboo', 0, 0, Math.min(2 * s, 3 * s), 0, 0, Math.max(2 * s, 3 * s));
      }
      const spots = [[3, 1], [3, -1], [-3, 1], [-3, -1], [1, 3], [-1, 3], [1, -3], [-1, -3]] as const;
      for (const [x, z] of spots) b.put('bamboo', x, 0, z);
      const pilot = b.put('autopilot', 1, 1, 0, { yaw: 1 });
      b.put('gyro', -1, 1, 0);
      b.put('balloon', 0, 1, 0);
      b.put('battery', 0, 1, 1);
      b.put('battery', 0, 1, -1);
      b.put('battery', -1, 1, 1);
      b.put('battery', -1, 1, -1);
      b.put('clamp', 0, -1, 0, { dir: 3 });
      // Legs keep the belly just high enough for a crate.
      for (const [x, z] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) b.box('bamboo', x, -2, z, x, -1, z);
      for (const [x, z] of spots) b.wire(pilot, b.put('fan', x, 1, z));
    },
  },
  works: {
    name: 'Trạm đóng thùng',
    text: 'Máy đóng thùng, băng chuyền và sàn đáp. Có thùng ở cuối băng thì mắt thần dừng băng lại đợi. Bấm E vào máy để chọn món, bấm F là chạy. Cờ hiệu kênh 2 gọi Máy bay chở hàng về đây.',
    build(b) {
      b.box('foundation', -6, 0, 0, 6, 0, 0);
      b.box('wood', -6, 1, 0, -5, 1, 0);
      b.put('packer', -5, 2, 0, { yaw: 1 });
      const belts = [-4, -3, -2, -1, 0].map((x) => b.put('belt', x, 1, 0, { yaw: 1 }));
      // A deck as high as the belt: a machine stands over the last crate with its legs on both sides of it.
      b.box('wood', 1, 1, 0, 4, 1, 0);
      for (const s of [1, -1]) b.box('wood', -3, 1, s, 3, 1, 3 * s);
      // It looks along the belt from further away than any leg comes down, whichever way the machine is turned.
      const eye = b.put('eye', 4, 2, 0, { dir: 1, cfg: 2 });
      const not = b.put('not', -4, 1, 1);
      b.wire(eye, not);
      for (const belt of belts) b.wire(not, belt);
      // Behind the machine: whoever wants to choose what it packs gets to it from both sides.
      b.put('battery', -6, 2, 0);
      b.put('charger', -4, 1, -1);
      b.put('beacon', 6, 1, 0, { cfg: 2 });
    },
  },
  ferry: {
    name: 'Máy bay chở hàng',
    text: 'Tự bay đi bay về giữa cờ hiệu kênh 2 ở nhà và cờ kênh 1 ở nơi giao, mỗi đầu đậu 5 giây. Đặt cạnh Trạm đóng thùng rồi bấm F.',
    build(b) {
      b.box('bamboo', -1, 0, -1, 1, 0, 1);
      for (const s of [1, -1]) {
        b.box('bamboo', 2 * s, 0, 0, 3 * s, 0, 0);
        b.box('bamboo', 0, 0, 2 * s, 0, 0, 3 * s);
      }
      const spots = [[3, 1], [3, -1], [-3, 1], [-3, -1], [1, 3], [-1, 3], [1, -3], [-1, -3]] as const;
      for (const [x, z] of spots) b.put('bamboo', x, 0, z);
      const out = b.put('autopilot', 1, 1, 0, { yaw: 1, cfg: 1 });
      const home = b.put('autopilot', 1, 1, 1, { yaw: 1, cfg: 2 });
      b.put('gyro', -1, 1, 0);
      b.put('balloon', 0, 1, 0);
      for (const [x, z] of [[0, 1], [0, -1], [-1, 1], [-1, -1]]) b.put('battery', x, 1, z);
      const clamp = b.put('clamp', 0, -1, 0, { dir: 3 });
      const memory = b.put('memory', 1, 1, -1);
      const wait = b.put('timer', 2, 1, 0, { cfg: 5 });
      const not = b.put('not', -2, 1, 0);
      const or = b.put('or', 0, 1, 2);
      const holds = b.put('or', 0, 1, -2);
      // Legs at the corners: a belt runs in between them.
      for (const x of [2, -2]) for (const z of [1, -1]) b.box('bamboo', x, -2, z, x, 0, z);
      for (const [x, z] of spots) {
        const fan = b.put('fan', x, 1, z);
        b.wire(out, fan).wire(home, fan);
      }
      // Whichever of them has got there: five seconds later the memory changes over. The clamp closes as soon as it stands at home, and opens when it leaves again out there.
      b.wire(out, or).wire(home, or).wire(or, wait).wire(wait, memory).wire(memory, out).wire(home, holds).wire(memory, holds).wire(holds, clamp).wire(memory, not).wire(not, home);
    },
  },
  lifter: {
    name: 'Máy bay cẩu',
    text: 'Mười sáu quạt, một bóng heli, tay kẹp dưới bụng: nhấc được lõi đèn 45 kg. Bay tới trên lõi rồi giữ C, máy tự canh và kẹp.',
    build(b) {
      b.box('bamboo', -2, 0, -2, 2, 0, 2);
      const seat = b.put('seat', 1, 1, 0, { yaw: 1 });
      b.put('gyro', -1, 1, 0);
      b.put('balloon', 0, 1, 0);
      for (const x of [-2, -1, 0, 1]) for (const z of [1, -1]) b.put('battery', x, 1, z);
      for (const s of [3, -3])
        for (const k of [-2, -1, 1, 2]) {
          b.put('bamboo', s, 0, k);
          b.put('bamboo', k, 0, s);
          b.wire(seat, b.put('fan', s, 1, k));
          b.wire(seat, b.put('fan', k, 1, s));
        }
      b.put('clamp', 0, -1, 0, { dir: 3 });
      for (const [x, z] of [[2, 2], [-2, 2], [2, -2], [-2, -2]]) b.box('bamboo', x, -2, z, x, -1, z);
    },
  },
} as const satisfies Record<string, Preset>;
export type PresetId = keyof typeof PRESETS;

function built(id: PresetId): Builder {
  const b = new Builder();
  (PRESETS[id] as Preset).build(b);
  return b;
}
export const buildPreset = (id: PresetId): Construct => built(id).con;
/** The same as a drawing, with its ropes. */
export function presetPlan(id: PresetId): Blueprint {
  const b = built(id);
  return toBlueprint(b.con, PRESETS[id].name, b.ropes);
}
