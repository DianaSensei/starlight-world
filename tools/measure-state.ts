/**
 * Online M0 measurement: how big is the state a server would hold and send?
 * Run `npm run measure-state`. Numbers feed docs/online (snapshot sizing).
 */
import { gzipSync } from 'node:zlib';
import { CONTENT } from '@starlight/content/content';
import { buildVillage } from '@starlight/sim/world/world';
import { advance, newVillage } from '@starlight/sim/village';

const world = buildVillage();
const parcels = [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }];
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
const size = (v: unknown) => {
  const raw = Buffer.from(JSON.stringify(v));
  return `${kb(raw.length)} (gzip ${kb(gzipSync(raw).length)})`;
};

let s = newVillage(CONTENT, parcels, 12345, 0, world.nodes);
console.log(`world: ${world.nodes.length} nodes, ${world.width}x${world.height} tiles`);
console.log(`fresh VillageState:        ${size(s)}`);
for (const hours of [1, 24]) {
  for (let t = 0; t < hours * 3_600_000; t += 5_000) s = advance(s, 5_000, CONTENT).state;
  console.log(`after ${String(hours).padStart(2)} real h of time:   ${size(s)}`);
}
const parts = Object.entries(s as unknown as Record<string, unknown>)
  .map(([k, v]) => [k, Buffer.byteLength(JSON.stringify(v) ?? '')] as const)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 8);
console.log('largest fields:', parts.map(([k, n]) => `${k} ${kb(n)}`).join(', '));
