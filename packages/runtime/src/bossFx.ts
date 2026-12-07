/**
 * What the boss attacks look like: one palette per element (fire, frost, rock, poison, void) and the drawing of the
 * ground they leave behind (bursting markers, spreading rings, lingering pools). The rules live in sim/world/monsters.ts;
 * this only draws them and picks colours for the effects the game raises on its events.
 */
import type { AttackElement, MonsterAttackDef } from '@starlight/content/content';
import type { Hazard } from '@starlight/sim/world/monsters';
import { TILE_H, TILE_W, getZoom, tileToScreen } from '@starlight/sim/world/iso';

export interface ElementLook {
  /** "r,g,b" for translucent fills. */
  rgb: string;
  /** Strong colour for particles and rings. */
  hex: string;
  /** Pale colour for the hot centre of a flash. */
  glow: string;
  /** What it leaves floating over the player. */
  burn: string;
}

export const ELEMENT: Record<AttackElement, ElementLook> = {
  fire: { rgb: '255,110,40', hex: '#ff7a2a', glow: '#ffd18a', burn: 'Cháy!' },
  frost: { rgb: '120,200,255', hex: '#7fd0ff', glow: '#e6f7ff', burn: 'Lạnh!' },
  rock: { rgb: '190,150,100', hex: '#c9a070', glow: '#f0dcb8', burn: '' },
  poison: { rgb: '130,220,70', hex: '#8fe04a', glow: '#e4ffb0', burn: 'Nhiễm độc!' },
  void: { rgb: '170,130,255', hex: '#b48cff', glow: '#efe6ff', burn: '' },
};

/** The element of an attack, or undefined when it has none (the old plain look stays). */
export const elementOf = (a: MonsterAttackDef | null | undefined): ElementLook | undefined => (a?.fx ? ELEMENT[a.fx] : undefined);

/** Screen radii (x, y) of a circle `r` tiles wide on the ground. */
const radii = (r: number, S: number): [number, number] => [r * (TILE_W / 2) * 1.414 * S * getZoom(), r * (TILE_H / 2) * 1.414 * S * getZoom()];

/** A small deterministic number 0..1 from two integers, so the little decorations of a pool do not flicker between frames. */
const noise = (a: number, b: number): number => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Draws every hazard on the ground. `X`/`Y` map world screen coordinates to the canvas, as in the renderer. */
export function drawHazards(ctx: CanvasRenderingContext2D, hazards: readonly Hazard[], X: (n: number) => number, Y: (n: number) => number, S: number, time: number): void {
  hazards.forEach((h, hi) => {
    const look = elementOf(h.atk) ?? ELEMENT.void;
    const p = tileToScreen(h.x, h.y);
    const cx = X(p.x);
    const cy = Y(p.y);
    if (h.kind === 'blast') {
      const k = Math.min(1, Math.max(0, 1 - h.t / (h.fuse || 1)));
      const [rx, ry] = radii(h.r, S);
      // The marker flashes faster as it nears the burst: the last beat is the cue to be out of it.
      const flash = k > 0.7 && Math.floor(time * 14) % 2 === 0 ? 0.18 : 0;
      ctx.lineWidth = 1.6 * S;
      ctx.fillStyle = `rgba(${look.rgb},${0.06 + 0.14 * k + flash})`;
      ctx.strokeStyle = `rgba(${look.rgb},${0.55 + 0.4 * k})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = `rgba(${look.rgb},${0.18 + 0.3 * k})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * k, ry * k, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (h.kind === 'ring') {
      const fade = 1 - Math.min(1, h.r / (h.max || 1)) * 0.55;
      const [rx, ry] = radii(h.r, S);
      const w = h.thick * (TILE_W / 2) * 1.2 * S * getZoom();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = w;
      ctx.strokeStyle = `rgba(${look.rgb},${0.28 * fade})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = Math.max(2 * S, w * 0.35);
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * fade})`;
      ctx.stroke();
      ctx.restore();
      return;
    }
    // A pool: ground that keeps hurting. It fades out in its last second, and each element has its own small life in it.
    const a = Math.min(1, h.t / 1);
    const [rx, ry] = radii(h.r, S);
    ctx.fillStyle = `rgba(${look.rgb},${0.2 * a})`;
    ctx.strokeStyle = `rgba(${look.rgb},${0.75 * a})`;
    ctx.lineWidth = 1.4 * S;
    ctx.setLineDash([5 * S, 4 * S]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const ang = noise(hi, i) * Math.PI * 2;
      const rad = Math.sqrt(noise(i, hi + 3)) * 0.85;
      const bx = cx + Math.cos(ang) * rx * rad;
      const by = cy + Math.sin(ang) * ry * rad;
      const ph = (time * (0.6 + noise(hi, i + 9)) + noise(i, hi)) % 1;
      ctx.fillStyle = `rgba(${look.rgb},${0.55 * a * (1 - ph)})`;
      ctx.beginPath();
      if (h.atk.fx === 'frost') {
        // frozen shards
        ctx.moveTo(bx, by - 5 * S);
        ctx.lineTo(bx + 2 * S, by);
        ctx.lineTo(bx - 2 * S, by);
        ctx.closePath();
      } else if (h.atk.fx === 'rock') {
        ctx.rect(bx - 2 * S, by - 1.5 * S, 4 * S, 3 * S);
      } else {
        // bubbles (poison) and embers (fire) rise and fade
        ctx.arc(bx, by - ph * 10 * S, (1.4 + noise(i, hi) * 1.6) * S, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  });
}
