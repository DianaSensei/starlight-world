import { expect, test } from 'vitest';
import { blueprintLevel, toBlueprint } from './blueprint';
import { briefsFor } from './daily';
import { plansFor, STORY } from './orders';
import { buildPreset, PRESETS } from './presets';

test('every drawing named for a story order can be built when the order comes', () => {
  for (const s of STORY) for (const id of plansFor(s)) expect(blueprintLevel(toBlueprint(buildPreset(id), id)), `${id} for ${s.id}`).toBeLessThanOrEqual(s.level);
});

test('each story order from the cart on has a drawing, and so has any other way through the islands', () => {
  for (const s of STORY.slice(2)) expect(plansFor(s).length, s.id).toBeGreaterThan(0);
  for (let day = 0; day < 30; day++) for (const b of briefsFor(day)) for (const id of plansFor(b)) expect(PRESETS[id]).toBeDefined();
  expect(plansFor({ id: 'side3', from: 'market', to: 'village' })).toEqual(['boat']);
});
