import { useCallback, useMemo } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import type { ProviderUsageTone } from "@/provider-usage/types";
import { useFleetUsage } from "./use-fleet-usage";
import { formatMeterLabel } from "./meter-label";

function fillToneStyle(tone: ProviderUsageTone, muted: boolean) {
  if (muted) return styles.fillMuted;
  switch (tone) {
    case "ok":
      return styles.fillOk;
    case "warning":
      return styles.fillWarning;
    case "danger":
      return styles.fillDanger;
    default:
      return styles.fillDefault;
  }
}

export function FleetUsageMeter() {
  const router = useRouter();
  const { t } = useTranslation();
  const { rollup } = useFleetUsage();
  const label = formatMeterLabel(rollup);

  const handlePress = useCallback(() => {
    router.push("/fleet-usage");
  }, [router]);

  // Bar tracks the average, but keeps the worst worker's tone: a fleet averaging 5%
  // with one worker at 100% should not render calmly green.
  const fillWidth = rollup.avgPct === null ? 0 : Math.min(100, Math.max(0, rollup.avgPct));
  const fillStyle = useMemo<StyleProp<ViewStyle>>(
    () => [styles.fill, fillToneStyle(rollup.worstTone, label.muted), { width: `${fillWidth}%` }],
    [fillWidth, label.muted, rollup.worstTone],
  );

  if (rollup.totalCount === 0) return null;

  const title = t("sidebar.actions.fleetUsage");

  return (
    <Pressable
      onPress={handlePress}
      testID="fleet-usage-meter"
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${label.text}`}
      style={styles.container}
    >
      <View style={styles.labelRow}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={label.muted ? styles.valueMuted : styles.value} numberOfLines={1}>
          {label.text}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={fillStyle} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    gap: 3,
    paddingHorizontal: theme.spacing[2],
    paddingVertical: theme.spacing[1],
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  title: {
    flexShrink: 1,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
  },
  value: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.xs,
    fontWeight: theme.fontWeight.medium,
  },
  valueMuted: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
    fontWeight: theme.fontWeight.medium,
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.surface3,
    overflow: "hidden",
  },
  fill: {
    height: 4,
    borderRadius: 2,
  },
  fillDefault: {
    backgroundColor: theme.colors.foregroundMuted,
  },
  fillMuted: {
    backgroundColor: "transparent",
  },
  fillOk: {
    backgroundColor: theme.colors.statusSuccess,
  },
  fillWarning: {
    backgroundColor: theme.colors.statusWarning,
  },
  fillDanger: {
    backgroundColor: theme.colors.statusDanger,
  },
}));
