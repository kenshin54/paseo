import { describe, expect, it } from "vitest";
import { buildRowView, formatLastTurn, sortFleetHosts } from "./row-view";
import type { FleetHostUsage } from "./types";

function host(over: Partial<FleetHostUsage> = {}): FleetHostUsage {
  return {
    serverId: "srv_a",
    label: "paseo-worker-01",
    owner: "jialin@meetquinn.ai",
    state: "ok",
    provider: null,
    fiveHour: { id: "five_hour", label: "Session", usedPct: 42, tone: "ok" },
    weekly: { id: "weekly", label: "Weekly", usedPct: 16, tone: "ok" },
    runningSessions: 0,
    totalSessions: 3,
    errorMessage: null,
    fetchedAt: "2026-08-03T12:59:52.876Z",
    ...over,
  };
}

describe("buildRowView", () => {
  it("uses the owner when present", () => {
    expect(buildRowView(host()).owner).toBe("jialin@meetquinn.ai");
  });

  it("falls back to an em dash when owner is missing or blank", () => {
    expect(buildRowView(host({ owner: null })).owner).toBe("—");
    expect(buildRowView(host({ owner: "   " })).owner).toBe("—");
  });

  it("headlines the owner email and demotes the worker name", () => {
    const row = buildRowView(host());
    expect(row.primary).toBe("jialin@meetquinn.ai");
    expect(row.secondary).toBe("paseo-worker-01");
  });

  it("headlines the worker name when the owner is unknown, with no em-dash headline", () => {
    for (const owner of [null, "   "]) {
      const row = buildRowView(host({ owner }));
      expect(row.primary).toBe("paseo-worker-01");
      expect(row.secondary).toBeNull();
    }
  });

  it("formats the session count as running/total", () => {
    expect(buildRowView(host({ runningSessions: 1, totalSessions: 3 })).sessions).toBe("1/3");
  });

  it("renders percentages, and an em dash when a window is missing", () => {
    expect(buildRowView(host()).fiveHour).toBe("42%");
    expect(buildRowView(host({ fiveHour: null })).fiveHour).toBe("—");
    expect(buildRowView(host({ weekly: null })).weekly).toBe("—");
  });

  it("rounds fractional percentages", () => {
    expect(
      buildRowView(host({ fiveHour: { id: "five_hour", label: "Session", usedPct: 88.7 } }))
        .fiveHour,
    ).toBe("89%");
  });

  it("shows the state for non-ok hosts", () => {
    expect(buildRowView(host({ state: "offline" })).state).toBe("offline");
    expect(buildRowView(host({ state: "unsupported" })).state).toBe("unsupported");
  });
});

describe("sortFleetHosts", () => {
  it("sorts by five-hour usage descending so the worst is first", () => {
    const sorted = sortFleetHosts([
      host({
        serverId: "a",
        label: "w-01",
        fiveHour: { id: "five_hour", label: "s", usedPct: 12 },
      }),
      host({
        serverId: "b",
        label: "w-03",
        fiveHour: { id: "five_hour", label: "s", usedPct: 100 },
      }),
    ]);
    expect(sorted.map((entry) => entry.label)).toEqual(["w-03", "w-01"]);
  });

  it("puts non-reporting hosts last, ordered by label", () => {
    const sorted = sortFleetHosts([
      host({ serverId: "b", label: "w-09", state: "offline", fiveHour: null }),
      host({ serverId: "a", label: "w-02", fiveHour: { id: "five_hour", label: "s", usedPct: 1 } }),
      host({ serverId: "c", label: "w-04", state: "offline", fiveHour: null }),
    ]);
    expect(sorted.map((entry) => entry.label)).toEqual(["w-02", "w-04", "w-09"]);
  });

  it("does not mutate the input array", () => {
    const input = [
      host({ serverId: "a", label: "w-01", fiveHour: { id: "five_hour", label: "s", usedPct: 1 } }),
      host({ serverId: "b", label: "w-02", fiveHour: { id: "five_hour", label: "s", usedPct: 9 } }),
    ];
    sortFleetHosts(input);
    expect(input.map((entry) => entry.label)).toEqual(["w-01", "w-02"]);
  });
});

describe("formatLastTurn", () => {
  it("returns an em dash when there is no usage", () => {
    expect(formatLastTurn(undefined)).toBe("—");
  });

  it("returns an em dash when the usage object is empty", () => {
    expect(formatLastTurn({})).toBe("—");
  });

  it("sums input, cached, and output tokens", () => {
    expect(
      formatLastTurn({ inputTokens: 100, cachedInputTokens: 2000, outputTokens: 500 }),
    ).toContain("2600 tok");
  });

  it("sums whichever counters are present", () => {
    expect(formatLastTurn({ outputTokens: 500 })).toBe("500 tok");
  });

  it("renders a genuine zero rather than an em dash", () => {
    expect(formatLastTurn({ inputTokens: 0 })).toBe("0 tok");
  });

  it("appends cost with four decimals", () => {
    expect(formatLastTurn({ outputTokens: 500, totalCostUsd: 1.3263 })).toBe("500 tok  $1.3263");
  });

  it("renders cost alone when no token counters are present", () => {
    expect(formatLastTurn({ totalCostUsd: 90.3084 })).toBe("$90.3084");
  });
});
