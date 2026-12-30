import { ready, thin, thinGround, type Corners, type Triangles } from './thin';

/** What to make lighter: a model with its colours, or without any a square of the ground. */
export interface Ask {
  id: number;
  corners: Pick<Corners, 'pos' | 'nor'> & Partial<Corners>;
  idx: Triangles;
  off: number;
}
export interface Answer {
  id: number;
  idx: Triangles;
}
const page = self as unknown as { onmessage: (e: { data: Ask }) => void; postMessage(a: Answer, give: ArrayBufferLike[]): void };
page.onmessage = ({ data: { id, corners, idx, off } }) =>
  void ready.then(() => {
    const { pos, nor, col, surf } = corners;
    const l = col && surf ? thin({ pos, nor, col, surf }, idx, off) : thinGround(pos, nor, idx, off);
    const out = idx instanceof Uint16Array ? Uint16Array.from(l) : l;
    page.postMessage({ id, idx: out }, [out.buffer]);
  });
