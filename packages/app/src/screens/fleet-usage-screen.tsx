import { useCallback, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { RefreshCw, X } from "lucide-react-native";
import { MenuHeader } from "@/components/headers/menu-header";
import { Button } from "@/components/ui/button";
import { ProviderUsageWindowBar } from "@/provider-usage/window-bar";
import { formatAgo } from "@/provider-usage/format";
import { buildOpenProjectRoute } from "@/utils/host-routes";
import { useFleetUsage } from "@/fleet-usage/use-fleet-usage";
import { buildRowView, formatLastTurn, sortFleetHosts } from "@/fleet-usage/row-view";
import type { FleetHostUsage } from "@/fleet-usage/types";
import { useSessionStore } from "@/stores/session-store";
import type { Agent } from "@/stores/session-store";

const LAST_TURN_DISCLAIMER = "Last turn is not cumulative";

function newestFetchedAt(hosts: FleetHostUsage[]): string | null {
  let newest: string | null = null;
  for (const host of hosts) {
    if (!host.fetchedAt) continue;
    if (!newest || host.fetchedAt > newest) newest = host.fetchedAt;
  }
  return newest;
}

function stateStyle(state: FleetHostUsage["state"]) {
  return state === "ok" || state === "partial" ? styles.stateOk : styles.stateMuted;
}

function FleetSessionDetail({ serverId }: { serverId: string }) {
  // Select the store's own Map, then derive. Returning a freshly built array from
  // the selector gives useSyncExternalStore a new snapshot every render, which
  // re-renders without bound (React #185).
  const agentMap = useSessionStore(
    useCallback((state) => state.sessions[serverId]?.agents, [serverId]),
  );
  const agents = useMemo(
    () => (agentMap ? [...agentMap.values()].filter((agent) => !agent.archivedAt) : []),
    [agentMap],
  );

  if (agents.length === 0) {
    return (
      <View style={styles.detail}>
        <Text style={styles.detailEmpty}>No active sessions.</Text>
      </View>
    );
  }

  return (
    <View style={styles.detail}>
      <Text style={styles.detailHeading}>{LAST_TURN_DISCLAIMER}</Text>
      {agents.map((agent: Agent) => (
        <View key={agent.id} style={styles.detailRow}>
          <Text style={styles.detailCellId}>{agent.id.slice(0, 8)}</Text>
          <Text style={styles.detailCell}>{agent.model ?? "—"}</Text>
          <Text style={styles.detailCell}>{agent.currentModeId ?? "—"}</Text>
          <Text style={styles.detailCell}>{agent.status}</Text>
          <Text style={styles.detailCellTrailing}>{formatLastTurn(agent.lastUsage)}</Text>
        </View>
      ))}
    </View>
  );
}

function FleetRow({
  host,
  expanded,
  onToggle,
}: {
  host: FleetHostUsage;
  expanded: boolean;
  onToggle: (serverId: string) => void;
}) {
  const row = buildRowView(host);
  const reporting = host.state === "ok" || host.state === "partial";
  const handlePress = useCallback(() => onToggle(host.serverId), [host.serverId, onToggle]);

  return (
    // One card per host, four to a row. An expanded card drops out of the grid
    // flow to full width so its session table is readable at a quarter-width
    // column's font size.
    <View style={expanded ? styles.cellExpanded : styles.cell}>
      <Pressable onPress={handlePress} style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.rowIdentity}>
            <Text style={styles.rowOwner} numberOfLines={1}>
              {row.primary}
            </Text>
            {row.secondary ? (
              <Text style={styles.rowLabel} numberOfLines={1}>
                {row.secondary}
              </Text>
            ) : null}
          </View>
          {/* Status is never colour alone: the word travels with the tone. */}
          <Text style={stateStyle(host.state)} numberOfLines={1}>
            {row.state}
          </Text>
        </View>
        <View style={styles.cardWindows}>
          {reporting && host.fiveHour ? (
            <ProviderUsageWindowBar window={host.fiveHour} />
          ) : (
            <Text style={styles.rowMuted}>{host.state === "loading" ? "5H …" : "5H —"}</Text>
          )}
          {reporting && host.weekly ? (
            <ProviderUsageWindowBar window={host.weekly} />
          ) : (
            <Text style={styles.rowMuted}>
              {host.state === "loading" ? "Weekly …" : "Weekly —"}
            </Text>
          )}
        </View>
        <Text style={styles.cardSessions}>{row.sessions} sessions</Text>
      </Pressable>
      {host.errorMessage ? <Text style={styles.rowError}>{host.errorMessage}</Text> : null}
      {expanded ? <FleetSessionDetail serverId={host.serverId} /> : null}
    </View>
  );
}

function FleetHeaderActions({
  onRefresh,
  onClose,
  refreshDisabled,
}: {
  onRefresh: () => void;
  onClose: () => void;
  refreshDisabled: boolean;
}) {
  return (
    <View style={styles.headerActions}>
      <Button
        variant="ghost"
        size="sm"
        onPress={onRefresh}
        disabled={refreshDisabled}
        accessibilityLabel="Refresh fleet quota"
      >
        <RefreshCw size={16} />
      </Button>
      <Button variant="ghost" size="sm" onPress={onClose} accessibilityLabel="Close fleet quota">
        <X size={16} />
      </Button>
    </View>
  );
}

export function FleetUsageScreen() {
  const { hosts, rollup, isFetching, refresh } = useFleetUsage({
    autoRefresh: true,
  });
  const [expandedServerId, setExpandedServerId] = useState<string | null>(null);
  const router = useRouter();

  const sorted = useMemo(() => sortFleetHosts(hosts), [hosts]);
  const fetchedAgo = formatAgo(newestFetchedAt(hosts));

  const handleToggle = useCallback((serverId: string) => {
    setExpandedServerId((current) => (current === serverId ? null : serverId));
  }, []);

  const handleRefresh = useCallback(() => {
    void refresh();
  }, [refresh]);

  // Leaving via the browser back button is not discoverable, and this route can be
  // reached from any screen, so it needs its own way out.
  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.navigate(buildOpenProjectRoute());
  }, [router]);

  const headerActions = useMemo(
    () => (
      <FleetHeaderActions
        onRefresh={handleRefresh}
        onClose={handleClose}
        refreshDisabled={isFetching}
      />
    ),
    [handleClose, handleRefresh, isFetching],
  );

  return (
    <View style={styles.screen}>
      <MenuHeader title="Fleet quota" rightContent={headerActions} />
      <View style={styles.summary}>
        <Text style={styles.summaryText}>
          {rollup.reportingCount}/{rollup.totalCount} reporting
          {rollup.atRiskCount > 0 ? ` · ${rollup.atRiskCount} at risk` : ""}
          {fetchedAgo ? ` · updated ${fetchedAgo}` : ""}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {sorted.length === 0 ? (
          <Text style={styles.empty}>No fleet workers registered.</Text>
        ) : (
          <View style={styles.grid}>
            {sorted.map((host) => (
              <FleetRow
                key={host.serverId}
                host={host}
                expanded={expandedServerId === host.serverId}
                onToggle={handleToggle}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
  },
  summary: {
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[2],
  },
  summaryText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
  },
  list: {
    paddingHorizontal: theme.spacing[4],
    paddingBottom: theme.spacing[6],
    gap: theme.spacing[2],
  },
  empty: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    paddingVertical: theme.spacing[4],
  },
  // Four cards per row. Percentage basis rather than a fixed width so the grid
  // still fills the viewport at any window size; the gap is applied by the
  // container, and basis leaves room for it.
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing[2],
  },
  cell: {
    flexBasis: "24%",
    // Deliberately not growing. With flexGrow the final row stretched its two or
    // three cards across the full width, so a card's size encoded nothing but
    // how many workers happened to be left over -- rows never lined up and the
    // eye could not scan a column. Fixed quarters leave the empty slots empty.
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 220,
  },
  // An expanded card takes the full row: the session table has its own columns
  // and is unreadable squeezed into a quarter of the width.
  cellExpanded: {
    flexBasis: "100%",
    flexGrow: 1,
  },
  card: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.lg,
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
    gap: theme.spacing[2],
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: theme.spacing[2],
  },
  cardWindows: {
    gap: theme.spacing[1],
  },
  cardSessions: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
  },
  rowContainer: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.lg,
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
    gap: theme.spacing[2],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[3],
  },
  rowIdentity: {
    flexGrow: 1,
    flexShrink: 1,
  },
  // Owner is the primary identifier: people look for their own name first, and
  // the worker number only matters once they have found the row.
  rowOwner: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
  },
  rowLabel: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
  },
  rowWindows: {
    flexGrow: 1,
    flexShrink: 1,
    gap: theme.spacing[1],
  },
  rowMuted: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
  },
  rowSessions: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.xs,
    minWidth: 40,
    textAlign: "right",
  },
  stateOk: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
    minWidth: 80,
    textAlign: "right",
  },
  stateMuted: {
    color: theme.colors.statusWarning,
    fontSize: theme.fontSize.xs,
    minWidth: 80,
    textAlign: "right",
  },
  rowError: {
    color: theme.colors.statusDanger,
    fontSize: theme.fontSize.xs,
  },
  detail: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: theme.spacing[2],
    gap: theme.spacing[1],
  },
  detailHeading: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
    fontStyle: "italic",
  },
  detailEmpty: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[3],
  },
  detailCellId: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.xs,
    fontFamily: theme.fontFamily.mono,
    minWidth: 70,
  },
  detailCell: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
    flexShrink: 1,
  },
  detailCellTrailing: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
    marginLeft: "auto",
  },
}));
