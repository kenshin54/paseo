import type {
  ProviderUsage,
  ProviderUsageTone,
  ProviderUsageWindow,
} from "@getpaseo/protocol/messages";

export const FIVE_HOUR_WINDOW_ID = "five_hour";
export const WEEKLY_WINDOW_ID = "weekly";

/**
 * `loading` is distinct from `offline` on purpose. Host connection status starts
 * as "connecting" and the usage query starts with no data, so on the first paint
 * after a refresh every host looks unreachable. Folding that into `offline` made
 * the meter announce "20 offline" for a perfectly healthy fleet — a real outage
 * and a cold cache must never render the same.
 */
export type FleetHostState =
  | "ok"
  | "partial"
  | "connecting"
  | "loading"
  | "offline"
  | "unsupported"
  | "error";

export interface FleetHostUsage {
  serverId: string;
  label: string;
  owner: string | null;
  state: FleetHostState;
  provider: ProviderUsage | null;
  fiveHour: ProviderUsageWindow | null;
  weekly: ProviderUsageWindow | null;
  runningSessions: number;
  totalSessions: number;
  errorMessage: string | null;
  fetchedAt: string | null;
}

export interface FleetUsageRollup {
  /** Mean 5-hour usage across reporting workers; null when none are reporting. */
  avgPct: number | null;
  worstPct: number | null;
  worstTone: ProviderUsageTone;
  worstHostLabel: string | null;
  worstResetsAt: string | null;
  atRiskCount: number;
  reportingCount: number;
  /** Genuinely silent: offline, unsupported or errored. Excludes `loading`. */
  notReportingCount: number;
  /** Connected and asked, awaiting the first response. */
  loadingCount: number;
  /** The app has not established a connection yet. Says nothing about health. */
  connectingCount: number;
  /** Unreachable. */
  offlineCount: number;
  /** Connected, but has not reported `providerUsageList` support. Not an outage. */
  unsupportedCount: number;
  /** Connected and asked, but the query failed. */
  errorCount: number;
  totalCount: number;
}
