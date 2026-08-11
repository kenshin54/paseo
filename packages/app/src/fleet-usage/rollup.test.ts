import { describe, expect, it } from "vitest";
import type { ProviderUsage, ProviderUsageWindow } from "@getpaseo/protocol/messages";
import type { FleetHostState, FleetHostUsage } from "./types";
import { isAtRisk, rollupFleetUsage, selectAvailableProvider, selectWindow } from "./rollup";

function win(over: Partial<ProviderUsageWindow> = {}): ProviderUsageWindow {
  return { id: "five_hour", label: "Session", usedPct: 0, tone: "ok", ...over };
}

function provider(over: Partial<ProviderUsage> = {}): ProviderUsage {
  return {
    providerId: "claude",
    displayName: "Claude",
    status: "available",
    planLabel: "Team 5x",
    windows: [win(), win({ id: "weekly", label: "Weekly", usedPct: 16 })],
    ...over,
  } as ProviderUsage;
}

function host(over: Partial<FleetHostUsage> = {}): FleetHostUsage {
  const p = over.provider === undefined ? provider() : over.provider;
  return {
    serverId: "srv_a",
    label: "paseo-worker-01",
    owner: "jialin@meetquinn.ai",
    state: "ok" as FleetHostState,
    provider: p,
    fiveHour: selectWindow(p, "five_hour"),
    weekly: selectWindow(p, "weekly"),
    runningSessions: 0,
    totalSessions: 1,
    errorMessage: null,
    fetchedAt: "2026-08-03T12:59:52.876Z",
    ...over,
  };
}

describe("selectAvailableProvider", () => {
  it("skips unavailable providers a real worker returns", () => {
    const result = selectAvailableProvider([
      provider({ providerId: "codex", status: "unavailable", windows: [] }),
      provider(),
    ]);
    expect(result?.providerId).toBe("claude");
  });

  it("returns null when every provider is unavailable", () => {
    expect(selectAvailableProvider([provider({ status: "unavailable", windows: [] })])).toBeNull();
  });

  it("prefers claude when several providers are available", () => {
    const result = selectAvailableProvider([
      provider({ providerId: "zai", displayName: "Z.ai" }),
      provider({ providerId: "claude" }),
    ]);
    expect(result?.providerId).toBe("claude");
  });
});

describe("selectWindow", () => {
  it("selects by id, not position", () => {
    const p = provider({
      windows: [
        win({ id: "weekly_model_fable", usedPct: 99 }),
        win({ id: "five_hour", usedPct: 12 }),
      ],
    });
    expect(selectWindow(p, "five_hour")?.usedPct).toBe(12);
  });

  it("returns null for a missing window", () => {
    expect(selectWindow(provider({ windows: [] }), "five_hour")).toBeNull();
  });

  it("returns null for a null provider", () => {
    expect(selectWindow(null, "five_hour")).toBeNull();
  });
});

describe("isAtRisk", () => {
  it("uses the provider tone when present", () => {
    expect(isAtRisk(win({ tone: "danger", usedPct: 5 }))).toBe(true);
    expect(isAtRisk(win({ tone: "warning", usedPct: 5 }))).toBe(true);
    expect(isAtRisk(win({ tone: "ok", usedPct: 95 }))).toBe(false);
  });

  it("falls back to the percentage when tone is absent", () => {
    expect(isAtRisk(win({ tone: undefined, usedPct: 80 }))).toBe(true);
    expect(isAtRisk(win({ tone: undefined, usedPct: 79.9 }))).toBe(false);
  });

  it("is false for a null window or a null percentage", () => {
    expect(isAtRisk(null)).toBe(false);
    expect(isAtRisk(win({ tone: undefined, usedPct: null }))).toBe(false);
  });
});

describe("rollupFleetUsage", () => {
  it("reports the worst five-hour usage and names that host", () => {
    const result = rollupFleetUsage([
      host({ serverId: "a", label: "w-01", fiveHour: win({ usedPct: 12 }) }),
      host({
        serverId: "b",
        label: "w-03",
        fiveHour: win({
          usedPct: 100,
          tone: "danger",
          resetsAt: "2026-08-03T18:00:00Z",
        }),
      }),
      host({
        serverId: "c",
        label: "w-02",
        fiveHour: win({ usedPct: 89, tone: "warning" }),
      }),
    ]);
    expect(result.worstPct).toBe(100);
    expect(result.worstHostLabel).toBe("w-03");
    expect(result.worstTone).toBe("danger");
    expect(result.worstResetsAt).toBe("2026-08-03T18:00:00Z");
    expect(result.atRiskCount).toBe(2);
    expect(result.reportingCount).toBe(3);
    expect(result.notReportingCount).toBe(0);
    expect(result.totalCount).toBe(3);
  });

  it("excludes non-reporting hosts from the worst-case and counts them", () => {
    const result = rollupFleetUsage([
      host({ serverId: "a", state: "ok", fiveHour: win({ usedPct: 10 }) }),
      host({
        serverId: "b",
        state: "offline",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
      host({
        serverId: "c",
        state: "unsupported",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
      host({
        serverId: "d",
        state: "error",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
    ]);
    expect(result.worstPct).toBe(10);
    expect(result.reportingCount).toBe(1);
    expect(result.notReportingCount).toBe(3);
    expect(result.totalCount).toBe(4);
  });

  it("counts a partial host as reporting", () => {
    const result = rollupFleetUsage([host({ state: "partial", fiveHour: win({ usedPct: 42 }) })]);
    expect(result.worstPct).toBe(42);
    expect(result.reportingCount).toBe(1);
  });

  it("returns a null worstPct when nothing reports, never zero", () => {
    const result = rollupFleetUsage([
      host({
        serverId: "a",
        state: "offline",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
      host({
        serverId: "b",
        state: "offline",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
    ]);
    expect(result.worstPct).toBeNull();
    expect(result.worstTone).toBe("default");
    expect(result.worstHostLabel).toBeNull();
    expect(result.atRiskCount).toBe(0);
    expect(result.reportingCount).toBe(0);
    expect(result.notReportingCount).toBe(2);
  });

  it("distinguishes an all-zero fleet from a silent one", () => {
    const result = rollupFleetUsage([host({ fiveHour: win({ usedPct: 0 }) })]);
    expect(result.worstPct).toBe(0);
    expect(result.reportingCount).toBe(1);
  });

  it("treats a reporting host with no five_hour window as not reporting", () => {
    const result = rollupFleetUsage([host({ state: "ok", fiveHour: null })]);
    expect(result.worstPct).toBeNull();
    expect(result.reportingCount).toBe(0);
    expect(result.notReportingCount).toBe(1);
  });

  it("averages five-hour usage across reporting workers", () => {
    const result = rollupFleetUsage([
      host({ serverId: "a", fiveHour: win({ usedPct: 10 }) }),
      host({ serverId: "b", fiveHour: win({ usedPct: 20 }) }),
      host({ serverId: "c", fiveHour: win({ usedPct: 30 }) }),
    ]);
    expect(result.avgPct).toBe(20);
  });

  it("excludes non-reporting workers from the average rather than counting them as zero", () => {
    const result = rollupFleetUsage([
      host({ serverId: "a", fiveHour: win({ usedPct: 40 }) }),
      host({
        serverId: "b",
        state: "offline",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
      host({
        serverId: "c",
        state: "error",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
    ]);
    expect(result.avgPct).toBe(40);
  });

  it("returns a null average when nothing reports", () => {
    const result = rollupFleetUsage([
      host({
        serverId: "a",
        state: "offline",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
    ]);
    expect(result.avgPct).toBeNull();
  });

  it("keeps the average distinct from the worst worker", () => {
    const result = rollupFleetUsage([
      host({ serverId: "a", fiveHour: win({ usedPct: 0 }) }),
      host({ serverId: "b", fiveHour: win({ usedPct: 100, tone: "danger" }) }),
    ]);
    expect(result.avgPct).toBe(50);
    expect(result.worstPct).toBe(100);
    expect(result.atRiskCount).toBe(1);
  });

  it("returns the empty rollup for an empty fleet", () => {
    const result = rollupFleetUsage([]);
    expect(result.avgPct).toBeNull();
    expect(result.worstPct).toBeNull();
    expect(result.totalCount).toBe(0);
    expect(result.notReportingCount).toBe(0);
  });
});

describe("rollupFleetUsage loading accounting", () => {
  it("counts loading hosts separately from ones that are genuinely silent", () => {
    const result = rollupFleetUsage([
      host({ serverId: "a", state: "ok", fiveHour: win({ usedPct: 10 }) }),
      host({
        serverId: "b",
        state: "loading",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
      host({
        serverId: "c",
        state: "loading",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
      host({
        serverId: "d",
        state: "offline",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
    ]);
    expect(result.reportingCount).toBe(1);
    expect(result.loadingCount).toBe(2);
    // The two loading hosts must NOT inflate this — that is what made a cold
    // cache render as a fleet-wide outage.
    expect(result.notReportingCount).toBe(1);
  });

  it("averages only over hosts that actually reported", () => {
    const result = rollupFleetUsage([
      host({ serverId: "a", state: "ok", fiveHour: win({ usedPct: 40 }) }),
      host({
        serverId: "b",
        state: "loading",
        provider: null,
        fiveHour: null,
        weekly: null,
      }),
    ]);
    expect(result.avgPct).toBe(40);
  });
});
