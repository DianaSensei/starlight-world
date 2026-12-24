import { expect, test } from 'vitest';
import { takings } from './stallkit';

test('a dear price sells less, and too dear earns less when nobody needs it much', async () => {
  const [fair, dear, mad] = [await takings('candy', 12, 44, { secs: 240 }), await takings('candy', 12, 44, { secs: 240, cfg: 130 }), await takings('candy', 12, 44, { secs: 240, cfg: 220 })];
  expect(fair.sold).toBeGreaterThan(dear.sold);
  expect(dear.sold).toBeGreaterThan(mad.sold);
  expect(mad.xu).toBeLessThan(fair.xu);
});
