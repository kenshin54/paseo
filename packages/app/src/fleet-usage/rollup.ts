import type {
  ProviderUsage,
  ProviderUsageTone,
  ProviderUsageWindow,
} from "@getpaseo/protocol/messages";
import type { FleetHostUsage, FleetUsageRollup } from "./types";

export const AT_RISK_PCT = 80;

const PREFERRED_PROVIDER_ID = "claude";

/**
 * A live worker returns every known provider, most with status "unavailable" and no
 * windows. Only "available" providers carry quota, so everything else is dropped.
 */
export function selectAvailableProvider(providers: ProviderUsage[]): ProviderUsage | null {
  const available = providers.filter((entry) => entry.status === "available");
  if (available.length === 0) return null;
  return available.find((entry) => entry.providerId === PREFERRED_PROVIDER_ID) ?? available[0];
}

/** Select strictly by id: workers also return weekly_model_* windows in arbitrary order. */
export function selectWindow(
  provider: ProviderUsage | null,
  id: string,
): ProviderUsageWindow | null {
  return provider?.windows.find((entry) => entry.id === id) ?? null;
}

export function isAtRisk(window: ProviderUsageWindow | null): boolean {
  if (!window) return false;
  if (window.tone === "danger" || window.tone === "warning") return true;
  if (window.tone) return false;
  return typeof window.usedPct === "number" && window.usedPct >= AT_RISK_PCT;
}

/**
 * A host counts as reporting only when it actually produced a five-hour percentage.
 * Anything else is "not reporting" so a silent fleet can never render as healthy.
 */
function isReporting(host: FleetHostUsage): boolean {
  if (host.state !== "ok" && host.state !== "partial") return false;
  return typeof host.fiveHour?.usedPct === "number";
}

export function rollupFleetUsage(hosts: FleetHostUsage[]): FleetUsageRollup {
  const reporting = hosts.filter(isReporting);
  const loading = hosts.filter((host) => host.state === "loading");
  const connecting = hosts.filter((host) => host.state === "connecting");

  let worst: FleetHostUsage | null = null;
  for (const host of reporting) {
    const pct = host.fiveHour?.usedPct ?? 0;
    if (!worst || pct > (worst.fiveHour?.usedPct ?? 0)) worst = host;
  }

  const worstTone: ProviderUsageTone = worst?.fiveHour?.tone ?? "default";

  // Averaged over reporting workers only. Counting an offline worker as 0% would
  // drag the average down and make a half-dark fleet look calm.
  const avgPct =
    reporting.length === 0
      ? null
      : reporting.reduce((sum, host) => sum + (host.fiveHour?.usedPct ?? 0), 0) / reporting.length;

  return {
    avgPct,
    worstPct: worst?.fiveHour?.usedPct ?? null,
    worstTone,
    worstHostLabel: worst?.label ?? null,
    worstResetsAt: worst?.fiveHour?.resetsAt ?? null,
    atRiskCount: reporting.filter((host) => isAtRisk(host.fiveHour)).length,
    reportingCount: reporting.length,
    // Loading is carved out of "not reporting": a host we have not heard from
    // YET is not a host that has gone quiet, and conflating them turned every
    // page load into a fleet-wide outage report.
    notReportingCount: hosts.length - reporting.length - loading.length - connecting.length,
    loadingCount: loading.length,
    connectingCount: connecting.length,
    // Counted separately because the meter used to call all of these "offline",
    // which is how "20 offline" was read as an outage for hours when the hosts
    // may simply not have reported their capabilities yet. A connected host whose
    // serverInfo.features has not synced is `unsupported`, not down.
    offlineCount: hosts.filter((host) => host.state === "offline").length,
    unsupportedCount: hosts.filter((host) => host.state === "unsupported").length,
    errorCount: hosts.filter((host) => host.state === "error").length,
    totalCount: hosts.length,
  };
}
