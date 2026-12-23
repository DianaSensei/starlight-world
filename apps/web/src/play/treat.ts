import type { Mirror } from '@starlight/net';
import { cargoDef, COATS, defaultPaint, eats, FOODS, MATS, type CargoKind, type MatId } from '@starlight/sim';
import type { Smear, Tip } from './hands';
import type { Hit } from './pick';
import { beanName, petAt, type Say } from './things';

const petName = (kind: string): string => cargoDef(kind as CargoKind).name;

/** The brush over a part, a friend or an animal. */
export function brushing(m: Mirror, hit: Hit | null, what: Smear, ownPaint: number): Say {
  const town = m.town;
  const coat = what === 'soap' || what === 'glue' ? COATS[what] : null;
  const title = coat ? coat.name : what === 'paint' ? 'Sơn lại' : 'Rửa bằng nước ngọt';
  const left = what === 'paint' || town?.sandbox ? '' : `Còn ${town?.bag[what] ?? 0}. `;
  const tip: Tip = { title, lines: [`${left}${coat ? coat.text : what === 'water' ? 'Rửa sạch xà phòng và hồ.' : 'Chọn màu trong kho linh kiện (Q).'}`], keys: [['Giữ chuột trái', what === 'paint' ? 'Sơn' : what === 'water' ? 'Rửa' : 'Bôi'], ['Chuột phải', 'Thôi']] };
  if (what !== 'paint') tip.keys.push(['R', 'Lên chính mình']);
  if (hit?.t === 'bean' && what !== 'paint') return { tip: { ...tip, title: `${title}, lên ${beanName(m, hit.id)}` }, cmd: { c: 'treat', who: hit.id, mat: what } };
  const pet = petAt(m, hit);
  if (pet && what === 'soap') return { tip: { ...tip, title: `${title}, lên ${petName(pet.kind).toLowerCase()}` }, cmd: { c: 'feed', item: pet.id, mat: what } };
  if (hit?.t !== 'part') return { tip, cmd: null };
  const { part } = hit;
  const at = { con: hit.con.id, part: part.id };
  if (what === 'paint') {
    const paint = ownPaint < 0 ? defaultPaint(part.kind) : ownPaint;
    return { tip, cmd: paint === part.paint ? null : { c: 'paint', ...at, paint } };
  }
  if (!town?.sandbox && !town?.bag[what]) return { tip: { ...tip, bad: `Hết ${MATS[what].name.toLowerCase()}` }, cmd: null };
  return { tip, cmd: (what === 'water' ? !!part.coat : part.coat !== what) ? { c: 'smear', ...at, mat: what } : null };
}

/** Food or drink in hand, for a friend or an animal. */
export function feeding(m: Mirror, hit: Hit | null, mat: MatId): Say {
  const town = m.town;
  const name = MATS[mat].name.toLowerCase();
  const pet = petAt(m, hit);
  const tip: Tip = { title: `Mời ${name}`, lines: [`${town?.sandbox ? '' : `Còn ${town?.bag[mat] ?? 0}. `}${FOODS[mat]?.text ?? ''}`], keys: [['Chuột trái', pet ? 'Cho ăn' : 'Mời bạn đang ngắm'], ['Chuột phải', 'Thôi']] };
  const out = !town?.sandbox && !town?.bag[mat] ? `Hết ${name}` : undefined;
  if (pet) {
    tip.title = `Cho ${petName(pet.kind).toLowerCase()} ăn ${name}`;
    tip.bad = eats(mat) ? out : `${petName(pet.kind)} không ăn món này`;
    return { tip, cmd: tip.bad ? null : { c: 'feed', item: pet.id, mat } };
  }
  if (hit?.t !== 'bean') return { tip, cmd: null };
  return { tip: { ...tip, title: `Mời ${beanName(m, hit.id)} ${name}`, bad: out }, cmd: out ? null : { c: 'treat', who: hit.id, mat } };
}
