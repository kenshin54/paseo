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
    loadingCount: 0,
    connectingCount: 0,
    offlineCount: 0,
    unsupportedCount: 0,
    errorCount: 0,
    totalCount: 20,
    ...over,
  };
}

describe("formatMeterLabel", () => {
  it("shows the worst percentage when the fleet is healthy", () => {
    expect(formatMeterLabel(rollup())).toEqual({
      text: "avg 42%",
      muted: false,
    });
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
    expect(
      formatMeterLabel(rollup({ notReportingCount: 3, offlineCount: 3, reportingCount: 17 })).text,
    ).toBe("avg 42% · 3 offline");
  });

  it("shows both counts when both apply", () => {
    expect(
      formatMeterLabel(
        rollup({
          avgPct: 91,
          atRiskCount: 1,
          notReportingCount: 2,
          offlineCount: 2,
          reportingCount: 18,
        }),
      ).text,
    ).toBe("avg 91% · 1 at risk · 2 offline");
  });

  it("is muted with an em dash when nothing reports", () => {
    expect(
      formatMeterLabel(
        rollup({ avgPct: null, reportingCount: 0, notReportingCount: 20, offlineCount: 20 }),
      ),
    ).toEqual({ text: "— · 20 offline", muted: true });
  });

  it("shows a real zero rather than the muted state", () => {
    expect(formatMeterLabel(rollup({ avgPct: 0 }))).toEqual({
      text: "avg 0%",
      muted: false,
    });
  });
});

/**
 * Regression: on the first paint after a refresh every host is still
 * "connecting" and no query has resolved, and the meter announced "20 offline"
 * for a completely healthy fleet. A cold cache is not an outage.
 */
describe("formatMeterLabel while the fleet is still loading", () => {
  it("says loading instead of reporting the whole fleet offline", () => {
    const label = formatMeterLabel(
      rollup({
        avgPct: null,
        reportingCount: 0,
        notReportingCount: 0,
        loadingCount: 20,
      }),
    );
    expect(label).toEqual({ text: "loading…", muted: true });
    expect(label.text).not.toContain("offline");
  });

  it("reports genuinely offline hosts once some have answered", () => {
    expect(
      formatMeterLabel(
        rollup({
          avgPct: 12,
          reportingCount: 17,
          notReportingCount: 3,
          offlineCount: 3,
          loadingCount: 0,
        }),
      ).text,
    ).toBe("avg 12% · 3 offline");
  });

  it("distinguishes still-loading hosts from offline ones mid-load", () => {
    expect(
      formatMeterLabel(
        rollup({
          avgPct: 12,
          reportingCount: 15,
          notReportingCount: 2,
          offlineCount: 2,
          loadingCount: 3,
        }),
      ).text,
    ).toBe("avg 12% · 2 offline · 3 loading");
  });

  it("keeps reporting a real outage when nothing is loading", () => {
    expect(
      formatMeterLabel(
        rollup({
          avgPct: null,
          reportingCount: 0,
          notReportingCount: 20,
          offlineCount: 20,
          loadingCount: 0,
        }),
      ).text,
    ).toBe("— · 20 offline");
  });
});

/**
 * "offline" used to cover unreachable, connected-but-capabilities-unknown, and
 * query-failed alike. A healthy fleet that had not reported providerUsageList
 * support therefore read as a 20-host outage, and two rounds of fixes went at
 * the wrong layer because the label gave no way to tell them apart.
 */
describe("formatMeterLabel names the actual state", () => {
  it("distinguishes unsupported from offline", () => {
    expect(
      formatMeterLabel(
        rollup({
          avgPct: null,
          reportingCount: 0,
          notReportingCount: 20,
          offlineCount: 3,
          unsupportedCount: 17,
        }),
      ).text,
    ).toBe("— · 3 offline · 17 unsupported");
  });

  it("surfaces query errors rather than hiding them in offline", () => {
    expect(
      formatMeterLabel(
        rollup({ avgPct: 40, reportingCount: 18, notReportingCount: 2, errorCount: 2 }),
      ).text,
    ).toBe("avg 40% · 2 error");
  });

  it("still reports a real outage plainly", () => {
    expect(
      formatMeterLabel(
        rollup({ avgPct: null, reportingCount: 0, notReportingCount: 20, offlineCount: 20 }),
      ).text,
    ).toBe("— · 20 offline");
  });
});

/**
 * A host that has not connected yet is not a host that is down. Reporting both
 * with the word "offline" — first directly, then via a grace timer that decayed
 * "loading" into "offline" — made a slow connect and a real outage print
 * identically, in the very readout being used to tell them apart.
 */
describe("formatMeterLabel separates connecting from offline", () => {
  it("says connecting, not offline, while the app is still dialling", () => {
    const label = formatMeterLabel(
      rollup({ avgPct: null, reportingCount: 0, notReportingCount: 0, connectingCount: 20 }),
    );
    expect(label.text).toBe("loading…");
    expect(label.text).not.toContain("offline");
  });

  it("reports connecting alongside hosts that are genuinely down", () => {
    expect(
      formatMeterLabel(
        rollup({
          avgPct: null,
          reportingCount: 0,
          notReportingCount: 3,
          offlineCount: 3,
          connectingCount: 17,
        }),
      ).text,
    ).toBe("— · 3 offline · 17 connecting");
  });

  it("does not claim to be loading when hosts have already failed", () => {
    expect(
      formatMeterLabel(
        rollup({ avgPct: null, reportingCount: 0, notReportingCount: 20, offlineCount: 20 }),
      ).text,
    ).toBe("— · 20 offline");
  });
});
