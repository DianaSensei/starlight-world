/** Writes down what may go wrong again and again: the first time at once, then at most every ten seconds and with how often it was. */
export function faultLog(what: string): (e: unknown) => void {
  let n = 0;
  let told = -Infinity;
  return (e) => {
    n++;
    const now = performance.now();
    if (now - told < 10_000) return;
    console.error(n > 1 ? `${what} (${n} times), the last one:` : `${what}:`, e);
    n = 0;
    told = now;
  };
}
