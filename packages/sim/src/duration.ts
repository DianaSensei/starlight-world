/**
 * Waits as a player reads them. Content and timers count in minutes (and the
 * test speeds divide them), so a raw value can be 0.060000000000000005: show
 * whole seconds, minutes or hours instead. Always rounds up, never below 1 second.
 */
const parts = (minutes: number): { h: number; m: number; s: number } => {
  // The small subtraction keeps float noise (3.0000000000001 seconds) from rounding up.
  const total = Math.max(1, Math.ceil(minutes * 60 - 1e-6));
  // From ten minutes up seconds are noise; from an hour up they are never shown.
  if (total >= 600) {
    const m = Math.ceil(total / 60);
    return { h: Math.floor(m / 60), m: m % 60, s: 0 };
  }
  return { h: 0, m: Math.floor(total / 60), s: total % 60 };
};

/** "3 giây", "2 phút 30 giây", "45 phút", "1 giờ 5 phút". */
export function fmtMinutes(minutes: number): string {
  const { h, m, s } = parts(minutes);
  return [h && `${h} giờ`, m && `${m} phút`, s && `${s} giây`].filter(Boolean).join(' ');
}

/** The same for a tight spot (a label in the world, a queue row): "3s", "2'30", "45'", "1h05". */
export function fmtMinutesShort(minutes: number): string {
  const { h, m, s } = parts(minutes);
  const two = (n: number) => String(n).padStart(2, '0');
  if (h) return `${h}h${two(m)}`;
  if (m) return s ? `${m}'${two(s)}` : `${m}'`;
  return `${s}s`;
}
