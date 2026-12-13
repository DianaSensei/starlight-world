/**
 * What a fight puts on the ground: the danger area of each attack being wound
 * up (it fills as the blow nears) and what bosses leave behind. One look for
 * every attack: a thin edge, a faint base and a fill that reaches the edge at
 * the moment of the hit; red unless the attack has an element.
 */
import type { MonsterAttackDef, MonsterDef } from '@starlight/content/content';
import type { Hazard, Monster } from '@starlight/sim/world/monsters';
import { elementOf } from '../bossFx';
import type { GroundShapes, Rgb } from './groundFx';

const DANGER: Rgb = [255, 82, 56];
const WHITE: Rgb = [255, 244, 232];
const SHADE: Rgb = [40, 10, 6];
const EDGE = 0.08;

const colorOf = (a: MonsterAttackDef | null | undefined): Rgb => {
  const el = elementOf(a);
  return el ? (el.rgb.split(',').map(Number) as unknown as Rgb) : DANGER;
};

/** A circle that will hurt: `k` is how close the blow is, 0..1. */
function area(g: GroundShapes, x: number, y: number, r: number, c: Rgb, k: number): void {
  const late = k > 0.8;
  g.disc(x, y, r, c, 0.15);
  g.disc(x, y, r * k, c, 0.26);
  // A dark line outside the edge, so it reads on pale daytime ground as well as at night.
  g.ring(x, y, r, r + 0.05, SHADE, 0.35);
  g.ring(x, y, r - EDGE, r, late ? WHITE : c, late ? 0.95 : 0.85);
}

/** The same for a strip `len` long and `half` wide to each side, starting at (x, y) along (ux, uy). */
function strip(g: GroundShapes, x: number, y: number, ux: number, uy: number, len: number, half: number, c: Rgb, k: number): void {
  const late = k > 0.8;
  g.line(x, y, x + ux * len, y + uy * len, half * 2, c, 0.15);
  g.line(x, y, x + ux * len * k, y + uy * len * k, half * 2, c, 0.26);
  const px = -uy * half;
  const py = ux * half;
  const e = late ? WHITE : c;
  const a = late ? 0.95 : 0.85;
  g.line(x + px, y + py, x + ux * len + px, y + uy * len + py, EDGE, e, a);
  g.line(x - px, y - py, x + ux * len - px, y + uy * len - py, EDGE, e, a);
  g.line(x + ux * len + px, y + uy * len + py, x + ux * len - px, y + uy * len - py, EDGE, e, a);
}

export function drawTelegraph(g: GroundShapes, m: Monster, def: MonsterDef): void {
  const a = m.atk!;
  const k = Math.min(1, Math.max(0, 1 - m.t / (m.wt || 1)));
  const c = colorOf(a);
  const dx = m.ax - m.x;
  const dy = m.ay - m.y;
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l;
  const uy = dy / l;
  const aim = Math.atan2(uy, ux);
  const range = def.range;
  switch (a.type) {
    case 'swing':
    case 'slam':
      area(g, m.x, m.y, (a.radius ?? range) + 0.35, c, k);
      break;
    case 'pounce': {
      const go = Math.min(a.dist ?? 2, l);
      g.line(m.x, m.y, m.x + ux * go, m.y + uy * go, 0.12, c, 0.45);
      area(g, m.x + ux * go, m.y + uy * go, (a.radius ?? range + 0.45) + 0.2, c, k);
      break;
    }
    case 'charge':
      strip(g, m.x, m.y, ux, uy, a.len ?? 4, (a.width ?? 1) / 2, c, k);
      break;
    case 'bolt':
    case 'volley': {
      // Short pointers, not lines across the screen: the shot itself is what you watch.
      const n = a.type === 'volley' ? Math.max(2, a.count ?? 3) : 1;
      const spread = a.spread ?? 0.5;
      for (let i = 0; i < n; i++) {
        const ang = n === 1 ? aim : aim - spread / 2 + (spread * i) / (n - 1);
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);
        const tip = 0.9 + 1.5 * k;
        g.line(m.x + cs * 0.6, m.y + sn * 0.6, m.x + cs * tip, m.y + sn * tip, 0.1, c, 0.3 + 0.4 * k);
        g.triangle(m.x + cs * (tip + 0.3), m.y + sn * (tip + 0.3), m.x + cs * tip - sn * 0.16, m.y + sn * tip + cs * 0.16, m.x + cs * tip + sn * 0.16, m.y + sn * tip - cs * 0.16, c, 0.35 + 0.45 * k);
      }
      break;
    }
    case 'nova': {
      const r = a.radius ?? 5;
      g.disc(m.x, m.y, r * k, c, 0.14);
      g.ring(m.x, m.y, r - EDGE, r, c, 0.55);
      break;
    }
    case 'cone': {
      const reach = (a.radius ?? 4) + 0.35;
      const half = (a.arc ?? 1) / 2;
      g.ring(m.x, m.y, 0, reach, c, 0.1, aim - half, aim + half);
      g.ring(m.x, m.y, 0, reach * k, c, 0.2, aim - half, aim + half);
      g.ring(m.x, m.y, reach - EDGE, reach, k > 0.8 ? WHITE : c, 0.65, aim - half, aim + half);
      for (const side of [-half, half]) g.line(m.x, m.y, m.x + Math.cos(aim + side) * reach, m.y + Math.sin(aim + side) * reach, EDGE, c, 0.6);
      break;
    }
    case 'rain': {
      // Where the markers will fall; each then has its own area and fuse.
      const r = (a.scatter ?? 3) + (a.radius ?? 1.4) * 0.6;
      g.ring(m.ax, m.ay, r - EDGE, r, c, 0.2 + 0.3 * k);
      break;
    }
    case 'line':
      strip(g, m.x, m.y, ux, uy, (a.count ?? 5) * (a.dist ?? 1.6), (a.radius ?? 1) * 0.9, c, k);
      break;
    case 'summon': {
      const r = 1.2 + k * 1.2;
      g.disc(m.x, m.y, r, [160, 110, 255], 0.12);
      g.ring(m.x, m.y, r - EDGE, r, [190, 150, 255], 0.7);
      break;
    }
  }
}

export function drawHazards(g: GroundShapes, hazards: readonly Hazard[], time: number): void {
  for (const h of hazards) {
    const c = colorOf(h.atk);
    if (h.kind === 'blast') {
      area(g, h.x, h.y, h.r, c, Math.min(1, Math.max(0, 1 - h.t / (h.fuse || 1))));
    } else if (h.kind === 'ring') {
      const fade = 1 - Math.min(1, h.r / (h.max || 1)) * 0.5;
      g.ring(h.x, h.y, h.r - h.thick / 2, h.r + h.thick / 2, c, 0.3 * fade);
      g.ring(h.x, h.y, h.r - 0.08, h.r + 0.08, WHITE, 0.6 * fade);
    } else {
      // A pool: it breathes while it burns and fades out in its last second.
      const a = Math.min(1, h.t);
      g.disc(h.x, h.y, h.r, c, (0.22 + 0.05 * Math.sin(time * 3 + h.x)) * a);
      g.ring(h.x, h.y, h.r - 0.09, h.r, c, 0.7 * a);
    }
  }
}
