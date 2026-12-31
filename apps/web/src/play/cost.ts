import type { Mirror } from '@starlight/net';
import { bagText, has, lack, priceOf, type Bag } from '@starlight/sim';
import type { Tip } from './hands';

/** What is not in the bag for this, or nothing when there is enough. */
export const lacking = (m: Mirror, cost: Bag): string | undefined => (!m.town?.sandbox && !has(m.town?.bag ?? {}, cost) ? `Thiếu ${bagText(lack(m.town?.bag ?? {}, cost))}` : undefined);

/** Offers to buy what is missing, so nobody has to remember numbers on the way to a stall. */
export function offer(m: Mirror, tip: Tip, cost: Bag): void {
  const t = m.town;
  if (!t || t.sandbox) return;
  const short = lack(t.bag, cost);
  const price = priceOf(short);
  if (!price) return;
  if (price > t.xu) {
    tip.dear = !!tip.bad;
    tip.lines.push(`Mua đủ hết ${price} Xu, bạn có ${Math.floor(t.xu)}`);
    return;
  }
  tip.short = short;
  tip.keys.unshift(['M', `Mua đủ, ${price} Xu`]);
}
