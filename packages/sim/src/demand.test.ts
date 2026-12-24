import { expect, test } from 'vitest';
import { COLD, HOT, takings } from './stallkit';

test('cold places drink hot tea, hot places iced tea', async () => {
  const cold = { hot: await takings('hottea', ...COLD), ice: await takings('icetea', ...COLD) };
  expect(cold.hot.sold).toBeGreaterThan(3);
  expect(cold.hot.sold).toBeGreaterThan(cold.ice.sold * 3);
  const warm = { hot: await takings('hottea', ...HOT), ice: await takings('icetea', ...HOT) };
  expect(warm.ice.sold).toBeGreaterThan(3);
  expect(warm.ice.sold).toBeGreaterThan(warm.hot.sold * 3);
});
