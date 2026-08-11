import { describe, expect, it } from "vitest";
import { shallow } from "zustand/vanilla/shallow";
import type { Agent, SessionState } from "@/stores/session-store";
import { selectHostAgentMaps, selectProviderUsageSupport, type SessionsState } from "./selectors";

/**
 * Regression guard for React error #185 (maximum update depth exceeded).
 *
 * A zustand selector wrapped in useShallow may only return references the store
 * already owns. If it derives fresh objects, useShallow's one-level comparison
 * never sees them as equal, useSyncExternalStore reports a new snapshot on every
 * render, and the app re-renders without bound.
 *
 * These run each selector twice against unchanged state and assert the results
 * are shallow-equal. A selector that fails this WILL hang the app, and no other
 * test in this suite would catch it.
 */
function session(agents: Map<string, Agent>, providerUsageList: boolean): SessionState {
  return { agents, serverInfo: { features: { providerUsageList } } } as unknown as SessionState;
}

function state(): SessionsState {
  return {
    sessions: {
      srv_a: session(new Map([["a", { id: "a", status: "idle" } as Agent]]), true),
      srv_b: session(new Map(), false),
    },
  };
}

describe("fleet usage selectors are stable across calls", () => {
  const serverIds = ["srv_a", "srv_b"];

  it("selectProviderUsageSupport is shallow-equal across calls", () => {
    expect(
      shallow(
        selectProviderUsageSupport(state(), serverIds),
        selectProviderUsageSupport(state(), serverIds),
      ),
    ).toBe(true);
  });

  it("selectHostAgentMaps is shallow-equal across calls on unchanged state", () => {
    const shared = state();
    expect(
      shallow(selectHostAgentMaps(shared, serverIds), selectHostAgentMaps(shared, serverIds)),
    ).toBe(true);
  });

  it("selectHostAgentMaps returns the store's own Map, not a copy", () => {
    const shared = state();
    expect(selectHostAgentMaps(shared, serverIds).srv_a).toBe(shared.sessions.srv_a.agents);
  });

  it("selectHostAgentMaps reports a change when a host's agent map is replaced", () => {
    const before = selectHostAgentMaps(state(), serverIds);
    const mutated = state();
    mutated.sessions.srv_a = session(new Map(), true);
    expect(shallow(before, selectHostAgentMaps(mutated, serverIds))).toBe(false);
  });

  it("tolerates a serverId with no session yet", () => {
    const selected = selectHostAgentMaps(state(), ["srv_missing"]);
    expect(selected.srv_missing).toBeUndefined();
    expect(selectProviderUsageSupport(state(), ["srv_missing"]).srv_missing).toBe(false);
  });
});
