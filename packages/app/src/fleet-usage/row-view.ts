import type { AgentUsage } from "@getpaseo/protocol/agent-types";
import type { FleetHostUsage } from "./types";

export interface FleetRowView {
  label: string;
  owner: string;
  fiveHour: string;
  weekly: string;
  sessions: string;
  state: string;
}

function pct(value: number | null | undefined): string {
  return typeof value === "number" ? `${Math.round(value)}%` : "—";
}

export function buildRowView(host: FleetHostUsage): FleetRowView {
  return {
    label: host.label,
    owner: host.owner && host.owner.trim() ? host.owner : "—",
    fiveHour: pct(host.fiveHour?.usedPct),
    weekly: pct(host.weekly?.usedPct),
    sessions: `${host.runningSessions}/${host.totalSessions}`,
    state: host.state,
  };
}

/** Worst five-hour usage first; hosts with nothing to report sink to the bottom. */
export function sortFleetHosts(hosts: FleetHostUsage[]): FleetHostUsage[] {
  return [...hosts].sort((a, b) => {
    const aPct = typeof a.fiveHour?.usedPct === "number" ? a.fiveHour.usedPct : null;
    const bPct = typeof b.fiveHour?.usedPct === "number" ? b.fiveHour.usedPct : null;
    if (aPct === null && bPct === null) return a.label.localeCompare(b.label);
    if (aPct === null) return 1;
    if (bPct === null) return -1;
    if (aPct !== bPct) return bPct - aPct;
    return a.label.localeCompare(b.label);
  });
}

/**
 * The protocol carries no total-token field, so the last turn's total is the sum of the
 * three token counters. Returns an em dash when the turn reported nothing at all, which
 * is different from a turn that genuinely used zero.
 */
export function formatLastTurn(usage: AgentUsage | undefined): string {
  if (!usage) return "—";
  const counters = [usage.inputTokens, usage.cachedInputTokens, usage.outputTokens];
  const present = counters.filter((value): value is number => typeof value === "number");
  const parts: string[] = [];
  if (present.length > 0) {
    parts.push(`${present.reduce((sum, value) => sum + value, 0)} tok`);
  }
  if (typeof usage.totalCostUsd === "number") {
    parts.push(`$${usage.totalCostUsd.toFixed(4)}`);
  }
  return parts.length > 0 ? parts.join("  ") : "—";
}
