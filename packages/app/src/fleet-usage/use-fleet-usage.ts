import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useShallow } from "zustand/shallow";
import { useFetchQueries } from "@/data/query";
import {
  getHostRuntimeStore,
  useFleetManagedHosts,
  useHostRuntimeConnectionStatuses,
} from "@/runtime/host-runtime";
import { useSessionStore } from "@/stores/session-store";
import {
  PROVIDER_USAGE_STALE_TIME_MS,
  providerUsageQueryKey,
} from "@/provider-usage/use-provider-usage";
import type { ProviderUsageListPayload } from "@/provider-usage/types";
import { rollupFleetUsage, selectAvailableProvider, selectWindow } from "./rollup";
import { countSessions, EMPTY_SESSION_COUNTS, type SessionCounts } from "./session-counts";
import { selectHostAgentMaps, selectProviderUsageSupport } from "./selectors";
import {
  FIVE_HOUR_WINDOW_ID,
  WEEKLY_WINDOW_ID,
  type FleetHostState,
  type FleetHostUsage,
  type FleetUsageRollup,
} from "./types";

const FLEET_USAGE_REFETCH_MS = PROVIDER_USAGE_STALE_TIME_MS;

/**
 * How long a host may sit unconnected before we stop calling it "loading".
 *
 * The runtime store reports "connecting" while it retries, and it retries
 * FOREVER — verified against preview.gadder.live, where every worker rejects the
 * handshake with a 403 and all twenty still read "connecting" a full minute
 * later. Without this bound, treating "connecting" as loading turns a permanent
 * outage into a permanent spinner, which is a worse lie than the "20 offline"
 * flash it was meant to fix. After the grace period a host that has not
 * connected is offline, because at that point that is what it is.
 */
const CONNECT_GRACE_MS = 8_000;

interface UseFleetUsageOptions {
  /** Only the fleet page polls; the meter renders from the shared cache. */
  autoRefresh?: boolean;
}

export interface FleetUsageResult {
  hosts: FleetHostUsage[];
  rollup: FleetUsageRollup;
  isFetching: boolean;
  refresh: () => Promise<void>;
}

export function useFleetUsage(options: UseFleetUsageOptions = {}): FleetUsageResult {
  const profiles = useFleetManagedHosts();
  const serverIds = useMemo(() => profiles.map((profile) => profile.serverId), [profiles]);
  const statuses = useHostRuntimeConnectionStatuses(serverIds);
  const queryClient = useQueryClient();

  // One timer, one re-render, no per-host bookkeeping. This hook has a history
  // of unbounded re-renders (React #185), so nothing here may allocate per pass.
  const [connectGraceOver, setConnectGraceOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setConnectGraceOver(true), CONNECT_GRACE_MS);
    return () => clearTimeout(timer);
  }, []);

  const supportById = useSessionStore(
    useShallow((state) => selectProviderUsageSupport(state, serverIds)),
  );

  // The selector returns the store's own agent Maps; counting happens here.
  // Counting inside the selector mints a fresh object per host per call, which
  // useShallow can never match, and the app re-renders without bound (React #185).
  const agentMaps = useSessionStore(useShallow((state) => selectHostAgentMaps(state, serverIds)));

  const sessionCounts = useMemo(() => {
    const map: Record<string, SessionCounts> = {};
    for (const serverId of serverIds) {
      map[serverId] = countSessions(agentMaps[serverId]?.values());
    }
    return map;
  }, [agentMaps, serverIds]);

  const results = useFetchQueries<ProviderUsageListPayload>(
    profiles.map((profile) => {
      const connected = statuses.get(profile.serverId) === "online";
      const supported = supportById[profile.serverId] === true;
      return {
        queryKey: providerUsageQueryKey(profile.serverId),
        queryFn: async () => {
          const client = getHostRuntimeStore().getSnapshot(profile.serverId)?.client;
          if (!client) throw new Error("Host client unavailable");
          return client.listProviderUsage();
        },
        dataShape: "value" as const,
        enabled: connected && supported,
        staleTimeMs: PROVIDER_USAGE_STALE_TIME_MS,
        refetchInterval: options.autoRefresh ? FLEET_USAGE_REFETCH_MS : (false as const),
        refetchOnWindowFocus: false,
      };
    }),
  );

  const hosts = useMemo<FleetHostUsage[]>(
    () =>
      profiles.map((profile, index) => {
        const result = results[index];
        const counts = sessionCounts[profile.serverId] ?? EMPTY_SESSION_COUNTS;
        const base = {
          serverId: profile.serverId,
          label: profile.label,
          owner: profile.owner ?? null,
          runningSessions: counts.running,
          totalSessions: counts.total,
        };
        const unreported = {
          provider: null,
          fiveHour: null,
          weekly: null,
          fetchedAt: null,
        };

        // "connecting" is the store's default for a host it has not reached yet,
        // so on the first paint after a refresh EVERY host sits here. Reporting
        // that as offline told the operator the whole fleet was down when it was
        // simply a cold cache.
        const connection = statuses.get(profile.serverId);
        if (connection === "connecting" || connection === undefined) {
          return {
            ...base,
            ...unreported,
            // Loading only while the grace period is open; after that a host
            // that still has not connected is genuinely unreachable.
            state: (connectGraceOver ? "offline" : "loading") as FleetHostState,
            errorMessage: null,
          };
        }
        if (connection !== "online") {
          return {
            ...base,
            ...unreported,
            state: "offline" as FleetHostState,
            errorMessage: null,
          };
        }
        if (supportById[profile.serverId] !== true) {
          return {
            ...base,
            ...unreported,
            state: "unsupported" as FleetHostState,
            errorMessage: null,
          };
        }
        if (result?.isError) {
          return {
            ...base,
            ...unreported,
            state: "error" as FleetHostState,
            errorMessage: result.error instanceof Error ? result.error.message : null,
          };
        }
        if (!result?.data) {
          // Connected, no answer yet. Previously "partial", which isReporting
          // accepts — so a host with no data counted toward the reporting total
          // while contributing no percentage.
          return {
            ...base,
            ...unreported,
            state: "loading" as FleetHostState,
            errorMessage: null,
          };
        }

        const provider = selectAvailableProvider(result.data.providers);
        return {
          ...base,
          state: (provider ? "ok" : "error") as FleetHostState,
          provider,
          fiveHour: selectWindow(provider, FIVE_HOUR_WINDOW_ID),
          weekly: selectWindow(provider, WEEKLY_WINDOW_ID),
          errorMessage: provider?.error ?? null,
          fetchedAt: result.data.fetchedAt ?? null,
        };
      }),
    [connectGraceOver, profiles, results, sessionCounts, statuses, supportById],
  );

  const rollup = useMemo(() => rollupFleetUsage(hosts), [hosts]);

  const refresh = useCallback(async () => {
    await Promise.all(
      serverIds.map((serverId) =>
        queryClient.invalidateQueries({
          queryKey: providerUsageQueryKey(serverId),
        }),
      ),
    );
  }, [queryClient, serverIds]);

  return {
    hosts,
    rollup,
    isFetching: results.some((result) => result?.isFetching === true),
    refresh,
  };
}
