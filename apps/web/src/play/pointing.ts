import type { Mirror } from '@starlight/net';
import type { Command, ResourceNode, Terrain } from '@starlight/sim';
import type { Eye } from './camera';
import { pick } from './pick';
import { markOf } from './reach';

/** Shows everybody what the reticle is on, near or far; into the sky, the ground below that way. */
export function pointed(m: Mirror, terrain: Terrain, nodes: readonly ResourceNode[], eye: Eye): Command {
  const hit = pick(m, terrain, nodes, eye.pos, eye.dir, { from: eye.near, max: 140, items: true, pets: true, things: true, beans: true, water: true });
  if (!hit) {
    const far = eye.dir.y > 0.04 ? 60 : 140;
    const [x, z] = [eye.pos.x + Math.sin(eye.yaw) * far, eye.pos.z + Math.cos(eye.yaw) * far];
    return { c: 'ping', at: { x, y: Math.max(0, terrain.ground(x, 99, z)), z }, what: 'here' };
  }
  const it = hit.t === 'item' ? m.items.get(hit.id) : undefined;
  const what = it ? `item${it.kind}` : hit.t === 'part' ? `part${hit.part.kind}` : hit.t === 'node' ? `mat${hit.node.mat}` : hit.t === 'bean' ? `bean${hit.id}` : 'here';
  return { c: 'ping', at: hit.t === 'ground' || hit.t === 'part' ? hit.at : markOf(m, hit), what };
}
