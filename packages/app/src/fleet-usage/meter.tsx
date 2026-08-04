import { useCallback } from "react";
import { Pressable, Text } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useRouter } from "expo-router";

/**
 * A link to the fleet quota page, deliberately without a live reading.
 *
 * This used to render an average and a bar from `useFleetUsage()`. In the sidebar
 * those hosts never reach "online": the registry is complete and every host
 * carries a valid directTcp endpoint, yet no connection completes until the
 * /usage route is mounted — at which point they connect within seconds, and the
 * meter (sharing the query cache) starts working. What triggers that was never
 * found; the bootstrap boundary only gates rendering, and three attempts at the
 * connection/loading layer changed nothing observable.
 *
 * So the meter showed either a permanent spinner or a fabricated "20 offline" on
 * a healthy fleet, which is worse than no number at all — it invited people to
 * act on it. The page it links to is correct and fast, so this is now just the
 * way in.
 *
 * Restoring a live reading means fixing the connection trigger first. Note that
 * `ensureConnectedAll()` exists in host-runtime.ts and is called from nowhere.
 */
export function FleetUsageMeter() {
  const router = useRouter();

  const handlePress = useCallback(() => {
    router.push("/fleet-usage");
  }, [router]);

  return (
    <Pressable
      onPress={handlePress}
      testID="fleet-usage-meter"
      accessibilityRole="button"
      accessibilityLabel="Check fleet quota"
      style={styles.container}
    >
      <Text style={styles.title} numberOfLines={1}>
        Check fleet quota
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    paddingHorizontal: theme.spacing[2],
    paddingVertical: theme.spacing[1],
  },
  title: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.xs,
  },
}));
