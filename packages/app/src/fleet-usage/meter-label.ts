import type { FleetUsageRollup } from "./types";

/**
 * `muted` is true only when nothing reported. An all-zero fleet is a real 0%, so the
 * two must never collapse into the same rendering.
 */
export function formatMeterLabel(rollup: FleetUsageRollup): { text: string; muted: boolean } {
  const muted = rollup.worstPct === null;
  const parts = [muted ? "—" : `${Math.round(rollup.worstPct as number)}%`];
  if (rollup.atRiskCount > 0) parts.push(`${rollup.atRiskCount} at risk`);
  if (rollup.notReportingCount > 0) parts.push(`${rollup.notReportingCount} offline`);
  return { text: parts.join(" · "), muted };
}
