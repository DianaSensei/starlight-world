/** Lets pictures through while long work goes on: to be waited for after every piece of it. */
export type Pause = () => Promise<void> | undefined;

/** `ms`: how long the work may keep the page busy at a stretch. */
export function paused(ms = 4): Pause {
  let from = performance.now();
  return () => {
    if (performance.now() - from < ms) return undefined;
    // A timer and not a picture: those stand still while the page is out of sight.
    return new Promise((ok) => setTimeout(() => {
      from = performance.now();
      ok();
    }, 8));
  };
}
/** Does work that comes in pieces, a little at a time. */
export async function inPieces<T>(work: Generator<undefined, T>, pause: Pause): Promise<T> {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value as T;
    await pause();
  }
}
