import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { OFF, stepFor } from './steps';
import type { Corners, Triangles } from './thin';
import type { Answer, Ask } from './thin.worker';

/** What is made lighter: a model, or a square of the ground, which has no colours. */
export type Shape = Pick<Corners, 'pos' | 'nor'> & Partial<Corners> & { idx: Triangles };
/** A list that is hardly shorter than the whole one is not worth a place on the card. */
const WORTH = 0.9;
/** A step that has only just been reached is not taken yet, or it would come and go while the eye stands at its edge. */
const SURE = 0.12;

/** Makes lighter lists of triangles for what is far away, beside the pictures: none ever waits for them. */
export class Thinner {
  private readonly made = new WeakMap<Shape, (Triangles | null | undefined)[]>();
  private readonly waits = new Map<number, (l: Triangles) => void>();
  private asked = 0;
  constructor(private readonly work: Pick<Worker, 'postMessage' | 'onmessage'>) {
    work.onmessage = ({ data: { id, idx } }: MessageEvent<Answer>) => {
      this.waits.get(id)?.(idx);
      this.waits.delete(id);
    };
  }
  static start(): Thinner {
    return new Thinner(new Worker(new URL('./thin.worker.ts', import.meta.url), { type: 'module' }));
  }
  /** The triangles of `m` at a step of `OFF`: null where they are no fewer, and nothing as long as nobody knows. */
  get(m: Shape, step: number): Triangles | null | undefined {
    let l = this.made.get(m);
    if (!l) this.made.set(m, (l = []));
    if (!(step in l)) {
      l[step] = undefined;
      const { pos, nor, col, surf, idx } = m;
      const id = this.asked++;
      this.waits.set(id, (got) => void (l[step] = got.length < idx.length * WORTH ? got : null));
      this.work.postMessage({ id, corners: { pos, nor, col, surf }, idx, off: OFF[step] } satisfies Ask);
    }
    return l[step];
  }
}

/** The lists of triangles of a mesh, the whole one and lighter ones for eyes farther away. */
export class Levels {
  /** What is drawn now. */
  now: SubMesh[];
  private want = -1;
  private at = -1;
  private readonly own: SubMesh[][] = [];

  /** `whole`: the part of the mesh that shows `shape`, whose corners come first in it. */
  constructor(private readonly mesh: Mesh, private readonly shape: Shape, private readonly whole: SubMesh[]) {
    this.now = whole;
  }
  /** `dot`: how wide a dot of the picture is at the nearest of its copies, m. True when `now` is another one from here on. */
  fit(thinner: Thinner, dot: number): boolean {
    const x = stepFor(dot);
    let want = Math.max(-1, Math.floor(x));
    if (want > this.want) want = Math.max(this.want, Math.floor(x - SURE));
    this.want = want;
    if (want === this.at) return false;
    const l = want < 0 ? null : thinner.get(this.shape, want);
    if (l !== undefined && want >= 0 && !this.own[want]) {
      // What will do from near by will do from here: now and then it is the shorter one.
      const best = this.own.slice(0, want).reduce((a, b) => (b && b[0].indexCount < a[0].indexCount ? b : a), this.whole);
      this.own[want] = l && l.length < best[0].indexCount * WORTH ? this.add(l) : best;
    }
    // As long as it is not there, the one that comes nearest to it and is no lighter.
    let k = want;
    while (k >= 0 && !this.own[k]) k--;
    this.at = k;
    const was = this.now;
    this.now = k < 0 ? this.whole : this.own[k];
    return this.now !== was;
  }
  /** Puts a list behind those that are there. */
  private add(l: Triangles): SubMesh[] {
    const { mesh, whole } = this;
    const had = mesh.getIndices() as Triangles;
    const all = new (had.constructor as Uint32ArrayConstructor)(had.length + l.length);
    all.set(had);
    all.set(l, had.length);
    const [{ verticesStart, verticesCount }] = whole;
    mesh.setIndices(all, null, false, true);
    const part = new SubMesh(0, verticesStart, verticesCount, had.length, l.length, mesh, undefined, false, false);
    // A part of a mesh asks for bounds of its own, and the whole list is a part from now on.
    for (const m of [part, ...whole]) m.setBoundingInfo(mesh.getBoundingInfo());
    return [part];
  }
}
