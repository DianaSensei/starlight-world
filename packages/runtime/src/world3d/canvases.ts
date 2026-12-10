/**
 * Everything the 3D props paint on canvases: small repeating textures for planks, bricks and stone, and the leaf cards
 * of the hand-built trees. Pure canvas code, so it does not depend on the renderer.
 */
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function paint(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  return c;
}

let cache: Record<'planks' | 'bricks' | 'tiles' | 'stone' | 'bark', HTMLCanvasElement> | null = null;

/** The repeating prop textures (made on first use). */
export function propTextures(): NonNullable<typeof cache> {
  cache ??= {
    planks: paint(64, (g, s) => {
      g.fillStyle = '#c99358';
      g.fillRect(0, 0, s, s);
      for (let x = 0; x < 8; x++) {
        const v = rnd() * 28;
        g.fillStyle = `rgb(${190 + v},${134 + v * 0.7},${82 + v * 0.4})`;
        g.fillRect(x * 8 + 1, 0, 6, s);
        g.fillStyle = 'rgba(70,40,20,.4)';
        g.fillRect(x * 8 + 2 + rnd() * 3, rnd() * s, 1, 6 + rnd() * 10);
      }
    }),
    bricks: paint(64, (g, s) => {
      g.fillStyle = '#7a8496';
      g.fillRect(0, 0, s, s);
      for (let y = 0; y < 8; y++)
        for (let x = -1; x < 5; x++) {
          const v = rnd() * 36;
          g.fillStyle = `rgb(${150 + v},${160 + v},${178 + v * 0.8})`;
          g.fillRect(x * 16 + (y % 2) * 8 + 1, y * 8 + 1, 14, 6);
        }
    }),
    tiles: paint(64, (g, s) => {
      g.fillStyle = '#8a3a22';
      g.fillRect(0, 0, s, s);
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 5; x++) {
          const v = rnd() * 34;
          g.fillStyle = `rgb(${196 + v * 0.4},${98 + v * 0.5},${60 + v * 0.3})`;
          g.fillRect(x * 13 + (y % 2) * 6 + 1, y * 8 + 1, 11, 6);
        }
    }),
    stone: paint(64, (g, s) => {
      g.fillStyle = '#7a766c';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 14; i++) {
        const v = rnd() * 40;
        g.fillStyle = `rgb(${130 + v},${126 + v},${116 + v})`;
        g.beginPath();
        g.ellipse(rnd() * s, rnd() * s, 7, 5, rnd() * 3, 0, 7);
        g.fill();
      }
    }),
    bark: paint(32, (g, s) => {
      g.fillStyle = '#5a3a24';
      g.fillRect(0, 0, s, s);
      for (let x = 0; x < 8; x++) {
        g.fillStyle = `rgba(30,18,10,${0.2 + rnd() * 0.3})`;
        g.fillRect(x * 4, 0, 1, s);
      }
    }),
  };
  return cache;
}

/** Leaf cards: cut-out textures of leaves or needles, so crowns have ragged edges and gaps instead of smooth plastic lumps. */
export function leafCanvas(kind: 'broad' | 'pine', palette: string[], seedN: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  let sd = seedN * 977 + 13;
  const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  if (kind === 'broad') {
    for (let i = 0; i < 170; i++) {
      const cx = 64 + (r() - 0.5) * 100;
      const cy = 64 + (r() - 0.5) * 100;
      if ((cx - 64) ** 2 + (cy - 64) ** 2 > 56 * 56) continue;
      const light = 1 - (cy / 128) * 0.55 + (r() - 0.5) * 0.25;
      const col = palette[Math.floor(r() * palette.length)];
      g.save();
      g.translate(cx, cy);
      g.rotate(r() * 6.28);
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(0, 0, 6 + r() * 5, 3.5 + r() * 2.5, 0, 0, 7);
      g.fill();
      g.fillStyle = `rgba(${light > 0.8 ? '255,255,200' : '10,30,10'},${Math.abs(light - 0.8) * 0.8})`;
      g.fill();
      g.strokeStyle = 'rgba(15,40,15,0.55)';
      g.lineWidth = 1;
      g.stroke();
      g.restore();
    }
  } else {
    // a drooping fan of needles
    for (let tier = 0; tier < 3; tier++) {
      for (let i = 0; i < 90; i++) {
        const a = -Math.PI / 2 + (r() - 0.5) * (2.0 - tier * 0.25);
        const len = 30 + r() * 30 - tier * 6;
        const x0 = 64;
        const y0 = 22 + tier * 30;
        g.strokeStyle = palette[Math.floor(r() * palette.length)];
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo(x0 + Math.cos(a) * len * 0.6, y0 + Math.sin(a) * len * 0.3 + len * 0.3, x0 + Math.cos(a) * len, y0 + len * 0.55 + (r() - 0.5) * 6);
        g.stroke();
      }
    }
  }
  return c;
}

/** Handwriting on a notice: a heading and lines of ink on a see-through card, laid over a blank pinned paper. */
export function noticeCanvas(seedN: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 80;
  const g = c.getContext('2d')!;
  let sd = seedN * 977 + 13;
  const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#3a2a1c';
  g.fillRect(10, 8, 28 + r() * 16, 4); // the heading
  for (let y = 20; y < 72; y += 6) {
    g.fillRect(8, y, 30 + r() * 26, 2);
  }
  return c;
}
