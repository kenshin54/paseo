import { describe, expect, it } from "vitest";
import { formatMeterLabel } from "./meter-label";
import type { FleetUsageRollup } from "./types";

function rollup(over: Partial<FleetUsageRollup> = {}): FleetUsageRollup {
  return {
    avgPct: 42,
    worstPct: 42,
    worstTone: "ok",
    worstHostLabel: "paseo-worker-01",
    worstResetsAt: null,
    atRiskCount: 0,
    reportingCount: 20,
    notReportingCount: 0,
    totalCount: 20,
    ...over,
  };
}

describe("formatMeterLabel", () => {
  it("shows the worst percentage when the fleet is healthy", () => {
    expect(formatMeterLabel(rollup())).toEqual({ text: "avg 42%", muted: false });
  });

  it("rounds fractional percentages", () => {
    expect(formatMeterLabel(rollup({ avgPct: 88.7 })).text).toBe("avg 89%");
  });

  it("appends the at-risk count", () => {
    expect(formatMeterLabel(rollup({ avgPct: 100, atRiskCount: 2 })).text).toBe(
      "avg 100% · 2 at risk",
    );
  });

  it("appends the offline count", () => {
    expect(formatMeterLabel(rollup({ notReportingCount: 3, reportingCount: 17 })).text).toBe(
      "avg 42% · 3 offline",
    );
  });

  it("shows both counts when both apply", () => {
    expect(
      formatMeterLabel(
        rollup({ avgPct: 91, atRiskCount: 1, notReportingCount: 2, reportingCount: 18 }),
      ).text,
    ).toBe("avg 91% · 1 at risk · 2 offline");
  });

  it("is muted with an em dash when nothing reports", () => {
    expect(
      formatMeterLabel(rollup({ avgPct: null, reportingCount: 0, notReportingCount: 20 })),
    ).toEqual({ text: "— · 20 offline", muted: true });
  });

  it("shows a real zero rather than the muted state", () => {
    expect(formatMeterLabel(rollup({ avgPct: 0 }))).toEqual({ text: "avg 0%", muted: false });
  });
});
