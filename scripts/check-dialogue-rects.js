// Paste in the browser console while a story scene is open: steps through the whole conversation
// (key 1 when there are answers, Space otherwise) and prints every distinct rect of the dialogue row.
// A steady layout prints exactly one line per element.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const seen = {};
  for (let i = 0; i < 40; i++) {
    const sheet = document.querySelector('[data-testid=ss-sheet]');
    if (!sheet) break;
    for (const t of ['ss-row', 'ss-portrait', 'ss-sheet']) {
      const e = document.querySelector(`[data-testid=${t}]`);
      if (!e) continue;
      const r = e.getBoundingClientRect();
      (seen[t] ||= new Set()).add([r.x, r.y, r.width, r.height].map(Math.round).join(','));
    }
    const ch = document.querySelector('[data-testid=ss-choices]');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ch && ch.children.length ? '1' : ' ' }));
    await sleep(1400);
  }
  for (const [t, s] of Object.entries(seen)) console.log(t, [...s].length === 1 ? 'STEADY' : 'MOVES', [...s]);
})();
