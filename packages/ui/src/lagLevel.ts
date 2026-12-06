/** The ping to show in the "slow network" badge, or null while it is fine (under 350 ms, or not measured yet). */
export function lagLevel(pingMs: number | null): number | null {
  return pingMs !== null && pingMs >= 350 ? Math.round(pingMs / 50) * 50 : null;
}
