import { describe, expect, it } from "vitest";
import type { Agent } from "@/stores/session-store";
import { countSessions } from "./session-counts";

function agent(over: Partial<Agent> = {}): Agent {
  return { id: "a", status: "idle", ...over } as Agent;
}

describe("countSessions", () => {
  it("returns zeroes for undefined", () => {
    expect(countSessions(undefined)).toEqual({ running: 0, total: 0 });
  });

  it("returns zeroes for an empty map", () => {
    expect(countSessions(new Map<string, Agent>().values())).toEqual({ running: 0, total: 0 });
  });

  it("counts running against total", () => {
    expect(
      countSessions([
        agent({ status: "running" }),
        agent({ status: "idle" }),
        agent({ status: "idle" }),
      ]),
    ).toEqual({ running: 1, total: 3 });
  });

  it("excludes archived agents from both figures", () => {
    expect(
      countSessions([
        agent({ status: "running" }),
        agent({ status: "running", archivedAt: new Date("2026-08-01T00:00:00Z") }),
        agent({ status: "idle", archivedAt: new Date("2026-08-01T00:00:00Z") }),
      ]),
    ).toEqual({ running: 1, total: 1 });
  });

  it("does not count initializing, error, or closed agents as running", () => {
    expect(
      countSessions([
        agent({ status: "initializing" }),
        agent({ status: "error" }),
        agent({ status: "closed" }),
      ]),
    ).toEqual({ running: 0, total: 3 });
  });
});
