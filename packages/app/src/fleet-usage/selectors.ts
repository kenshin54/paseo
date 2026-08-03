import type { Agent, SessionState } from "@/stores/session-store";

export interface SessionsState {
  sessions: Record<string, SessionState>;
}

/**
 * Selectors used with useShallow MUST return only references the store already
 * owns. Deriving fresh objects here makes every snapshot compare unequal, which
 * re-renders without bound and throws React error #185. Do the deriving in a
 * useMemo on the result, never inside the selector.
 *
 * See use-aggregated-agents.ts for the same pattern on the whole session map.
 */
export function selectHostAgentMaps(
  state: SessionsState,
  serverIds: readonly string[],
): Record<string, Map<string, Agent> | undefined> {
  const map: Record<string, Map<string, Agent> | undefined> = {};
  for (const serverId of serverIds) {
    map[serverId] = state.sessions[serverId]?.agents;
  }
  return map;
}

/** Returns primitives only, so a one-level shallow comparison is sufficient. */
export function selectProviderUsageSupport(
  state: SessionsState,
  serverIds: readonly string[],
): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const serverId of serverIds) {
    map[serverId] = state.sessions[serverId]?.serverInfo?.features?.providerUsageList === true;
  }
  return map;
}
