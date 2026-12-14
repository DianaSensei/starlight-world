import { useState } from 'react';
import { CONTENT, type ShopDef } from '@starlight/content/content';
import { barterLeft, barterUnlocked, buyQuote, heartDiscount, stockLeft } from '@starlight/sim/shops';
import { holdingFor } from '@starlight/sim/social';
import { canPlantNow, itemName, priceFactor, sellQuote, type VillageState } from '@starlight/sim/village';
import { fmtMinutes } from '@starlight/sim/duration';
import { sellable, STAR_COLOR } from './FarmHud';
import { ActionButton, Browser, Detail, gold, Need, Stepper, type Entry } from './Window';

const C = CONTENT;
const hint = { fontSize: 11.5, color: '#9a917f', marginBottom: 7 };
const good = '#9fe39a';
const bad = '#ff8a7a';

/** Everything a resident sells, in one place: Pell's seeds and the shop's goods of the day. */
export function BuyPane({ v, shop, seeds, onBuy, onBuySeed }: { v: VillageState; shop?: ShopDef; seeds?: boolean; onBuy(item: string, qty: number): void; onBuySeed(crop: string, qty: number): void }) {
  const [qty, setQty] = useState(1);
  const off = shop ? heartDiscount(v, shop, C) : 0;
  const crops = seeds ? C.crops.filter((c) => !c.rare && canPlantNow(v, c, C)) : [];
  const stock = shop?.stock ?? [];
  const ownedTool = (item: string) => !!C.shopRules.tools[item] && (v.items[item] ?? 0) > 0;
  /** How many of this can be bought right now, and what that many cost. */
  const offer = (id: string) => {
    const crop = id.startsWith('seed:') ? C.cropById.get(id.slice(5)) : undefined;
    if (crop) {
      const max = Math.min(999, Math.floor(v.gold / crop.seedPrice));
      return { crop, max, left: undefined, unit: crop.seedPrice, single: false, owned: false, total: (n: number) => crop.seedPrice * n };
    }
    const left = stockLeft(v, shop!, id, C);
    // Tools and gear are bought one at a time; the rest as many as the stock and the purse allow.
    const single = !!C.shopRules.tools[id] || !!C.goods.get(id)?.gear;
    let max = 0;
    while (max < (single ? Math.min(1, left) : left) && buyQuote(v, shop!, id, max + 1, C).total <= v.gold) max++;
    const owned = ownedTool(id);
    return { crop: undefined, max: owned ? 0 : max, left, unit: buyQuote(v, shop!, id, 1, C).unit, single, owned, total: (n: number) => buyQuote(v, shop!, id, n, C).total };
  };
  const buy = (id: string, n: number) => (id.startsWith('seed:') && seeds ? onBuySeed(id.slice(5), n) : onBuy(id, n));
  const entry = (id: string, name: string): Entry => {
    const o = offer(id);
    return {
      id,
      name,
      itemKey: id,
      price: o.owned ? '✓ đã có' : o.left !== undefined && o.left < 1 ? 'hết hàng' : `${o.unit}●`,
      priceColor: o.owned ? good : v.gold < o.unit ? bad : gold,
      corner: !o.owned && o.left ? `còn ${o.left}` : undefined,
      dim: o.max < 1,
    };
  };
  return (
    <>
      <div style={hint}>
        Bấm đúp để mua nhanh 1 món.{shop ? (off > 0 ? ` Bớt ${Math.round(off * 100)}% vì quen thân.` : ' Càng thân càng được bớt giá.') : ''}
      </div>
      <Browser
        layout="cards"
        empty="Hôm nay không có gì để bán."
        entries={[...crops.map((c) => entry(`seed:${c.id}`, `Hạt ${c.name}`)), ...stock.map((s) => entry(s.item, itemName(s.item, C)))]}
        onQuick={(id) => offer(id).max > 0 && buy(id, 1)}
        detail={(id) => {
          const o = offer(id);
          const n = Math.min(qty, Math.max(1, o.max));
          const base = stock.find((s) => s.item === id)?.price;
          const pct = base ? Math.round((o.unit / base) * 100) : 100;
          return (
            <Detail
              v={v}
              itemKey={id}
              actions={
                <>
                  {!o.single && <Stepper value={n} max={o.max} onChange={setQty} />}
                  <ActionButton disabled={o.max < 1} onClick={() => buy(id, n)}>
                    {o.owned ? 'Đã có' : o.left !== undefined && o.left < 1 ? 'Hết hàng hôm nay' : o.max < 1 ? `Chưa đủ vàng · ${o.unit}●` : `Mua ${n} · ${o.total(n)}●`}
                  </ActionButton>
                </>
              }
            >
              {o.crop ? (
                <div style={{ fontSize: 12, lineHeight: 1.6 }}>
                  <div>⏳ Lớn trong {fmtMinutes(o.crop.growMinutes)}{o.crop.regrowMinutes ? ' · ra quả nhiều lần' : ''}</div>
                  <div>
                    💰 Bán nông sản được <b style={{ color: good }}>{o.crop.sellPrice}●</b>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 12 }}>
                  Giá một món <b style={{ color: gold }}>{o.unit}●</b>{' '}
                  <span style={{ color: pct > 105 ? bad : pct < 100 ? good : '#9a917f' }} title="So với giá gốc">
                    {pct}% giá gốc
                  </span>
                  {!o.owned && <div style={{ color: '#b0a792' }}>Mua nhiều thì giá nhích lên</div>}
                </div>
              )}
            </Detail>
          );
        }}
      />
    </>
  );
}

/** Selling to Mira: what you carry, each with what it fetches today. */
export function SellPane({ v, onSell }: { v: VillageState; onSell(key: string, qty: number): void }) {
  const [qty, setQty] = useState(1);
  const goods = Object.entries(v.items).filter(([k, n]) => sellable(k) && n > 0);
  const trend = (k: string) => {
    const pct = Math.round(priceFactor(v, k, C) * 100);
    return { pct, color: pct >= 100 ? good : pct >= 80 ? '#e9c46a' : bad };
  };
  return (
    <>
      <div style={hint}>Bán dồn một món thì giá giảm, rồi hồi dần theo ngày.</div>
      <Browser
        layout="cards"
        empty="Bạn chưa có gì để bán."
        entries={goods.map(([k, n]) => {
          const stars = k.startsWith('crop:') ? Number(k.split(':')[2]) : 0;
          return { id: k, name: itemName(k, C), itemKey: k, count: n, corner: stars ? '★'.repeat(stars) : undefined, cornerColor: stars ? STAR_COLOR[stars - 1] : undefined, price: `+${sellQuote(v, k, 1, C).total}●`, priceColor: trend(k).color };
        })}
        detail={(k) => {
          const have = v.items[k] ?? 0;
          const n = Math.min(qty, 999, Math.max(1, have));
          const quote = sellQuote(v, k, n, C);
          const t = trend(k);
          return (
            <Detail
              v={v}
              itemKey={k}
              actions={
                <>
                  <Stepper value={n} max={Math.min(999, have)} onChange={setQty} />
                  <ActionButton onClick={() => onSell(k, n)}>
                    Bán {n} · +{quote.total}●
                  </ActionButton>
                </>
              }
            >
              <div style={{ fontSize: 12 }}>
                Giá mỗi món <b style={{ color: gold }}>{quote.unit}●</b>{' '}
                <span style={{ color: t.color }} title="So với giá gốc">
                  {t.pct >= 100 ? '▲' : '▼'}
                  {t.pct}% giá gốc
                </span>
              </div>
            </Detail>
          );
        }}
      />
    </>
  );
}

const goodsText = (m: Record<string, number>) => Object.entries(m).map(([k, n]) => `${n} ${itemName(k, C)}`).join(' + ');

/** Swaps: the card shows what you get and what it costs; the panel counts what you hold. */
export function BarterPane({ v, npc, onBarter }: { v: VillageState; npc: string; onBarter(offer: string): void }) {
  const offers = C.barters.filter((b) => b.npc === npc);
  const state = (id: string) => {
    const b = offers.find((o) => o.id === id)!;
    const open = barterUnlocked(v, id, C);
    const left = barterLeft(v, id, C);
    const enough = Object.entries(b.give).every(([k, n]) => holdingFor(v, k) >= n);
    return { b, open, left, enough, can: open && left > 0 && enough };
  };
  return (
    <>
      <div style={hint}>Đổi hàng lấy hàng, không tốn vàng. Mỗi món có số lượt trong ngày.</div>
      <Browser
        layout="cards"
        empty="Chưa có gì để đổi."
        entries={offers.map(({ id }) => {
          const { b, open, left, enough, can } = state(id);
          return { id, name: goodsText(b.get), itemKey: Object.keys(b.get)[0], price: `đổi ${goodsText(b.give)}`, priceColor: enough ? good : bad, corner: open ? `còn ${left}` : `🔒 ${b.minHearts}♥`, dim: !can };
        })}
        onQuick={(id) => state(id).can && onBarter(id)}
        detail={(id) => {
          const { b, open, left, enough, can } = state(id);
          return (
            <Detail
              v={v}
              itemKey={Object.keys(b.get)[0]}
              title={goodsText(b.get)}
              actions={
                <ActionButton disabled={!can} onClick={() => onBarter(id)}>
                  {!open ? `Cần ${b.minHearts} tim` : left < 1 ? 'Hết lượt hôm nay' : !enough ? 'Thiếu đồ để đổi' : 'Đổi'}
                </ActionButton>
              }
            >
              <div style={{ display: 'grid', gap: 3 }}>
                <div style={{ fontSize: 11, color: '#8a8272' }}>BẠN ĐƯA</div>
                {Object.entries(b.give).map(([k, n]) => (
                  <Need key={k} k={k} name={itemName(k, C)} have={holdingFor(v, k)} need={n} />
                ))}
              </div>
            </Detail>
          );
        }}
      />
    </>
  );
}
