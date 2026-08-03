import { useCallback, useMemo } from "react";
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
import {
  FIVE_HOUR_WINDOW_ID,
  WEEKLY_WINDOW_ID,
  type FleetHostState,
  type FleetHostUsage,
  type FleetUsageRollup,
} from "./types";

const FLEET_USAGE_REFETCH_MS = PROVIDER_USAGE_STALE_TIME_MS;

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
  const serverIdKey = serverIds.join(",");

  const supportById = useSessionStore(
    useShallow((state) => {
      const map: Record<string, boolean> = {};
      for (const serverId of serverIdKey ? serverIdKey.split(",") : []) {
        map[serverId] = state.sessions[serverId]?.serverInfo?.features?.providerUsageList === true;
      }
      return map;
    }),
  );

  const sessionCounts = useSessionStore(
    useShallow((state) => {
      const map: Record<string, SessionCounts> = {};
      for (const serverId of serverIdKey ? serverIdKey.split(",") : []) {
        map[serverId] = countSessions(state.sessions[serverId]?.agents?.values());
      }
      return map;
    }),
  );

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

        if (statuses.get(profile.serverId) !== "online") {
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
        if (result?.isError || !result?.data) {
          return {
            ...base,
            ...unreported,
            state: (result?.isError ? "error" : "partial") as FleetHostState,
            errorMessage: result?.error instanceof Error ? result.error.message : null,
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
    [profiles, results, sessionCounts, statuses, supportById],
  );

  const rollup = useMemo(() => rollupFleetUsage(hosts), [hosts]);

  const refresh = useCallback(async () => {
    await Promise.all(
      serverIds.map((serverId) =>
        queryClient.invalidateQueries({ queryKey: providerUsageQueryKey(serverId) }),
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
