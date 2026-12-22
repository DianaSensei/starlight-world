import { PAINTS, type Blueprint, type PartKind } from '@starlight/sim';

const TONES: Partial<Record<PartKind, string>> = {
  foundation: '#8d8a99', bamboo: '#d9c06a', wood: '#c58a55', iron: '#8d95ad', brick: '#b5594a', glass: '#9fdcf0', wedge: '#c58a55', ice: '#c9ecff', table: '#b97a48', furnace: '#7d7687', solar: '#2c4fa0', gyro: '#5bbf8f',
};
const shade = (hex: string, k: number): string => `rgb(${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).join(' ')})`;

/** Small block drawing of a plan, seen from a corner. */
export function thumb(b: Blueprint, w = 128, h = 96): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const r = Math.min(2, window.devicePixelRatio || 1);
  c.width = w * r;
  c.height = h * r;
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  const g = c.getContext('2d')!;
  const px = (x: number, y: number, z: number): [number, number] => [(x - z) * 0.866, (x + z) * 0.5 - y];
  const ps = b.parts.map((p) => ({ p, s: px(p.x, p.y, p.z) }));
  const x0 = Math.min(...ps.map((q) => q.s[0])) - 0.95;
  const x1 = Math.max(...ps.map((q) => q.s[0])) + 0.95;
  const y0 = Math.min(...ps.map((q) => q.s[1])) - 1.1;
  const y1 = Math.max(...ps.map((q) => q.s[1])) + 1.1;
  const k = Math.min((w * r) / (x1 - x0), (h * r) / (y1 - y0), 26 * r);
  g.translate((w * r) / 2 - ((x0 + x1) / 2) * k, (h * r) / 2 - ((y0 + y1) / 2) * k);
  ps.sort((a, d) => a.p.x + a.p.y + a.p.z - (d.p.x + d.p.y + d.p.z));
  for (const { p, s } of ps) {
    const col = TONES[p.kind] ?? PAINTS[p.paint] ?? '#ffffff';
    const [x, y] = [s[0] * k, s[1] * k];
    const u = k * 0.866;
    const v = k * 0.5;
    const face = (pts: [number, number][], tone: number): void => {
      g.fillStyle = shade(col, tone);
      g.beginPath();
      pts.forEach(([a, d], i) => (i ? g.lineTo(x + a, y + d) : g.moveTo(x + a, y + d)));
      g.closePath();
      g.fill();
    };
    if (p.kind === 'wheel' || p.kind === 'motor') {
      g.fillStyle = '#2d2a3d';
      g.beginPath();
      g.ellipse(x, y, k * 0.52, k * 0.74, 0, 0, 7);
      g.fill();
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x, y, k * 0.22, k * 0.32, 0, 0, 7);
      g.fill();
      continue;
    }
    face([[0, -k], [u, -v], [0, 0], [-u, -v]], 1.12);
    face([[-u, -v], [0, 0], [0, k], [-u, v]], 0.88);
    face([[u, -v], [0, 0], [0, k], [u, v]], 0.7);
  }
  return c;
}
