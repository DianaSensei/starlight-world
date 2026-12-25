import { el } from './dom';

// Pictures that the camera of a phone reads as an address: QR codes in byte mode at level M, which still reads with a tenth of it
// hidden. Made here, so that nobody else gets to know where a town is.

/** Correction bytes in each block, and blocks, for versions 1 to 10. */
const FIX = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

/** Where the small squares sit along a side. */
function marksOf(v: number): number[] {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2;
  const step = Math.floor((v * 4 + n * 2 + 1) / (n * 2 - 2)) * 2;
  return [6, ...Array.from({ length: n - 1 }, (_, i) => v * 4 + 10 - (n - 2 - i) * step)];
}
/** All bytes that fit into a version, data and correction. */
function roomOf(v: number): number {
  const n = marksOf(v).length;
  return Math.floor(((16 * v + 128) * v + 64 - (n ? (25 * n - 10) * n - 55 : 0) - (v >= 7 ? 36 : 0)) / 8);
}

/** Products in the field of 256 numbers that the correction works in. */
function times(a: number, b: number): number {
  let out = 0;
  for (let i = 7; i >= 0; i--) out = (out << 1) ^ ((out >>> 7) * 0x11d) ^ (((b >>> i) & 1) * a);
  return out;
}
function correction(data: readonly number[], n: number): number[] {
  const by = Array.from({ length: n }, (_, i) => Number(i === n - 1));
  let root = 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) by[j] = times(by[j], root) ^ (by[j + 1] ?? 0);
    root = times(root, 2);
  }
  const rest = new Array<number>(n).fill(0);
  for (const b of data) {
    const f = b ^ rest.shift()!;
    rest.push(0);
    by.forEach((k, i) => (rest[i] ^= times(k, f)));
  }
  return rest;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** How hard a picture is to read: long runs, squares, what looks like a corner, and too much of one shade. */
function trouble(m: readonly boolean[][]): number {
  const n = m.length;
  let bad = 0;
  let dark = 0;
  for (const at of [(i: number, j: number) => m[i][j], (i: number, j: number) => m[j][i]]) for (let i = 0; i < n; i++) {
    let row = '';
    for (let j = 0; j < n; j++) row += at(i, j) ? '1' : '0';
    for (const [run] of row.matchAll(/0{5,}|1{5,}/g)) bad += run.length - 2;
    // The empty rim counts as light.
    for (const _ of `0000${row}0000`.matchAll(/(?=10111010000|00001011101)/g)) bad += 40;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    dark += Number(m[y][x]);
    if (y && x && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) bad += 3;
  }
  return bad + Math.floor(Math.abs((dark / n / n) * 20 - 10)) * 10;
}

/** Rows of dark and light, without the rim. Null when that is too long to read from a screen. */
export function qrOf(words: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(words)];
  let v = 1;
  const holds = (): number => roomOf(v) - FIX[v - 1] * BLOCKS[v - 1];
  while (v <= 10 && bytes.length + (v < 10 ? 2 : 3) > holds()) v++;
  if (v > 10) return null;

  // Mode, length and text, closed by zeros and filled up with two bytes in turn.
  const bits: number[] = [];
  const put = (value: number, n: number): void => {
    for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(4, 4);
  put(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  put(0, 4);
  const data = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((s, b) => s * 2 + b, 0));
  for (let fill = 0xec; data.length < holds(); fill ^= 0xec ^ 0x11) data.push(fill);

  // The blocks take turns, so that a scratch hurts each of them a little.
  const k = BLOCKS[v - 1];
  const short = Math.floor(data.length / k);
  const long = data.length % k;
  let from = 0;
  const blocks = Array.from({ length: k }, (_, i) => data.slice(from, (from += short + Number(i >= k - long))));
  const fixes = blocks.map((b) => correction(b, FIX[v - 1]));
  const all: number[] = [];
  for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.length) all.push(b[i]);
  for (let i = 0; i < FIX[v - 1]; i++) for (const f of fixes) all.push(f[i]);

  // What every code has: corners, small squares and dotted lines. Undefined is free for the text.
  const n = v * 4 + 17;
  const base: (boolean | undefined)[][] = Array.from({ length: n }, () => new Array<boolean | undefined>(n).fill(undefined));
  const square = (cx: number, cy: number, r: number, light: number): void => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const far = Math.max(Math.abs(x), Math.abs(y));
      if (base[cy + y] && cx + x >= 0 && cx + x < n) base[cy + y][cx + x] = far !== light && far !== 4;
    }
  };
  for (let i = 0; i < n; i++) base[6][i] = base[i][6] = i % 2 === 0;
  for (const [x, y] of [[3, 3], [n - 4, 3], [3, n - 4]]) square(x, y, 4, 2);
  const marks = marksOf(v);
  const last = marks.length - 1;
  marks.forEach((x, i) => marks.forEach((y, j) => {
    if (!(i === 0 && (j === 0 || j === last)) && !(i === last && j === 0)) square(x, y, 2, 1);
  }));
  if (v >= 7) {
    let rest = v;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const tell = (v << 12) | rest;
    for (let i = 0; i < 18; i++) {
      const [a, b] = [n - 11 + (i % 3), Math.floor(i / 3)];
      base[a][b] = base[b][a] = ((tell >>> i) & 1) === 1;
    }
  }
  /** Which mask it wears, written twice beside the corners. */
  const label = (m: (boolean | undefined)[][], mask: number): void => {
    let rest = mask;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const tell = ((mask << 10) | rest) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const on = ((tell >>> i) & 1) === 1;
      if (i < 8) m[8][n - 1 - i] = on;
      else m[n - 15 + i][8] = on;
      if (i < 6) m[i][8] = on;
      else if (i < 8) m[i + 1][8] = on;
      else m[8][i < 9 ? 7 : 14 - i] = on;
    }
    m[n - 8][8] = true;
  };
  label(base, 0);

  // Up and down in strips two wide, from the right, round the dotted line.
  const free: [x: number, y: number][] = [];
  for (let right = n - 1, up = true; right >= 1; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) for (const x of [right, right - 1]) {
      const y = up ? n - 1 - i : i;
      if (base[y][x] === undefined) free.push([x, y]);
    }
  }
  let best: boolean[][] = [];
  let least = Infinity;
  MASKS.forEach((mask, k) => {
    const m = base.map((row) => row.map(Boolean));
    free.forEach(([x, y], i) => (m[y][x] = (((all[i >>> 3] ?? 0) >>> (7 - (i & 7))) & 1) === 1 !== mask(x, y)));
    label(m, k);
    const bad = trouble(m);
    if (bad < least) [best, least] = [m, bad];
  });
  return best;
}

/** The light rim that a camera needs, in squares. */
const RIM = 4;
/** The same as a picture; its size is up to the page. */
export function qrPicture(words: string, name: string): HTMLElement | null {
  const code = qrOf(words);
  if (!code) return null;
  const n = code.length + RIM * 2;
  const c = el<'canvas'>('canvas.qr', { width: n, height: n, role: 'img', 'aria-label': name });
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, n, n);
  g.fillStyle = '#000';
  code.forEach((row, y) => row.forEach((on, x) => on && g.fillRect(x + RIM, y + RIM, 1, 1)));
  return c;
}
