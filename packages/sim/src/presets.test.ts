import { expect, test } from 'vitest';
import { toBlueprint } from './blueprint';
import { Bot } from './bots';
import { buildPreset, PRESETS, type PresetId } from './presets';

test('every ready-made drawing stands on level ground with its base flush', async () => {
  const b = await Bot.at('heavy');
  b.g.sandbox = true;
  for (const id of Object.keys(PRESETS) as PresetId[]) {
    const plan = toBlueprint(buildPreset(id), id);
    const flush = plan.parts.some((p) => p.y === 0 && p.kind === 'foundation');
    b.go(-72, 3.7, 40);
    // The way the preview puts it down: foundations sink into the ground, the rest stands on it.
    const c = b.stamp(id, -66, flush ? 2.5 : 3, 44);
    expect(c.parts.length, id).toBe(plan.parts.length);
    b.cmd({ c: 'scrap', con: c.id });
  }
}, 30000);
