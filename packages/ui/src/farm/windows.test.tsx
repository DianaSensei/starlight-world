// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CONTENT as C } from '@starlight/content/content';
import { newVillage, type VillageState } from '@starlight/sim/village';
import { buildVillage } from '@starlight/sim/world/world';
import { BoardDialog, NpcDialog } from './SocialHud';
import { BuyPane, SellPane } from './TradePanes';
import { WorkshopDialog } from './FarmHud';

afterEach(cleanup);

const W = buildVillage();
const village = (items: Record<string, number> = {}): VillageState => {
  const v = newVillage(C, W.parcels, 7, 1_000, W.nodes);
  v.gold = 500;
  Object.assign(v.items, items);
  return v;
};
// The portrait is drawn on a canvas, which jsdom does not have.
vi.mock('./Portrait', () => ({ Portrait: () => null }));
const stall = (v: VillageState, onBuySeed: (c: string, q: number) => void) => createElement(BuyPane, { v, seeds: true, onBuy: () => {}, onBuySeed });
const resident = (v: VillageState, npc: string, onClose = () => {}) =>
  createElement(NpcDialog, { v, npc, line: '', onGift: () => {}, onDeliver: () => {}, onChoose: () => true, onTurnIn: () => {}, onBuy: () => {}, onBuySeed: () => {}, onSell: () => {}, onBarter: () => {}, onLearnSkill: () => {}, onClose });
const main = () => document.querySelector<HTMLButtonElement>('[data-detail] button[data-primary]')!;
const amount = () => screen.getByLabelText('Số lượng').textContent;

describe('buying and selling: cards on the left, the chosen one and its buttons on the right', () => {
  it('the seed stall buys as many of the chosen seed as the stepper says', () => {
    const bought: [string, number][] = [];
    render(stall(village(), (c, q) => bought.push([c, q])));
    fireEvent.click(screen.getByLabelText('Thêm một'));
    fireEvent.click(screen.getByLabelText('Thêm một'));
    expect(amount()).toBe('3');
    fireEvent.click(main());
    expect(bought).toHaveLength(1);
    expect(bought[0][1]).toBe(3);
    expect(main().textContent).toContain(`Mua 3 · ${C.cropById.get(bought[0][0])!.seedPrice * 3}`);
    // the price is followed by the drawn coin, not a character stuck to the number
    expect(main().querySelector('[role=img][aria-label="vàng"]')).toBeTruthy();
  });

  it('a villager shop never offers more than the purse pays for', () => {
    const v = village();
    v.gold = 0;
    render(createElement(BuyPane, { v, shop: C.shops[0], onBuy: () => {}, onBuySeed: () => {} }));
    expect(main().disabled).toBe(true);
  });

  it('the market sells the whole stack with "Tối đa"', () => {
    const sold: [string, number][] = [];
    render(createElement(SellPane, { v: village({ 'res:log': 12 }), onSell: (k, q) => sold.push([k, q]) }));
    fireEvent.click(screen.getByText('Tối đa'));
    fireEvent.click(main());
    expect(sold).toEqual([['res:log', 12]]);
  });

  it('a workshop says what is missing, and queues what can be made', () => {
    const rc = C.recipes[0];
    const queued: [string, number][] = [];
    const make = (items: Record<string, number>) =>
      createElement(WorkshopDialog, { v: village(items), station: rc.station, onQueue: (r, q) => queued.push([r, q]), onCollect: () => {}, onClose: () => {} });
    const { unmount } = render(make({}));
    expect(main().textContent).toBe('Thiếu nguyên liệu');
    unmount();
    render(make(Object.fromEntries(Object.entries(rc.inputs).map(([k, n]) => [/^crop:[^:]+$/.test(k) ? `${k}:1` : k, n * 2]))));
    fireEvent.click(screen.getByText('Tối đa'));
    fireEvent.click(main());
    expect(queued).toEqual([[rc.id, 2]]);
  });
});

describe('the resident window', () => {
  it('buys and sells inside itself, a tab each, with no second window', () => {
    render(resident(village({ 'res:log': 3 }), 'merchant'));
    expect(screen.getByRole('tab', { name: /Mua/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: /Bán/ }));
    expect(main().textContent).toContain('Bán 1');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});

describe('the notice board', () => {
  it('lists first the request that can be handed over, and delivers it', () => {
    const v = village();
    const who = C.residents[C.residents.length - 1];
    for (const r of C.residents) v.npcs[r.id].request = { item: 'res:stone', qty: 99, gold: 5 } as never;
    v.npcs[who.id].request = { item: 'res:log', qty: 2, gold: 9 } as never;
    v.items['res:log'] = 2;
    const given: string[] = [];
    render(createElement(BoardDialog, { v, onDeliver: (n) => given.push(n), onClose: () => {} }));
    expect(screen.getByText(`${who.name} cần 2 Gỗ`)).toBeTruthy();
    fireEvent.click(main());
    expect(given).toEqual([who.id]);
  });
});

describe('the window frame', () => {
  it('closes from the ✕ and from Esc', () => {
    let closed = 0;
    render(resident(village(), 'farmer', () => closed++));
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(closed).toBe(2);
  });
});
