import type { Agent } from "@/stores/session-store";

export interface SessionCounts {
  running: number;
  total: number;
}

export const EMPTY_SESSION_COUNTS: SessionCounts = { running: 0, total: 0 };

/**
 * Counts sessions the way the usage TUI does: archived agents are excluded from
 * both figures, and "running" means the agent is mid-turn right now.
 */
export function countSessions(agents: Iterable<Agent> | undefined): SessionCounts {
  if (!agents) return EMPTY_SESSION_COUNTS;
  let running = 0;
  let total = 0;
  for (const agent of agents) {
    if (agent.archivedAt) continue;
    total += 1;
    if (agent.status === "running") running += 1;
  }
  return { running, total };
}
