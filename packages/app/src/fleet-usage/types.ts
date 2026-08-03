import type {
  ProviderUsage,
  ProviderUsageTone,
  ProviderUsageWindow,
} from "@getpaseo/protocol/messages";

export const FIVE_HOUR_WINDOW_ID = "five_hour";
export const WEEKLY_WINDOW_ID = "weekly";

export type FleetHostState = "ok" | "partial" | "offline" | "unsupported" | "error";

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
  notReportingCount: number;
  totalCount: number;
}
