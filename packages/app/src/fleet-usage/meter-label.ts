import type { FleetUsageRollup } from "./types";

/**
 * `muted` is true only when nothing reported. An all-zero fleet is a real 0%, so the
 * two must never collapse into the same rendering.
 */
export function formatMeterLabel(rollup: FleetUsageRollup): { text: string; muted: boolean } {
  const muted = rollup.avgPct === null;
  // "avg" is load-bearing: a bare percentage next to a "Fleet quota" label reads as
  // a fleet total, which no single number here ever is.
  const parts = [muted ? "—" : `avg ${Math.round(rollup.avgPct as number)}%`];
  if (rollup.atRiskCount > 0) parts.push(`${rollup.atRiskCount} at risk`);
  if (rollup.notReportingCount > 0) parts.push(`${rollup.notReportingCount} offline`);
  return { text: parts.join(" · "), muted };
}
