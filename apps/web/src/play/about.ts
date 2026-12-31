import type { ConView, Mirror } from '@starlight/net';
import { cargoDef, dist, heatById, isPlank, kgOf, MATS, partDef, PLACE_NAMES, react, type CargoKind, type Command, type MatId, type Part } from '@starlight/sim';
import { partPose } from '../view/machines';
import { sitter } from './friends';
import { flagsOf } from './ghosting';
import { placeAt } from './music';
import type { Tip } from './tool';
import { still } from './pick';

/** Two run to the same seat, and one is quicker: what the other one presses E for so soon after it is still the seat, s. */
const BEATEN = 1.5;

/** Where an autopilot would go now, or what else calls machines on the channel of a beacon: they take the nearest one, and that may stand on another island than one thinks. */
function bound(m: Mirror, c: ConView, p: Part): string {
  const { p: at } = partPose(c, p);
  const others = flagsOf(m).filter((f) => f.cfg === p.cfg && dist(f.at, at) > 0.1).sort((a, b) => dist(a.at, at) - dist(b.at, at));
  const isle = others[0] && placeAt(others[0].at);
  const where = isle === 'sea' ? 'ngoài khơi' : isle && `ở ${PLACE_NAMES[isle]}`;
  if (p.kind === 'beacon') return where ? `Kênh ${p.cfg} còn cờ khác ${where}. Máy tới lá nào gần nó nhất` : `Máy nghe kênh ${p.cfg} sẽ tới đây`;
  return where ? `Sẽ tới cờ ${where}, cách ${Math.round(dist(others[0].at, at))} m` : `Chưa có cờ hiệu nào ở kênh ${p.cfg}`;
}

/** What the label on a block says, and what E does with it. */
export function aboutMachine(m: Mirror, c: ConView, p: Part, stressOn: number): { tip: Tip; cmd: Command | null } {
  let cmd: Command | null = null;
  const d = partDef(p.kind);
  const locked = m.locked(c);
  const lines: string[] = [];
  const keys: [string, string][] = [];
  const use = (label: string): void => {
    keys.push(['E', label]);
    cmd = { c: 'use', con: c.id, part: p.id };
  };
  const sits = p.kind === 'seat' && sitter(m, partPose(c, p).p);
  const wheel = c.anchored ? undefined : c.parts.find((q) => q.kind === 'seat');
  const driver = wheel && sitter(m, partPose(c, wheel).p);
  const beaten = !!driver && m.time - driver.sat < BEATEN;
  if (sits) lines.push(`${sits.name} đang ngồi`);
  else if (p.kind === 'seat') use('Ngồi lái');
  else if (p.kind === 'lever') use(p.on ? 'Tắt' : 'Bật');
  else if (p.kind === 'memory') use('Đổi trạng thái');
  else if (p.kind === 'bell') {
    lines.push(`Nặng ${kgOf(p).toFixed(0)} kg. Buộc dây thừng (U) vào rồi kéo thì đứng xa cũng gõ được`);
    use('Gõ chuông');
  }
  else if (p.kind === 'clamp') beaten || use(p.on === false ? 'Bật kẹp' : 'Nhả kẹp');
  else if (p.kind === 'generator') {
    lines.push(`Còn ${Math.round(p.wh ?? 0)} Wh nhiên liệu`);
    use('Nạp 1 than củi');
  } else if (p.kind === 'icebox') {
    const inside = [...m.items.values()].find((i) => i.boxed && Math.hypot(i.track.p.x - partPose(c, p).p.x, i.track.p.y - partPose(c, p).p.y, i.track.p.z - partPose(c, p).p.z) < 0.6);
    lines.push(inside ? `${cargoDef(inside.kind as CargoKind).name}, ${inside.temp.toFixed(0)} °C` : 'Trống');
    // Nobody means to unload while a friend drives.
    if (inside && driver && (beaten || !still(m, c))) lines.push('Hàng cứ để yên trong thùng');
    else if (inside) use('Lấy hàng ra');
    keys.push(['1', 'Bỏ gói tự nóng'], ['2', 'Bỏ gói siêu lạnh']);
  } else if (p.kind === 'furnace' || p.kind === 'stove') {
    keys.push(['E', p.kind === 'stove' ? 'Nấu ăn' : 'Trộn nguyên liệu']);
    const made = p.job && react(p.job.mix, heatById(p.job.heat)!).hit;
    if (made && c.wires.some((x) => x.b === p.id)) lines.push(`Có tín hiệu thì làm tiếp ${made.name.toLowerCase()}`);
  }
  else if (p.kind === 'stall') {
    const inside = Object.keys(p.stock ?? {}) as MatId[];
    lines.push(inside.length ? inside.map((k) => `${MATS[k].name} ${p.stock![k]}`).join(', ') : 'Chưa bày gì');
    if (p.earned) lines.push(`Đã thu ${p.earned} Xu`);
    keys.push(['E', 'Xem quầy']);
  } else if (p.kind === 'packer') {
    lines.push(p.good ? `Đang đóng thùng ${MATS[p.good].name.toLowerCase()}` : 'Chưa chọn món để đóng');
    keys.push(['E', 'Chọn món']);
  }
  else if (p.kind === 'autopilot' || p.kind === 'beacon') lines.push(bound(m, c, p));
  else if ((p.kind === 'rocket' || p.kind === 'firework') && p.used) use('Nạp lại');
  else if (p.kind === 'pulley' || p.kind === 'winch') {
    const roped = [...m.ropes.values()].some((r) => r.via?.some(([, id]) => id === p.id) || [r.a, r.b].some((e) => e?.k === 'part' && e.id === p.id));
    if (!roped) lines.push(p.kind === 'pulley' ? 'Lấy dây thừng (U) buộc vào hàng, rồi bấm vào đây để luồn dây qua' : 'Lấy dây thừng (U) buộc vào đây, đầu kia buộc vào hàng');
  } else if (p.kind === 'battery' || p.kind === 'saltcell') lines.push(`Cả máy còn ${Math.round(c.stored)} Wh`);
  // Any other part of a vehicle leads to its seat, which is often boxed in by batteries and fans.
  if (!cmd && !sits && p.kind !== 'furnace' && p.kind !== 'stove' && p.kind !== 'stall' && p.kind !== 'packer' && !c.anchored) {
    if (driver) lines.push(`${driver.name} đang lái`);
    else if (wheel) {
      keys.push(['E', 'Lên ghế lái']);
      cmd = { c: 'use', con: c.id, part: wheel.id };
    }
  }
  if (d.cfg && !locked) {
    const i = (d.cfg.values as readonly number[]).indexOf(p.cfg);
    keys.push(['G', `${d.cfg.label}: ${d.cfg.names?.[i] ?? p.cfg}`]);
  }
  if (d.output && p.kind !== 'seat') lines.push(Math.abs(c.effort.get(p.id) ?? 0) > 0.02 || p.on ? 'Đang phát tín hiệu' : 'Chưa có tín hiệu');
  if (d.use && !partDef(p.kind).output && c.live && c.served < 0.95 && c.demand > 1) lines.push(`Thiếu điện: cần ${c.demand} W, có ${Math.round(c.demand * c.served)} W`);
  if (c.anchored) {
    const s = c.stress.get(p.id);
    if (stressOn === c.id && s !== undefined) lines.push(`Mối nối đang chịu ${Math.round(s * 100)}% sức bền`);
    keys.push(['T', stressOn === c.id ? 'Tắt soi lực' : 'Soi lực']);
  } else {
    keys.push(['K', 'Khiêng']);
    const plank = isPlank(c.parts);
    if (plank) lines.push(c.live ? 'Không có móng, chỉ nằm gác' : 'Chưa có móng, đang giữ tạm');
    if (!locked) keys.push(['F', c.live ? 'Giữ lại để sửa' : plank ? 'Thả ra' : 'Thả cho chạy']);
  }
  if (locked) lines.push(`${locked}, chỉ dùng chứ không sửa được`);
  return { tip: { title: d.name, lines, keys }, cmd };
}
