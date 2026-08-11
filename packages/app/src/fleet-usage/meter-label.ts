import type { FleetUsageRollup } from "./types";

/**
 * `muted` is true only when nothing reported. An all-zero fleet is a real 0%, so the
 * two must never collapse into the same rendering.
 */
export function formatMeterLabel(rollup: FleetUsageRollup): {
  text: string;
  muted: boolean;
} {
  const muted = rollup.avgPct === null;

  // Nothing has answered yet and hosts are still connecting: say so. Rendering
  // "20 offline" here described a healthy fleet as a total outage every time the
  // page was refreshed.
  if (
    muted &&
    rollup.reportingCount === 0 &&
    rollup.loadingCount + rollup.connectingCount > 0 &&
    rollup.offlineCount + rollup.unsupportedCount + rollup.errorCount === 0
  ) {
    return { text: "loading…", muted: true };
  }

  // "avg" is load-bearing: a bare percentage next to a "Fleet quota" label reads as
  // a fleet total, which no single number here ever is.
  const parts = [muted ? "—" : `avg ${Math.round(rollup.avgPct as number)}%`];
  if (rollup.atRiskCount > 0) parts.push(`${rollup.atRiskCount} at risk`);

  // Name the state instead of calling everything "offline". That single word
  // covered unreachable, connected-but-capabilities-unknown, and query-failed
  // alike, so "20 offline" was read as an outage when the fleet may have been
  // perfectly healthy and merely un-introspected — and it sent two rounds of
  // fixes at the wrong layer. Whatever is wrong should now be legible from the
  // meter itself.
  if (rollup.offlineCount > 0) parts.push(`${rollup.offlineCount} offline`);
  if (rollup.unsupportedCount > 0) parts.push(`${rollup.unsupportedCount} unsupported`);
  if (rollup.errorCount > 0) parts.push(`${rollup.errorCount} error`);
  // Only once some hosts have answered — otherwise the branch above owns it.
  if (rollup.connectingCount > 0) parts.push(`${rollup.connectingCount} connecting`);
  if (rollup.loadingCount > 0) parts.push(`${rollup.loadingCount} loading`);
  return { text: parts.join(" · "), muted };
}
