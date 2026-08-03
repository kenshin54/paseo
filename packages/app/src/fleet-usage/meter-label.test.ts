import { describe, expect, it } from "vitest";
import { formatMeterLabel } from "./meter-label";
import type { FleetUsageRollup } from "./types";

function rollup(over: Partial<FleetUsageRollup> = {}): FleetUsageRollup {
  return {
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
    expect(formatMeterLabel(rollup())).toEqual({ text: "42%", muted: false });
  });

  it("rounds fractional percentages", () => {
    expect(formatMeterLabel(rollup({ worstPct: 88.7 })).text).toBe("89%");
  });

  it("appends the at-risk count", () => {
    expect(formatMeterLabel(rollup({ worstPct: 100, atRiskCount: 2 })).text).toBe(
      "100% · 2 at risk",
    );
  });

  it("appends the offline count", () => {
    expect(formatMeterLabel(rollup({ notReportingCount: 3, reportingCount: 17 })).text).toBe(
      "42% · 3 offline",
    );
  });

  it("shows both counts when both apply", () => {
    expect(
      formatMeterLabel(
        rollup({ worstPct: 91, atRiskCount: 1, notReportingCount: 2, reportingCount: 18 }),
      ).text,
    ).toBe("91% · 1 at risk · 2 offline");
  });

  it("is muted with an em dash when nothing reports", () => {
    expect(
      formatMeterLabel(rollup({ worstPct: null, reportingCount: 0, notReportingCount: 20 })),
    ).toEqual({ text: "— · 20 offline", muted: true });
  });

  it("shows a real zero rather than the muted state", () => {
    expect(formatMeterLabel(rollup({ worstPct: 0 }))).toEqual({ text: "0%", muted: false });
  });
});
